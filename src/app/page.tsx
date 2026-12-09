"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { Session } from "@supabase/supabase-js";
import Image from "next/image";
import { supabase } from "@/lib/supabase";
import { setHomeNavVisible } from "@/lib/nav-visibility";
import IntroSplash from "@/components/IntroSplash";
import AuthForm from "@/components/AuthForm";
import IngredientInput from "@/components/IngredientInput";

type Phase = "loading" | "video" | "splash" | "auth" | "pending" | "main";
type Approval = "pending" | "rejected";

const GUEST_MAX_SEARCHES = 2;

function todayKey() {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
}

function readGuestCount() {
  if (localStorage.getItem("guestSearchDate") !== todayKey()) {
    localStorage.setItem("guestSearchDate", todayKey());
    localStorage.setItem("guestSearchCount", "0");
  }
  return parseInt(localStorage.getItem("guestSearchCount") || "0", 10);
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
  const router = useRouter();

  // 하단 탭은 메인 화면(로그인 또는 체험판)에서만 보이게
  useEffect(() => {
    setHomeNavVisible(phase === "main");
  }, [phase]);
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
      window.history.replaceState(null, "", "/");
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        enterWithSession(session);
      } else if (wantsLogin) {
        setPhase("auth");
      } else {
        const guestUsed = localStorage.getItem("guestUsed") === "true";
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
    localStorage.setItem("guestUsed", "true");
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
      localStorage.setItem("guestSearchCount", String(newCount));
    }

    const query = encodeURIComponent(ingredients.join(","));
    router.push(`/recipes?ingredients=${query}`);
  }

  function handleGuestExit() {
    setIsGuest(false);
    setPhase("video");
  }

  if (phase === "loading") return null;


  if (phase === "video") {
    return (
      <div className="fixed inset-0 z-30 bg-black flex items-center justify-center">
        <video
          src="/open.mp4"
          playsInline
          onEnded={handleVideoComplete}
          ref={(el) => {
            if (!el) return;
            el.playbackRate = 1.4;
            el.muted = false;
            el.play().catch(() => {
              el.muted = true;
              el.play();
            });
          }}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  if (phase === "splash" || phase === "auth" || phase === "pending") {
    return (
      <>
        <div className="fixed inset-0 z-0">
          <Image
            src="/intro-bg.jpg"
            alt="세련된 주방"
            fill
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
    <main className="animate-fade-in flex-1 flex flex-col px-5 pt-14 pb-28 max-w-lg mx-auto w-full">
      {/* 헤더 */}
      <header className="flex items-center justify-between mb-6">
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

      {/* 검색 영역 */}
      <section className="mb-4">
        <IngredientInput
          ingredients={ingredients}
          onAdd={(item) => setIngredients((prev) => [...prev, item])}
          onRemove={(item) =>
            setIngredients((prev) => prev.filter((i) => i !== item))
          }
        />
      </section>

      {/* POPULAR INGREDIENTS — 인기 5개 + 추천 5개 합산 */}
      <section className="mb-6">
        <p className="section-header">
          {"POPULAR INGREDIENTS"}
        </p>
        <div className="flex flex-wrap gap-2">
          {[...popularIngs, ...RECOMMENDED_INGREDIENTS.filter((item) => !popularIngs.includes(item))].map((item) => {
            const selected = ingredients.includes(item);
            return (
              <button
                key={item}
                onClick={() => {
                  if (!selected) {
                    setIngredients((prev) => [...prev, item]);
                  }
                }}
                className={`text-sm px-4 py-2.5 rounded-full border-[1.5px] transition-all duration-200 active:scale-95 ${
                  selected
                    ? "bg-accent text-primary border-primary"
                    : "bg-muted text-foreground border-transparent hover:border-primary/20"
                }`}
              >
                {item}
              </button>
            );
          })}
        </div>
      </section>

      {/* 검색 버튼 */}
      <button
        onClick={handleSearch}
        disabled={ingredients.length === 0}
        className="w-full py-4 bg-primary text-primary-foreground rounded-full text-base font-bold hover:bg-primary/90 disabled:opacity-30 disabled:cursor-not-allowed transition-all shadow-lg shadow-primary/15 active:scale-[0.98]"
      >
        {ingredients.length > 0
          ? `${ingredients.length}개 재료로 레시피 찾기`
          : "재료를 입력해주세요"}
      </button>

      {returning && ingredients.length > 0 && (
        <p className="text-center text-xs text-muted-foreground mt-3">
          {"재료를 추가하거나 \xd7로 빼 보세요"}
        </p>
      )}
    </main>
  );
}
