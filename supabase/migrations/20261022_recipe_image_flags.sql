-- 식약처 원본 데이터의 잘못된 사진 관리
-- 1) 서비스에서 숨김 (hide_main: 대표 사진, hide_steps: 숨길 조리 단계 번호)
-- 2) 공공데이터포털 오류 신고 진행 관리 (reported_at: 신고일, resolved_at: 원본 수정 확인일)

create table if not exists public.recipe_image_flags (
  recipe_id bigint primary key references public.recipes (id) on delete cascade,
  hide_main boolean not null default true,
  hide_steps integer[] not null default '{}',
  reason text not null,
  flagged_at timestamptz not null default now(),
  reported_at timestamptz,
  resolved_at timestamptz,
  note text
);

-- 서버(service_role)만 접근
alter table public.recipe_image_flags enable row level security;
revoke all on public.recipe_image_flags from anon, authenticated;

insert into public.recipe_image_flags (recipe_id, hide_main, hide_steps, reason)
values (
  1957, true, '{3}',
  '완성 사진(대표 사진·3단계)이 하얀 국물로 사골국처럼 보임. 2단계 사진의 된장을 푼 노란 국물과 일치하지 않음'
)
on conflict (recipe_id) do nothing;
