// 부족한 재료 이름을 쿠팡 검색 결과로 연결 (제휴 링크 아님 — 쿠팡 파트너스 전환 시 coupangSearchUrl만 교체)
// 화면에는 "쿠팡"을 직접 노출하지 않고 재료 이름에 밑줄 링크만 표시

const SKIP = new Set(["물", "생수", "얼음", "얼음물"]);

// "돼지고기(앞다리살 또는 목살)" → "돼지고기"
export function coupangKeyword(name: string) {
  return name.replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
}

export function coupangSearchUrl(name: string) {
  return `https://www.coupang.com/np/search?q=${encodeURIComponent(coupangKeyword(name))}`;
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

  return (
    <a
      href={coupangSearchUrl(name)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${name} 구매처 검색 (쿠팡, 새 창)`}
      title="구매처 검색"
      className={`underline decoration-dotted underline-offset-4 hover:text-primary hover:decoration-solid transition ${className}`}
    >
      {name}
      <span aria-hidden className="inline-block ml-0.5 text-[0.7em] align-super no-underline">↗</span>
    </a>
  );
}
