-- 로그인 사용자의 레시피 조회 기록
-- 같은 레시피를 다시 보면 새 줄을 만들지 않고 viewed_at만 갱신 (user_id, source, recipe_key 고유)

create table if not exists public.recipe_history (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source text not null check (source in ('mfds', 'ai')),
  recipe_key text not null check (length(recipe_key) <= 64),
  name text not null check (length(name) <= 200),
  -- 목록 표시용 요약 + AI 레시피는 다시 열 수 있도록 내용 전체 (AI 레시피는 따로 저장되지 않음)
  snapshot jsonb not null default '{}'::jsonb check (pg_column_size(snapshot) <= 32768),
  ingredients text[] not null default '{}' check (cardinality(ingredients) <= 20),
  viewed_at timestamptz not null default now(),
  unique (user_id, source, recipe_key)
);

create index if not exists recipe_history_user_viewed_idx
  on public.recipe_history (user_id, viewed_at desc);

alter table public.recipe_history enable row level security;

-- 본인 기록만 조회·추가·갱신·삭제
create policy "recipe_history_select_own" on public.recipe_history
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "recipe_history_insert_own" on public.recipe_history
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "recipe_history_update_own" on public.recipe_history
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "recipe_history_delete_own" on public.recipe_history
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.recipe_history from anon;
grant select, insert, update, delete on public.recipe_history to authenticated;
