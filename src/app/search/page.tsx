"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import IngredientInput from "@/components/IngredientInput";
import {
  GUEST_MAX_SEARCHES,
  getSessionSafe,
  isGuestUsed,
  readGuestCount,
  readRecentIngredients,
  saveRecentIngredients,
  store,
} from "@/lib/guest";

const FALLBACK_POPULAR = ["김치", "두부", "돼지고기", "계란", "양파", "감자", "버섯", "닭가슴살"];

type Access = "checking" | "user" | "guest" | "guest-limit";

function parseList(v: string | null) {
  return (v || "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s.length <= 30)
    .slice(0, 20);
}

function SearchPage() {
  const router = useRouter();
  const params = useSearchParams();
  const [access, setAccess] = useState<Access>("checking");
  const [guestCount, setGuestCount] = useState(0);
  const [ingredients, setIngredients] = useState<string[]>(() => {
    const base = parseList(params.get("ingredients"));
    const add = parseList(params.get("add")).filter((i) => !base.includes(i));
    return [...base, ...add];
  });
  const [popular, setPopular] = useState<string[]>(FALLBACK_POPULAR);
  const [recent, setRecent] = useState<string[]>([]);

  // 로그인했거나 체험판을 시작한 사람만 검색할 수 있다 (처음 온 사람은 첫 화면으로)
  useEffect(() => {
    let alive = true;
    getSessionSafe().then((session) => {
      if (!alive) return;
      if (session) return setAccess("user");
      if (!isGuestUsed()) return router.replace("/");
      const n = readGuestCount();
      setGuestCount(n);
      setAccess(n >= GUEST_MAX_SEARCHES ? "guest-limit" : "guest");
    });
    // 기기 저장 공간은 브라우저에서만 읽을 수 있어 화면이 뜬 뒤 불러온다
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRecent(readRecentIngredients());
    fetch("/api/popular-ingredients")
      .then((r) => r.json())
      .then((d) => {
        if (alive && d.ingredients?.length > 0) setPopular(d.ingredients);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [router]);

  function add(item: string) {
    setIngredients((prev) => (prev.includes(item) || prev.length >= 20 ? prev : [...prev, item]));
  }

  function search() {
    if (ingredients.length === 0) return;
    if (access === "guest") {
      const next = guestCount + 1;
      store.set("guestSearchCount", String(next));
      setGuestCount(next);
    }
    saveRecentIngredients(ingredients);
    router.push(`/recipes?ingredients=${encodeURIComponent(ingredients.join(","))}`);
  }

  const recentLeft = recent.filter((i) => !ingredients.includes(i));
  const popularLeft = popular.filter((i) => !ingredients.includes(i));

  return (
    <main className="flex-1 w-full max-w-lg mx-auto px-5 pt-10 pb-44">
      <header className="flex items-end justify-between">
        <div>
          <h1 className="text-[26px] font-bold leading-tight">재료로 찾기</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">냉장고에 있는 재료를 넣으면 만들 수 있는 요리를 찾아요</p>
        </div>
        {access === "guest" && (
          <span className="shrink-0 text-xs font-semibold text-purple bg-purple-soft px-2.5 py-1 rounded-full">
            체험판 {GUEST_MAX_SEARCHES - guestCount}회 남음
          </span>
        )}
      </header>

      <div className="mt-6">
        <IngredientInput
          ingredients={ingredients}
          onAdd={add}
          onRemove={(item) => setIngredients((prev) => prev.filter((i) => i !== item))}
        />
      </div>

      {recentLeft.length > 0 && (
        <section className="mt-8">
          <h2 className="text-[15px] font-semibold">최근에 넣은 재료</h2>
          <ChipRow items={recentLeft} onPick={add} />
        </section>
      )}

      <section className="mt-8">
        <h2 className="text-[15px] font-semibold">요즘 많이 찾는 재료</h2>
        <ChipRow items={popularLeft} onPick={add} />
      </section>

      {/* 하단 메뉴 위에 떠 있는 찾기 버튼 */}
      <div className="fixed inset-x-0 bottom-[96px] z-30 px-5 pointer-events-none">
        <div className="max-w-lg mx-auto pointer-events-auto">
          {access === "guest-limit" ? (
            <div className="rounded-2xl bg-orange-soft p-4 text-sm">
              <p className="font-semibold text-purple">오늘 체험판 검색 {GUEST_MAX_SEARCHES}회를 모두 썼어요</p>
              <p className="mt-1 text-foreground/70">로그인하면 계속 찾을 수 있어요.</p>
              <Link href="/?login=1" className="mt-3 inline-block font-semibold text-purple underline underline-offset-4">
                로그인하기
              </Link>
            </div>
          ) : (
            <button
              onClick={search}
              disabled={ingredients.length === 0 || access === "checking"}
              className="w-full h-14 rounded-full bg-orange text-foreground text-[16px] font-semibold shadow-[0_8px_24px_rgba(255,85,40,0.3)] disabled:bg-[#c9c6bc] disabled:shadow-none transition active:scale-[0.99]"
            >
              {ingredients.length > 0 ? `재료 ${ingredients.length}개로 레시피 찾기` : "재료를 하나 이상 넣어 주세요"}
            </button>
          )}
        </div>
      </div>
    </main>
  );
}

function ChipRow({ items, onPick }: { items: string[]; onPick: (i: string) => void }) {
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {items.map((item) => (
        <button
          key={item}
          onClick={() => onPick(item)}
          className="h-9 px-3.5 rounded-full bg-muted text-[14px] text-foreground border border-transparent hover:border-orange/20 active:scale-95 transition"
        >
          <span className="text-purple mr-1" aria-hidden>
            +
          </span>
          {item}
        </button>
      ))}
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <SearchPage />
    </Suspense>
  );
}
