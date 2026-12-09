"use client";

import { usePathname, useRouter } from "next/navigation";
import { useHomeNavVisible } from "@/lib/nav-visibility";

const tabs = [
  {
    key: "home",
    label: "홈",
    href: "/",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
        <path d="M3 9.5L12 3l9 6.5V20a1 1 0 01-1 1H4a1 1 0 01-1-1z" />
      </svg>
    ),
  },
  {
    key: "my",
    label: "마이",
    href: "/my",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21v-1a6 6 0 0112 0v1" />
      </svg>
    ),
  },
] as const;

function resolveActive(pathname: string): string {
  // 기록(/history)·약관 화면은 마이에서 들어가므로 마이 탭으로 표시, 나머지(검색 결과·레시피 상세)는 홈
  if (["/my", "/history", "/privacy", "/terms", "/admin"].includes(pathname)) return "my";
  return "home";
}

export default function BottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const active = resolveActive(pathname);
  const homeNavVisible = useHomeNavVisible();

  if (pathname === "/" && !homeNavVisible) return null;

  return (
    <nav className="bottom-nav" aria-label="main navigation">
      {tabs.map((tab) => {
        const isActive = tab.key === active;
        return (
          <button
            key={tab.key}
            onClick={() => router.push(tab.href)}
            className={`flex flex-col items-center gap-[2px] border-none cursor-pointer transition-all duration-300 ease-out ${
              isActive
                ? "bg-primary text-primary-foreground px-5 py-2 rounded-full scale-105 shadow-sm"
                : "bg-transparent px-3 py-2 rounded-full hover:bg-black/5 active:scale-95"
            }`}
          >
            <span
              className={`leading-none transition-transform stroke-current ${
                isActive ? "scale-110 stroke-primary-foreground" : "stroke-muted-foreground"
              }`}
            >
              {tab.icon}
            </span>
            <span
              className={`text-[9px] font-bold tracking-tight ${
                isActive ? "text-primary-foreground" : "text-muted-foreground"
              }`}
            >
              {tab.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
