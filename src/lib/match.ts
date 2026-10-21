import { Ingredient, MatchedRecipe, RecipeSummary } from "./types";

// 원본 데이터에 섞인 소제목("●양념장 :", "●멸치육수 : 국물용 멸치") 정리
// 소제목만 있으면 제외하고, 뒤에 재료가 붙어 있으면 재료 부분만 남김
export function cleanIngredients(ingredients: Ingredient[]): Ingredient[] {
  return ingredients.flatMap((i) => {
    if (!i.name.startsWith("●")) return [i];
    const rest = i.name.includes(":")
      ? i.name.slice(i.name.indexOf(":") + 1).trim()
      : "";
    return rest ? [{ ...i, name: rest }] : [];
  });
}

export function isOwned(name: string, userIngredients: string[]) {
  return userIngredients.some((u) => name.includes(u) || u.includes(name));
}

// 메인 재료 70% + 양념 30% 가중치로 일치율 계산
export function matchRecipes(
  recipes: RecipeSummary[],
  userIngredients: string[],
): MatchedRecipe[] {
  const normalized = userIngredients.map((i) => i.trim().toLowerCase());

  return recipes
    .map(({ ingredients, ...recipe }) => {
      const main = ingredients.filter((i) => i.type === "main");
      const sauce = ingredients.filter((i) => i.type === "sauce");
      const owned = (i: Ingredient) => isOwned(i.name, normalized);

      const matchedMain = main.filter(owned);
      const matchedSauce = sauce.filter(owned);

      const mainRate = main.length > 0 ? matchedMain.length / main.length : 1;
      const sauceRate =
        sauce.length > 0 ? matchedSauce.length / sauce.length : 1;

      return {
        ...recipe,
        match_rate: Math.round((mainRate * 0.7 + sauceRate * 0.3) * 100),
        matched_ingredients: [...matchedMain, ...matchedSauce].map(
          (i) => i.name,
        ),
        missing_main: main.filter((i) => !owned(i)).map((i) => i.name),
        missing_sauce: sauce.filter((i) => !owned(i)).map((i) => i.name),
      };
    })
    // 가진 재료가 하나도 안 들어간 레시피는 제외 (양념 없는 레시피가 30%로 잡히던 문제)
    .filter((r) => r.matched_ingredients.length > 0)
    .sort((a, b) => b.match_rate - a.match_rate);
}
