"use client";

import { useState, KeyboardEvent } from "react";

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

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === "Enter" && input.trim()) {
      e.preventDefault();
      addIngredient(input);
    }
  }

  function handleAdd() {
    addIngredient(input);
  }

  return (
    <div>
      <div className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={"재료를 입력해보세요"}
          className="flex-1 px-5 py-3.5 rounded-full border border-border bg-muted text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition text-sm"
        />
        <button
          onClick={handleAdd}
          disabled={!input.trim() || isFull}
          className="px-5 py-3.5 bg-primary text-primary-foreground rounded-full font-semibold text-sm hover:bg-primary/90 disabled:opacity-30 disabled:cursor-not-allowed transition active:scale-95"
        >
          {"추가"}
        </button>
      </div>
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
