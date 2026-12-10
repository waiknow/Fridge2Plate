-- 방송 셰프 공식 유튜브 채널의 영상 목록 (제목·채널만 저장, 영상 내용은 복사하지 않음)
-- 하루 한 번 /api/cron/sync-chef-videos 가 채널별 최신 영상을 받아 채운다.
-- 서버(서비스 키)에서만 읽고 쓴다: RLS를 켜고 정책을 두지 않아 브라우저(anon·authenticated)는 접근 불가.
create table if not exists public.chef_videos (
  video_id text primary key,
  channel_id text not null,
  channel text not null,
  program text not null,
  cuisine text not null,
  title text not null,
  published_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists chef_videos_channel_idx on public.chef_videos (channel_id);

alter table public.chef_videos enable row level security;
revoke all on public.chef_videos from anon, authenticated;
