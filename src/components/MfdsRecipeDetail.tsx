"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Recipe } from "@/lib/types";
import { isSafeImageUrl } from "@/lib/safe-image";
import { isOwned } from "@/lib/match";
import { recordView } from "@/lib/history";
import MissingIngredients from "@/components/MissingIngredients";
import YoutubeEmbed from "@/components/YoutubeEmbed";

export default function MfdsRecipeDetail({ id }: { id: number }) {
  const searchParams = useSearchParams();
  const userIngredients = (searchParams.get("ingredients") || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [loading, setLoading] = useState(true);
  const [youtubeVideoId, setYoutubeVideoId] = useState<string | null>(null);

  useEffect(() => {
    const ac = new AbortController();
    fetch(`/api/recipes/${id}`, { signal: ac.signal })
      .then((res) => res.json())
      .then((data) => {
        if (ac.signal.aborted) return;
        if (data.recipe) {
          setRecipe(data.recipe);
          recordView({
            source: "mfds",
            recipeKey: String(id),
            name: data.recipe.name,
            snapshot: {
              image: data.recipe.image_large,
              category: data.recipe.category,
              cooking_method: data.recipe.cooking_method,
            },
            ingredients: userIngredients,
          }).catch(() => {});
          fetch(`/api/youtube?q=${encodeURIComponent(data.recipe.name)}`, { signal: ac.signal })
            .then((res) => res.json())
            .then((yt) => { if (!ac.signal.aborted) setYoutubeVideoId(yt.videoId); })
            .catch(() => {});
        }
      })
      .catch(() => {})
      .finally(() => { if (!ac.signal.aborted) setLoading(false); });
    return () => ac.abort();
  }, [id]);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <p className="text-muted-foreground">레시피를 불러오는 중...</p>
      </div>
    );
  }

  if (!recipe) {
    return (
      <main className="flex-1 flex flex-col items-center justify-center py-20">
        <p className="text-4xl mb-4">🤷</p>
        <p className="text-lg font-medium">레시피를 찾을 수 없어요</p>
        <Link
          href="/"
          className="mt-6 px-6 py-3 bg-primary text-primary-foreground rounded-xl font-medium hover:bg-primary/90 transition"
        >
          처음으로 돌아가기
        </Link>
      </main>
    );
  }

  const missing = (type: "main" | "sauce") =>
    recipe.ingredients
      .filter((i) => i.type === type && !isOwned(i.name, userIngredients))
      .map((i) => i.name);
  const missingMain = missing("main");
  const missingSauce = missing("sauce");

  return (
    <main className="flex-1 max-w-3xl mx-auto w-full px-4 py-6">
      <div className="flex items-center gap-3 mb-6">
        <button
          onClick={() => history.back()}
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
        </button>
        <h1 className="text-xl md:text-2xl font-bold">{recipe.name}</h1>
      </div>

      <div className="w-full bg-muted rounded-2xl overflow-hidden mb-6">
        {isSafeImageUrl(recipe.image_large) ? (
          <img
            src={recipe.image_large}
            alt={recipe.name}
            className="w-full h-48 md:h-64 object-cover"
          />
        ) : (
          <div className="h-48 md:h-64 flex flex-col items-center justify-center gap-2">
            <span className="text-6xl">🍽️</span>
            <span className="text-xs text-muted-foreground">사진 준비 중</span>
          </div>
        )}
        <p className="text-xs text-muted-foreground text-right px-3 py-1">
          출처: 식품의약품안전처 조리식품 레시피 DB
        </p>
      </div>

      <div className="flex flex-wrap gap-2 mb-6">
        <span className="text-sm px-3 py-1 bg-tag-bg text-tag-text rounded-full font-medium">
          📖 식약처 레시피
        </span>
        {[recipe.cooking_method, recipe.category, recipe.calories]
          .filter(Boolean)
          .map((label) => (
            <span
              key={label}
              className="text-sm px-3 py-1 bg-muted text-muted-foreground rounded-full"
            >
              {label}
            </span>
          ))}
      </div>

      {youtubeVideoId && (
        <section className="mb-8">
          <h2 className="text-lg font-bold mb-3">영상으로 보기</h2>
          <YoutubeEmbed videoId={youtubeVideoId} title={recipe.name} />
        </section>
      )}

      <section className="mb-8">
        <h2 className="text-lg font-bold mb-3">재료</h2>
        <div className="bg-card rounded-2xl border border-border p-4">
          <div className="space-y-2">
            {recipe.ingredients.map((ing, idx) => {
              const owned = isOwned(ing.name, userIngredients);
              return (
                <div
                  key={`${ing.name}-${idx}`}
                  className="flex items-center justify-between gap-3 py-1.5"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-2 h-2 flex-shrink-0 rounded-full ${owned ? "bg-match-high" : "bg-match-low"}`}
                    />
                    <span
                      className={
                        owned ? "text-card-foreground" : "text-muted-foreground"
                      }
                    >
                      {ing.name}
                    </span>
                    <span className="text-xs px-1.5 py-0.5 bg-muted text-muted-foreground rounded flex-shrink-0">
                      {ing.type === "main" ? "메인" : "양념"}
                    </span>
                  </div>
                  <span className="text-sm text-muted-foreground text-right">
                    {ing.amount}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {(missingMain.length > 0 || missingSauce.length > 0) && (
        <section className="mb-8">
          <h2 className="text-lg font-bold mb-3">부족한 재료 확인</h2>
          <MissingIngredients
            missingMain={missingMain}
            missingSauce={missingSauce}
          />
        </section>
      )}

      <section className="mb-8">
        <h2 className="text-lg font-bold mb-3">조리 순서</h2>
        <ol>
          {recipe.steps.map((step, idx) => (
            <li key={step.order} className="relative flex gap-4 pb-6 last:pb-0">
              {idx < recipe.steps.length - 1 && (
                <span
                  aria-hidden
                  className="absolute left-4 top-8 bottom-0 w-0.5 -translate-x-1/2 bg-primary/15"
                />
              )}
              <div className="relative flex-shrink-0 w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-sm font-bold ring-4 ring-background">
                {idx + 1}
              </div>
              <div className="flex-1 pt-1">
                <p className="text-sm md:text-base leading-relaxed">
                  {step.description}
                </p>
                {isSafeImageUrl(step.image) && (
                  <img
                    src={step.image!}
                    alt={`${idx + 1}단계`}
                    className="mt-2 rounded-xl w-full max-w-sm"
                  />
                )}
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="mb-8">
        <h2 className="text-lg font-bold mb-3">영양 정보</h2>
        <div className="grid grid-cols-3 md:grid-cols-5 gap-2">
          {[
            { label: "칼로리", value: recipe.nutrition.calories, unit: "kcal" },
            { label: "탄수화물", value: recipe.nutrition.carbs, unit: "" },
            { label: "단백질", value: recipe.nutrition.protein, unit: "" },
            { label: "지방", value: recipe.nutrition.fat, unit: "" },
            { label: "나트륨", value: recipe.nutrition.sodium, unit: "" },
          ].map((item) => (
            <div
              key={item.label}
              className="text-center p-3 bg-card rounded-xl border border-border"
            >
              <p className="text-xs text-muted-foreground">{item.label}</p>
              <p className="text-sm font-bold mt-1">
                {item.value ? `${item.value}${item.unit}` : "-"}
              </p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
