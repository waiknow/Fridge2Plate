"use client";

import { useEffect, useCallback } from "react";
import { isSafeImageUrl } from "@/lib/safe-image";

interface SheetRecipe {
  id: string | number;
  name: string;
  image?: string;
  match_rate?: number;
  cooking_method?: string;
  category?: string;
  calories?: string;
  matched_ingredients?: string[];
  missing_sauce?: string[];
}

interface RecipeBottomSheetProps {
  recipe: SheetRecipe | null;
  onClose: () => void;
  onDetail: (recipe: SheetRecipe) => void;
}

export default function RecipeBottomSheet({
  recipe,
  onClose,
  onDetail,
}: RecipeBottomSheetProps) {
  const isOpen = recipe !== null;

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    },
    [onClose],
  );

  useEffect(() => {
    if (isOpen) {
      document.addEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "hidden";
    }
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [isOpen, handleKeyDown]);

  return (
    <>
      <div
        className={`bs-overlay ${isOpen ? "show" : ""}`}
        onClick={onClose}
      />
      <div className={`bs-sheet ${isOpen ? "show" : ""}`}>
        {recipe && (
          <>
            <div className="bs-handle" onClick={onClose} />

            {/* image */}
            <div className="mx-4 aspect-video rounded-[14px] overflow-hidden bg-muted relative">
              {isSafeImageUrl(recipe.image) ? (
                <img
                  src={recipe.image!}
                  alt={recipe.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-5xl">
                  {"🍳"}
                </div>
              )}
            </div>

            {/* body */}
            <div className="px-5 pt-4 pb-8">
              <h3 className="text-[22px] font-black tracking-tight">
                {recipe.name}
              </h3>

              <p className="text-xs text-muted-foreground mt-1">
                {[recipe.cooking_method, recipe.category, recipe.calories]
                  .filter(Boolean)
                  .join(" · ")}
              </p>

              {recipe.match_rate !== undefined && (
                <p
                  className={`text-xs font-semibold mt-1.5 ${
                    recipe.match_rate >= 80
                      ? "text-match-high"
                      : recipe.match_rate >= 50
                        ? "text-match-mid"
                        : "text-match-low"
                  }`}
                >
                  {"👍"} {recipe.match_rate}% {"재료 매칭"}
                </p>
              )}

              {recipe.matched_ingredients &&
                recipe.matched_ingredients.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {recipe.matched_ingredients.map((tag) => (
                      <span
                        key={tag}
                        className="text-[11px] px-2.5 py-1 rounded-md bg-tag-bg text-tag-text"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

              {recipe.missing_sauce && recipe.missing_sauce.length > 0 && (
                <p className="text-xs text-muted-foreground mt-2">
                  {"추가 필요:"}{" "}
                  <span className="text-foreground font-medium">
                    {recipe.missing_sauce.join(", ")}
                  </span>
                </p>
              )}

              <div className="flex gap-2.5 mt-5">
                <button
                  onClick={() => onDetail(recipe)}
                  className="flex-1 h-[50px] rounded-full bg-primary text-primary-foreground border-none text-[15px] font-bold cursor-pointer transition-transform active:scale-[0.97]"
                >
                  {"자세히 보기"}
                </button>
                <button
                  onClick={onClose}
                  className="w-[50px] h-[50px] rounded-full bg-muted border border-border text-lg cursor-pointer flex items-center justify-center transition-transform active:scale-90 text-muted-foreground"
                >
                  {"✕"}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
