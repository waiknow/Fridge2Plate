import { supabase } from "@/lib/supabase";
import { AIRecipe } from "@/lib/types";

// 로그인 사용자의 레시피 조회 기록 (RLS로 본인 기록만 접근, 체험판 사용자는 기록하지 않음)

export type HistorySource = "mfds" | "ai";

export interface HistoryItem {
  id: number;
  source: HistorySource;
  recipe_key: string;
  name: string;
  snapshot: {
    image?: string;
    category?: string;
    cooking_method?: string;
    recipe?: AIRecipe;
  };
  ingredients: string[];
  viewed_at: string;
}

export async function recordView(entry: {
  source: HistorySource;
  recipeKey: string;
  name: string;
  snapshot: HistoryItem["snapshot"];
  ingredients: string[];
}) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return;

  const { error } = await supabase.from("recipe_history").upsert(
    {
      user_id: session.user.id,
      source: entry.source,
      recipe_key: entry.recipeKey,
      name: entry.name.slice(0, 200),
      snapshot: entry.snapshot,
      ingredients: entry.ingredients.slice(0, 20),
      viewed_at: new Date().toISOString(),
    },
    { onConflict: "user_id,source,recipe_key" },
  );
  if (error) {
    console.error("recipe_history upsert failed:", error.message);
  }
}

export async function fetchHistory(limit = 50) {
  const { data, error } = await supabase
    .from("recipe_history")
    .select("id, source, recipe_key, name, snapshot, ingredients, viewed_at")
    .order("viewed_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data || []) as HistoryItem[];
}

export async function deleteHistory(id: number) {
  const { error } = await supabase.from("recipe_history").delete().eq("id", id);
  if (error) throw error;
}

export async function clearHistory() {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return;
  const { error } = await supabase
    .from("recipe_history")
    .delete()
    .eq("user_id", session.user.id);
  if (error) throw error;
}
