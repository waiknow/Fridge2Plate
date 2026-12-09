import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

// 하루 한 번 Vercel 예약 작업(vercel.json crons)이 호출한다.
// AI·외부 API 이용 횟수 기록(ai_usage)을 30일 보관 후 삭제 — 개인정보처리방침 3항과 맞춘다.
const RETENTION_DAYS = 30;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const cutoff = new Date(Date.now() - RETENTION_DAYS * 86400000).toLocaleDateString("sv-SE", {
    timeZone: "Asia/Seoul",
  });

  const { count, error } = await getSupabaseAdmin()
    .from("ai_usage")
    .delete({ count: "exact" })
    .lt("usage_date", cutoff);

  if (error) {
    console.error(JSON.stringify({
      severity: "ERROR",
      message: "ai_usage cleanup failed",
      event: "usage_cleanup_error",
      error: error.message,
    }));
    return NextResponse.json({ error: "cleanup_failed" }, { status: 500 });
  }

  console.log(JSON.stringify({ message: "ai_usage cleanup", event: "usage_cleanup", deleted: count, before: cutoff }));
  return NextResponse.json({ deleted: count, before: cutoff });
}
