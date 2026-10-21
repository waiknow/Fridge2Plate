-- 공개 키(anon)·로그인 사용자(authenticated)의 쓰기 권한 정리

-- 1) 레시피 테이블: 읽기 전용 (RLS 읽기 정책은 유지, 쓰기 권한 자체를 회수)
revoke insert, update, delete, truncate, references, trigger
  on public.recipes, public.ingredients, public.recipe_steps, public.nutrition
  from anon, authenticated;

-- 2) 유튜브 캐시: 서버(service_role)만 읽고 씀
--    기존 정책은 이름과 달리 대상이 public(누구나)이라 누구나 쓰기 가능했음
drop policy if exists "Allow public read" on public.youtube_cache;
drop policy if exists "Allow service role insert" on public.youtube_cache;
drop policy if exists "Allow service role update" on public.youtube_cache;
revoke all on public.youtube_cache from anon, authenticated;

-- 3) RLS 자동 활성화용 이벤트 트리거 함수: 외부(REST)에서 직접 실행할 이유가 없음
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
