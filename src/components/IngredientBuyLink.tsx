// 부족한 재료 이름을 쿠팡으로 연결
// 쿠팡 파트너스 링크가 등록된 재료(src/data/coupang-partner-links.ts)는 수수료 링크, 나머지는 일반 검색
// 수수료 링크가 화면에 있으면 PartnerDisclosure로 공정위 표시 문구를 함께 보여야 함

import { PARTNER_ALIASES, PARTNER_LINKS } from "@/data/coupang-partner-links";

const SKIP = new Set(["물", "생수", "얼음", "얼음물"]);
const PARTNER_URL_RE = /^https:\/\/link\.coupang\.com\/[A-Za-z0-9/_-]+$/;

// "돼지고기(앞다리살 또는 목살)" → "돼지고기"
export function coupangKeyword(name: string) {
  return name.replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
}

export function coupangSearchUrl(name: string) {
  return `https://www.coupang.com/np/search?q=${encodeURIComponent(coupangKeyword(name))}`;
}

export function partnerUrl(name: string) {
  const keyword = coupangKeyword(name);
  const key = PARTNER_ALIASES[keyword] ?? PARTNER_ALIASES[keyword.replace(/ /g, "")] ?? keyword;
  const url = PARTNER_LINKS[key];
  return url && PARTNER_URL_RE.test(url) ? url : null;
}

export function hasPartnerLink(names: string[]) {
  return names.some((n) => partnerUrl(n) !== null);
}

export function PartnerDisclosure({ className = "" }: { className?: string }) {
  return (
    <p className={`text-[11px] leading-relaxed text-muted-foreground ${className}`}>
      이 서비스는 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.
    </p>
  );
}

export default function IngredientBuyLink({
  name,
  className = "",
}: {
  name: string;
  className?: string;
}) {
  const keyword = coupangKeyword(name);
  if (!keyword || SKIP.has(keyword)) {
    return <span className={className}>{name}</span>;
  }

  const partner = partnerUrl(name);

  return (
    <a
      href={partner ?? coupangSearchUrl(name)}
      target="_blank"
      // 수수료 링크는 검색엔진에 광고 링크로 알림
      rel={partner ? "sponsored noopener noreferrer" : "noopener noreferrer"}
      aria-label={`${name} 구매처 검색 (쿠팡, 새 창)`}
      title="구매처 검색"
      className={`underline decoration-dotted underline-offset-4 hover:text-orange-ink hover:decoration-solid transition ${className}`}
    >
      {name}
      <span aria-hidden className="inline-block ml-0.5 text-[0.7em] align-super no-underline">↗</span>
    </a>
  );
}
