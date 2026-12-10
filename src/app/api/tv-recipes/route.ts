import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { consumeApiQuota } from "@/lib/ai-quota";
import type { TvVideo } from "@/lib/types";
import type { SupabaseClient } from "@supabase/supabase-js";

// 방송 셰프 레시피 영상 (영상은 YouTube 임베드로만 재생 — 내용 복사 없음)
// 1) 요리 방송(냉장고를 부탁해·흑백요리사) 공식 채널: 유튜브 검색
// 2) 방송 셰프 공식 채널(한식·중식·일식·양식, src/lib/chef-channels.ts): 하루 한 번 모아 둔 영상 목록(chef_videos)에서 제목으로 찾음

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
const CACHE_VERSION = "v2"; // 찾는 범위가 바뀌면 올려서 예전 결과를 다시 쓰지 않게 함
const MAX_VIDEOS = 8;
const MAX_PER_PROGRAM = 2; // 한 채널·프로그램이 목록을 차지하지 않게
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

// 재료 이름을 검색 조건에 넣기 전에 특수 문자를 뺀다
function safeKeyword(k: string) {
  return k.replace(/[,()%*_\\"'.:]/g, "").trim();
}

async function searchChefCatalog(admin: SupabaseClient, keywords: string[]): Promise<TvVideo[]> {
  const ks = [...new Set(keywords.map(safeKeyword).filter(Boolean))];
  if (ks.length === 0) return [];
  const { data, error } = await admin
    .from("chef_videos")
    .select("video_id, title, channel, program")
    .or(ks.map((k) => `title.ilike.*${k}*`).join(","))
    .order("published_at", { ascending: false })
    .limit(200);
  if (error || !data) return [];
  return data.map((r) => ({
    videoId: r.video_id,
    title: r.title,
    channel: r.channel,
    program: r.program,
    views: 0,
  }));
}

// 제목에 들어간 입력 재료 수 (재료 여러 개를 함께 쓰는 영상을 앞에)
function matchCount(title: string, ingredients: string[]) {
  return ingredients.filter((i) => [i, ...(SYNONYMS[i] || [])].some((k) => title.includes(k))).length;
}

export async function GET(request: NextRequest) {
  const ingredients = (request.nextUrl.searchParams.get("ingredients") || "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s.length <= 20)
    .slice(0, 3);

  if (ingredients.length === 0) {
    return NextResponse.json({ videos: [] });
  }

  const queryKey = `${CACHE_VERSION}:${[...ingredients].sort().join(",")}`;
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

  const keywords = ingredients.flatMap((i) => [i, ...(SYNONYMS[i] || [])]);

  // 셰프 채널 목록은 우리 표에서 찾으므로 유튜브 검색 사용량이 들지 않는다
  const chefFound = await searchChefCatalog(admin, keywords).catch(() => [] as TvVideo[]);

  // 요리 방송 검색은 사용량이 커서 한도 안에서만
  let programFound: TvVideo[] = [];
  if (await consumeApiQuota(request, "tv", SEARCH_IP_DAILY_LIMIT, SEARCH_GLOBAL_DAILY_LIMIT)) {
    try {
      programFound = (
        await Promise.all(PROGRAMS.map((p) => searchProgram(apiKey, ingredients, p)))
      ).flat();
    } catch {
      programFound = [];
    }
  }

  // 재료를 많이 담은 영상 우선, 최대 50개만 조회수 확인 (조회수 확인은 50개당 사용량 1)
  const unique = [...new Map([...programFound, ...chefFound].map((v) => [v.videoId, v])).values()]
    .map((v) => ({ v, m: matchCount(v.title, ingredients) }))
    .sort((a, b) => b.m - a.m)
    .slice(0, 50)
    .map(({ v }) => v);

  if (unique.length === 0) {
    return NextResponse.json({ videos: cached?.videos ?? [] });
  }

  const statsUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
  statsUrl.searchParams.set("part", "statistics,status");
  statsUrl.searchParams.set("id", unique.map((v) => v.videoId).join(","));
  statsUrl.searchParams.set("key", apiKey);
  const stats = await fetch(statsUrl.toString())
    .then((r) => (r.ok ? r.json() : { items: [] }))
    .catch(() => ({ items: [] }));
  type StatItem = { id: string; statistics?: { viewCount?: string }; status?: { embeddable?: boolean } };
  const statMap = new Map<string, StatItem>(
    ((stats.items || []) as StatItem[]).map((i) => [i.id, i]),
  );
  const playable = unique.filter((v) => {
    const st = statMap.get(v.videoId);
    // 조회 결과에 없으면(삭제·비공개) 빼고, 다른 사이트에서 재생이 막힌 영상도 뺀다
    return st && st.status?.embeddable !== false;
  });
  playable.forEach((v) => (v.views = Number(statMap.get(v.videoId)?.statistics?.viewCount || 0)));

  // 재료 일치 수 → 조회수 순, 한 채널·프로그램당 최대 2개
  const sorted = playable.sort(
    (a, b) => matchCount(b.title, ingredients) - matchCount(a.title, ingredients) || b.views - a.views,
  );
  const perProgram = new Map<string, number>();
  const videos: TvVideo[] = [];
  for (const v of sorted) {
    const n = perProgram.get(v.program) ?? 0;
    if (n >= MAX_PER_PROGRAM) continue;
    perProgram.set(v.program, n + 1);
    videos.push(v);
    if (videos.length >= MAX_VIDEOS) break;
  }

  if (videos.length === 0) {
    return NextResponse.json({ videos: cached?.videos ?? [] });
  }

  await admin
    .from("tv_video_cache")
    .upsert({ query_key: queryKey, videos, created_at: new Date().toISOString() });

  return NextResponse.json({ videos });
}
