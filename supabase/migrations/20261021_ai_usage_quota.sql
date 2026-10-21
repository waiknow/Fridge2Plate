-- AI 레시피 하루 사용 횟수 제한
-- subject: 'user:<uuid>' (로그인) / 'guest:<IP 해시>' (손님) / '__global__' (서비스 전체)

create table if not exists public.ai_usage (
  subject text not null,
  usage_date date not null,
  count integer not null default 0,
  primary key (subject, usage_date)
);

-- 정책(policy)을 두지 않아 anon/authenticated는 접근 불가, 서버(service_role)만 사용
alter table public.ai_usage enable row level security;

-- 서비스 전체 → 개인 순서로 1회 차감. 한도를 넘으면 차감하지 않고 거절
create or replace function public.consume_ai_quota(
  p_subject text,
  p_limit integer,
  p_global_limit integer
) returns jsonb
language plpgsql
set search_path = public
as $$
declare
  d date := (now() at time zone 'Asia/Seoul')::date;
  global_count integer;
  subject_count integer;
begin
  insert into ai_usage as u (subject, usage_date, count)
  values ('__global__', d, 1)
  on conflict (subject, usage_date)
    do update set count = u.count + 1
    where u.count < p_global_limit
  returning u.count into global_count;

  if global_count is null then
    return jsonb_build_object('allowed', false, 'reason', 'global');
  end if;

  insert into ai_usage as u (subject, usage_date, count)
  values (p_subject, d, 1)
  on conflict (subject, usage_date)
    do update set count = u.count + 1
    where u.count < p_limit
  returning u.count into subject_count;

  if subject_count is null then
    update ai_usage set count = count - 1
    where subject = '__global__' and usage_date = d;
    return jsonb_build_object('allowed', false, 'reason', 'user');
  end if;

  return jsonb_build_object('allowed', true, 'remaining', p_limit - subject_count);
end;
$$;

-- AI 호출 실패 시 차감한 1회를 되돌림
create or replace function public.refund_ai_quota(p_subject text)
returns void
language sql
set search_path = public
as $$
  update ai_usage set count = greatest(count - 1, 0)
  where usage_date = (now() at time zone 'Asia/Seoul')::date
    and subject in (p_subject, '__global__');
$$;

revoke all on function public.consume_ai_quota(text, integer, integer) from public, anon, authenticated;
revoke all on function public.refund_ai_quota(text) from public, anon, authenticated;
grant execute on function public.consume_ai_quota(text, integer, integer) to service_role;
grant execute on function public.refund_ai_quota(text) to service_role;
