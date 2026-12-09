import { createHmac, randomUUID, timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export const USER_DAILY_LIMIT = 10;
// 체험판(로그인 없이): 기기(브라우저)당 하루 2회, 같은 IP에서는 하루 20회까지
export const GUEST_DAILY_LIMIT = 2;
const GUEST_IP_DAILY_LIMIT = 20;

// 서비스 전체 하루 상한 — 모델 Claude Haiku 5.5 (2026-12-08부터).
// Sonnet 5.5 때 실측 1회 약 0.027달러였고 Haiku 5.5 단가는 그 20분의 1이라 1회 약 0.0014달러로 추정
// → 15회 × 30일 ≈ 0.6달러. 한도는 비용보다 남용 방지 목적으로 유지
const GLOBAL_DAILY_LIMIT = Number(process.env.AI_GLOBAL_DAILY_LIMIT) || 15;

const DEVICE_COOKIE = "f2p_device";

export type QuotaSubject = {
  key: string;
  limit: number;
  isGuest: boolean;
  // 로그인 사용자일 때 (승인 여부 확인용)
  user?: User;
  ipKey?: string;
  // 처음 온 기기라면 응답에 심어 줄 기기 ID 쿠키 값
  newDeviceCookie?: string;
};

export type QuotaResult =
  | { allowed: true; remaining: number }
  | { allowed: false; reason: "user" | "ip" | "global" };

function hmac(value: string) {
  return createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY!)
    .update(value)
    .digest("hex")
    .slice(0, 32);
}

function clientIp(request: NextRequest) {
  // Cloud Run 앞단(Google Front End)이 실제 접속 IP를 맨 뒤에 덧붙이므로 마지막 값을 사용
  const forwarded = request.headers.get("x-forwarded-for") || "";
  const parts = forwarded.split(",").map((s) => s.trim()).filter(Boolean);
  return parts.at(-1) || "unknown";
}

export function ipSubject(request: NextRequest, prefix: string) {
  return `${prefix}:${hmac(clientIp(request))}`;
}

// 쿠키 값 "<기기ID>.<서명>" — 서명이 맞을 때만 기기 ID로 인정 (임의로 바꿔 횟수를 늘리는 것 방지)
function readDeviceId(request: NextRequest) {
  const [id, sig] = (request.cookies.get(DEVICE_COOKIE)?.value || "").split(".");
  if (!id || !sig) return null;
  const expected = Buffer.from(hmac(`device:${id}`));
  const actual = Buffer.from(sig);
  return expected.length === actual.length && timingSafeEqual(expected, actual)
    ? id
    : null;
}

export async function resolveSubject(
  request: NextRequest,
): Promise<QuotaSubject> {
  const auth = request.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";

  if (token) {
    const { data, error } = await getSupabaseAdmin().auth.getUser(token);
    if (data.user) {
      return { key: `user:${data.user.id}`, limit: USER_DAILY_LIMIT, isGuest: false, user: data.user };
    }
    if (error) {
      throw new Error(`auth_error:${error.message}`);
    }
  }

  let deviceId = readDeviceId(request);
  let newDeviceCookie: string | undefined;
  if (!deviceId) {
    deviceId = randomUUID();
    newDeviceCookie = `${deviceId}.${hmac(`device:${deviceId}`)}`;
  }

  return {
    key: `device:${deviceId}`,
    limit: GUEST_DAILY_LIMIT,
    isGuest: true,
    // IP는 원문 대신 해시로만 저장
    ipKey: ipSubject(request, "guest-ip"),
    newDeviceCookie,
  };
}

export function attachDeviceCookie<T>(
  response: NextResponse<T>,
  subject: QuotaSubject,
) {
  if (subject.newDeviceCookie) {
    response.cookies.set(DEVICE_COOKIE, subject.newDeviceCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return response;
}

export async function consumeQuota(subject: QuotaSubject): Promise<QuotaResult> {
  const { data, error } = await getSupabaseAdmin().rpc("consume_ai_quota_v2", {
    p_subject: subject.key,
    p_limit: subject.limit,
    p_global_limit: GLOBAL_DAILY_LIMIT,
    p_ip_subject: subject.ipKey ?? null,
    p_ip_limit: subject.ipKey ? GUEST_IP_DAILY_LIMIT : null,
  });
  if (error) throw error;
  return data as QuotaResult;
}

// AI 호출이 실패하면 차감한 횟수를 돌려준다
export async function refundQuota(subject: QuotaSubject) {
  const { error } = await getSupabaseAdmin().rpc("refund_ai_quota_v2", {
    p_subject: subject.key,
    p_ip_subject: subject.ipKey ?? null,
  });
  if (error) {
    console.error(JSON.stringify({
      severity: "ERROR",
      message: "ai_quota refund failed",
      event: "ai_quota_refund_error",
      subject: subject.key,
      error: error.message,
    }));
  }
}

// 유튜브 검색처럼 외부 API 하루 사용량이 정해진 기능의 횟수 제한 (서비스 전체 → IP 순서)
export async function consumeApiQuota(
  request: NextRequest,
  name: string,
  ipLimit: number,
  globalLimit: number,
) {
  const { data, error } = await getSupabaseAdmin().rpc("consume_api_quota", {
    p_subject: ipSubject(request, `${name}-ip`),
    p_limit: ipLimit,
    p_global_subject: `${name}:__global__`,
    p_global_limit: globalLimit,
  });
  return !error && data === true;
}
