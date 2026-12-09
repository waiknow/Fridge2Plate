-- 관리자 승인제: 로그인(가입)한 사용자는 관리자가 승인해야 AI 레시피 등을 쓸 수 있다.
-- 초대코드(INVITE_CODE) 방식을 대체한다. 관리자 판별은 서버 코드(ADMIN_EMAILS)에서 한다.

create table if not exists public.user_approvals (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text,
  provider text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  requested_at timestamptz not null default now(),
  decided_at timestamptz
);

create index if not exists user_approvals_status_idx
  on public.user_approvals (status, requested_at desc);

alter table public.user_approvals enable row level security;

-- 본인 승인 상태만 조회. 추가·변경은 서버(service_role)와 아래 트리거만
create policy "user_approvals_select_own" on public.user_approvals
  for select to authenticated using ((select auth.uid()) = user_id);

revoke all on public.user_approvals from anon, authenticated;
grant select on public.user_approvals to authenticated;

-- 새로 가입하면 '승인 대기' 줄을 자동으로 만든다 (함수는 Data API에 노출되지 않는 private 스키마에)
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.handle_new_user_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_approvals (user_id, email, display_name, provider)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', new.raw_user_meta_data ->> 'nickname'),
    new.raw_app_meta_data ->> 'provider'
  )
  on conflict (user_id) do nothing;
  return new;
end;
$$;

revoke execute on function private.handle_new_user_approval() from public, anon, authenticated;

create trigger on_auth_user_created_approval
  after insert on auth.users
  for each row execute function private.handle_new_user_approval();

-- 기존 가입자는 모두 '승인 대기'로 시작 (2026-12-09 결정)
insert into public.user_approvals (user_id, email, display_name, provider, requested_at)
select
  u.id,
  u.email,
  coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', u.raw_user_meta_data ->> 'nickname'),
  u.raw_app_meta_data ->> 'provider',
  u.created_at
from auth.users u
on conflict (user_id) do nothing;
