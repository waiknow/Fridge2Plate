-- 공개 키(anon)·로그인 사용자(authenticated)의 쓰기 권한 정리
-- Supabase MCP로 아래 3개 마이그레이션으로 나눠 적용함
-- (drop policy가 포함된 버전은 확인 창 문제로 적용이 취소되어, 정책은 삭제 대신 대상만 변경)

-- [revoke_public_write_grants]
-- 1) 레시피 테이블: 읽기 전용 (RLS 읽기 정책은 유지, 쓰기 권한 자체를 회수)
revoke insert, update, delete, truncate, references, trigger
  on public.recipes, public.ingredients, public.recipe_steps, public.nutrition
  from anon, authenticated;

-- 2) 유튜브 캐시: 공개 키 접근 권한 회수 (서버는 service_role로 접근)
revoke all on public.youtube_cache from anon, authenticated;

-- 3) RLS 자동 활성화용 이벤트 트리거 함수: 외부(REST)에서 직접 실행할 이유가 없음
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

-- [youtube_cache_policies_service_role_only]
-- 기존 정책은 이름과 달리 대상이 public(누구나)이었음 → service_role 전용으로 변경
alter policy "Allow public read" on public.youtube_cache to service_role;
alter policy "Allow service role insert" on public.youtube_cache to service_role;
alter policy "Allow service role update" on public.youtube_cache to service_role;

-- [revoke_ai_usage_grants]
-- 사용량 테이블: RLS(정책 없음)에 더해 테이블 권한도 회수
revoke all on public.ai_usage from anon, authenticated;
