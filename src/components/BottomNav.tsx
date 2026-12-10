"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useHomeNavVisible } from "@/lib/nav-visibility";

const S = { fill: "none", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const tabs = [
  {
    key: "home",
    label: "홈",
    href: "/",
    icon: (
      <svg viewBox="0 0 24 24" {...S} className="w-[22px] h-[22px]">
        <path d="M4 10.2L12 4l8 6.2V19a1 1 0 01-1 1h-4.5v-5.5h-5V20H5a1 1 0 01-1-1z" />
      </svg>
    ),
  },
  {
    key: "shop",
    label: "장보기",
    href: "/shop",
    icon: (
      <svg viewBox="0 0 24 24" {...S} className="w-[22px] h-[22px]">
        <path d="M3.5 5h2l2 10.5h10l2-7.5H7" />
        <circle cx="9.5" cy="19" r="1.3" />
        <circle cx="16.5" cy="19" r="1.3" />
      </svg>
    ),
  },
  {
    key: "search",
    label: "재료 검색",
    href: "/search",
    icon: (
      <svg viewBox="0 0 24 24" {...S} className="w-[22px] h-[22px]">
        <circle cx="11" cy="11" r="6.5" />
        <path d="M20 20l-4.2-4.2" />
      </svg>
    ),
  },
  {
    key: "book",
    label: "레시피북",
    href: "/book",
    icon: (
      <svg viewBox="0 0 24 24" {...S} className="w-[22px] h-[22px]">
        <path d="M5 4.5h10.5A2.5 2.5 0 0118 7v12.5H7.5A2.5 2.5 0 015 17z" />
        <path d="M5 17a2.5 2.5 0 012.5-2.5H18" />
        <path d="M9 8.5h5" />
      </svg>
    ),
  },
  {
    key: "my",
    label: "마이",
    href: "/my",
    icon: (
      <svg viewBox="0 0 24 24" {...S} className="w-[22px] h-[22px]">
        <circle cx="12" cy="8.5" r="3.8" />
        <path d="M4.5 20c.9-3.6 3.9-5.5 7.5-5.5s6.6 1.9 7.5 5.5" />
      </svg>
    ),
  },
] as const;

function resolveActive(pathname: string): string {
  if (pathname.startsWith("/shop")) return "shop";
  if (pathname.startsWith("/search") || pathname.startsWith("/recipes")) return "search";
  if (pathname.startsWith("/book") || pathname.startsWith("/history")) return "book";
  if (["/my", "/privacy", "/terms", "/admin"].some((p) => pathname.startsWith(p))) return "my";
  return "home";
}

export default function BottomNav() {
  const pathname = usePathname();
  const active = resolveActive(pathname);
  const homeNavVisible = useHomeNavVisible();

  // 첫 화면의 인트로·로그인 단계에서는 숨긴다
  if (pathname === "/" && !homeNavVisible) return null;

  return (
    <nav className="bottom-nav" aria-label="주 메뉴">
      {tabs.map((tab) => {
        const isActive = tab.key === active;
        return (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={isActive ? "page" : undefined}
            className={`flex-1 h-[54px] flex flex-col items-center justify-center gap-[3px] rounded-full transition-colors duration-200 ${
              isActive ? "bg-orange text-foreground" : "text-[#9b978c] active:bg-muted"
            }`}
          >
            <span className="stroke-current">{tab.icon}</span>
            <span className={`text-[11px] leading-none tracking-[-0.02em] ${isActive ? "font-bold" : "font-medium"}`}>
              {tab.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
