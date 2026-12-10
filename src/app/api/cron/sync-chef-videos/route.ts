import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { CHEF_CHANNELS, uploadsPlaylistId, type ChefChannel } from "@/lib/chef-channels";

// 하루 한 번 Vercel 예약 작업(vercel.json crons)이 호출한다.
// 방송 셰프 채널별 최신 영상의 제목·주소를 chef_videos 표에 모은다.
// 유튜브 사용량: 영상 50개당 1 (채널 8개 × 최대 20쪽 = 하루 최대 160, 하루 한도 10,000)
export const maxDuration = 120;

const MAX_PAGES = 20; // 채널별 최신 영상 최대 1,000개
const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

type PlaylistItem = {
  snippet?: { title?: string; resourceId?: { videoId?: string } };
  contentDetails?: { videoId?: string; videoPublishedAt?: string };
};

async function fetchChannel(apiKey: string, ch: ChefChannel) {
  const rows: Record<string, string | null>[] = [];
  let pageToken = "";
  for (let page = 0; page < MAX_PAGES; page++) {
    const url = new URL("https://www.googleapis.com/youtube/v3/playlistItems");
    url.searchParams.set("part", "snippet,contentDetails");
    url.searchParams.set("playlistId", uploadsPlaylistId(ch.id));
    url.searchParams.set("maxResults", "50");
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    url.searchParams.set("key", apiKey);
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) break;
    const data = await res.json();
    for (const it of (data.items ?? []) as PlaylistItem[]) {
      const id = it.contentDetails?.videoId ?? it.snippet?.resourceId?.videoId ?? "";
      const title = (it.snippet?.title ?? "").trim();
      // 비공개·삭제된 영상은 제목이 이렇게 온다
      if (!VIDEO_ID_RE.test(id) || !title || title === "Private video" || title === "Deleted video") continue;
      rows.push({
        video_id: id,
        channel_id: ch.id,
        channel: ch.channel,
        program: ch.program,
        cuisine: ch.cuisine,
        title,
        published_at: it.contentDetails?.videoPublishedAt ?? null,
        updated_at: new Date().toISOString(),
      });
    }
    pageToken = data.nextPageToken ?? "";
    if (!pageToken) break;
  }
  return rows;
}

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "no_youtube_key" }, { status: 500 });

  const admin = getSupabaseAdmin();
  const result: Record<string, number> = {};
  await Promise.all(
    CHEF_CHANNELS.map(async (ch) => {
      try {
        const rows = await fetchChannel(apiKey, ch);
        for (let i = 0; i < rows.length; i += 500) {
          const { error } = await admin.from("chef_videos").upsert(rows.slice(i, i + 500));
          if (error) throw new Error(error.message);
        }
        result[ch.program] = rows.length;
      } catch (e) {
        result[ch.program] = -1;
        console.error(JSON.stringify({
          severity: "ERROR",
          event: "chef_sync_error",
          channel: ch.channel,
          error: e instanceof Error ? e.message : String(e),
        }));
      }
    }),
  );

  console.log(JSON.stringify({ event: "chef_sync", result }));
  return NextResponse.json({ result });
}
