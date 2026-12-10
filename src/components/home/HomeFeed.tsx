"use client";

import { useEffect, useState } from "react";
import type { FeedItem } from "@/lib/feed";
import { SEASONAL, currentMonth, pickRandom } from "@/lib/seasonal";

type NewsTab = "recipe" | "news" | "product" | "health";

const NEWS_TABS: { key: NewsTab; label: string }[] = [
  { key: "recipe", label: "레시피" },
  { key: "news", label: "요리계 소식" },
  { key: "product", label: "신제품" },
  { key: "health", label: "건강" },
];

function timeAgo(iso: string | null) {
  if (!iso) return "";
  const diff = Date.now() - new Date(iso).getTime();
  const h = Math.floor(diff / 3_600_000);
  if (h < 1) return "방금";
  if (h < 24) return `${h}시간 전`;
  const d = Math.floor(h / 24);
  return d < 7 ? `${d}일 전` : new Date(iso).toLocaleDateString("ko-KR", { month: "short", day: "numeric" });
}

function useFeed(category: string) {
  const [state, setState] = useState<{ key: string; items: FeedItem[] } | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/feed?category=${category}`)
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) setState({ key: category, items: d.items ?? [] });
      })
      .catch(() => {
        if (!cancelled) setState({ key: category, items: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [category]);
  return state?.key === category ? state.items : null;
}

interface HomeFeedProps {
  onOpenSearch: (prefill?: string[]) => void;
  popularIngs: string[];
}

export default function HomeFeed({ onOpenSearch, popularIngs }: HomeFeedProps) {
  const [newsTab, setNewsTab] = useState<NewsTab>("recipe");
  const month = currentMonth();
  const [seasonal] = useState(() => pickRandom(SEASONAL[month], 2));
  const videos = useFeed("youtube");
  const articles = useFeed(newsTab);

  return (
    <>
      {/* 대표 배너 겸 검색창 — 누르면 재료 검색이 열린다 */}
      <button
        onClick={() => onOpenSearch()}
        className="w-full relative overflow-hidden rounded-[28px] bg-orange text-left active:scale-[0.99] transition"
        aria-label="재료로 레시피 찾기"
      >
        <div className="relative z-10 px-6 pt-6 pb-5">
          <p className="text-[26px] font-bold leading-[1.2] text-foreground tracking-[-0.03em]">오늘 뭐 먹지?</p>
          <p className="mt-2 text-[14px] leading-snug text-foreground/85">냉장고 속 재료로 지금 만들 수 있는 요리를 찾아 드려요</p>
        </div>
        <div className="relative z-10 mx-4 mb-4 h-[50px] flex items-center gap-3 pl-4 pr-1.5 rounded-full bg-white">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-5 h-5 text-orange-ink shrink-0">
            <circle cx="11" cy="11" r="6.5" />
            <path d="M20 20l-4.2-4.2" />
          </svg>
          <span className="flex-1 text-[15px] text-muted-foreground">가진 재료를 넣어 보세요</span>
          <span className="shrink-0 h-[38px] px-4 rounded-full bg-yellow text-[13px] font-semibold text-foreground flex items-center">AI 추천</span>
        </div>
      </button>

      {/* 오늘의 재료 */}
      <section className="mt-8">
        <h2 className="text-[19px] font-bold">오늘의 재료</h2>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <button
            onClick={() => onOpenSearch(seasonal)}
            className="rounded-[20px] border border-border p-4 text-left active:scale-[0.98] transition"
          >
            <span className="inline-block text-[11px] font-semibold bg-yellow px-2 py-0.5 rounded-full">{month}월 제철</span>
            <p className="mt-2.5 text-[17px] font-bold truncate">{seasonal.join(", ")}</p>
            <p className="mt-1 text-[13px] text-purple font-medium">이 재료로 찾기</p>
          </button>
          <button
            onClick={() => onOpenSearch(popularIngs.slice(0, 1))}
            className="rounded-[20px] border border-border p-4 text-left active:scale-[0.98] transition"
          >
            <span className="inline-block text-[11px] font-semibold bg-purple-soft text-purple px-2 py-0.5 rounded-full">많이 찾는 재료</span>
            <p className="mt-2.5 text-[17px] font-bold truncate">{popularIngs[0] ?? "김치"}</p>
            <p className="mt-1 text-[13px] text-muted-foreground truncate">{popularIngs.slice(1, 4).join(", ")}</p>
          </button>
        </div>
      </section>

      {/* 인기 요리 영상 */}
      <section className="mt-10">
        <h2 className="text-[19px] font-bold">요즘 많이 본 요리 영상</h2>
        <div className="mt-3 -mx-5 px-5 flex gap-3 overflow-x-auto no-scrollbar snap-x">
          {videos === null
            ? Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="shrink-0 w-[240px]">
                  <div className="aspect-video rounded-2xl skeleton" />
                  <div className="mt-2 h-4 w-4/5 rounded skeleton" />
                </div>
              ))
            : videos.slice(0, 10).map((v) => (
                <a key={v.id} href={v.url} target="_blank" rel="noopener noreferrer" className="snap-start shrink-0 w-[240px]">
                  <div className="relative aspect-video rounded-2xl overflow-hidden bg-muted">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={v.thumbnail!} alt="" loading="lazy" className="w-full h-full object-cover" />
                  </div>
                  <p className="mt-2 text-[14px] font-medium leading-snug line-clamp-2">{v.title}</p>
                  <p className="mt-1 text-[12px] text-muted-foreground truncate">{v.source}</p>
                </a>
              ))}
        </div>
        {videos?.length === 0 && <p className="text-sm text-muted-foreground">지금은 영상을 불러오지 못했어요.</p>}
      </section>

      {/* 요리 소식 */}
      <section className="mt-10">
        <h2 className="text-[19px] font-bold">요리 소식</h2>
        <div className="mt-3 -mx-5 px-5 flex gap-5 overflow-x-auto no-scrollbar border-b border-border" role="tablist">
          {NEWS_TABS.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={newsTab === t.key}
              onClick={() => setNewsTab(t.key)}
              className={`shrink-0 pb-2.5 text-[15px] border-b-2 -mb-px transition ${
                newsTab === t.key ? "border-orange text-foreground font-semibold" : "border-transparent text-muted-foreground"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {articles === null ? (
          <div className="mt-4 space-y-4" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-12 rounded-xl skeleton" />
            ))}
          </div>
        ) : articles.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-muted p-6 text-center text-sm text-muted-foreground">
            지금은 소식을 불러오지 못했어요. 잠시 후 다시 열어 주세요.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {articles.slice(0, 8).map((a) => (
              <li key={a.id}>
                <a href={a.url} target="_blank" rel="noopener noreferrer" className="block py-4 active:bg-muted/60 transition">
                  <p className="text-[15px] font-medium leading-[1.45] line-clamp-2">{a.title}</p>
                  <p className="mt-1.5 text-[12px] text-muted-foreground">
                    {a.source}
                    <span className="mx-1.5 text-border">|</span>
                    {timeAgo(a.publishedAt)}
                  </p>
                </a>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-[11px] text-muted-foreground">기사와 영상은 원문 사이트에서 열려요. 출처: Google 뉴스, YouTube</p>
      </section>
    </>
  );
}
