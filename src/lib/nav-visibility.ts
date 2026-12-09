import { useSyncExternalStore } from "react";

// 메인("/")에서 하단 탭을 보여 줄지 여부.
// 초대 확인·인트로 영상·소개·로그인 단계에서는 숨기고, 메인 화면에 들어간 뒤(로그인 또는 체험판)부터 보인다.
let homeNavVisible = false;
const listeners = new Set<() => void>();

export function setHomeNavVisible(visible: boolean) {
  if (homeNavVisible === visible) return;
  homeNavVisible = visible;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useHomeNavVisible() {
  return useSyncExternalStore(
    subscribe,
    () => homeNavVisible,
    () => false,
  );
}
