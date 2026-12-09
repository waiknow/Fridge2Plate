import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { USER_DAILY_LIMIT } from "@/lib/ai-quota";

// 마이 화면용 계정 API — 로그인한 본인(Bearer 토큰)만 다룬다.
// GET: 오늘 AI 레시피 남은 횟수 / DELETE: 회원 탈퇴 (계정 삭제, 기록은 FK cascade로 함께 삭제)

async function requireUser(request: NextRequest) {
  const auth = request.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return null;
  const { data } = await getSupabaseAdmin().auth.getUser(token);
  return data.user ?? null;
}

function todayKst() {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
}

export async function GET(request: NextRequest) {
  const user = await requireUser(request);
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { data, error } = await getSupabaseAdmin()
    .from("ai_usage")
    .select("count")
    .eq("subject", `user:${user.id}`)
    .eq("usage_date", todayKst())
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: "usage_unavailable" }, { status: 500 });
  }

  const used = data?.count ?? 0;
  return NextResponse.json({
    aiLimit: USER_DAILY_LIMIT,
    aiRemaining: Math.max(USER_DAILY_LIMIT - used, 0),
  });
}

export async function DELETE(request: NextRequest) {
  const user = await requireUser(request);
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const admin = getSupabaseAdmin();

  // 사용량 집계에 남은 사용자 ID 줄도 지운다 (실패해도 탈퇴는 진행)
  const { error: usageError } = await admin
    .from("ai_usage")
    .delete()
    .eq("subject", `user:${user.id}`);
  if (usageError) {
    console.error(JSON.stringify({
      severity: "ERROR",
      message: "account delete: ai_usage cleanup failed",
      event: "account_delete_usage_error",
      error: usageError.message,
    }));
  }

  // recipe_history는 auth.users를 on delete cascade로 참조하므로 함께 삭제된다
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) {
    console.error(JSON.stringify({
      severity: "ERROR",
      message: "account delete failed",
      event: "account_delete_error",
      error: error.message,
    }));
    return NextResponse.json({ error: "delete_failed" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
