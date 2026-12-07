import type { Ingredient, MatchedRecipe, RecipeSummary } from "./types";

// 집에 늘 있다고 보는 기본 양념 — 일치율 계산에서 제외 (AI 레시피 생성과 같은 가정)
const BASIC_SEASONING_SET = new Set([
  "소금", "설탕", "물", "간장", "진간장", "국간장",
  "식용유", "올리브유", "참기름", "들기름",
  "후춧가루", "후추", "깨", "참깨", "통깨",
  "다진마늘", "다진 마늘", "마늘", "대파", "파", "쪽파",
  "고춧가루", "고추장", "된장", "식초", "맛술", "청주",
  "물엿", "올리고당", "꿀", "버터", "전분", "녹말가루", "밀가루",
]);

function isBasicSeasoning(name: string): boolean {
  return BASIC_SEASONING_SET.has(name.trim());
}

// 같은 재료의 다른 이름 (식약처 데이터는 "달걀", 사용자는 "계란"으로 입력하는 경우 등)
const SYNONYMS: string[][] = [
  ["계란", "달걀"],
  ["소고기", "쇠고기"],
  ["돼지고기", "돈육"],
  ["닭고기", "닭"],
];

function expand(ingredient: string) {
  const group = SYNONYMS.find((g) => g.some((n) => ingredient.includes(n)));
  return group ? [ingredient, ...group] : [ingredient];
}

// 원본 데이터에 섞인 소제목·기호 정리 (DB 원본은 그대로 두고 화면에 보낼 때만 정리)
// 예: "●양념장 :" → 제외, "- 주재료 : 돼지고기 목심" → "돼지고기 목심",
//     "• [추가 재료] 감자(" → "감자", "소스 : 마요네즈" → "마요네즈"
export function cleanIngredientName(raw: string): string {
  let name = raw.replace(/^[\s●•\-·*▶◎○■□※]+/, "");
  name = name.replace(/^(\[[^\]]*\]\s*)+/, "");
  if (name.includes(":")) name = name.slice(name.indexOf(":") + 1);
  // 닫히지 않은 괄호 "고등어(" → "고등어"
  const open = name.lastIndexOf("(");
  if (open !== -1 && name.indexOf(")", open) === -1) name = name.slice(0, open);
  return name.trim();
}

// recipeName을 주면 원본에서 첫 줄로 섞여 들어온 요리 이름("된장국" 레시피의 재료 "된장국")도 제외
export function cleanIngredients(ingredients: Ingredient[], recipeName?: string): Ingredient[] {
  return ingredients.flatMap((i) => {
    const name = cleanIngredientName(i.name);
    return name && name !== recipeName ? [{ ...i, name }] : [];
  });
}

export function isOwned(name: string, userIngredients: string[]) {
  return userIngredients
    .flatMap(expand)
    .some((u) => name.includes(u) || u.includes(name));
}

// 일치율 = 기본 양념을 뺀 "장 봐야 하는 재료" 중 가진 재료의 비율
export function matchRecipes(
  recipes: RecipeSummary[],
  userIngredients: string[],
): MatchedRecipe[] {
  const normalized = userIngredients.map((i) => i.trim().toLowerCase());

  return recipes
    .flatMap(({ ingredients, ...recipe }) => {
      const owned = (i: Ingredient) => isOwned(i.name, normalized);
      const needed = ingredients.filter((i) => !isBasicSeasoning(i.name));
      const ownedNeeded = needed.filter(owned);

      // 가진 재료가 하나도 안 들어간 레시피는 제외
      if (ownedNeeded.length === 0) return [];

      const missing = (type: Ingredient["type"]) =>
        ingredients.filter((i) => i.type === type && !owned(i)).map((i) => i.name);

      return [
        {
          ...recipe,
          match_rate: Math.round((ownedNeeded.length / needed.length) * 100),
          matched_ingredients: ingredients.filter(owned).map((i) => i.name),
          missing_main: missing("main"),
          missing_sauce: missing("sauce"),
        },
      ];
    })
    .sort((a, b) => b.match_rate - a.match_rate);
}
