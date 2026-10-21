import { createClient, SupabaseClient } from "@supabase/supabase-js";

// 서버 전용 클라이언트 (service_role 키 사용 — RLS를 우회하므로 API 라우트에서만 import)
// 키는 실행 시점에만 주입되므로, 빌드 중에 만들어지지 않도록 처음 사용할 때 생성
let client: SupabaseClient | null = null;

export function getSupabaseAdmin() {
  if (!client) {
    client = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
  }
  return client;
}
