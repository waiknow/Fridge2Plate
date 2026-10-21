// 축소판 RSI(재귀적 자기 개선) 실험: AI 레시피 지시문을 Claude가 스스로 평가하고 고치는 반복
// 만들기 → 채점 → 스스로 고치기 → 다시 만들기
// 실행: node --env-file=.env.local experiments/rsi-prompt/run.mjs [회차 수=3] [비용 상한 달러=3]
// 서비스 코드·배포와 무관. 결과는 experiments/rsi-prompt/results, 지시문은 prompts/vN.txt

import Anthropic from "@anthropic-ai/sdk";
import { readFileSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const DIR = dirname(fileURLToPath(import.meta.url));
const ROUNDS = Number(process.argv[2]) || 3;
const BUDGET_USD = Number(process.argv[3]) || 3;
const MODEL = "claude-sonnet-5-5"; // 서비스와 같은 모델
// Sonnet 5.5 단가 (100만 토큰당) — src/lib/ai-log.ts와 같음
const PRICE = { input: 2, output: 10 };

// 연습용: 채점 결과를 보고 지시문을 고칠 때 사용 / 확인용: 고칠 때 보여주지 않음 (시험 문제 외우기 방지)
const TRAIN = [
  ["김치", "돼지고기", "두부"],
  ["계란", "대파", "양파"],
  ["감자", "당근", "양파"],
  ["애호박", "두부"],
  ["참치캔", "양배추", "계란"],
  ["어묵", "양파", "대파"],
];
const HOLDOUT = [
  ["콩나물", "계란"],
  ["소고기", "무", "대파"],
  ["스팸", "김치", "계란"],
  ["가지", "돼지고기", "양파"],
];

// src/app/api/ai-recipes/route.ts의 RECIPES_SCHEMA와 같음
const RECIPES_SCHEMA = {
  type: "object",
  properties: {
    recipes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          description: { type: "string" },
          difficulty: { type: "string", enum: ["쉬움", "보통", "어려움"] },
          cooking_time: { type: "string" },
          servings: { type: "string" },
          ingredients: {
            type: "array",
            items: {
              type: "object",
              properties: {
                name: { type: "string" },
                amount: { type: "string" },
                owned: { type: "boolean" },
              },
              required: ["name", "amount", "owned"],
              additionalProperties: false,
            },
          },
          steps: { type: "array", items: { type: "string" } },
          tip: { type: "string" },
        },
        required: ["name", "description", "difficulty", "cooking_time", "servings", "ingredients", "steps", "tip"],
        additionalProperties: false,
      },
    },
  },
  required: ["recipes"],
  additionalProperties: false,
};

const CRITERIA = {
  usage: "가진 재료 활용도 — 입력한 재료를 레시피의 중심으로 충분히 쓰는가, 추가로 사야 할 재료가 적은가",
  realism: "현실성 — 가정집 부엌에서 실제로 만들 수 있고, 맛 조합·분량·시간이 그럴듯한가",
  clarity: "조리 순서의 구체성 — 불 세기·시간·순서가 초보도 따라 할 만큼 구체적인가",
  korean: "한국 가정식다움 — 한국 가정에서 흔히 먹는 메뉴·맛인가",
  variety: "다양성 — 레시피 3개가 조리법·메뉴 종류에서 서로 겹치지 않는가",
};

const GRADE_SCHEMA = {
  type: "object",
  properties: {
    scores: {
      type: "object",
      properties: Object.fromEntries(Object.keys(CRITERIA).map((k) => [k, { type: "integer", enum: [1, 2, 3, 4, 5] }])),
      required: Object.keys(CRITERIA),
      additionalProperties: false,
    },
    problems: { type: "array", items: { type: "string" } },
  },
  required: ["scores", "problems"],
  additionalProperties: false,
};

const IMPROVE_SCHEMA = {
  type: "object",
  properties: {
    diagnosis: { type: "string" },
    changes: { type: "array", items: { type: "string" } },
    new_prompt: { type: "string" },
  },
  required: ["diagnosis", "changes", "new_prompt"],
  additionalProperties: false,
};

const anthropic = new Anthropic();
let spent = 0;

function track(usage) {
  spent += (usage.input_tokens * PRICE.input + usage.output_tokens * PRICE.output) / 1e6;
  if (spent > BUDGET_USD) throw new Error(`비용 상한 ${BUDGET_USD}달러 초과 (${spent.toFixed(3)}달러) — 중단`);
}

async function callJson({ system, user, schema, maxTokens = 16000 }) {
  const res = await anthropic.beta.messages.create({
    model: MODEL,
    max_tokens: maxTokens,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system,
    messages: [{ role: "user", content: user }],
    output_config: { effort: "low", format: { type: "json_schema", schema } },
  });
  track(res.usage);
  const text = res.content.find((b) => b.type === "text")?.text;
  if (res.stop_reason === "refusal" || !text) throw new Error(`응답 없음 (${res.stop_reason})`);
  return JSON.parse(text);
}

// 형식·owned 표기는 AI 채점 대신 코드로 정확히 검사
function ruleCheck(ingredients, recipes) {
  const problems = [];
  if (recipes.length !== 3) problems.push(`레시피가 ${recipes.length}개 (3개여야 함)`);
  let ownedWrong = 0;
  let ownedTotal = 0;
  for (const r of recipes) {
    for (const i of r.ingredients) {
      if (!i.owned) continue;
      ownedTotal++;
      if (!ingredients.some((mine) => i.name.includes(mine) || mine.includes(i.name))) ownedWrong++;
    }
    if (r.steps.length < 3) problems.push(`"${r.name}" 조리 단계가 ${r.steps.length}개뿐`);
  }
  if (ownedWrong > 0) problems.push(`가지지 않은 재료 ${ownedWrong}개를 owned=true로 표시`);
  // 5점 만점: owned 표기 정확도
  const ownedScore = ownedTotal === 0 ? 1 : Math.max(1, Math.round(5 * (1 - ownedWrong / ownedTotal)));
  return { ownedScore, problems };
}

async function evaluate(prompt, ingredients) {
  const out = await callJson({
    system: prompt,
    user: `냉장고에 있는 재료: ${ingredients.join(", ")}`,
    schema: RECIPES_SCHEMA,
  });
  const recipes = out.recipes || [];
  const rules = ruleCheck(ingredients, recipes);
  const grade = await callJson({
    system:
      "당신은 한국 가정식 요리 평가자입니다. 사용자가 가진 재료로 만든 레시피 3개를 기준별 1~5점으로 엄격하게 채점하세요. " +
      "5점은 흠잡을 곳이 없을 때만 줍니다. problems에는 점수를 깎은 구체적인 이유를 짧게 적으세요.\n\n기준:\n" +
      Object.entries(CRITERIA).map(([k, v]) => `- ${k}: ${v}`).join("\n"),
    user: `가진 재료: ${ingredients.join(", ")}\n\n레시피:\n${JSON.stringify(recipes, null, 1)}`,
    schema: GRADE_SCHEMA,
    maxTokens: 4000,
  });
  const scores = { ...grade.scores, owned: rules.ownedScore };
  const avg = Object.values(scores).reduce((a, b) => a + b, 0) / Object.keys(scores).length;
  return {
    ingredients,
    scores,
    avg,
    problems: [...rules.problems, ...grade.problems],
    recipeNames: recipes.map((r) => r.name),
  };
}

async function evaluateAll(prompt, sets) {
  // 동시에 5개씩
  const results = [];
  for (let i = 0; i < sets.length; i += 5) {
    results.push(...(await Promise.all(sets.slice(i, i + 5).map((s) => evaluate(prompt, s)))));
  }
  return results;
}

const mean = (rs) => rs.reduce((a, r) => a + r.avg, 0) / rs.length;

async function improve(prompt, trainResults) {
  const report = trainResults
    .map((r) => `재료 [${r.ingredients.join(", ")}] 평균 ${r.avg.toFixed(2)} ${JSON.stringify(r.scores)}\n  레시피: ${r.recipeNames.join(" / ")}\n  문제: ${r.problems.join("; ") || "없음"}`)
    .join("\n");
  return callJson({
    system:
      "당신은 프롬프트 엔지니어입니다. 아래는 레시피 추천 AI의 시스템 지시문과, 그 지시문으로 만든 결과의 채점표입니다. " +
      "점수가 낮은 원인을 진단하고, 지시문을 고쳐 새 버전 전체를 new_prompt에 쓰세요.\n" +
      "지켜야 할 것:\n- 한국어로 작성, 2,000자 이내\n- 응답 JSON 형식(필드 이름: name, description, difficulty, cooking_time, servings, ingredients[name, amount, owned], steps, tip)과 owned의 뜻은 유지\n" +
      "- 특정 재료 조합만을 위한 규칙을 넣지 말 것 (다른 재료에도 통하는 일반 원칙으로)\n" +
      "채점 기준: " + Object.entries(CRITERIA).map(([k, v]) => `${k}=${v}`).join(" / ") + " / owned=가진 재료만 owned=true로 표시했는가",
    user: `현재 지시문:\n<<<\n${prompt}\n>>>\n\n채점표:\n${report}`,
    schema: IMPROVE_SCHEMA,
    maxTokens: 8000,
  });
}

const history = [];
let prompt = readFileSync(join(DIR, "prompts/v0.txt"), "utf8");

for (let round = 0; round < ROUNDS; round++) {
  if (round > 0) {
    const prev = history[round - 1];
    const imp = await improve(prompt, prev.train);
    prompt = imp.new_prompt;
    writeFileSync(join(DIR, `prompts/v${round}.txt`), prompt);
    prev.improvement = { diagnosis: imp.diagnosis, changes: imp.changes };
    console.log(`\n[v${round - 1} → v${round}] 진단: ${imp.diagnosis}`);
    imp.changes.forEach((c) => console.log(`  - ${c}`));
  }
  const train = await evaluateAll(prompt, TRAIN);
  const holdout = await evaluateAll(prompt, HOLDOUT);
  const entry = { version: `v${round}`, promptChars: prompt.length, train, holdout, trainAvg: mean(train), holdoutAvg: mean(holdout), spentUsd: spent };
  history.push(entry);
  writeFileSync(join(DIR, `results/v${round}.json`), JSON.stringify(entry, null, 2));
  console.log(`v${round}: 연습용 ${entry.trainAvg.toFixed(2)} · 확인용 ${entry.holdoutAvg.toFixed(2)} · 누적 ${spent.toFixed(3)}달러`);
}

writeFileSync(
  join(DIR, "results/summary.json"),
  JSON.stringify(
    history.map((h) => ({
      version: h.version,
      trainAvg: h.trainAvg,
      holdoutAvg: h.holdoutAvg,
      promptChars: h.promptChars,
      spentUsd: h.spentUsd,
      improvement: h.improvement,
      criteria: Object.fromEntries(
        [...Object.keys(CRITERIA), "owned"].map((k) => [k, [...h.train, ...h.holdout].reduce((a, r) => a + r.scores[k], 0) / (h.train.length + h.holdout.length)]),
      ),
    })),
    null,
    2,
  ),
);
console.log(`\n완료 · 총 ${spent.toFixed(3)}달러`);
