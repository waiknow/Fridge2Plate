"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { AIRecipe, MatchedRecipe } from "@/lib/types";
import RecipeCard from "@/components/RecipeCard";
import RecipeBottomSheet from "@/components/RecipeBottomSheet";
import TvRecipeVideos from "@/components/TvRecipeVideos";
import { supabase } from "@/lib/supabase";

function saveRecipeToSession(recipe: AIRecipe) {
  try {
    sessionStorage.setItem(`recipe-${recipe.id}`, JSON.stringify(recipe));
  } catch {}
}

function AIRecipeCard({ recipe }: { recipe: AIRecipe }) {
  const difficultyColor = {
    "쉬움": "bg-match-high",
    "보통": "bg-match-mid",
    "어려움": "bg-match-low",
  }[recipe.difficulty] || "bg-match-mid";

  return (
    <Link
      href={`/recipes/${recipe.id}`}
      onClick={() => saveRecipeToSession(recipe)}
      className="block w-[280px] flex-shrink-0 bg-card rounded-2xl border border-border shadow-sm card-glow transition-all duration-200 overflow-hidden"
    >
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-bold text-base text-card-foreground line-clamp-1">
            {recipe.name}
          </h3>
          <span
            className={`flex-shrink-0 ${difficultyColor} text-white text-[10px] font-bold px-2 py-0.5 rounded-full`}
          >
            {recipe.difficulty}
          </span>
        </div>
        <p className="mt-1 text-xs text-muted-foreground flex items-center gap-2">
          <span>⏱ {recipe.cooking_time} · 🍽 {recipe.servings}</span>
          {recipe.source_video_id && (
            <span className="px-1.5 py-0.5 bg-red-100 text-red-600 rounded font-medium text-[10px]">
              ▶ YouTube
            </span>
          )}
        </p>
        <p className="text-sm text-muted-foreground mt-2 line-clamp-2">
          {recipe.description}
        </p>

        <div className="mt-3 flex flex-wrap gap-1">
          {recipe.ingredients
            .filter((i) => i.owned)
            .slice(0, 4)
            .map((i) => (
              <span
                key={i.name}
                className="text-xs px-2 py-0.5 bg-tag-bg text-tag-text rounded-full"
              >
                {i.name}
              </span>
            ))}
          {recipe.ingredients.filter((i) => i.owned).length > 4 && (
            <span className="text-xs px-2 py-0.5 bg-muted text-muted-foreground rounded-full">
              +{recipe.ingredients.filter((i) => i.owned).length - 4}
            </span>
          )}
        </div>

        {recipe.ingredients.some((i) => !i.owned) && (
          <p className="mt-2 text-xs text-muted-foreground line-clamp-1">
            추가 필요:{" "}
            <span className="text-foreground">
              {recipe.ingredients
                .filter((i) => !i.owned)
                .map((i) => i.name)
                .join(", ")}
            </span>
          </p>
        )}
      </div>
    </Link>
  );
}

const COOKING_TIPS = [
  "김치찌개는 김치를 먼저 충분히 볶으면 국물 맛이 깊어져요",
  "계란말이는 약불에서 천천히 말아야 모양이 예쁘게 잡혀요",
  "두부는 키친타월로 물기를 빼고 부치면 덜 부서져요",
  "마늘은 기름이 달궈지기 전에 넣어야 타지 않아요",
  "국물 요리 간은 마지막에 맞춰야 짜지지 않아요",
  "볶음 요리는 센 불에서 빠르게 볶아야 물이 덜 생겨요",
  "남은 채소는 잘게 썰어 볶음밥에 넣으면 버릴 게 없어요",
];

const LOADING_ICONS = ["🥘", "🍳", "🫕", "🥗", "🍲"];

function FullPageLoading({ ingredients }: { ingredients: string[] }) {
  const [tipIndex, setTipIndex] = useState(() =>
    Math.floor(Math.random() * COOKING_TIPS.length),
  );
  const [elapsed, setElapsed] = useState(0);
  const [iconIndex, setIconIndex] = useState(0);

  useEffect(() => {
    const tipTimer = setInterval(
      () => setTipIndex((i) => (i + 1) % COOKING_TIPS.length),
      4000,
    );
    const clock = setInterval(() => setElapsed((s) => s + 1), 1000);
    const iconTimer = setInterval(
      () => setIconIndex((i) => (i + 1) % LOADING_ICONS.length),
      800,
    );
    return () => {
      clearInterval(tipTimer);
      clearInterval(clock);
      clearInterval(iconTimer);
    };
  }, []);

  const status =
    elapsed < 6
      ? "재료를 살펴보고 있어요"
      : elapsed < 12
        ? "레시피를 구상하고 있어요"
        : elapsed < 20
          ? "조리 순서를 정리하고 있어요"
          : "거의 다 됐어요";

  const progress = Math.min(elapsed * 4, 95);

  return (
    <div className="fixed inset-0 z-50 bg-background flex flex-col items-center justify-center px-6" role="status" aria-live="polite">
      <div className="w-full max-w-sm space-y-8">
        {/* 아이콘 애니메이션 */}
        <div className="text-center">
          <div className="text-6xl mb-4 animate-bounce" style={{ animationDuration: "1.5s" }}>
            {LOADING_ICONS[iconIndex]}
          </div>
          <h2 className="text-xl font-black tracking-tight">{status}</h2>
          <p className="text-sm text-muted-foreground mt-2">
            AI가 {ingredients.length}개 재료로 레시피를 만들고 있어요
          </p>
        </div>

        {/* 프로그레스 바 */}
        <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
          <div
            className="h-full bg-primary rounded-full transition-all duration-1000 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>

        {/* 재료 태그 */}
        <div className="flex flex-wrap justify-center gap-2">
          {ingredients.map((item, i) => (
            <span
              key={item}
              className="text-xs px-3 py-1 bg-tag-bg text-tag-text rounded-full font-medium animate-fade-in"
              style={{ animationDelay: `${i * 0.1}s` }}
            >
              {item}
            </span>
          ))}
        </div>

        {/* 요리 팁 */}
        <div className="bg-card rounded-2xl px-5 py-4 border border-border">
          <p key={tipIndex} className="animate-tip-in text-sm text-muted-foreground text-center">
            <span className="font-bold text-foreground">💡 요리 팁</span>
            <br />
            {COOKING_TIPS[tipIndex]}
          </p>
        </div>
      </div>
    </div>
  );
}

function Notice({ emoji, title, desc }: { emoji: string; title: string; desc: string }) {
  return (
    <div className="text-center py-8 px-4 bg-muted rounded-2xl">
      <p className="text-3xl mb-2">{emoji}</p>
      <p className="font-medium">{title}</p>
      <p className="text-sm text-muted-foreground mt-1">{desc}</p>
    </div>
  );
}

function SectionTitle({ title, count, desc }: { title: string; count?: number | null; desc: string }) {
  return (
    <div className="mb-4">
      <h2 className="section-header" style={{ padding: "0 0 4px" }}>
        {title}
        {count !== null && count !== undefined && (
          <span className="accent">{count}</span>
        )}
      </h2>
      <p className="text-xs text-muted-foreground mt-1">{desc}</p>
    </div>
  );
}

function RecipeResults() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const ingredientsParam = searchParams.get("ingredients") || "";
  const userIngredients = ingredientsParam
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const [recipes, setRecipes] = useState<AIRecipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [limitReached, setLimitReached] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);

  const [mfdsRecipes, setMfdsRecipes] = useState<MatchedRecipe[]>([]);
  const [mfdsTotal, setMfdsTotal] = useState<number | null>(null);
  const [mfdsLoading, setMfdsLoading] = useState(true);
  const [mfdsError, setMfdsError] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);

  const [sheetRecipe, setSheetRecipe] = useState<MatchedRecipe | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => setLoggedIn(!!session));
  }, []);

  // 식약처 레시피 (DB 검색 — AI 사용 횟수와 무관)
  useEffect(() => {
    if (userIngredients.length === 0) {
      setMfdsLoading(false);
      return;
    }
    fetch(`/api/recipes?ingredients=${encodeURIComponent(ingredientsParam)}`)
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((data) => {
        setMfdsRecipes(data.recipes || []);
        setMfdsTotal(data.total ?? 0);
      })
      .catch(() => setMfdsError(true))
      .finally(() => setMfdsLoading(false));
  }, [ingredientsParam]);

  // AI 추천 레시피
  useEffect(() => {
    if (userIngredients.length === 0) {
      setLoading(false);
      return;
    }

    // 상세 화면에서 돌아올 때 AI를 다시 호출해 횟수가 차감되지 않도록 결과를 탭 세션에 보관
    const cacheKey = `ai-results-${ingredientsParam}`;
    const pendingKey = `${cacheKey}-pending`;
    const readCache = () => {
      try {
        const cached = sessionStorage.getItem(cacheKey);
        return cached ? JSON.parse(cached) : null;
      } catch {
        return null;
      }
    };
    const applyCache = (saved: { recipes: AIRecipe[]; remaining: number | null }) => {
      setRecipes(saved.recipes);
      setRemaining(saved.remaining ?? null);
      setLoading(false);
    };

    const saved = readCache();
    if (saved) {
      applyCache(saved);
      return;
    }

    // 생성 중에 다른 화면에 다녀온 경우: 새로 호출하지 않고 진행 중인 요청의 결과를 기다림
    let pendingSince = 0;
    try {
      pendingSince = Number(sessionStorage.getItem(pendingKey)) || 0;
    } catch {}
    if (Date.now() - pendingSince < 90_000) {
      const timer = setInterval(() => {
        const result = readCache();
        let stillPending = false;
        try {
          stillPending = sessionStorage.getItem(pendingKey) !== null;
        } catch {}
        if (result) {
          clearInterval(timer);
          applyCache(result);
        } else if (!stillPending || Date.now() - pendingSince >= 90_000) {
          clearInterval(timer);
          setError("레시피를 만들지 못했어요. 다시 시도해주세요.");
          setLoading(false);
        }
      }, 1000);
      return () => clearInterval(timer);
    }

    try {
      sessionStorage.setItem(pendingKey, String(Date.now()));
    } catch {}

    supabase.auth
      .getSession()
      .then(({ data: { session } }) =>
        fetch("/api/ai-recipes", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(session
              ? { Authorization: `Bearer ${session.access_token}` }
              : {}),
          },
          body: JSON.stringify({ ingredients: userIngredients }),
        }),
      )
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (data.inviteRequired) {
          try { localStorage.removeItem("invite_verified"); } catch {}
          window.location.href = "/";
          return;
        }
        if (res.status === 429) setLimitReached(true);
        if (!res.ok || data.error) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        return data;
      })
      .then(async (data) => {
        const recipes: AIRecipe[] = data.recipes || [];
        const left = typeof data.remaining === "number" ? data.remaining : null;
        setRecipes(recipes);
        setRemaining(left);
        recipes.forEach(saveRecipeToSession);
        try {
          sessionStorage.setItem(cacheKey, JSON.stringify({ recipes, remaining: left }));
        } catch {}
      })
      .catch((e) => setError(e.message))
      .finally(() => {
        try {
          sessionStorage.removeItem(pendingKey);
        } catch {}
        setLoading(false);
      });
  }, [ingredientsParam]);

  const editHref = `/?ingredients=${encodeURIComponent(ingredientsParam)}`;

  if (loading) {
    return <FullPageLoading ingredients={userIngredients} />;
  }

  return (
    <main className="animate-fade-in flex-1 max-w-4xl mx-auto w-full px-4 py-6">
      <div className="flex items-center gap-3 mb-6">
        <Link
          href={editHref}
          className="p-2 rounded-xl hover:bg-muted transition"
          aria-label="재료 입력으로 돌아가기"
        >
          <svg
            className="w-5 h-5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M15 19l-7-7 7-7"
            />
          </svg>
        </Link>
        <div className="flex-1">
          <h1 className="text-lg font-black tracking-tight">추천 레시피</h1>
          <p className="text-xs text-muted-foreground">
            {userIngredients.length}개 재료로 찾은 레시피
          </p>
        </div>
        {loggedIn && (
          <Link
            href="/history"
            className="text-xs text-primary hover:text-primary/80 font-semibold transition flex-shrink-0"
          >
            내 기록
          </Link>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-8">
        {userIngredients.map((item) => (
          <span
            key={item}
            className="text-xs px-3 py-1 bg-tag-bg text-tag-text rounded-full font-medium"
          >
            {item}
          </span>
        ))}
        <Link
          href={editHref}
          className="text-xs px-3 py-1 rounded-full border border-primary text-primary font-medium hover:bg-primary hover:text-primary-foreground transition"
        >
          ✏️ 재료 수정
        </Link>
      </div>

      <section aria-label="AI 추천 레시피" className="mb-10">
        <SectionTitle
          title="AI RECIPES"
          count={error ? null : recipes.length}
          desc={`AI가 가진 재료에 맞춰 새로 만든 레시피${
            remaining !== null ? ` · 오늘 남은 횟수 ${remaining}회` : ""
          }`}
        />
        {error ? (
          <div className="text-center py-8 px-4 bg-muted rounded-2xl">
            <p className="text-3xl mb-2">{limitReached ? "⏳" : "⚠️"}</p>
            <p className="font-medium">
              {limitReached
                ? "오늘 AI 사용 횟수를 모두 썼어요"
                : "레시피를 만들지 못했어요"}
            </p>
            <p className="text-sm text-muted-foreground mt-1">{error}</p>
            {!limitReached && (
              <button
                onClick={() => window.location.reload()}
                className="inline-block mt-4 px-5 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-medium hover:bg-primary/90 transition"
              >
                다시 시도
              </button>
            )}
          </div>
        ) : recipes.length === 0 ? (
          <Notice
            emoji="🥲"
            title="레시피를 만들지 못했어요"
            desc="다른 재료를 추가해 보세요"
          />
        ) : (
          <div className="hscroll -mx-4 px-4">
            {recipes.map((recipe) => (
              <AIRecipeCard key={recipe.id} recipe={recipe} />
            ))}
          </div>
        )}
      </section>

      <TvRecipeVideos ingredients={userIngredients} />

      <section aria-label="식약처 레시피" className="mt-10 mb-10">
        <SectionTitle
          title="MFDS RECIPES"
          count={mfdsLoading || mfdsError ? null : mfdsTotal}
          desc={`식약처 공공데이터 레시피 중 재료 일치율 75% 이상${
            mfdsTotal !== null && mfdsTotal > mfdsRecipes.length
              ? ` · 상위 ${mfdsRecipes.length}개`
              : ""
          }`}
        />
        {mfdsLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-hidden>
            {[0, 1].map((i) => (
              <div
                key={i}
                className="bg-card rounded-2xl border border-border overflow-hidden"
              >
                <div className="h-40 md:h-48 skeleton" />
                <div className="p-4 space-y-3">
                  <div className="h-5 w-2/3 rounded skeleton" />
                  <div className="h-4 w-1/2 rounded skeleton" />
                </div>
              </div>
            ))}
          </div>
        ) : mfdsError ? (
          <Notice
            emoji="⚠️"
            title="레시피를 불러오지 못했어요"
            desc="잠시 후 다시 시도해주세요"
          />
        ) : mfdsRecipes.length === 0 ? (
          <Notice
            emoji="🔍"
            title="75% 이상 일치하는 레시피가 없어요"
            desc="재료를 더 추가하면 찾을 확률이 높아져요"
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {mfdsRecipes.map((recipe) => (
              <RecipeCard key={recipe.id} recipe={recipe} onClick={() => setSheetRecipe(recipe)} />
            ))}
          </div>
        )}
      </section>

      <div className="mt-12 text-center">
        <Link
          href={editHref}
          className="inline-block px-6 py-3 bg-primary text-primary-foreground rounded-xl font-bold hover:bg-primary/90 transition shadow-lg shadow-primary/20"
        >
          재료 바꿔서 다시 찾기
        </Link>
      </div>

      <RecipeBottomSheet
        recipe={
          sheetRecipe
            ? {
                id: sheetRecipe.id,
                name: sheetRecipe.name,
                image: sheetRecipe.image_large,
                match_rate: sheetRecipe.match_rate,
                cooking_method: sheetRecipe.cooking_method,
                category: sheetRecipe.category,
                calories: sheetRecipe.calories,
                matched_ingredients: sheetRecipe.matched_ingredients,
                missing_sauce: sheetRecipe.missing_sauce,
              }
            : null
        }
        onClose={() => setSheetRecipe(null)}
        onDetail={() => {
          if (sheetRecipe) {
            router.push(
              `/recipes/${sheetRecipe.id}?ingredients=${encodeURIComponent(sheetRecipe.matched_ingredients.join(","))}`,
            );
          }
        }}
      />
    </main>
  );
}

export default function RecipesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex-1 flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-muted-foreground">AI가 레시피를 만들고 있어요...</p>
        </div>
      }
    >
      <RecipeResults />
    </Suspense>
  );
}
