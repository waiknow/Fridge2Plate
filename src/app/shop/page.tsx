"use client";

import { useEffect, useState, type FormEvent } from "react";
import { store } from "@/lib/guest";
import { SEASONAL, currentMonth, coupangSearchUrl, kurlySearchUrl } from "@/lib/seasonal";

// 장볼 목록 — 지금은 이 기기에만 저장한다 (레시피에서 부족한 재료 담기·로그인 계정 저장은 다음 단계)
type ShopItem = { name: string; done: boolean };
const KEY = "shoppingList";

function readList(): ShopItem[] {
  try {
    const v = JSON.parse(store.get(KEY) || "[]");
    return Array.isArray(v)
      ? v.filter((x) => x && typeof x.name === "string").map((x) => ({ name: x.name, done: !!x.done }))
      : [];
  } catch {
    return [];
  }
}

export default function ShopPage() {
  const [items, setItems] = useState<ShopItem[]>([]);
  const [input, setInput] = useState("");
  const month = currentMonth();

  useEffect(() => {
    // 기기 저장 공간은 브라우저에서만 읽을 수 있어 화면이 뜬 뒤 불러온다
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setItems(readList());
  }, []);

  function save(next: ShopItem[]) {
    setItems(next);
    store.set(KEY, JSON.stringify(next));
  }

  function add(name: string) {
    const n = name.trim().slice(0, 30);
    if (!n || items.some((i) => i.name === n) || items.length >= 50) return;
    save([{ name: n, done: false }, ...items]);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    add(input);
    setInput("");
  }

  const todo = items.filter((i) => !i.done);
  const done = items.filter((i) => i.done);

  return (
    <main className="flex-1 w-full max-w-lg mx-auto px-5 pt-10 pb-32">
      <header>
        <h1 className="text-[26px] font-bold leading-tight">장보기</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">살 재료를 적어 두고, 쿠팡이나 컬리에서 바로 찾아보세요</p>
      </header>

      <form onSubmit={onSubmit} className="mt-6 flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="예: 대파, 우유"
          maxLength={30}
          className="flex-1 h-12 px-4 rounded-2xl bg-muted text-[15px] outline-none focus:ring-2 focus:ring-orange/30"
          aria-label="살 재료 입력"
        />
        <button
          type="submit"
          disabled={!input.trim()}
          className="h-12 px-5 rounded-2xl bg-orange text-foreground text-[15px] font-semibold disabled:bg-[#c9c6bc] transition"
        >
          담기
        </button>
      </form>

      <section className="mt-8">
        <h2 className="text-[17px] font-bold">
          살 것 <span className="text-orange-ink ml-1">{todo.length}</span>
        </h2>
        {items.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-muted px-4 py-6 text-center text-sm text-muted-foreground">
            아직 담은 재료가 없어요. 위에 적거나 아래 제철 재료를 담아 보세요.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-border">
            {[...todo, ...done].map((it) => (
              <li key={it.name} className="flex items-center gap-3 py-3">
                <button
                  onClick={() => save(items.map((x) => (x.name === it.name ? { ...x, done: !x.done } : x)))}
                  aria-label={it.done ? `${it.name} 다시 살 것으로` : `${it.name} 샀어요`}
                  className={`w-6 h-6 shrink-0 rounded-full border-2 flex items-center justify-center transition ${
                    it.done ? "bg-purple border-purple" : "border-[#cfcabd]"
                  }`}
                >
                  {it.done && (
                    <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="#1d1d1b" strokeWidth="3">
                      <path d="M5 12l5 5L20 7" />
                    </svg>
                  )}
                </button>
                <span className={`flex-1 text-[15px] ${it.done ? "line-through text-muted-foreground" : ""}`}>{it.name}</span>
                {!it.done && (
                  <span className="flex gap-1.5">
                    <ShopLink href={coupangSearchUrl(it.name)} label="쿠팡" />
                    <ShopLink href={kurlySearchUrl(it.name)} label="컬리" />
                  </span>
                )}
                <button
                  onClick={() => save(items.filter((x) => x.name !== it.name))}
                  aria-label={`${it.name} 지우기`}
                  className="w-8 h-8 text-muted-foreground hover:text-orange-ink"
                >
                  &times;
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-10">
        <h2 className="text-[17px] font-bold">{month}월 제철 장보기</h2>
        <p className="mt-1 text-sm text-muted-foreground">지금 가장 맛있고 값도 좋은 재료예요</p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {SEASONAL[month].map((name) => {
            const added = items.some((i) => i.name === name);
            return (
              <div key={name} className="rounded-2xl bg-orange-soft p-4">
                <span className="inline-block text-[11px] font-semibold bg-yellow text-foreground px-2 py-0.5 rounded-full">제철</span>
                <p className="mt-2 text-[17px] font-bold">{name}</p>
                <button
                  onClick={() => add(name)}
                  disabled={added}
                  className="mt-3 text-[13px] font-semibold text-purple disabled:text-muted-foreground"
                >
                  {added ? "담았어요" : "장볼 목록에 담기"}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <p className="mt-8 text-[12px] leading-relaxed text-muted-foreground">
        쿠팡·컬리 버튼은 각 쇼핑몰의 검색 결과로 연결돼요. 장볼 목록은 이 기기에만 저장돼요.
      </p>
    </main>
  );
}

function ShopLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="h-8 px-3 rounded-full border border-border text-[12px] font-semibold text-foreground flex items-center hover:border-orange/40 transition"
    >
      {label}
    </a>
  );
}
