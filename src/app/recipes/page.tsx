"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { AIRecipe, MatchedRecipe } from "@/lib/types";
import RecipeCard from "@/components/RecipeCard";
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
      className="block bg-card rounded-2xl border border-border shadow-sm hover:shadow-md hover:border-primary/30 transition-all duration-200 overflow-hidden"
    >
      <div className="relative h-40 md:h-48 bg-muted flex items-center justify-center overflow-hidden">
        {recipe.image_url ? (
          <img
            src={recipe.image_url}
            alt={recipe.name}
            className="w-full h-full object-cover"
          />
        ) : (
          <span className="text-5xl">🍳</span>
        )}
        <div
          className={`absolute top-3 right-3 ${difficultyColor} text-white text-sm font-bold px-3 py-1 rounded-full`}
        >
          {recipe.difficulty}
        </div>

        {/* 조리시간·인분: 사진 하단에 겹쳐 표시 */}
        <div className="absolute inset-x-0 bottom-0 flex items-center gap-3 px-3 pt-8 pb-2 bg-gradient-to-t from-black/70 to-transparent text-white text-xs font-medium">
          <span>⏱ {recipe.cooking_time}</span>
          <span>🍽 {recipe.servings}</span>
        </div>
      </div>

      <div className="p-4">
        <h3 className="font-bold text-lg text-card-foreground">
          {recipe.name}
        </h3>
        <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
          {recipe.description}
        </p>

        <div className="mt-3 flex flex-wrap gap-1">
          {recipe.ingredients
            .filter((i) => i.owned)
            .map((i) => (
              <span
                key={i.name}
                className="text-xs px-2 py-0.5 bg-tag-bg text-tag-text rounded-full"
              >
                {i.name}
              </span>
            ))}
        </div>

        {recipe.ingredients.some((i) => !i.owned) && (
          <p className="mt-2 text-xs text-muted-foreground">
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

function AIRecipeLoading() {
  const [tipIndex, setTipIndex] = useState(() =>
    Math.floor(Math.random() * COOKING_TIPS.length),
  );
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const tipTimer = setInterval(
      () => setTipIndex((i) => (i + 1) % COOKING_TIPS.length),
      4000,
    );
    const clock = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => {
      clearInterval(tipTimer);
      clearInterval(clock);
    };
  }, []);

  const status =
    elapsed < 8
      ? "재료를 살펴보고 있어요"
      : elapsed < 16
        ? "레시피를 구상하고 있어요"
        : "조리 순서를 정리하고 있어요";

  return (
    <div role="status" aria-live="polite">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        <p className="text-sm font-medium">{status}...</p>
      </div>

      <div className="bg-tag-bg rounded-2xl px-4 py-3 mb-6 min-h-[3.5rem] flex items-center">
        <p key={tipIndex} className="animate-tip-in text-sm text-tag-text">
          <span className="font-bold">💡 요리 팁</span> {COOKING_TIPS[tipIndex]}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-hidden>
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="bg-card rounded-2xl border border-border overflow-hidden"
          >
            <div className="h-40 md:h-48 skeleton" />
            <div className="p-4 space-y-3">
              <div className="h-5 w-2/3 rounded skeleton" />
              <div className="h-4 w-full rounded skeleton" />
              <div className="flex gap-2">
                <div className="h-5 w-12 rounded-full skeleton" />
                <div className="h-5 w-12 rounded-full skeleton" />
                <div className="h-5 w-12 rounded-full skeleton" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

type Tab = "ai" | "mfds";

function TabButton({
  active,
  onClick,
  label,
  count,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number | null;
}) {
  return (
    <button
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`flex-1 md:flex-none px-4 py-2.5 rounded-xl text-sm font-bold transition ${
        active
          ? "bg-card text-foreground shadow-sm"
          : "text-muted-foreground hover:text-foreground"
      }`}
    >
      {label}
      {count !== null && (
        <span
          className={`ml-1.5 text-xs px-1.5 py-0.5 rounded-full ${
            active ? "bg-tag-bg text-tag-text" : "bg-border text-muted-foreground"
          }`}
        >
          {count}
        </span>
      )}
    </button>
  );
}

function EmptyState({ emoji, title, desc }: { emoji: string; title: string; desc: string }) {
  return (
    <div className="text-center py-20">
      <p className="text-4xl mb-4">{emoji}</p>
      <p className="text-lg font-medium">{title}</p>
      <p className="text-sm text-muted-foreground mt-1">{desc}</p>
      <Link
        href="/"
        className="inline-block mt-6 px-6 py-3 bg-primary text-primary-foreground rounded-xl font-medium hover:bg-primary/90 transition"
      >
        다시 검색하기
      </Link>
    </div>
  );
}

function RecipeResults() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const ingredientsParam = searchParams.get("ingredients") || "";
  const tab: Tab = searchParams.get("tab") === "mfds" ? "mfds" : "ai";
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

  function selectTab(next: Tab) {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "ai") params.delete("tab");
    else params.set("tab", next);
    router.replace(`/recipes?${params.toString()}`, { scroll: false });
  }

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
        // 레시피가 먼저 저장되고 사진은 나중에 붙으므로, 진행 표시가 사라질 때까지 갱신
        if (result) applyCache(result);
        if (!stillPending || Date.now() - pendingSince >= 90_000) {
          clearInterval(timer);
          if (!result) {
            setError("레시피를 만들지 못했어요. 다시 시도해주세요.");
            setLoading(false);
          }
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
        try {
          sessionStorage.setItem(cacheKey, JSON.stringify({ recipes, remaining: left }));
        } catch {}

        const withImages = await Promise.all(
          recipes.map(async (r) => {
            try {
              const imgRes = await fetch(
                `/api/unsplash?q=${encodeURIComponent(r.name)}`,
              );
              const img = await imgRes.json();
              if (img.imageUrl) {
                return { ...r, image_url: img.imageUrl, image_credit: img.credit };
              }
            } catch {}
            return r;
          }),
        );
        setRecipes(withImages);
        withImages.forEach(saveRecipeToSession);
        try {
          sessionStorage.setItem(
            cacheKey,
            JSON.stringify({ recipes: withImages, remaining: left }),
          );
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

  return (
    <main className="flex-1 max-w-4xl mx-auto w-full px-4 py-6">
      <div className="flex items-center gap-3 mb-6">
        <Link
          href="/"
          className="p-2 rounded-xl hover:bg-muted transition"
          aria-label="뒤로가기"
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
        <div>
          <h1 className="text-xl md:text-2xl font-bold">추천 레시피</h1>
          <p className="text-sm text-muted-foreground">
            {userIngredients.length}개 재료로 찾은 레시피
            {remaining !== null && ` · AI 오늘 남은 횟수 ${remaining}회`}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 mb-5">
        {userIngredients.map((item) => (
          <span
            key={item}
            className="text-xs px-3 py-1 bg-tag-bg text-tag-text rounded-full font-medium"
          >
            {item}
          </span>
        ))}
      </div>

      <div
        role="tablist"
        aria-label="레시피 종류"
        className="flex gap-1 p-1 mb-6 bg-muted rounded-2xl md:inline-flex"
      >
        <TabButton
          active={tab === "ai"}
          onClick={() => selectTab("ai")}
          label="✨ AI 추천"
          count={loading || error ? null : recipes.length}
        />
        <TabButton
          active={tab === "mfds"}
          onClick={() => selectTab("mfds")}
          label="📖 식약처 레시피"
          count={mfdsLoading ? null : mfdsTotal}
        />
      </div>

      {tab === "ai" ? (
        <section role="tabpanel" aria-label="AI 추천 레시피">
          <p className="text-xs text-muted-foreground mb-4">
            AI(Claude)가 가진 재료에 맞춰 새로 만든 레시피예요
          </p>
          {loading ? (
            <AIRecipeLoading />
          ) : error ? (
            <div className="text-center py-20">
              <p className="text-4xl mb-4">{limitReached ? "⏳" : "⚠️"}</p>
              <p className="text-lg font-medium">
                {limitReached
                  ? "오늘 AI 사용 횟수를 모두 썼어요"
                  : "레시피를 만들지 못했어요"}
              </p>
              <p className="text-sm text-muted-foreground mt-1">{error}</p>
              {limitReached ? (
                <button
                  onClick={() => selectTab("mfds")}
                  className="inline-block mt-6 px-6 py-3 bg-primary text-primary-foreground rounded-xl font-medium hover:bg-primary/90 transition"
                >
                  식약처 레시피 보기
                </button>
              ) : (
                <button
                  onClick={() => window.location.reload()}
                  className="inline-block mt-6 px-6 py-3 bg-primary text-primary-foreground rounded-xl font-medium hover:bg-primary/90 transition"
                >
                  다시 시도
                </button>
              )}
            </div>
          ) : recipes.length === 0 ? (
            <EmptyState
              emoji="🥲"
              title="레시피를 만들지 못했어요"
              desc="다른 재료를 추가해 보세요"
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {recipes.map((recipe) => (
                <AIRecipeCard key={recipe.id} recipe={recipe} />
              ))}
            </div>
          )}
        </section>
      ) : (
        <section role="tabpanel" aria-label="식약처 레시피">
          <p className="text-xs text-muted-foreground mb-4">
            식품의약품안전처 조리식품 레시피 DB에서 재료가 많이 겹치는 순으로 보여드려요
            {mfdsTotal !== null &&
              mfdsTotal > mfdsRecipes.length &&
              ` (상위 ${mfdsRecipes.length}개)`}
          </p>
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
            <EmptyState
              emoji="⚠️"
              title="레시피를 불러오지 못했어요"
              desc="잠시 후 다시 시도해주세요"
            />
          ) : mfdsRecipes.length === 0 ? (
            <EmptyState
              emoji="🔍"
              title="일치하는 레시피가 없어요"
              desc="재료 이름을 바꾸거나 더 추가해 보세요"
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {mfdsRecipes.map((recipe) => (
                <RecipeCard key={recipe.id} recipe={recipe} />
              ))}
            </div>
          )}
        </section>
      )}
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
