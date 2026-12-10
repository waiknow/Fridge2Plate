// 월별 제철 식재료 (해양수산부·농촌진흥청 제철 정보 기준으로 대표 품목만)
export const SEASONAL: Record<number, string[]> = {
  1: ["굴", "대구", "시금치", "귤"],
  2: ["꼬막", "달래", "냉이", "딸기"],
  3: ["주꾸미", "냉이", "쑥", "딸기"],
  4: ["바지락", "두릅", "취나물", "참나물"],
  5: ["멍게", "마늘종", "완두콩", "참외"],
  6: ["매실", "감자", "애호박", "오이"],
  7: ["전복", "옥수수", "가지", "수박"],
  8: ["장어", "복숭아", "고추", "토마토"],
  9: ["전어", "대하", "버섯", "포도"],
  10: ["꽃게", "고구마", "배", "사과"],
  11: ["굴", "무", "배추", "유자"],
  12: ["굴", "꼬막", "무", "귤"],
};

export function currentMonth() {
  return new Date().getMonth() + 1;
}

// 목록에서 n개를 무작위로 고른다 (페이지를 열 때마다 바뀜)
export function pickRandom<T>(list: T[], n: number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}

// 쇼핑몰 검색 결과로 바로 가는 주소 (제휴 링크 아님)
export function coupangSearchUrl(item: string) {
  return `https://www.coupang.com/np/search?q=${encodeURIComponent(item)}`;
}
export function kurlySearchUrl(item: string) {
  return `https://www.kurly.com/search?sword=${encodeURIComponent(item)}`;
}
