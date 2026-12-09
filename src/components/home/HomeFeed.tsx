"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import type { FeedItem } from "@/lib/feed";

type Tab = "all" | "recipe" | "news" | "product" | "health" | "youtube" | "blog";

const TABS: { key: Tab; label: string }[] = [
  { key: "all", label: "전체" },
  { key: "youtube", label: "유튜브" },
  { key: "recipe", label: "레시피" },
  { key: "news", label: "요리계 소식" },
  { key: "product", label: "신제품" },
  { key: "health", label: "건강" },
  { key: "blog", label: "블로그" },
];

const CATEGORY_LABEL: Record<string, string> = {
  recipe: "레시피",
  news: "요리계",
  product: "신제품",
  health: "건강",
  youtube: "유튜브",
  blog: "블로그",
};

const CATEGORY_COLOR: Record<string, string> = {
  recipe: "bg-tag-bg text-tag-text",
  news: "bg-sky-50 text-sky-700",
  product: "bg-amber-50 text-amber-700",
  health: "bg-emerald-50 text-emerald-700",
  blog: "bg-violet-50 text-violet-700",
};

// 월별 제철 식재료 (해양수산부·농촌진흥청 제철 정보 기준으로 대표 품목만)
const SEASONAL: Record<number, string[]> = {
  1: ["굴", "대구", "시금치", "귤"],
  2: ["꼬막", "달래", "냉이", "딸기"],
  3: ["주꾸미", "냉이", "쑥", "딸기"],
  4: ["바지락", "두릅", "취나물", "참나물"],
  5: ["멍게", "마늘종", "완두콩", "참외"],
  6: ["매실", "감자", "애호박", "오이"],
  7: ["전복", "옥수수", "가지", "수박"],
  8: ["장어", "복숭아", "고추", "토마토"],
  9: ["전어", "대하", "버섯", "포도"],
  10: ["꽃게", "고구마", "배", "사과"],
  11: ["굴", "무", "배추", "유자"],
  12: ["굴", "꼬막", "무", "귤"],
};

function timeAgo(iso: string | null) {
  if (!iso) return "";
  const diff = Date.now() - new Date(iso).getTime();
  const h = Math.floor(diff / 3_600_000);
  if (h < 1) return "방금";
  if (h < 24) return `${h}시간 전`;
  const d = Math.floor(h / 24);
  return d < 7 ? `${d}일 전` : new Date(iso).toLocaleDateString("ko-KR", { month: "short", day: "numeric" });
}

interface HomeFeedProps {
  onOpenSearch: (prefill?: string[]) => void;
  popularIngs: string[];
}

export default function HomeFeed({ onOpenSearch, popularIngs }: HomeFeedProps) {
  const [tab, setTab] = useState<Tab>("all");
  const [feed, setFeed] = useState<{ tab: Tab; items: FeedItem[]; pending: boolean } | null>(null);
  const month = new Date().getMonth() + 1;
  const seasonal = SEASONAL[month];

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/feed?category=${tab}`)
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) setFeed({ tab, items: d.items ?? [], pending: !!d.pending });
      })
      .catch(() => {
        if (!cancelled) setFeed({ tab, items: [], pending: false });
      });
    return () => {
      cancelled = true;
    };
  }, [tab]);

  const loading = feed?.tab !== tab;
  const items = loading ? [] : feed!.items;
  const videos = items.filter((i) => i.thumbnail);
  const articles = items.filter((i) => !i.thumbnail);

  return (
    <>
      {/* 검색창 — 누르면 전체 화면 재료 검색 */}
      <button
        onClick={() => onOpenSearch()}
        className="w-full flex items-center gap-3 pl-5 pr-2 py-2 rounded-full bg-white shadow-[0_4px_20px_rgba(0,0,0,0.08)] border border-border text-left active:scale-[0.99] transition"
        aria-label="재료로 레시피 검색 열기"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="w-5 h-5 text-primary shrink-0">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
        <span className="flex-1 text-sm text-muted-foreground py-2">{"냉장고 재료로 레시피 찾기"}</span>
        <span className="shrink-0 text-xs font-bold text-primary bg-accent px-3.5 py-2 rounded-full">{"AI 추천"}</span>
      </button>

      {/* 대표 배너 */}
      <button
        onClick={() => onOpenSearch()}
        className="mt-5 w-full relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#fbeee8] to-[#f6dcd0] h-40 text-left active:scale-[0.99] transition"
      >
        <div className="absolute left-5 top-1/2 -translate-y-1/2 z-10 max-w-[60%]">
          <p className="text-[11px] font-bold text-primary tracking-wide">{"TODAY"}</p>
          <p className="text-lg font-black leading-snug mt-1">
            {"오늘 냉장고에"}
            <br />
            {"뭐가 남았나요?"}
          </p>
          <p className="text-xs text-foreground/60 mt-2">{"재료만 넣으면 레시피를 찾아드려요 ›"}</p>
        </div>
        <Image
          src="/fridge_crop.png"
          alt=""
          width={283}
          height={581}
          className="absolute -right-2 -bottom-16 w-28 h-auto rotate-[8deg] drop-shadow-xl"
        />
      </button>

      {/* 정보 카드 (가로 스크롤) */}
      <div className="mt-4 -mx-5 px-5 flex gap-3 overflow-x-auto no-scrollbar snap-x">
        <button
          onClick={() => onOpenSearch(seasonal.slice(0, 2))}
          className="snap-start shrink-0 w-44 rounded-2xl bg-white border border-border p-4 text-left active:scale-[0.98] transition"
        >
          <p className="text-[11px] text-muted-foreground">{`${month}월 제철 재료`}</p>
          <p className="text-base font-bold mt-1 truncate">{seasonal.join(" · ")}</p>
          <p className="text-[11px] text-primary font-semibold mt-2">{"이 재료로 찾기 ›"}</p>
        </button>
        <button
          onClick={() => onOpenSearch(popularIngs.slice(0, 1))}
          className="snap-start shrink-0 w-44 rounded-2xl bg-white border border-border p-4 text-left active:scale-[0.98] transition"
        >
          <p className="text-[11px] text-muted-foreground">{"요즘 많이 찾는 재료"}</p>
          <p className="text-base font-bold mt-1 truncate">
            <span className="text-primary">{"1위 "}</span>
            {popularIngs[0] ?? "김치"}
          </p>
          <p className="text-[11px] text-muted-foreground mt-2 truncate">{popularIngs.slice(1, 4).join(" · ")}</p>
        </button>
        <button
          onClick={() => setTab("youtube")}
          className="snap-start shrink-0 w-44 rounded-2xl bg-white border border-border p-4 text-left active:scale-[0.98] transition"
        >
          <p className="text-[11px] text-muted-foreground">{"이번 주 인기 요리 영상"}</p>
          <p className="text-base font-bold mt-1">{"유튜브 모아보기"}</p>
          <p className="text-[11px] text-primary font-semibold mt-2">{"보러 가기 ›"}</p>
        </button>
      </div>

      {/* 콘텐츠 분류 탭 */}
      <div className="mt-6 -mx-5 px-5 flex gap-2 overflow-x-auto no-scrollbar sticky top-0 z-10 bg-background py-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`shrink-0 text-sm px-4 py-2 rounded-full border transition ${
              tab === t.key
                ? "bg-foreground text-background border-foreground font-bold"
                : "bg-white text-foreground border-border"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 콘텐츠 */}
      <section className="mt-3">
        {loading ? (
          <div className="grid grid-cols-2 gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="aspect-[4/5] rounded-2xl bg-muted animate-pulse" />
            ))}
          </div>
        ) : feed!.pending ? (
          <div className="rounded-2xl bg-muted p-6 text-center text-sm text-muted-foreground">
            {"요리 블로그 모아보기는 준비 중이에요."}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl bg-muted p-6 text-center text-sm text-muted-foreground">
            {"지금은 소식을 불러오지 못했어요. 잠시 후 다시 시도해 주세요."}
          </div>
        ) : (
          <>
            {videos.length > 0 && (
              <div className="grid grid-cols-2 gap-3">
                {videos.map((v) => (
                  <a key={v.id} href={v.url} target="_blank" rel="noopener noreferrer" className="group block">
                    <div className="relative aspect-[4/5] rounded-2xl overflow-hidden bg-muted">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={v.thumbnail!} alt="" loading="lazy" className="w-full h-full object-cover scale-[1.35] group-active:scale-[1.3] transition" />
                      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 to-transparent" />
                      <span className="absolute left-3 bottom-3 right-3 text-white text-xs font-semibold truncate">{v.source}</span>
                      <span className="absolute right-2.5 top-2.5 w-7 h-7 rounded-full bg-black/40 flex items-center justify-center">
                        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-white"><path d="M8 5v14l11-7z" /></svg>
                      </span>
                    </div>
                    <p className="mt-2 text-sm font-medium leading-snug line-clamp-2">{v.title}</p>
                  </a>
                ))}
              </div>
            )}

            {articles.length > 0 && (
              <ul className={`divide-y divide-border ${videos.length > 0 ? "mt-6" : ""}`}>
                {articles.map((a) => (
                  <li key={a.id}>
                    <a href={a.url} target="_blank" rel="noopener noreferrer" className="block py-4 active:bg-muted/60 transition">
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className={`px-2 py-0.5 rounded-full font-semibold ${CATEGORY_COLOR[a.category] ?? "bg-muted"}`}>
                          {CATEGORY_LABEL[a.category]}
                        </span>
                        <span className="text-muted-foreground truncate">{a.source}</span>
                        <span className="text-muted-foreground shrink-0">{timeAgo(a.publishedAt)}</span>
                      </div>
                      <p className="mt-1.5 text-[15px] font-medium leading-snug line-clamp-2">{a.title}</p>
                    </a>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 text-[11px] text-muted-foreground text-center">
              {"기사·영상은 원문 사이트에서 열려요 · 출처: Google 뉴스, YouTube"}
            </p>
          </>
        )}
      </section>
    </>
  );
}
