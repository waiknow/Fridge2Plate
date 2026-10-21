import { createHmac } from "crypto";
import { NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export const USER_DAILY_LIMIT = 10;
export const GUEST_DAILY_LIMIT = 2;

// 서비스 전체 하루 상한 — Sonnet 5.5 기준 1회 약 0.02달러 × 15회 × 30일 ≈ 9달러 (30일 10달러 상한)
const GLOBAL_DAILY_LIMIT = Number(process.env.AI_GLOBAL_DAILY_LIMIT) || 15;

export type QuotaSubject = {
  key: string;
  limit: number;
  isGuest: boolean;
};

export type QuotaResult =
  | { allowed: true; remaining: number }
  | { allowed: false; reason: "user" | "global" };

function clientIp(request: NextRequest) {
  // Cloud Run 앞단(Google Front End)이 실제 접속 IP를 맨 뒤에 덧붙이므로 마지막 값을 사용
  const forwarded = request.headers.get("x-forwarded-for") || "";
  const parts = forwarded.split(",").map((s) => s.trim()).filter(Boolean);
  return parts.at(-1) || "unknown";
}

export async function resolveSubject(
  request: NextRequest,
): Promise<QuotaSubject> {
  const auth = request.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";

  if (token) {
    const { data } = await getSupabaseAdmin().auth.getUser(token);
    if (data.user) {
      return { key: `user:${data.user.id}`, limit: USER_DAILY_LIMIT, isGuest: false };
    }
  }

  // IP는 원문 대신 해시로만 저장
  const ipHash = createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY!)
    .update(clientIp(request))
    .digest("hex")
    .slice(0, 32);
  return { key: `guest:${ipHash}`, limit: GUEST_DAILY_LIMIT, isGuest: true };
}

export async function consumeQuota(subject: QuotaSubject): Promise<QuotaResult> {
  const { data, error } = await getSupabaseAdmin().rpc("consume_ai_quota", {
    p_subject: subject.key,
    p_limit: subject.limit,
    p_global_limit: GLOBAL_DAILY_LIMIT,
  });
  if (error) throw error;
  return data as QuotaResult;
}

// AI 호출이 실패하면 차감한 횟수를 돌려준다
export async function refundQuota(subject: QuotaSubject) {
  await getSupabaseAdmin().rpc("refund_ai_quota", { p_subject: subject.key });
}
