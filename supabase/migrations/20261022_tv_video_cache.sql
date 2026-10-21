-- 방송(흑백요리사·냉장고를 부탁해) 공식 채널 레시피 영상 검색 결과 캐시
-- 재료 조합별로 7일 보관해 YouTube API 사용량(검색 1회 100 units)을 아낌. 서버(service_role)만 접근

create table if not exists public.tv_video_cache (
  query_key text primary key,
  videos jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.tv_video_cache enable row level security;
revoke all on public.tv_video_cache from anon, authenticated;
