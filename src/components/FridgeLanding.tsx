"use client";

import { useState, useRef } from "react";
import Image from "next/image";

export default function FridgeLanding({
  children,
  initialOpen = false,
}: {
  children: React.ReactNode;
  initialOpen?: boolean;
}) {
  const [phase, setPhase] = useState<"idle" | "video" | "open">(
    initialOpen ? "open" : "idle",
  );
  const videoRef = useRef<HTMLVideoElement>(null);

  if (phase === "open") {
    return (
      <div className="animate-fade-in w-full max-w-2xl mx-auto px-4">
        {children}
      </div>
    );
  }

  if (phase === "video") {
    return (
      <div className="flex flex-col items-center justify-center min-h-[80vh] px-4">
        <video
          ref={videoRef}
          src="/fridge-intro.mp4"
          autoPlay
          muted
          playsInline
          onEnded={() => setPhase("open")}
          onClick={() => setPhase("open")}
          className="w-full max-w-3xl rounded-2xl cursor-pointer"
        />
        <button
          onClick={() => setPhase("open")}
          className="mt-4 text-muted-foreground text-sm hover:text-foreground transition-colors"
        >
          건너뛰기
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-[80vh] px-4">
      <h1 className="text-3xl md:text-5xl font-black text-center mb-2">
        냉장고를 털어라
      </h1>
      <p className="text-muted-foreground text-center mb-10 text-xs md:text-sm tracking-[0.15em] font-light">
        CLEARFRIDGE
      </p>

      <button
        onClick={() => setPhase("video")}
        className="group relative cursor-pointer transition-transform hover:scale-105 active:scale-95 focus:outline-none"
        aria-label="냉장고 열기"
      >
        <div className="relative w-[320px] h-[320px] md:w-[430px] md:h-[430px]">
          <Image
            src="/fridge-illustration.png"
            alt="냉장고"
            fill
            className="object-contain drop-shadow-2xl group-hover:drop-shadow-[0_0_30px_rgba(212,96,58,0.25)] transition-all duration-300"
            priority
          />
        </div>

        <p className="mt-6 text-muted-foreground text-sm animate-bounce-slow">
          냉장고를 클릭해서 열어보세요
        </p>
      </button>
    </div>
  );
}
