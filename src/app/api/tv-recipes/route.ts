import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { consumeApiQuota } from "@/lib/ai-quota";
import { hasValidInviteSession } from "@/lib/invite-session";
import type { TvVideo } from "@/lib/types";

// 흑백요리사·냉장고를 부탁해 공식 유튜브 채널의 레시피 영상 (영상은 YouTube 임베드로만 재생 — 내용 복사 없음)

const PROGRAMS = [
  {
    name: "냉장고를 부탁해",
    channels: {
      UCFL1sCAksD6_7JIZwwHcwjQ: "JTBC Entertainment",
      UCF3UEVPt5zZTlBVJwDG317g: "JTBC Voyage",
    },
  },
  {
    name: "흑백요리사",
    channels: {
      UCiEEF51uRAeZeCo8CJFhGWw: "Netflix Korea",
      UCpiCK8c6PBktcxq7Az_t4RQ: "Netflix K-Content",
    },
  },
] as const;

const SYNONYMS: Record<string, string[]> = {
  계란: ["달걀"],
  달걀: ["계란"],
  소고기: ["쇠고기", "한우"],
  돼지고기: ["삼겹살", "목살", "돼지"],
  닭고기: ["닭"],
};

const CACHE_DAYS = 7;
const MAX_VIDEOS = 4;
const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

// 캐시에 없어 새로 검색하는 횟수 (1회 = 프로그램별 검색 2번 + 조회수 1번 ≈ 유튜브 하루 사용량 10,000 중 201)
const SEARCH_IP_DAILY_LIMIT = 8;
const SEARCH_GLOBAL_DAILY_LIMIT = 25;

export type { TvVideo } from "@/lib/types";

function decodeEntities(s: string) {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

async function searchProgram(
  apiKey: string,
  ingredients: string[],
  program: (typeof PROGRAMS)[number],
) {
  const url = new URL("https://www.googleapis.com/youtube/v3/search");
  url.searchParams.set("part", "snippet");
  url.searchParams.set("type", "video");
  url.searchParams.set("maxResults", "50");
  url.searchParams.set("q", `${ingredients.join(" ")} ${program.name}`);
  url.searchParams.set("videoEmbeddable", "true");
  url.searchParams.set("regionCode", "KR");
  url.searchParams.set("relevanceLanguage", "ko");
  url.searchParams.set("key", apiKey);

  const res = await fetch(url.toString());
  if (!res.ok) return [];
  const data = await res.json();

  const channels: Record<string, string> = program.channels;
  const keywords = ingredients.flatMap((i) => [i, ...(SYNONYMS[i] || [])]);

  return (data.items || [])
    .filter(
      (item: { id?: { videoId?: string }; snippet: { channelId: string; title: string } }) =>
        channels[item.snippet.channelId] &&
        VIDEO_ID_RE.test(item.id?.videoId || "") &&
        // 제목에 입력한 재료가 들어간 영상만 (인기순만으로는 재료와 무관한 영상이 올라옴)
        keywords.some((k) => decodeEntities(item.snippet.title).includes(k)),
    )
    .map((item: { id: { videoId: string }; snippet: { channelId: string; title: string } }) => ({
      videoId: item.id.videoId,
      title: decodeEntities(item.snippet.title),
      channel: channels[item.snippet.channelId],
      program: program.name,
      views: 0,
    })) as TvVideo[];
}

export async function GET(request: NextRequest) {
  if (!hasValidInviteSession(request)) {
    return NextResponse.json({ videos: [] });
  }

  const ingredients = (request.nextUrl.searchParams.get("ingredients") || "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s.length <= 20)
    .slice(0, 3);

  if (ingredients.length === 0) {
    return NextResponse.json({ videos: [] });
  }

  const queryKey = [...ingredients].sort().join(",");
  const admin = getSupabaseAdmin();

  const { data: cached } = await admin
    .from("tv_video_cache")
    .select("videos, created_at")
    .eq("query_key", queryKey)
    .maybeSingle();

  if (
    cached &&
    Date.now() - new Date(cached.created_at).getTime() < CACHE_DAYS * 86400000
  ) {
    return NextResponse.json({ videos: cached.videos });
  }

  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ videos: [] });
  }

  if (
    !(await consumeApiQuota(request, "tv", SEARCH_IP_DAILY_LIMIT, SEARCH_GLOBAL_DAILY_LIMIT))
  ) {
    // 한도를 넘었으면 지난 캐시라도 보여줌
    return NextResponse.json({ videos: cached?.videos ?? [] });
  }

  let found: TvVideo[];
  try {
    found = (
      await Promise.all(PROGRAMS.map((p) => searchProgram(apiKey, ingredients, p)))
    ).flat();
  } catch {
    return NextResponse.json({ videos: cached?.videos ?? [] });
  }
  const unique = [...new Map(found.map((v) => [v.videoId, v])).values()];

  if (unique.length === 0) {
    return NextResponse.json({ videos: cached?.videos ?? [] });
  }

  const statsUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
  statsUrl.searchParams.set("part", "statistics");
  statsUrl.searchParams.set("id", unique.map((v) => v.videoId).join(","));
  statsUrl.searchParams.set("key", apiKey);
  const stats = await fetch(statsUrl.toString()).then((r) => (r.ok ? r.json() : { items: [] }));
  const views = Object.fromEntries(
    (stats.items || []).map((i: { id: string; statistics: { viewCount?: string } }) => [
      i.id,
      Number(i.statistics.viewCount || 0),
    ]),
  );
  unique.forEach((v) => (v.views = views[v.videoId] || 0));

  const videos = unique.sort((a, b) => b.views - a.views).slice(0, MAX_VIDEOS);

  await admin
    .from("tv_video_cache")
    .upsert({ query_key: queryKey, videos, created_at: new Date().toISOString() });

  return NextResponse.json({ videos });
}
