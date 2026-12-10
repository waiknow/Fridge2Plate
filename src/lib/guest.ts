// 체험판(로그인 없이) 이용 기록과 기기 저장 공간 접근을 한곳에 모은다.
// 사파리 사생활 보호 모드·일부 앱 내장 브라우저는 저장 공간 접근을 막아 오류를 내므로 오류를 삼킨다.
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

export const GUEST_MAX_SEARCHES = 2;

export const store = {
  get(key: string): string | null {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string) {
    try {
      window.localStorage.setItem(key, value);
    } catch {}
  },
};

export function todayKey() {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
}

export function readGuestCount() {
  if (store.get("guestSearchDate") !== todayKey()) {
    store.set("guestSearchDate", todayKey());
    store.set("guestSearchCount", "0");
  }
  return parseInt(store.get("guestSearchCount") || "0", 10) || 0;
}

export function isGuestUsed() {
  return store.get("guestUsed") === "true";
}

// 로그인 확인이 오래 걸리거나 실패하면 "로그인 안 됨"으로 보고 진행 (빈 화면 방지)
export async function getSessionSafe(): Promise<Session | null> {
  try {
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000));
    const check = supabase.auth.getSession().then(({ data }) => data.session);
    return await Promise.race([check, timeout]);
  } catch {
    return null;
  }
}

// 최근에 검색한 재료 (이 기기에만 저장)
const RECENT_KEY = "recentIngredients";
export function readRecentIngredients(): string[] {
  try {
    const v = JSON.parse(store.get(RECENT_KEY) || "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 12) : [];
  } catch {
    return [];
  }
}
export function saveRecentIngredients(items: string[]) {
  const merged = [...items, ...readRecentIngredients().filter((i) => !items.includes(i))].slice(0, 12);
  store.set(RECENT_KEY, JSON.stringify(merged));
}
