/**
 * AI 레시피 품질 평가: 순수 생성(baseline) vs RAG(DB 참고) 비교
 *
 * 실행: npx tsx experiments/rag-eval/eval.ts
 */

import { readFileSync as _readFileSync } from "fs";
import { resolve } from "path";

// .env.local 수동 로딩
const envPath = resolve(__dirname, "../../.env.local");
for (const line of _readFileSync(envPath, "utf-8").split("\n")) {
  const m = line.match(/^([^#=]+)=(.*)$/);
  if (m) process.env[m[1].trim()] = m[2].trim().replace(/^["']|["']$/g, "");
}

import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@supabase/supabase-js";
import { readFileSync, writeFileSync } from "fs";
import { join } from "path";

const anthropic = new Anthropic();
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
);

// --- 타입 ---
interface TestCase {
  id: number;
  ingredients: string[];
  note: string;
}
interface Score {
  existence: number;    // 실존성: 실제 한국 요리인가 (1-5)
  ingredient_use: number; // 재료 활용: 입력 재료를 잘 쓰는가 (1-5)
  accuracy: number;     // 조리법 정확성: 분량·순서가 현실적인가 (1-5)
  practicality: number; // 실용성: 초보가 따라 할 수 있는가 (1-5)
  diversity: number;    // 다양성: 3개 레시피가 서로 다른가 (1-5)
  total: number;
  reasoning: string;
}
interface EvalResult {
  testCase: TestCase;
  baseline: { recipes: string; score: Score };
  rag: { recipes: string; score: Score; refCount: number };
}

// --- 현재 프롬프트 (baseline) ---
const BASELINE_SYSTEM = `당신은 한국 가정식 요리 전문가입니다.
사용자가 가진 재료를 알려주면, 그 재료로 만들 수 있는 한국 가정식 레시피 3개를 추천하세요.

규칙:
1. 재료 활용: 사용자가 입력한 재료를 각 레시피의 주재료로 쓰고, 추가 재료는 최대 1~2개. 기본 양념과 밥은 있다고 가정.
2. 다양성: 3개 레시피는 조리법과 메뉴 유형이 모두 서로 달라야 합니다.
3. 한국 가정식: 한국 가정에서 흔히 먹는 메뉴와 맛으로 구성.
4. 현실성: 2인분 기준으로 분량과 시간이 그럴듯해야 합니다.
5. 조리 순서의 구체성: 초보도 따라 할 수 있게 각 단계에 불 세기, 시간, 상태 기준을 쓰세요.

JSON으로만 응답: { "recipes": [{ "name": "...", "description": "...", "ingredients": [{"name":"...", "amount":"..."}], "steps": ["..."] }] }`;

// --- RAG 프롬프트 ---
function ragSystem(refRecipes: string) {
  return `당신은 한국 가정식 요리 전문가입니다.
사용자가 가진 재료를 알려주면, **아래 참고 레시피 중에서** 그 재료로 가장 잘 만들 수 있는 한국 가정식 레시피 3개를 골라 추천하세요.

## 참고 레시피 (식품의약품안전처 검증 데이터)
${refRecipes}

규칙:
1. **반드시 위 참고 레시피 목록에 있는 요리만 추천하세요.** 목록에 없는 요리를 만들어내지 마세요.
2. 사용자의 재료를 주재료로 활용하고, 부족한 재료가 적은 레시피를 우선 추천.
3. 3개 레시피는 조리법(볶음, 조림, 찌개 등)이 서로 달라야 합니다.
4. 각 레시피의 조리 순서는 참고 레시피의 원본 조리법을 기반으로 하되, 사용자 재료에 맞게 응용 팁을 추가하세요.
5. 초보도 따라 할 수 있게 불 세기, 시간, 상태 기준을 구체적으로 쓰세요.

JSON으로만 응답: { "recipes": [{ "name": "...", "description": "...", "ingredients": [{"name":"...", "amount":"..."}], "steps": ["..."] }] }`;
}

// --- DB에서 참고 레시피 가져오기 ---
async function fetchRefRecipes(ingredients: string[]): Promise<{ text: string; count: number }> {
  const { data: allRecipes } = await supabase
    .from("recipes")
    .select("id, name, cooking_method, category, ingredients (name, amount, type)")
    .order("id");

  if (!allRecipes || allRecipes.length === 0) return { text: "(없음)", count: 0 };

  type DBRecipe = {
    id: number; name: string; cooking_method: string; category: string;
    ingredients: { name: string; amount: string; type: string }[];
  };

  const userSet = new Set(ingredients.map(i => i.toLowerCase()));
  const scored = (allRecipes as DBRecipe[])
    .map(r => {
      const mainIngr = (r.ingredients || []).filter(i => i.type === "main");
      const matched = mainIngr.filter(i =>
        userSet.has(i.name.toLowerCase()) ||
        [...userSet].some(u => i.name.toLowerCase().includes(u) || u.includes(i.name.toLowerCase()))
      );
      const rate = mainIngr.length > 0 ? matched.length / mainIngr.length : 0;
      return { ...r, matchRate: rate, matchCount: matched.length };
    })
    .filter(r => r.matchCount >= 1)
    .sort((a, b) => b.matchRate - a.matchRate || b.matchCount - a.matchCount);

  // 조리법 다양성: 같은 조리법 최대 2개
  const methodCount: Record<string, number> = {};
  const selected: typeof scored = [];
  for (const r of scored) {
    if (selected.length >= 12) break;
    const m = r.cooking_method || "기타";
    if ((methodCount[m] || 0) >= 2) continue;
    methodCount[m] = (methodCount[m] || 0) + 1;
    selected.push(r);
  }

  const text = selected.map(r => {
    const ingList = (r.ingredients || []).map(i => `${i.name}(${i.amount})`).join(", ");
    return `- ${r.name} [${r.cooking_method}/${r.category}] 재료: ${ingList}`;
  }).join("\n");

  return { text, count: selected.length };
}

// --- AI 호출 ---
async function generate(system: string, ingredients: string[]): Promise<string> {
  const res = await anthropic.messages.create({
    model: "claude-sonnet-5-5",
    max_tokens: 4000,
    system,
    messages: [{ role: "user", content: `냉장고에 있는 재료: ${ingredients.join(", ")}` }],
  });
  return res.content.find(b => b.type === "text")?.text || "";
}

// --- 채점 (Claude를 심사위원으로) ---
async function judge(ingredients: string[], recipesJson: string, isRag: boolean): Promise<Score> {
  const prompt = `당신은 한국 가정식 레시피 품질 심사위원입니다.

사용자 재료: ${ingredients.join(", ")}
${isRag ? "(이 레시피는 식약처 DB를 참고하여 생성됨)" : "(이 레시피는 AI가 처음부터 생성함)"}

아래 레시피를 5가지 기준으로 1~5점 채점하세요:
1. existence (실존성): 실제 한국에서 먹는 요리인가? 이름, 재료 조합, 조리법이 현실적인가?
2. ingredient_use (재료 활용): 사용자가 가진 재료를 메인으로 잘 활용하는가?
3. accuracy (조리법 정확성): 분량, 시간, 순서가 현실적이고 따라 하면 실제로 맛있겠는가?
4. practicality (실용성): 요리 초보가 따라 할 수 있는 수준인가?
5. diversity (다양성): 3개 레시피가 조리법, 맛, 종류 면에서 충분히 다른가?

레시피:
${recipesJson}

JSON으로만 응답: { "existence": N, "ingredient_use": N, "accuracy": N, "practicality": N, "diversity": N, "reasoning": "한국어 한 줄 근거" }`;

  const res = await anthropic.messages.create({
    model: "claude-sonnet-5-5",
    max_tokens: 500,
    messages: [{ role: "user", content: prompt }],
  });
  const text = res.content.find(b => b.type === "text")?.text || "{}";
  const match = text.match(/\{[\s\S]*\}/);
  const parsed = JSON.parse(match?.[0] || "{}");
  return {
    existence: parsed.existence || 0,
    ingredient_use: parsed.ingredient_use || 0,
    accuracy: parsed.accuracy || 0,
    practicality: parsed.practicality || 0,
    diversity: parsed.diversity || 0,
    total: (parsed.existence || 0) + (parsed.ingredient_use || 0) + (parsed.accuracy || 0) + (parsed.practicality || 0) + (parsed.diversity || 0),
    reasoning: parsed.reasoning || "",
  };
}

// --- 메인 ---
async function main() {
  const dataset: TestCase[] = JSON.parse(
    readFileSync(join(__dirname, "dataset.json"), "utf-8"),
  );

  console.log("=== AI 레시피 품질 평가: Baseline vs RAG ===\n");
  console.log(`테스트 케이스: ${dataset.length}개`);
  console.log(`평가 모델: claude-sonnet-5-5`);
  console.log(`채점 기준: 실존성·재료활용·정확성·실용성·다양성 (각 1-5, 총 25점)\n`);

  const results: EvalResult[] = [];

  for (const tc of dataset) {
    console.log(`\n--- [${tc.id}] ${tc.ingredients.join(", ")} (${tc.note}) ---`);

    // 1) Baseline (순수 생성)
    console.log("  Baseline 생성 중...");
    const baselineRecipes = await generate(BASELINE_SYSTEM, tc.ingredients);

    // 2) RAG (DB 참고)
    console.log("  DB에서 참고 레시피 검색...");
    const ref = await fetchRefRecipes(tc.ingredients);
    console.log(`  → 참고 레시피 ${ref.count}개`);
    console.log("  RAG 생성 중...");
    const ragRecipes = await generate(ragSystem(ref.text), tc.ingredients);

    // 3) 채점
    console.log("  Baseline 채점 중...");
    const baselineScore = await judge(tc.ingredients, baselineRecipes, false);
    console.log(`  → Baseline: ${baselineScore.total}/25 (${baselineScore.reasoning})`);

    console.log("  RAG 채점 중...");
    const ragScore = await judge(tc.ingredients, ragRecipes, true);
    console.log(`  → RAG:      ${ragScore.total}/25 (${ragScore.reasoning})`);

    results.push({
      testCase: tc,
      baseline: { recipes: baselineRecipes, score: baselineScore },
      rag: { recipes: ragRecipes, score: ragScore, refCount: ref.count },
    });
  }

  // --- 요약 ---
  console.log("\n\n========== 최종 결과 ==========\n");
  console.log("| # | 재료 | Baseline | RAG | 참고수 | 차이 |");
  console.log("|---|------|----------|-----|--------|------|");

  let baseTotal = 0, ragTotal = 0;
  for (const r of results) {
    const diff = r.rag.score.total - r.baseline.score.total;
    const sign = diff > 0 ? "+" : "";
    console.log(
      `| ${r.testCase.id} | ${r.testCase.ingredients.join(",")} | ${r.baseline.score.total}/25 | ${r.rag.score.total}/25 | ${r.rag.refCount} | ${sign}${diff} |`
    );
    baseTotal += r.baseline.score.total;
    ragTotal += r.rag.score.total;
  }

  console.log(`\n평균: Baseline ${(baseTotal / results.length).toFixed(1)}/25, RAG ${(ragTotal / results.length).toFixed(1)}/25`);
  console.log(`차이: ${ragTotal > baseTotal ? "+" : ""}${((ragTotal - baseTotal) / results.length).toFixed(1)}점`);

  // 세부 점수 평균
  const dims = ["existence", "ingredient_use", "accuracy", "practicality", "diversity"] as const;
  console.log("\n세부 항목 평균:");
  console.log("| 항목 | Baseline | RAG |");
  console.log("|------|----------|-----|");
  for (const d of dims) {
    const bAvg = results.reduce((s, r) => s + r.baseline.score[d], 0) / results.length;
    const rAvg = results.reduce((s, r) => s + r.rag.score[d], 0) / results.length;
    const labels: Record<string, string> = {
      existence: "실존성", ingredient_use: "재료활용", accuracy: "정확성",
      practicality: "실용성", diversity: "다양성",
    };
    console.log(`| ${labels[d]} | ${bAvg.toFixed(1)} | ${rAvg.toFixed(1)} |`);
  }

  // 결과 저장
  const outPath = join(__dirname, "results.json");
  writeFileSync(outPath, JSON.stringify(results, null, 2));
  console.log(`\n상세 결과 저장: ${outPath}`);
}

main().catch(console.error);
