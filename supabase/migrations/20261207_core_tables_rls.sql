-- 코어 레시피 테이블에 RLS 활성화 + 읽기 전용 정책
-- 이미 RLS가 켜져 있으면 enable은 무시됨 (에러 없음)
-- 쓰기 권한은 tighten_permissions.sql에서 이미 회수됨

alter table public.recipes enable row level security;
alter table public.ingredients enable row level security;
alter table public.recipe_steps enable row level security;
alter table public.nutrition enable row level security;

create policy "public_read" on public.recipes for select using (true);
create policy "public_read" on public.ingredients for select using (true);
create policy "public_read" on public.recipe_steps for select using (true);
create policy "public_read" on public.nutrition for select using (true);
