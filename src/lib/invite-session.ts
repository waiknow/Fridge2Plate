import { createHmac, timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";

const COOKIE_NAME = "f2p_invite";
const MAX_AGE = 60 * 60 * 24 * 90; // 90일

function hmac(value: string) {
  return createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY!)
    .update(value)
    .digest("hex")
    .slice(0, 32);
}

export function setInviteSession(response: NextResponse) {
  const ts = String(Date.now());
  const sig = hmac(`invite:${ts}`);
  response.cookies.set(COOKIE_NAME, `${ts}.${sig}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
  return response;
}

export function hasValidInviteSession(request: NextRequest): boolean {
  const raw = request.cookies.get(COOKIE_NAME)?.value;
  if (!raw) return false;
  const [ts, sig] = raw.split(".");
  if (!ts || !sig) return false;
  const expected = Buffer.from(hmac(`invite:${ts}`));
  const actual = Buffer.from(sig);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
