import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { RecipeSummary } from "@/lib/types";
import { cleanIngredients, matchRecipes } from "@/lib/match";
import { getImageFlags } from "@/lib/image-flags";

const PAGE_SIZE = 500;
const CACHE_TTL_MS = 60 * 60 * 1000;
const MAX_RESULTS = 30;
const MIN_MATCH_RATE = 75;

// 식약처 레시피(약 1,200개)는 거의 바뀌지 않으므로 서버 메모리에 1시간 보관
let cache: { recipes: RecipeSummary[]; loadedAt: number } | null = null;
let pending: Promise<RecipeSummary[]> | null = null;

async function loadRecipes(): Promise<RecipeSummary[]> {
  if (cache && Date.now() - cache.loadedAt < CACHE_TTL_MS) {
    return cache.recipes;
  }

  if (pending) return pending;

  pending = (async () => {
    const recipes: RecipeSummary[] = [];
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await supabase
        .from("recipes")
        .select(
          "id, name, cooking_method, category, calories, image_large, ingredients (name, amount, type)",
        )
        .order("id")
        .range(from, from + PAGE_SIZE - 1);

      if (error) throw error;
      recipes.push(
        ...((data || []) as RecipeSummary[]).map((r) => ({
          ...r,
          ingredients: cleanIngredients(r.ingredients || [], r.name),
        })),
      );
      if (!data || data.length < PAGE_SIZE) break;
    }

    cache = { recipes, loadedAt: Date.now() };
    return recipes;
  })().finally(() => { pending = null; });

  return pending;
}

export async function GET(request: NextRequest) {
  const userIngredients = (request.nextUrl.searchParams.get("ingredients") || "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s.length <= 30)
    .slice(0, 20);

  if (userIngredients.length === 0) {
    return NextResponse.json({ recipes: [], total: 0 });
  }

  let recipes: RecipeSummary[];
  try {
    recipes = await loadRecipes();
  } catch {
    return NextResponse.json(
      { error: "레시피 검색 중 오류가 발생했습니다." },
      { status: 500 },
    );
  }

  const flags = await getImageFlags();
  const matched = matchRecipes(recipes, userIngredients)
    .filter((r) => r.match_rate >= MIN_MATCH_RATE)
    .map((r) => (flags.get(r.id)?.hideMain ? { ...r, image_large: "" } : r));
  return NextResponse.json({
    recipes: matched.slice(0, MAX_RESULTS),
    total: matched.length,
  });
}
