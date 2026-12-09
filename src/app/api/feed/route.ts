import { NextRequest, NextResponse } from "next/server";
import type { FeedItem } from "@/lib/feed";

// 홈 탭 콘텐츠 피드 — 요리 소식·신제품·건강(Google 뉴스 RSS), 유튜브(YouTube Data API).
// 제목·출처·링크만 보여 주고 본문은 원문 사이트로 연결한다(내용 복사 없음).


const NEWS_QUERIES: Record<"recipe" | "news" | "product" | "health", string> = {
  recipe: "레시피 쿠킹 요리법 -게임 -공략",
  news: "셰프 OR 미쉐린 OR 외식 트렌드 -폭행 -숨진 -사망 -게임",
  product: "식품 신제품 출시",
  health: "건강 식단 OR 건강한 음식 OR 식습관",
};

const NEWS_REVALIDATE = 60 * 60; // 1시간
const YOUTUBE_REVALIDATE = 60 * 60 * 6; // 6시간 (검색 1회 = 유튜브 하루 사용량 10,000 중 100)
const MAX_ITEMS = 12;

function decode(s: string) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .trim();
}

function pick(block: string, tag: string) {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`));
  return m ? decode(m[1]) : "";
}

async function fetchNews(category: keyof typeof NEWS_QUERIES): Promise<FeedItem[]> {
  const q = encodeURIComponent(`${NEWS_QUERIES[category]} when:7d`);
  const url = `https://news.google.com/rss/search?q=${q}&hl=ko&gl=KR&ceid=KR:ko`;
  const res = await fetch(url, { next: { revalidate: NEWS_REVALIDATE } });
  if (!res.ok) return [];
  const xml = await res.text();
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  return items.slice(0, MAX_ITEMS).flatMap((block, i) => {
    const link = pick(block, "link");
    if (!/^https:\/\//.test(link)) return [];
    const source = pick(block, "source");
    let title = pick(block, "title");
    // Google 뉴스 제목 끝의 " - 출처" 제거
    if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -(source.length + 3));
    const pub = pick(block, "pubDate");
    return [
      {
        id: `${category}-${i}-${link.slice(-24)}`,
        category,
        title,
        url: link,
        source,
        publishedAt: pub ? new Date(pub).toISOString() : null,
        thumbnail: null,
      },
    ];
  });
}

async function fetchYoutube(): Promise<FeedItem[]> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey || apiKey === "your_youtube_api_key_here") return [];
  const url = new URL("https://www.googleapis.com/youtube/v3/search");
  url.searchParams.set("part", "snippet");
  url.searchParams.set("type", "video");
  url.searchParams.set("q", "집밥 레시피 요리");
  url.searchParams.set("regionCode", "KR");
  url.searchParams.set("relevanceLanguage", "ko");
  url.searchParams.set("order", "viewCount");
  // 최근 2주 안에 올라온 영상 중 조회수 순
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
  since.setUTCHours(0, 0, 0, 0);
  url.searchParams.set("publishedAfter", since.toISOString());
  url.searchParams.set("videoEmbeddable", "true");
  url.searchParams.set("maxResults", String(MAX_ITEMS));
  url.searchParams.set("key", apiKey);
  const res = await fetch(url, { next: { revalidate: YOUTUBE_REVALIDATE } });
  if (!res.ok) return [];
  const data = await res.json();
  type YtItem = {
    id?: { videoId?: string };
    snippet?: {
      title?: string;
      channelTitle?: string;
      publishedAt?: string;
      thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
    };
  };
  return ((data.items ?? []) as YtItem[]).flatMap((it) => {
    const id = it.id?.videoId;
    if (!id || !/^[a-zA-Z0-9_-]{11}$/.test(id)) return [];
    return [
      {
        id: `youtube-${id}`,
        category: "youtube" as const,
        title: decode(it.snippet?.title ?? ""),
        url: `https://www.youtube.com/watch?v=${id}`,
        source: it.snippet?.channelTitle ?? "YouTube",
        publishedAt: it.snippet?.publishedAt ?? null,
        thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      },
    ];
  });
}

const VALID = ["all", "recipe", "news", "product", "health", "youtube", "blog"] as const;
type Requested = (typeof VALID)[number];

export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("category") ?? "all";
  const category: Requested = (VALID as readonly string[]).includes(raw) ? (raw as Requested) : "all";

  let items: FeedItem[] = [];
  let pending = false;

  try {
    if (category === "blog") {
      pending = true; // 블로그 검색은 네이버 검색 API 키 연결 후 제공
    } else if (category === "youtube") {
      items = await fetchYoutube();
    } else if (category === "all") {
      const [yt, recipe, news, product, health] = await Promise.all([
        fetchYoutube(),
        fetchNews("recipe"),
        fetchNews("news"),
        fetchNews("product"),
        fetchNews("health"),
      ]);
      // 영상 4개를 위에 두고, 기사는 분야별로 번갈아 섞는다
      const lists = [recipe, news, product, health];
      const mixed: FeedItem[] = [];
      for (let i = 0; i < MAX_ITEMS && mixed.length < 16; i++) {
        for (const l of lists) if (l[i]) mixed.push(l[i]);
      }
      items = [...yt.slice(0, 4), ...mixed.slice(0, 16)];
    } else {
      items = await fetchNews(category);
    }
  } catch {
    items = [];
  }

  return NextResponse.json(
    { category, items, pending },
    { headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=3600" } },
  );
}
