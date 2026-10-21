import { getSupabaseAdmin } from "@/lib/supabase-admin";

// 식약처 원본의 잘못된 사진 숨김 목록 (recipe_image_flags). DB에 추가하면 배포 없이 10분 안에 반영
const TTL_MS = 10 * 60 * 1000;

export type ImageFlag = { hideMain: boolean; hideSteps: number[] };

let cache: { flags: Map<number, ImageFlag>; loadedAt: number } | null = null;

export async function getImageFlags(): Promise<Map<number, ImageFlag>> {
  if (cache && Date.now() - cache.loadedAt < TTL_MS) return cache.flags;
  try {
    const { data, error } = await getSupabaseAdmin()
      .from("recipe_image_flags")
      .select("recipe_id, hide_main, hide_steps")
      .is("resolved_at", null);
    if (error) throw error;
    const flags = new Map<number, ImageFlag>(
      (data || []).map((f) => [
        Number(f.recipe_id),
        { hideMain: f.hide_main, hideSteps: f.hide_steps || [] },
      ]),
    );
    cache = { flags, loadedAt: Date.now() };
    return flags;
  } catch {
    // 목록을 못 읽어도 검색은 계속 동작해야 하므로 이전 목록(없으면 빈 목록) 사용
    return cache?.flags ?? new Map();
  }
}
