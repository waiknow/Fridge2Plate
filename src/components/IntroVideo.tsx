"use client";

import { useEffect, useRef } from "react";

// 첫 방문 인트로 영상.
// 아이폰 저전력 모드·카카오톡 내장 브라우저 등에서는 자동 재생이 막힐 수 있으므로
// 재생 실패·오류·멈춤 어느 경우에도 다음 화면으로 넘어가게 한다 (까만 화면에 갇히지 않게).
const START_TIMEOUT_MS = 3000; // 이 시간 안에 재생이 시작되지 않으면 넘어감
const STALL_TIMEOUT_MS = 4000; // 재생 중 이 시간 동안 진행이 없으면 넘어감
const MAX_DURATION_MS = 12000; // 어떤 경우에도 이 시간이 지나면 넘어감

export default function IntroVideo({ onComplete }: { onComplete: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const doneRef = useRef(false);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    let stallTimer: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      if (doneRef.current) return;
      doneRef.current = true;
      onComplete();
    };
    const resetStall = () => {
      clearTimeout(stallTimer);
      stallTimer = setTimeout(finish, STALL_TIMEOUT_MS);
    };

    const startTimer = setTimeout(() => {
      if (el.paused || el.currentTime === 0) finish();
    }, START_TIMEOUT_MS);
    const maxTimer = setTimeout(finish, MAX_DURATION_MS);

    el.addEventListener("timeupdate", resetStall);
    el.addEventListener("ended", finish);
    el.addEventListener("error", finish);

    // 속도 변경이 안 되는 브라우저가 있어도 재생은 계속 시도
    try {
      el.playbackRate = 1.4;
    } catch {}

    // 소리 있게 먼저 시도 → 막히면 소리 없이 → 그래도 막히면 바로 넘어감
    el.muted = false;
    el.play().catch((err: DOMException) => {
      if (err?.name === "AbortError") return;
      el.muted = true;
      el.play().catch(finish);
    });

    return () => {
      clearTimeout(startTimer);
      clearTimeout(maxTimer);
      clearTimeout(stallTimer);
      el.removeEventListener("timeupdate", resetStall);
      el.removeEventListener("ended", finish);
      el.removeEventListener("error", finish);
    };
  }, [onComplete]);

  return (
    <div className="fixed inset-0 z-30 bg-black flex items-center justify-center">
      <video
        ref={videoRef}
        src="/open.mp4"
        playsInline
        preload="auto"
        className="w-full h-full object-cover"
      />
      <button
        type="button"
        onClick={() => {
          if (doneRef.current) return;
          doneRef.current = true;
          videoRef.current?.pause();
          onComplete();
        }}
        className="absolute right-4 bottom-[max(1.5rem,env(safe-area-inset-bottom))] px-4 py-2 rounded-full bg-white/20 text-white text-sm font-medium border border-white/30 active:scale-95 transition"
      >
        건너뛰기
      </button>
    </div>
  );
}
