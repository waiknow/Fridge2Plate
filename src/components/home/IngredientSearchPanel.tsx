"use client";

import IngredientInput from "@/components/IngredientInput";

interface IngredientSearchPanelProps {
  ingredients: string[];
  setIngredients: (updater: (prev: string[]) => string[]) => void;
  chips: string[];
  onSearch: () => void;
  onClose: () => void;
  hint?: string | null;
}

// 홈 검색창을 누르면 열리는 전체 화면 재료 검색
export default function IngredientSearchPanel({
  ingredients,
  setIngredients,
  chips,
  onSearch,
  onClose,
  hint,
}: IngredientSearchPanelProps) {
  return (
    <div className="fixed inset-0 z-50 bg-background animate-fade-in overflow-y-auto">
      <div className="max-w-lg mx-auto px-5 pt-12 pb-10">
        <header className="flex items-center gap-2 mb-6">
          <button
            onClick={onClose}
            aria-label="닫기"
            className="w-10 h-10 -ml-2 rounded-full flex items-center justify-center hover:bg-muted transition"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
          <h1 className="text-lg font-black">{"재료로 레시피 찾기"}</h1>
        </header>

        <IngredientInput
          ingredients={ingredients}
          onAdd={(item) => setIngredients((prev) => [...prev, item])}
          onRemove={(item) => setIngredients((prev) => prev.filter((i) => i !== item))}
        />

        <p className="section-header">{"POPULAR INGREDIENTS"}</p>
        <div className="flex flex-wrap gap-2">
          {chips.map((item) => {
            const selected = ingredients.includes(item);
            return (
              <button
                key={item}
                onClick={() => {
                  if (!selected) setIngredients((prev) => [...prev, item]);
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

        <button
          onClick={onSearch}
          disabled={ingredients.length === 0}
          className="mt-8 w-full py-4 bg-primary text-primary-foreground rounded-full text-base font-bold hover:bg-primary/90 disabled:opacity-30 disabled:cursor-not-allowed transition-all shadow-lg shadow-primary/15 active:scale-[0.98]"
        >
          {ingredients.length > 0 ? `${ingredients.length}개 재료로 레시피 찾기` : "재료를 입력해주세요"}
        </button>

        {hint && <p className="text-center text-xs text-muted-foreground mt-3">{hint}</p>}
      </div>
    </div>
  );
}
