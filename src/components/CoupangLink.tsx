// 부족한 재료를 쿠팡 검색 결과로 연결 (제휴 링크 아님 — 쿠팡 파트너스 전환 시 coupangSearchUrl만 교체)

const SKIP = new Set(["물", "생수", "얼음", "얼음물"]);

// "돼지고기(앞다리살 또는 목살)" → "돼지고기"
export function coupangKeyword(name: string) {
  return name.replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
}

export function coupangSearchUrl(name: string) {
  return `https://www.coupang.com/np/search?q=${encodeURIComponent(coupangKeyword(name))}`;
}

export default function CoupangLink({ name }: { name: string }) {
  const keyword = coupangKeyword(name);
  if (!keyword || SKIP.has(keyword)) return null;

  return (
    <a
      href={coupangSearchUrl(name)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${keyword} 쿠팡에서 찾기 (새 창)`}
      className="inline-flex items-center gap-1 flex-shrink-0 text-xs px-2 py-1 rounded-lg border border-border bg-card text-card-foreground hover:border-primary hover:text-primary transition"
    >
      🛒 쿠팡
    </a>
  );
}
