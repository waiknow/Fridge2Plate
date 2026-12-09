import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
);

const CACHE_TTL_MS = 30 * 60 * 1000;
let cache: { items: string[]; at: number } | null = null;

export async function GET() {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) {
    return NextResponse.json({ ingredients: cache.items });
  }

  try {
    const { data, error } = await supabaseAdmin
      .from("recipe_history")
      .select("ingredients")
      .order("viewed_at", { ascending: false })
      .limit(500);

    if (error) throw error;

    const freq = new Map<string, number>();
    for (const row of data || []) {
      for (const ing of row.ingredients || []) {
        freq.set(ing, (freq.get(ing) || 0) + 1);
      }
    }

    const sorted = [...freq.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name)
      .slice(0, 5);

    cache = { items: sorted, at: Date.now() };
    return NextResponse.json({ ingredients: sorted });
  } catch {
    return NextResponse.json({ ingredients: [] });
  }
}
