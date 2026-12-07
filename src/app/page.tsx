"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import IntroSplash from "@/components/IntroSplash";
import AuthForm from "@/components/AuthForm";
import FridgeLanding from "@/components/FridgeLanding";
import IngredientInput from "@/components/IngredientInput";
import InviteGate from "@/components/InviteGate";

type Phase = "loading" | "invite" | "video" | "splash" | "auth" | "main";

const GUEST_MAX_SEARCHES = 2;

// 손님 검색 횟수는 하루 단위 (실제 제한은 서버에서 IP 기준으로 다시 확인)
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

export default function Home() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [isGuest, setIsGuest] = useState(false);
  const [guestSearchCount, setGuestSearchCount] = useState(0);
  const [guestLimitReached, setGuestLimitReached] = useState(false);
  const [ingredients, setIngredients] = useState<string[]>([]);
  // 레시피 결과 화면에서 "재료 다시 입력"으로 돌아온 경우 (/?ingredients=...)
  const [returning, setReturning] = useState(false);
  const router = useRouter();

  function proceedAfterInvite() {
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
        setPhase("main");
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
    try {
      if (localStorage.getItem("invite_verified") === "true") {
        proceedAfterInvite();
      } else {
        setPhase("invite");
      }
    } catch {
      setPhase("invite");
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        setIsGuest(false);
        setPhase("main");
      }
    });

    return () => subscription.unsubscribe();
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

  async function handleSignOut() {
    await supabase.auth.signOut();
    setIsGuest(false);
    setGuestLimitReached(false);
    setPhase("video");
  }

  function handleGuestExit() {
    setIsGuest(false);
    setPhase("video");
  }

  if (phase === "loading") return null;

  if (phase === "invite") {
    return <InviteGate onVerified={proceedAfterInvite} />;
  }

  const showBackground = phase === "splash" || phase === "auth";
  const guestRemaining = GUEST_MAX_SEARCHES - guestSearchCount;

  return (
    <>
      {phase === "video" && (
        <div className="fixed inset-0 z-30 bg-black flex items-center justify-center">
          <video
            src="/open.mp4"
            playsInline
            onEnded={handleVideoComplete}
            ref={(el) => {
              if (!el) return;
              el.muted = false;
              el.play().catch(() => {
                el.muted = true;
                el.play();
              });
            }}
            className="w-full h-full object-cover"
          />
        </div>
      )}

      {showBackground && (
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
      )}

      {phase === "splash" && <IntroSplash onComplete={handleSplashComplete} />}

      {phase === "auth" && (
        <AuthForm
          onGuestMode={handleGuestMode}
          guestLimitReached={guestLimitReached}
        />
      )}

      {phase === "main" && (
        <main className="animate-fade-in flex-1 flex flex-col items-center justify-center py-8 relative">
          <div className="absolute top-4 right-4">
            {isGuest ? (
              <div className="flex items-center gap-3">
                <span className="text-xs text-muted-foreground">
                  체험판 · 남은 횟수 {guestRemaining}회
                </span>
                <button
                  onClick={handleGuestExit}
                  className="text-sm text-primary hover:text-primary/80 font-medium transition"
                >
                  로그인
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-4">
                <Link
                  href="/history"
                  className="text-sm text-primary hover:text-primary/80 font-medium transition"
                >
                  📋 내 기록
                </Link>
                <button
                  onClick={handleSignOut}
                  className="text-sm text-muted-foreground hover:text-foreground transition"
                >
                  로그아웃
                </button>
              </div>
            )}
          </div>

          <FridgeLanding initialOpen={returning}>
            <div className="space-y-6">
              <div className="text-center">
                <h2 className="text-2xl md:text-3xl font-bold">
                  냉장고 속 재료는?
                </h2>
                <p className="text-muted-foreground text-sm mt-1">
                  재료를 입력하고 레시피를 찾아보세요
                </p>
              </div>

              <IngredientInput
                ingredients={ingredients}
                onAdd={(item) => setIngredients((prev) => [...prev, item])}
                onRemove={(item) =>
                  setIngredients((prev) => prev.filter((i) => i !== item))
                }
              />

              <button
                onClick={handleSearch}
                disabled={ingredients.length === 0}
                className="w-full py-4 bg-primary text-primary-foreground rounded-xl text-lg font-bold hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-lg shadow-primary/20"
              >
                레시피 찾기
              </button>

              {ingredients.length > 0 && (
                <p className="text-center text-sm text-muted-foreground">
                  {ingredients.length}개 재료로 만들 수 있는 레시피를 찾아볼게요
                  {returning && " · 재료를 추가하거나 ×로 빼 보세요"}
                </p>
              )}
            </div>
          </FridgeLanding>
        </main>
      )}
    </>
  );
}
