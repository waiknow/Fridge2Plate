// 식약처 레시피 사진 오류 관리 (recipe_image_flags)
//
//   npm run images:flag -- <레시피ID> "<이유>" [--steps 3,4] [--keep-main]
//       잘못된 사진을 숨김 목록에 추가 (서비스에는 10분 안에 반영)
//   npm run images:report
//       미신고 항목으로 공공데이터포털 오류 신고 문안 생성 → docs/mfds-reports/YYYY-MM-DD.md
//   npm run images:report -- --mark-reported
//       위 문서에 들어간 항목을 신고 완료로 표시
//   npm run images:report -- --resolved <레시피ID>
//       식약처 원본이 고쳐진 것을 확인한 뒤 해결 처리 (숨김 해제)

import fs from "fs";
import path from "path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const env = Object.fromEntries(
  fs.readFileSync(path.join(root, ".env.local"), "utf8")
    .split("\n")
    .filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]),
);
const URL_BASE = `${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1`;
const KEY = env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_BASE || !KEY) throw new Error(".env.local에 Supabase 주소와 service_role 키가 필요합니다");
const headers = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

async function api(pathAndQuery, init = {}) {
  const res = await fetch(`${URL_BASE}/${pathAndQuery}`, { ...init, headers: { ...headers, ...init.headers } });
  const text = await res.text();
  if (!res.ok) throw new Error(`${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

const args = process.argv.slice(2);
const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
const kst = (iso) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });

// ---- 숨김 목록에 추가
if (args[0] === "flag") {
  const [, id, reason] = args;
  if (!id || !reason) throw new Error('사용법: npm run images:flag -- <레시피ID> "<이유>" [--steps 3,4] [--keep-main]');
  const stepsArg = args.indexOf("--steps");
  const hideSteps = stepsArg > -1 ? args[stepsArg + 1].split(",").map(Number) : [];
  const [recipe] = await api(`recipes?id=eq.${Number(id)}&select=id,name`);
  if (!recipe) throw new Error(`레시피 ${id}를 찾을 수 없습니다`);
  await api("recipe_image_flags?on_conflict=recipe_id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify({ recipe_id: recipe.id, reason, hide_main: !args.includes("--keep-main"), hide_steps: hideSteps }),
  });
  console.log(`숨김 목록에 추가: [${recipe.id}] ${recipe.name} (대표 사진 ${args.includes("--keep-main") ? "유지" : "숨김"}, 숨길 단계: ${hideSteps.join(",") || "없음"})`);
  process.exit(0);
}

// ---- 해결 처리
const resolvedArg = args.indexOf("--resolved");
if (resolvedArg > -1) {
  const id = Number(args[resolvedArg + 1]);
  await api(`recipe_image_flags?recipe_id=eq.${id}`, {
    method: "PATCH",
    body: JSON.stringify({ resolved_at: new Date().toISOString() }),
  });
  console.log(`[${id}] 해결 처리 완료 — 서비스에서 사진이 다시 보입니다 (10분 안에 반영)`);
  process.exit(0);
}

// ---- 신고 문안 생성
const flags = await api(
  "recipe_image_flags?select=recipe_id,hide_main,hide_steps,reason,flagged_at,reported_at,recipes(name,image_large)&resolved_at=is.null&order=flagged_at",
);
const pending = flags.filter((f) => !f.reported_at);
const waiting = flags.filter((f) => f.reported_at);

const stepImages = {};
for (const f of pending) {
  stepImages[f.recipe_id] = await api(
    `recipe_steps?recipe_id=eq.${f.recipe_id}&select=step_order,image&order=step_order`,
  );
}

const lines = [
  `# 식약처 레시피 사진 오류 신고 (${today})`,
  "",
  "## 신고 방법",
  "",
  "1. 공공데이터포털(https://www.data.go.kr)에 로그인",
  "2. **식품의약품안전처_조리식품의 레시피 DB** 데이터 페이지로 이동 (식품안전나라 COOKRCP01)",
  "3. 페이지의 **오류신고**(또는 문의) 메뉴에 아래 \"신고 내용\"을 붙여 넣기",
  "4. 신고를 마치면 터미널에서 `npm run images:report -- --mark-reported` 실행",
  "",
];

if (pending.length === 0) {
  lines.push("## 신고 내용", "", "새로 신고할 항목이 없습니다.", "");
} else {
  lines.push(
    "## 신고 내용",
    "",
    "```",
    "제목: 조리식품의 레시피 DB(COOKRCP01) 사진 오류 신고",
    "",
    "안녕하세요. 조리식품의 레시피 DB를 이용 중인 서비스 운영자입니다.",
    "아래 레시피의 사진이 레시피 내용과 맞지 않아 확인을 요청드립니다.",
    "",
  );
  pending.forEach((f, i) => {
    const steps = stepImages[f.recipe_id] || [];
    const bad = steps.filter((s) => f.hide_steps.includes(s.step_order) && s.image);
    const good = steps.filter((s) => !f.hide_steps.includes(s.step_order) && s.image);
    lines.push(`${i + 1}. 레시피명: ${f.recipes.name}`);
    lines.push(`   - 문제: ${f.reason}`);
    if (f.hide_main && f.recipes.image_large) lines.push(`   - 대표 사진(ATT_FILE_NO_MAIN): ${f.recipes.image_large}`);
    bad.forEach((s) => lines.push(`   - ${s.step_order}단계 사진: ${s.image}`));
    if (good.length) lines.push(`   - 참고(레시피와 일치하는 단계 사진): ${good.map((s) => s.image).join(" , ")}`);
    lines.push("");
  });
  lines.push("확인 후 올바른 사진으로 교체 부탁드립니다. 감사합니다.", "```", "");
}

if (waiting.length) {
  lines.push("## 신고 후 처리 대기 중", "", "| 레시피 | 신고일 | 경과 |", "| --- | --- | --- |");
  for (const f of waiting) {
    const days = Math.floor((Date.now() - new Date(f.reported_at).getTime()) / 86400000);
    lines.push(`| [${f.recipe_id}] ${f.recipes.name} | ${kst(f.reported_at)} | ${days}일 |`);
  }
  lines.push(
    "",
    "원본 사진이 고쳐진 것을 확인하면 `npm run images:report -- --resolved <레시피ID>`로 해결 처리하세요.",
    "",
  );
}

const outDir = path.join(root, "docs", "mfds-reports");
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, `${today}.md`);
fs.writeFileSync(outFile, lines.join("\n"));
console.log(`신고 문서: ${path.relative(root, outFile)} (새 신고 ${pending.length}건, 처리 대기 ${waiting.length}건)`);

if (args.includes("--mark-reported") && pending.length) {
  await api(`recipe_image_flags?recipe_id=in.(${pending.map((f) => f.recipe_id).join(",")})`, {
    method: "PATCH",
    body: JSON.stringify({ reported_at: new Date().toISOString() }),
  });
  console.log(`신고 완료로 표시: ${pending.map((f) => f.recipes.name).join(", ")}`);
}
