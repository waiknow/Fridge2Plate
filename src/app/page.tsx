"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { Session } from "@supabase/supabase-js";
import Image from "next/image";
import { supabase } from "@/lib/supabase";
import { setHomeNavVisible } from "@/lib/nav-visibility";
import IntroSplash from "@/components/IntroSplash";
import IntroVideo from "@/components/IntroVideo";
import AuthForm from "@/components/AuthForm";
import HomeFeed from "@/components/home/HomeFeed";
import IngredientSearchPanel from "@/components/home/IngredientSearchPanel";

type Phase = "loading" | "video" | "splash" | "auth" | "pending" | "main";
type Approval = "pending" | "rejected";

const GUEST_MAX_SEARCHES = 2;

function todayKey() {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
}

// 사파리 사생활 보호 모드·일부 앱 내장 브라우저는 기기 저장 공간 접근을 막아 오류를 낸다.
// 그래도 화면이 멈추지 않도록 오류를 삼킨다.
const store = {
  get(key: string): string | null {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string) {
    try {
      window.localStorage.setItem(key, value);
    } catch {}
  },
};

function readGuestCount() {
  if (store.get("guestSearchDate") !== todayKey()) {
    store.set("guestSearchDate", todayKey());
    store.set("guestSearchCount", "0");
  }
  return parseInt(store.get("guestSearchCount") || "0", 10) || 0;
}

// 로그인 확인이 오래 걸리거나 실패하면 "로그인 안 됨"으로 보고 진행 (빈 화면 방지)
async function getSessionSafe(): Promise<Session | null> {
  try {
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000));
    const check = supabase.auth.getSession().then(({ data }) => data.session);
    return await Promise.race([check, timeout]);
  } catch {
    return null;
  }
}

const RECOMMENDED_INGREDIENTS = ["감자", "시금치", "고구마", "버섯", "닭가슴살"];
const FALLBACK_POPULAR = ["김치", "두부", "돼지고기", "계란", "양파"];

export default function Home() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [isGuest, setIsGuest] = useState(false);
  const [guestSearchCount, setGuestSearchCount] = useState(0);
  const [guestLimitReached, setGuestLimitReached] = useState(false);
  const [ingredients, setIngredients] = useState<string[]>([]);
  const [returning, setReturning] = useState(false);
  const [popularIngs, setPopularIngs] = useState<string[]>(FALLBACK_POPULAR);
  const [approval, setApproval] = useState<Approval>("pending");
  const [checkingApproval, setCheckingApproval] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const router = useRouter();

  // 하단 탭은 메인 화면(로그인 또는 체험판)에서만 보이게. 전체 화면 재료 검색이 열려 있으면 숨김
  useEffect(() => {
    setHomeNavVisible(phase === "main" && !searchOpen);
  }, [phase, searchOpen]);

  // 휴대폰 뒤로 가기로 재료 검색 화면을 닫을 수 있게 방문 기록에 한 칸 넣어 둔다
  useEffect(() => {
    const onPop = () => setSearchOpen(window.history.state?.panel === "search");
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  function openSearch(prefill?: string[]) {
    if (prefill?.length) {
      setIngredients((prev) => [...prev, ...prefill.filter((p) => !prev.includes(p))]);
    }
    if (!searchOpen) {
      window.history.pushState({ ...window.history.state, panel: "search" }, "");
      setSearchOpen(true);
    }
  }

  function closeSearch() {
    if (window.history.state?.panel === "search") window.history.back();
    else setSearchOpen(false);
  }
  useEffect(() => () => setHomeNavVisible(false), []);

  // 로그인한 사용자는 관리자 승인 상태를 확인한 뒤 메인 또는 승인 대기 화면으로
  async function enterWithSession(session: Session) {
    setIsGuest(false);
    setCheckingApproval(true);
    try {
      const res = await fetch("/api/approval", {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.status === "approved") {
        setPhase("main");
      } else {
        setApproval(data.status === "rejected" ? "rejected" : "pending");
        setPhase("pending");
      }
    } catch {
      setApproval("pending");
      setPhase("pending");
    } finally {
      setCheckingApproval(false);
    }
  }

  async function recheckApproval() {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session) await enterWithSession(session);
    else setPhase("auth");
  }

  function start() {
    // 마이 화면의 "로그인하기"에서 온 경우 (/?login=1): 체험판 중이어도 로그인 화면으로
    const wantsLogin = new URLSearchParams(window.location.search).get("login") === "1";
    if (wantsLogin) window.history.replaceState(null, "", "/");

    const prefill = (new URLSearchParams(window.location.search).get("ingredients") || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (prefill.length > 0) {
      setIngredients(prefill);
      setReturning(true);
      setSearchOpen(true);
      window.history.replaceState(null, "", "/");
    }

    getSessionSafe().then((session) => {
      if (session) {
        enterWithSession(session);
      } else if (wantsLogin) {
        setPhase("auth");
      } else {
        const guestUsed = store.get("guestUsed") === "true";
        const count = readGuestCount();

        if (guestUsed && count < GUEST_MAX_SEARCHES) {
          setIsGuest(true);
          setGuestSearchCount(count);
          setPhase("main");
        } else if (guestUsed && prefill.length > 0) {
          setGuestLimitReached(true);
          setPhase("auth");
        } else {
          setPhase("video");
        }
      }
    });
  }

  useEffect(() => {
    start();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (session && event === "SIGNED_IN") {
        enterWithSession(session);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    fetch("/api/popular-ingredients")
      .then((r) => r.json())
      .then((d) => {
        if (d.ingredients?.length > 0) setPopularIngs(d.ingredients);
      })
      .catch(() => {});
  }, []);

  const handleVideoComplete = useCallback(() => {
    setPhase("splash");
  }, []);

  const handleSplashComplete = useCallback(() => {
    setPhase("auth");
  }, []);

  function handleGuestMode() {
    store.set("guestUsed", "true");
    setIsGuest(true);
    setGuestSearchCount(readGuestCount());
    setGuestLimitReached(false);
    setPhase("main");
  }

  function handleSearch() {
    if (ingredients.length === 0) return;

    if (isGuest) {
      if (guestSearchCount >= GUEST_MAX_SEARCHES) {
        setGuestLimitReached(true);
        setIsGuest(false);
        setPhase("auth");
        return;
      }
      const newCount = guestSearchCount + 1;
      setGuestSearchCount(newCount);
      store.set("guestSearchCount", String(newCount));
    }

    const query = encodeURIComponent(ingredients.join(","));
    router.push(`/recipes?ingredients=${query}`);
  }

  function handleGuestExit() {
    setIsGuest(false);
    setPhase("video");
  }

  // 로그인 확인 중: 빈 화면 대신 앱 이름을 보여 준다
  if (phase === "loading") {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-background">
        <p className="text-lg font-bold text-foreground/70 animate-pulse">냉장고를 털어라</p>
      </div>
    );
  }


  if (phase === "video") {
    return <IntroVideo onComplete={handleVideoComplete} />;
  }

  if (phase === "splash" || phase === "auth" || phase === "pending") {
    return (
      <>
        <div className="fixed inset-0 z-0">
          <Image
            src="/intro-bg.jpg"
            alt="세련된 주방"
            fill
            sizes="100vw"
            className="object-cover"
            priority
          />
          <div className="absolute inset-0 bg-black/40" />
        </div>
        {phase === "splash" ? (
          <IntroSplash onComplete={handleSplashComplete} />
        ) : phase === "pending" ? (
          <div className="animate-fade-in fixed inset-0 z-10 flex flex-col items-center justify-center px-6">
            <div className="w-full max-w-sm text-center text-white space-y-6">
              <div>
                <h1 className="text-2xl md:text-3xl font-bold drop-shadow-lg">
                  {approval === "rejected" ? "가입이 승인되지 않았어요" : "가입 승인을 기다리고 있어요"}
                </h1>
                <p className="text-white/80 text-sm mt-3 leading-relaxed drop-shadow-sm">
                  {approval === "rejected"
                    ? "자세한 내용은 hello@waiknow.com으로 문의해 주세요."
                    : "관리자가 승인하면 바로 이용할 수 있어요. 승인 후 아래 버튼을 눌러 주세요."}
                </p>
              </div>
              {approval === "pending" && (
                <button
                  onClick={recheckApproval}
                  disabled={checkingApproval}
                  className="w-full py-3.5 bg-white text-foreground rounded-full text-sm font-bold disabled:opacity-60 transition active:scale-[0.98]"
                >
                  {checkingApproval ? "확인 중..." : "승인 여부 다시 확인"}
                </button>
              )}
              <Link
                href="/my"
                className="inline-block text-xs text-white/70 hover:text-white underline underline-offset-4 transition"
              >
                {"마이 (로그아웃·회원 탈퇴)"}
              </Link>
            </div>
          </div>
        ) : (
          <AuthForm
            onGuestMode={handleGuestMode}
            guestLimitReached={guestLimitReached}
          />
        )}
      </>
    );
  }

  const guestRemaining = GUEST_MAX_SEARCHES - guestSearchCount;

  const searchChips = [
    ...popularIngs,
    ...RECOMMENDED_INGREDIENTS.filter((item) => !popularIngs.includes(item)),
  ];

  return (
    <main className="animate-fade-in flex-1 flex flex-col px-5 pt-12 pb-32 max-w-lg mx-auto w-full">
      {/* 헤더 */}
      <header className="flex items-center justify-between mb-5">
        <h1 className="text-xl font-black tracking-tight">
          {"냉장고를 털어라"}
        </h1>
        <div className="flex items-center gap-2">
          {isGuest && (
            <>
              <span className="text-[10px] text-muted-foreground bg-muted px-2 py-1 rounded-full">
                {"체험판"} {guestRemaining}{"회"}
              </span>
              <button
                onClick={handleGuestExit}
                className="text-xs text-primary font-semibold"
              >
                {"로그인"}
              </button>
            </>
          )}
        </div>
      </header>

      <HomeFeed onOpenSearch={openSearch} popularIngs={popularIngs} />

      {searchOpen && (
        <IngredientSearchPanel
          ingredients={ingredients}
          setIngredients={setIngredients}
          chips={searchChips}
          onSearch={handleSearch}
          onClose={closeSearch}
          hint={returning && ingredients.length > 0 ? "재료를 추가하거나 \xd7로 빼 보세요" : null}
        />
      )}
    </main>
  );
}
