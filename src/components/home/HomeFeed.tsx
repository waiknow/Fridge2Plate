"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import type { FeedItem } from "@/lib/feed";
import { SEASONAL, currentMonth, pickRandom } from "@/lib/seasonal";

type NewsTab = "recipe" | "news" | "product" | "health";

const NEWS_TABS: { key: NewsTab; label: string }[] = [
  { key: "recipe", label: "레시피" },
  { key: "news", label: "요리계 소식" },
  { key: "product", label: "신제품" },
  { key: "health", label: "건강" },
];

// 자주 쓰는 재료 바로가기 — 누르면 그 재료가 담긴 채로 재료 검색이 열린다
const SHORTCUTS: { name: string; emoji: string }[] = [
  { name: "계란", emoji: "🥚" },
  { name: "양파", emoji: "🧅" },
  { name: "감자", emoji: "🥔" },
  { name: "돼지고기", emoji: "🥩" },
  { name: "닭고기", emoji: "🍗" },
  { name: "버섯", emoji: "🍄" },
  { name: "토마토", emoji: "🍅" },
  { name: "새우", emoji: "🦐" },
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
      {/* 검색창 */}
      <button
        onClick={() => onOpenSearch()}
        className="w-full h-[52px] flex items-center gap-3 pl-5 pr-1.5 rounded-full bg-muted text-left active:scale-[0.99] transition"
        aria-label="재료로 레시피 찾기"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-5 h-5 text-forest shrink-0">
          <circle cx="11" cy="11" r="6.5" />
          <path d="M20 20l-4.2-4.2" />
        </svg>
        <span className="flex-1 text-[15px] text-muted-foreground">가진 재료를 넣어 보세요</span>
        <span className="shrink-0 h-10 px-4 rounded-full bg-white text-[13px] font-semibold text-carrot flex items-center">AI 추천</span>
      </button>

      {/* 재료 바로가기 */}
      <section className="mt-7" aria-label="재료 바로가기">
        <ul className="grid grid-cols-4 gap-y-5">
          {SHORTCUTS.map((s) => (
            <li key={s.name}>
              <button onClick={() => onOpenSearch([s.name])} className="w-full flex flex-col items-center gap-2 active:scale-95 transition">
                <span className="w-14 h-14 rounded-full bg-cream flex items-center justify-center text-[26px]" aria-hidden>
                  {s.emoji}
                </span>
                <span className="text-[13px] font-medium text-foreground/85">{s.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {/* 대표 배너 */}
      <button
        onClick={() => onOpenSearch()}
        className="mt-8 w-full relative overflow-hidden rounded-[28px] bg-forest h-[168px] text-left active:scale-[0.99] transition"
      >
        <div className="absolute left-6 top-6 z-10 max-w-[62%]">
          <p className="text-[26px] font-bold leading-[1.2] text-cream tracking-[-0.03em]">오늘 뭐 먹지?</p>
          <p className="mt-2 text-[14px] leading-snug text-cream/75">냉장고 속 재료로 지금 만들 수 있는 요리를 찾아 드려요</p>
          <span className="mt-4 inline-flex h-9 px-4 items-center rounded-full bg-sunshine text-[13px] font-semibold text-foreground">
            재료 넣고 찾기
          </span>
        </div>
        <Image
          src="/fridge_crop.png"
          alt=""
          width={283}
          height={581}
          className="absolute -right-1 -bottom-20 w-[120px] h-auto rotate-[8deg]"
        />
      </button>

      {/* 오늘의 재료 */}
      <section className="mt-9">
        <h2 className="text-[19px] font-bold">오늘의 재료</h2>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <button
            onClick={() => onOpenSearch(seasonal)}
            className="rounded-[20px] border border-border p-4 text-left active:scale-[0.98] transition"
          >
            <span className="inline-block text-[11px] font-semibold bg-sunshine px-2 py-0.5 rounded-full">{month}월 제철</span>
            <p className="mt-2.5 text-[17px] font-bold truncate">{seasonal.join(", ")}</p>
            <p className="mt-1 text-[13px] text-forest font-medium">이 재료로 찾기</p>
          </button>
          <button
            onClick={() => onOpenSearch(popularIngs.slice(0, 1))}
            className="rounded-[20px] border border-border p-4 text-left active:scale-[0.98] transition"
          >
            <span className="inline-block text-[11px] font-semibold bg-cream text-forest px-2 py-0.5 rounded-full">많이 찾는 재료</span>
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
                newsTab === t.key ? "border-forest text-forest font-semibold" : "border-transparent text-muted-foreground"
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
