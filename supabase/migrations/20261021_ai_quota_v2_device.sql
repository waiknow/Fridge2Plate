-- 체험판(손님) 사용량: 기기 ID 기준 + 같은 IP 상한
-- 서비스 전체 → IP(선택) → 개인(로그인 사용자 또는 기기) 순서로 1회씩 차감, 하나라도 넘으면 앞에서 차감한 것을 되돌리고 거절
-- 기존 consume_ai_quota / refund_ai_quota는 배포 전 버전이 쓰므로 유지

create or replace function public.consume_ai_quota_v2(
  p_subject text,
  p_limit integer,
  p_global_limit integer,
  p_ip_subject text default null,
  p_ip_limit integer default null
) returns jsonb
language plpgsql
set search_path = public
as $$
declare
  d date := (now() at time zone 'Asia/Seoul')::date;
  c integer;
begin
  insert into ai_usage as u (subject, usage_date, count)
  values ('__global__', d, 1)
  on conflict (subject, usage_date)
    do update set count = u.count + 1
    where u.count < p_global_limit
  returning u.count into c;

  if c is null then
    return jsonb_build_object('allowed', false, 'reason', 'global');
  end if;

  if p_ip_subject is not null then
    c := null;
    insert into ai_usage as u (subject, usage_date, count)
    values (p_ip_subject, d, 1)
    on conflict (subject, usage_date)
      do update set count = u.count + 1
      where u.count < p_ip_limit
    returning u.count into c;

    if c is null then
      update ai_usage set count = count - 1
      where subject = '__global__' and usage_date = d;
      return jsonb_build_object('allowed', false, 'reason', 'ip');
    end if;
  end if;

  c := null;
  insert into ai_usage as u (subject, usage_date, count)
  values (p_subject, d, 1)
  on conflict (subject, usage_date)
    do update set count = u.count + 1
    where u.count < p_limit
  returning u.count into c;

  if c is null then
    -- 앞에서 차감한 서비스 전체(와 IP)를 1씩 되돌림
    update ai_usage set count = count - 1
    where usage_date = d
      and subject in ('__global__', coalesce(p_ip_subject, '__global__'));
    return jsonb_build_object('allowed', false, 'reason', 'user');
  end if;

  return jsonb_build_object('allowed', true, 'remaining', p_limit - c);
end;
$$;

create or replace function public.refund_ai_quota_v2(
  p_subject text,
  p_ip_subject text default null
) returns void
language sql
set search_path = public
as $$
  update ai_usage set count = greatest(count - 1, 0)
  where usage_date = (now() at time zone 'Asia/Seoul')::date
    and subject in (p_subject, '__global__', coalesce(p_ip_subject, p_subject));
$$;

revoke all on function public.consume_ai_quota_v2(text, integer, integer, text, integer) from public, anon, authenticated;
revoke all on function public.refund_ai_quota_v2(text, text) from public, anon, authenticated;
grant execute on function public.consume_ai_quota_v2(text, integer, integer, text, integer) to service_role;
grant execute on function public.refund_ai_quota_v2(text, text) to service_role;
