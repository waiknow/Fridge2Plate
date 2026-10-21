import { createClient } from "@supabase/supabase-js";

// 서버 전용 클라이언트 (service_role 키 사용 — RLS를 우회하므로 API 라우트에서만 import)
export const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
