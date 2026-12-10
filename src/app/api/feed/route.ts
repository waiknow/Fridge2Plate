import { NextRequest, NextResponse } from "next/server";
import type { FeedItem } from "@/lib/feed";

// 홈 탭 콘텐츠 피드 — 레시피·요리 소식·신제품·건강(Google 뉴스 RSS), 유튜브(YouTube Data API).
// 제목·출처·링크만 보여 주고 본문은 원문 사이트로 연결한다(내용 복사 없음).


type NewsCategory = "recipe" | "news" | "product" | "health";

// 대상: 식사를 준비하려는 사람 — "오늘 뭐 먹지?"를 고민하거나, 냉장고 속 재료를 처리해야 하는 사람.
// 음식 종류: 한식·중식·일식·양식 등 가리지 않는다.
// 분야마다 검색어 여러 개로 Google 뉴스를 찾아 합친다 (출처를 넓히기 위해).
const NEWS_SOURCES: Record<NewsCategory, { days: number; queries: string[] }> = {
  recipe: {
    days: 30,
    queries: [
      "요리 레시피 -게임 -공략 -배터리",
      "요리법 OR 만드는 법 음식",
      "집밥 OR 반찬 OR 간단 요리",
      "파스타 OR 카레 OR 덮밥 OR 샐러드 레시피",
      "중식 OR 일식 OR 양식 요리 레시피",
      "남은 재료 활용 요리 OR 냉장고 파먹기",
      "제철 음식 OR 제철 식재료",
    ],
  },
  news: {
    days: 7,
    queries: [
      "셰프 OR 미쉐린 OR 요리 경연 -폭행 -숨진 -사망 -게임",
      "음식 트렌드 OR 푸드 트렌드 OR 외식 트렌드",
      "식재료 가격 OR 장바구니 물가 OR 채소 가격",
      "세계 음식 OR 디저트 트렌드 OR 맛집 트렌드",
    ],
  },
  product: {
    days: 14,
    queries: [
      "식품 신제품 출시",
      "밀키트 출시",
      "소스 신제품 OR 양념 신제품",
      "간편식 신제품 OR 냉동식품 신제품",
      "라면 신제품 OR 과자 신제품 OR 음료 신제품",
    ],
  },
  health: {
    days: 14,
    queries: [
      "건강 식단 OR 건강한 음식 OR 식습관",
      "영양소 음식 OR 영양 균형 식사",
      "식중독 예방 OR 식품 회수",
      "다이어트 식단 OR 저당 음식 OR 단백질 식단",
    ],
  },
};

const NEWS_REVALIDATE = 60 * 60; // 1시간
const YOUTUBE_REVALIDATE = 60 * 60 * 6; // 6시간
const MAX_ITEMS = 15;
const PER_QUERY = 10; // 검색어 하나에서 가져올 기사 수

// 보여 주지 않을 출처(해외 정부 매체 등)와 제목(주식·투자 기사)
const BLOCKED_SOURCES = ["인민넷", "인민망", "신화망", "중국망", "CRI", "toss.im"];

// 신제품 분야는 "출시" 기사가 식품과 무관한 것(보안 서비스·카드 등)도 섞여 오므로 음식 낱말이 있는 제목만 남긴다
const FOOD_WORDS =
  /식품|음식|먹거리|입맛|맛집|간편식|밀키트|도시락|라면|비빔면|냉면|국수|우동|짜장|짬뽕|과자|스낵|음료|커피|말차|녹차|밀크티|우유|두유|빵|디저트|케이크|아이스크림|초콜릿|소스|양념|김치|만두|냉동|피자|치킨|버거|고기|막창|국밥|반찬|메뉴|요리|레시피|식당|외식|편의점|간식|주류|맥주|와인|막걸리|콤부차|발효/;
const BLOCKED_TITLE =
  /주가|증시|특징주|종목|코인|목표가|상한가|하한가|시총|보안|솔루션|반도체|뷰티|블프|화장품/;

// 같은 사건을 여러 언론사가 쓴 기사는 하나만 남긴다 (제목 낱말이 많이 겹치면 같은 기사로 봄)
function words(title: string) {
  return new Set(
    title
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 2),
  );
}
function isSimilar(a: Set<string>, b: Set<string>) {
  let same = 0;
  for (const w of a) if (b.has(w)) same++;
  return same / Math.min(a.size, b.size || 1) >= 0.5 && same >= 3;
}

function decode(s: string) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim();
}

function pick(block: string, tag: string) {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`));
  return m ? decode(m[1]) : "";
}

// 출처 이름이 주소(https://...)로 오는 경우 도메인만 보여 준다
function cleanSource(source: string) {
  if (!/^https?:\/\//.test(source)) return source;
  try {
    return new URL(source).hostname.replace(/^www\./, "");
  } catch {
    return source;
  }
}

async function fetchNewsQuery(category: NewsCategory, query: string, days: number): Promise<FeedItem[]> {
  const q = encodeURIComponent(`${query} when:${days}d`);
  const url = `https://news.google.com/rss/search?q=${q}&hl=ko&gl=KR&ceid=KR:ko`;
  const res = await fetch(url, { next: { revalidate: NEWS_REVALIDATE } });
  if (!res.ok) return [];
  const xml = await res.text();
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  return items.slice(0, PER_QUERY).flatMap((block) => {
    const link = pick(block, "link");
    if (!/^https:\/\//.test(link)) return [];
    const rawSource = pick(block, "source");
    let title = pick(block, "title");
    // Google 뉴스 제목 끝의 " - 출처" 제거
    if (rawSource && title.endsWith(` - ${rawSource}`)) title = title.slice(0, -(rawSource.length + 3));
    const source = cleanSource(rawSource);
    if (BLOCKED_SOURCES.includes(source) || BLOCKED_TITLE.test(title)) return [];
    if (category === "product" && !FOOD_WORDS.test(title)) return [];
    const pub = pick(block, "pubDate");
    return [
      {
        id: `${category}-${link.slice(-32)}`,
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

// 검색어별 결과를 번갈아 섞어 한 출처·한 주제에 몰리지 않게 하고, 같은 기사는 하나만 남긴다
async function fetchNews(category: NewsCategory): Promise<FeedItem[]> {
  const { days, queries } = NEWS_SOURCES[category];
  const lists = await Promise.all(
    queries.map((q) => fetchNewsQuery(category, q, days).catch(() => [] as FeedItem[])),
  );
  const seenLinks = new Set<string>();
  const seenTitles: Set<string>[] = [];
  const sourceCount = new Map<string, number>();
  const out: FeedItem[] = [];
  const longest = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < longest && out.length < MAX_ITEMS; i++) {
    for (const l of lists) {
      const it = l[i];
      if (!it || out.length >= MAX_ITEMS) continue;
      const titleWords = words(it.title);
      if (seenLinks.has(it.url) || seenTitles.some((t) => isSimilar(t, titleWords))) continue;
      // 한 출처가 목록을 차지하지 않도록 출처당 최대 2개
      const n = sourceCount.get(it.source) ?? 0;
      if (n >= 2) continue;
      seenLinks.add(it.url);
      seenTitles.push(titleWords);
      sourceCount.set(it.source, n + 1);
      out.push(it);
    }
  }
  return out;
}

async function fetchYoutubeQuery(query: string): Promise<FeedItem[]> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey || apiKey === "your_youtube_api_key_here") return [];
  const url = new URL("https://www.googleapis.com/youtube/v3/search");
  url.searchParams.set("part", "snippet");
  url.searchParams.set("type", "video");
  url.searchParams.set("q", query);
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
        source: decode(it.snippet?.channelTitle ?? "") || "YouTube",
        publishedAt: it.snippet?.publishedAt ?? null,
        thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      },
    ];
  });
}

// 유튜브 검색어 (검색 1회 = 하루 사용량 10,000 중 100, 6시간마다 → 하루 약 1,200)
const YOUTUBE_QUERIES = [
  "집밥 레시피 요리",
  "간단 요리 레시피|자취 요리|냉장고 파먹기",
  "파스타 만들기|중식 요리|일식 요리|양식 요리",
];

async function fetchYoutube(): Promise<FeedItem[]> {
  const lists = await Promise.all(
    YOUTUBE_QUERIES.map((q) => fetchYoutubeQuery(q).catch(() => [] as FeedItem[])),
  );
  const seen = new Set<string>();
  const out: FeedItem[] = [];
  const longest = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < longest && out.length < MAX_ITEMS; i++) {
    for (const l of lists) {
      const it = l[i];
      if (!it || seen.has(it.id) || out.length >= MAX_ITEMS) continue;
      seen.add(it.id);
      out.push(it);
    }
  }
  return out;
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
