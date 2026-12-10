"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { isSafeImageUrl } from "@/lib/safe-image";
import {
  HistoryItem,
  clearHistory,
  deleteHistory,
  fetchHistory,
} from "@/lib/history";

function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const diff = Math.round(
    (new Date(today.toDateString()).getTime() - new Date(d.toDateString()).getTime()) /
      86400000,
  );
  if (diff === 0) return "오늘";
  if (diff === 1) return "어제";
  return d.toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday: "short" });
}

function timeLabel(iso: string) {
  return new Date(iso).toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" });
}

type Filter = "all" | "ai" | "mfds";

export default function RecipeBookPage() {
  const router = useRouter();
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [status, setStatus] = useState<"loading" | "guest" | "ready" | "error">("loading");
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) {
        setStatus("guest");
        return;
      }
      try {
        setItems(await fetchHistory());
        setStatus("ready");
      } catch {
        setStatus("error");
      }
    });
  }, []);

  function open(item: HistoryItem) {
    if (item.source === "ai") {
      // AI 레시피는 저장해 둔 내용으로 상세 화면을 다시 엶
      try {
        sessionStorage.setItem(`recipe-${item.recipe_key}`, JSON.stringify(item.snapshot.recipe));
      } catch {}
      router.push(`/recipes/${item.recipe_key}`);
    } else {
      router.push(
        `/recipes/${item.recipe_key}?ingredients=${encodeURIComponent(item.ingredients.join(","))}`,
      );
    }
  }

  async function remove(id: number) {
    const prev = items;
    setItems((list) => list.filter((i) => i.id !== id));
    try {
      await deleteHistory(id);
    } catch {
      setItems(prev);
    }
  }

  async function removeAll() {
    if (!confirm("레시피 기록을 모두 지울까요?")) return;
    const prev = items;
    setItems([]);
    try {
      await clearHistory();
    } catch {
      setItems(prev);
    }
  }

  const groups: [string, HistoryItem[]][] = [];
  const shown = filter === "all" ? items : items.filter((i) => i.source === filter);
  for (const item of shown) {
    const label = dayLabel(item.viewed_at);
    const last = groups.at(-1);
    if (last && last[0] === label) last[1].push(item);
    else groups.push([label, [item]]);
  }

  return (
    <main className="flex-1 max-w-lg mx-auto w-full px-5 pt-10 pb-32">
      <header className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold leading-tight">레시피북</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">열어 본 레시피와 AI 추천 레시피가 여기에 모여요</p>
        </div>
        {status === "ready" && items.length > 0 && (
          <button
            onClick={removeAll}
            className="shrink-0 text-xs text-muted-foreground hover:text-orange-ink transition"
          >
            전체 삭제
          </button>
        )}
      </header>

      {status === "ready" && items.length > 0 && (
        <div className="mt-6 flex gap-2" role="tablist" aria-label="레시피 종류">
          {(
            [
              ["all", "전체"],
              ["ai", "AI 추천"],
              ["mfds", "식약처 레시피"],
            ] as [Filter, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              role="tab"
              aria-selected={filter === key}
              onClick={() => setFilter(key)}
              className={`h-9 px-4 rounded-full text-[14px] transition ${
                filter === key ? "bg-orange text-foreground font-semibold" : "bg-muted text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <div className="mt-4" />
      {status === "loading" && (
        <div className="space-y-3" aria-hidden>
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 rounded-2xl skeleton" />
          ))}
        </div>
      )}

      {status === "guest" && (
        <div className="text-center py-16 px-4 bg-muted rounded-2xl">
                    <p className="font-medium">로그인하면 본 레시피가 레시피북에 모여요</p>
          <p className="text-sm text-muted-foreground mt-1">체험판에서는 기록이 저장되지 않아요</p>
          <Link
            href="/?login=1"
            className="inline-block mt-5 px-5 py-2.5 bg-primary text-primary-foreground rounded-full text-sm font-semibold hover:bg-primary/90 transition"
          >
            로그인하기
          </Link>
        </div>
      )}

      {status === "error" && (
        <div className="text-center py-16 px-4 bg-muted rounded-2xl">
          <p className="text-3xl mb-2">⚠️</p>
          <p className="font-medium">기록을 불러오지 못했어요</p>
          <p className="text-sm text-muted-foreground mt-1">잠시 후 다시 시도해주세요</p>
        </div>
      )}

      {status === "ready" && items.length === 0 && (
        <div className="text-center py-16 px-4 bg-muted rounded-2xl">
          <p className="text-3xl mb-2">📭</p>
          <p className="font-medium">아직 본 레시피가 없어요</p>
          <p className="text-sm text-muted-foreground mt-1">레시피를 열어 보면 여기에 쌓여요</p>
          <Link
            href="/"
            className="inline-block mt-5 px-5 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-medium hover:bg-primary/90 transition"
          >
            레시피 찾으러 가기
          </Link>
        </div>
      )}

      {status === "ready" &&
        groups.map(([label, list]) => (
          <section key={label} className="mb-6">
            <h2 className="section-header">{label}</h2>
            <ul className="space-y-2">
              {list.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center gap-3 bg-card border border-border rounded-2xl p-3 card-glow transition"
                >
                  <button
                    onClick={() => open(item)}
                    className="flex flex-1 items-center gap-3 min-w-0 text-left"
                  >
                    <div className="w-14 h-14 flex-shrink-0 rounded-xl bg-muted overflow-hidden flex items-center justify-center">
                      {item.source === "mfds" && isSafeImageUrl(item.snapshot.image) ? (
                        <img src={item.snapshot.image} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-xl">{item.source === "ai" ? "✨" : "📖"}</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-tag-bg text-tag-text font-medium flex-shrink-0">
                          {item.source === "ai" ? "AI 추천" : "식약처"}
                        </span>
                        <span className="font-bold truncate">{item.name}</span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1 truncate">
                        {timeLabel(item.viewed_at)}
                        {item.ingredients.length > 0 && ` · ${item.ingredients.join(", ")}`}
                      </p>
                    </div>
                  </button>
                  <button
                    onClick={() => remove(item.id)}
                    className="p-2 text-muted-foreground hover:text-match-low transition"
                    aria-label={`${item.name} 기록 삭제`}
                  >
                    &times;
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
    </main>
  );
}
