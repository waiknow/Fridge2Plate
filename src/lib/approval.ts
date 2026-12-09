import type { User } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

// 관리자 승인제 (서버 전용). 관리자는 ADMIN_EMAILS(쉼표 구분) 또는 기본값 계정이며 항상 승인된 것으로 본다.
export type ApprovalStatus = "pending" | "approved" | "rejected";

const DEFAULT_ADMIN_EMAILS = ["hello@waiknow.com"];

function adminEmails() {
  const fromEnv = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return fromEnv.length > 0 ? fromEnv : DEFAULT_ADMIN_EMAILS;
}

// 로그인 서비스가 확인한 이메일일 때만 관리자로 인정
export function isAdmin(user: User) {
  const email = (user.email || "").toLowerCase();
  return !!email && !!user.email_confirmed_at && adminEmails().includes(email);
}

export async function getApprovalStatus(user: User): Promise<ApprovalStatus> {
  if (isAdmin(user)) return "approved";

  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from("user_approvals")
    .select("status")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) throw error;
  if (data) return data.status as ApprovalStatus;

  // 트리거가 만들지 못한 경우를 대비해 대기 줄을 만든다
  const m = user.user_metadata || {};
  await admin.from("user_approvals").upsert(
    {
      user_id: user.id,
      email: user.email ?? null,
      display_name: (m.full_name || m.name || m.nickname || null) as string | null,
      provider: (user.app_metadata?.provider as string) ?? null,
    },
    { onConflict: "user_id", ignoreDuplicates: true },
  );
  return "pending";
}

export async function userFromRequest(request: Request): Promise<User | null> {
  const auth = request.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return null;
  const { data } = await getSupabaseAdmin().auth.getUser(token);
  return data.user ?? null;
}
