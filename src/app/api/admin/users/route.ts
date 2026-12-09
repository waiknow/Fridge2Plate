import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { isAdmin, userFromRequest } from "@/lib/approval";

// 관리자 전용: 가입자 목록 조회(GET), 승인·거절·대기로 되돌리기(POST)

async function requireAdmin(request: NextRequest) {
  const user = await userFromRequest(request);
  return user && isAdmin(user) ? user : null;
}

export async function GET(request: NextRequest) {
  if (!(await requireAdmin(request))) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const { data, error } = await getSupabaseAdmin()
    .from("user_approvals")
    .select("user_id, email, display_name, provider, status, requested_at, decided_at")
    .order("requested_at", { ascending: false })
    .limit(500);
  if (error) {
    return NextResponse.json({ error: "list_failed" }, { status: 500 });
  }
  return NextResponse.json({ users: data });
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUSES = ["pending", "approved", "rejected"] as const;

export async function POST(request: NextRequest) {
  if (!(await requireAdmin(request))) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const body = await request.json().catch(() => null);
  const userId = body?.userId;
  const status = body?.status;
  if (typeof userId !== "string" || !UUID_RE.test(userId) || !STATUSES.includes(status)) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const { data, error } = await getSupabaseAdmin()
    .from("user_approvals")
    .update({ status, decided_at: status === "pending" ? null : new Date().toISOString() })
    .eq("user_id", userId)
    .select("user_id, status, decided_at")
    .maybeSingle();
  if (error) {
    return NextResponse.json({ error: "update_failed" }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  return NextResponse.json({ user: data });
}
