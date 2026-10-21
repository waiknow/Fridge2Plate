-- 유튜브 검색(캐시에 없을 때만) 횟수 제한: 서비스 전체 → IP 순서로 1회씩 차감, 넘으면 되돌리고 거절
-- 유튜브 API 하루 사용량(10,000 단위)을 한 사람이 다 써 버리는 것 방지 — ai_usage 테이블을 함께 사용
create or replace function public.consume_api_quota(
  p_subject text,
  p_limit integer,
  p_global_subject text,
  p_global_limit integer
) returns boolean
language plpgsql
set search_path = public
as $$
declare
  d date := (now() at time zone 'Asia/Seoul')::date;
  c integer;
begin
  insert into ai_usage as u (subject, usage_date, count)
  values (p_global_subject, d, 1)
  on conflict (subject, usage_date)
    do update set count = u.count + 1
    where u.count < p_global_limit
  returning u.count into c;

  if c is null then
    return false;
  end if;

  c := null;
  insert into ai_usage as u (subject, usage_date, count)
  values (p_subject, d, 1)
  on conflict (subject, usage_date)
    do update set count = u.count + 1
    where u.count < p_limit
  returning u.count into c;

  if c is null then
    update ai_usage set count = count - 1
    where subject = p_global_subject and usage_date = d;
    return false;
  end if;

  return true;
end;
$$;

revoke all on function public.consume_api_quota(text, integer, text, integer) from public, anon, authenticated;
grant execute on function public.consume_api_quota(text, integer, text, integer) to service_role;
