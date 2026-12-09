// 서비스 운영 정보 — 마이 화면, 개인정보처리방침, 이용약관에서 함께 쓴다.
// 빈 값은 화면에 "(작성 필요)"로 표시된다. 공개 전에 운영자가 채워야 한다.

export const APP_VERSION = "0.1.0";

export const OPERATOR_NAME = "wAIknow"; // 운영자(개인 또는 사업자) 이름
export const CONTACT_EMAIL = "hello@waiknow.com"; // 문의·개인정보 보호책임자 연락 메일

export const POLICY_EFFECTIVE_DATE = "2026-12-09";

export function orTodo(value: string) {
  return value || "(작성 필요)";
}
