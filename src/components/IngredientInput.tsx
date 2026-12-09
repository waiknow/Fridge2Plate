"use client";

import { useState, FormEvent } from "react";

const MAX_INGREDIENTS = 20;
const MAX_LENGTH = 30;

interface IngredientInputProps {
  ingredients: string[];
  onAdd: (ingredient: string) => void;
  onRemove: (ingredient: string) => void;
}

export default function IngredientInput({
  ingredients,
  onAdd,
  onRemove,
}: IngredientInputProps) {
  const [input, setInput] = useState("");

  const isFull = ingredients.length >= MAX_INGREDIENTS;

  function addIngredient(raw: string) {
    const trimmed = raw.trim().slice(0, MAX_LENGTH);
    if (trimmed && !ingredients.includes(trimmed) && !isFull) {
      onAdd(trimmed);
    }
    setInput("");
  }

  // 엔터(모바일 키보드의 완료·이동 키 포함)로 추가. form 제출을 쓰면 한글 조합이 끝난 뒤 한 번만 처리된다.
  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const field = e.currentTarget.elements.namedItem("ingredient") as HTMLInputElement | null;
    addIngredient(field?.value ?? input);
  }

  return (
    <div>
      <form onSubmit={handleSubmit}>
        <input
          type="text"
          name="ingredient"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          enterKeyHint="done"
          autoComplete="off"
          disabled={isFull}
          placeholder={"재료를 입력하고 엔터를 눌러주세요"}
          aria-label="재료 입력 (엔터로 추가)"
          className="w-full px-5 py-3.5 rounded-full border border-border bg-muted text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition text-sm disabled:opacity-50"
        />
      </form>
      {isFull && (
        <p className="text-xs text-match-low mt-2 ml-2">
          {"재료는 최대"} {MAX_INGREDIENTS}{"개까지 입력할 수 있어요"}
        </p>
      )}

      {ingredients.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-4">
          {ingredients.map((item) => (
            <span
              key={item}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-tag-bg text-tag-text rounded-full text-sm font-medium"
            >
              {item}
              <button
                onClick={() => onRemove(item)}
                className="hover:text-match-low transition cursor-pointer text-tag-text/60"
                aria-label={`${item} 삭제`}
              >
                &times;
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
