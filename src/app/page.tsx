"use client";

import { useState, useEffect, useCallback, useRef } from "react";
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
import {
  GUEST_MAX_SEARCHES,
  store,
  readGuestCount,
  getSessionSafe,
} from "@/lib/guest";

type Phase = "loading" | "video" | "splash" | "auth" | "pending" | "main";
type Approval = "pending" | "rejected";

const FALLBACK_POPULAR = ["김치", "두부", "돼지고기", "계란", "양파"];

export default function Home() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [isGuest, setIsGuest] = useState(false);
  const [guestSearchCount, setGuestSearchCount] = useState(0);
  const [guestLimitReached, setGuestLimitReached] = useState(false);
  // 예전 주소(/?ingredients=…)로 들어온 경우 재료 검색 페이지로 넘긴다
  const pendingSearch = useRef<string | null>(null);
  const [popularIngs, setPopularIngs] = useState<string[]>(FALLBACK_POPULAR);
  const [approval, setApproval] = useState<Approval>("pending");
  const [checkingApproval, setCheckingApproval] = useState(false);
  const router = useRouter();

  // 하단 탭은 메인 화면(로그인 또는 체험판)에서만 보이게
  useEffect(() => {
    setHomeNavVisible(phase === "main");
    if (phase === "main" && pendingSearch.current) {
      const q = pendingSearch.current;
      pendingSearch.current = null;
      router.replace(`/search?ingredients=${encodeURIComponent(q)}`);
    }
  }, [phase, router]);

  function openSearch(prefill?: string[]) {
    router.push(prefill?.length ? `/search?add=${encodeURIComponent(prefill.join(","))}` : "/search");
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
      pendingSearch.current = prefill.join(",");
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

  return (
    <main className="animate-fade-in flex-1 flex flex-col px-5 pt-8 pb-32 max-w-lg mx-auto w-full">
      <header className="flex items-center justify-between h-11 mb-4">
        <h1 className="text-[21px] font-extrabold tracking-[-0.04em] text-orange">냉장고를 털어라</h1>
        {isGuest && (
          <div className="flex items-center gap-2">
            <span className="text-[12px] font-medium text-muted-foreground">체험판 {guestRemaining}회 남음</span>
            <button
              onClick={handleGuestExit}
              className="h-8 px-3.5 rounded-full bg-orange text-foreground text-[12px] font-semibold"
            >
              로그인
            </button>
          </div>
        )}
      </header>

      <HomeFeed onOpenSearch={openSearch} popularIngs={popularIngs} />

    </main>
  );
}
