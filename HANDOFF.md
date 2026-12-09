# 세션 인계 문서 — 2026-12-09

## 프로젝트
냉장고를털어라 (ClearFridge) — 냉장고 재료로 한국 가정식 레시피를 찾아주는 웹앱

## 현재 상태 요약

### 이번 세션에서 완료한 작업

1. **VLive 디자인 시안 적용** — VLive 스타일(대문자 섹션 헤더, 가로 스크롤 카드, SVG 아이콘, 글래스모피즘 바텀 네비게이션)을 실제 코드베이스에 적용
2. **AI 레시피 가로 스크롤** — 카드 `w-[280px]`, `hscroll` 클래스 적용
3. **주스 이모지 제거** — `AuthForm.tsx`, `InviteGate.tsx`에서 🧃 제거
4. **섹션 순서 변경** — AI RECIPES(상단) → CHEF VIDEOS(중간) → MFDS RECIPES(하단)
5. **셰프 영상 가로 스크롤** — `TvRecipeVideos.tsx`에서 가로 스크롤 적용
6. **인기 재료 가로 스크롤 해제** — `flex flex-wrap gap-2`로 복원
7. **유튜브 영상 세로/가로 비율 토글** — `YoutubeEmbed.tsx`에 `vertical` 프로퍼티 + 토글 버튼 추가
8. **풀스크린 로딩 애니메이션** — AI 레시피 로딩 중 전체 화면 로딩 오버레이 (바운스 아이콘, 프로그레스 바, 요리 팁)
9. **식약처 레시피 일치율 75%로 상향** — `MIN_MATCH_RATE = 75` (이전 50%)
10. **인기 재료 + 추천 재료 통합** — `recipe_history`에서 인기 검색 재료 5개 집계 + 앱 추천 5개를 한 섹션에 표시

### 스테이징 배포 (2026-12-09 완료)
- 인기 재료 + 추천 재료 통합 버전을 Vercel 미리보기로 배포함: https://fridge2plate-p22xqjg30-waiknow-labs.vercel.app
- `/api/popular-ingredients` 정상 응답 확인. 화면 확인은 사용자 몫
- 프로덕션 배포·커밋은 아직 안 함 (사용자 요청 시)

### 주요 변경 파일
| 파일 | 주요 변경 |
|---|---|
| `src/app/page.tsx` | 인기 재료 API 연동 + 추천 재료 합산, POPULAR INGREDIENTS 한 섹션 |
| `src/app/api/popular-ingredients/route.ts` | 신규 — recipe_history에서 인기 재료 집계 API |
| `src/app/api/recipes/route.ts` | `MIN_MATCH_RATE` 50 → 75 |
| `src/app/recipes/page.tsx` | 풀스크린 로딩, 섹션 순서, AI 카드 가로 스크롤, 일치율 안내 문구 |
| `src/app/globals.css` | VLive 유틸리티 클래스 (section-header, hscroll 등) |
| `src/components/BottomNav.tsx` | iOS 27 스타일 바텀 네비게이션, SVG 아이콘 |
| `src/components/TvRecipeVideos.tsx` | VLive 스타일 + 가로 스크롤 |
| `src/components/YoutubeEmbed.tsx` | 세로/가로 비율 토글 |
| `src/components/AuthForm.tsx` | 주스 이모지 제거 |
| `src/components/InviteGate.tsx` | 주스 이모지 제거 |
| `src/components/RecipeBottomSheet.tsx` | 버튼 `rounded-full` |

### Git 상태
- 브랜치: `main`
- **커밋되지 않은 변경사항 다수** — 모든 위 파일들이 uncommitted 상태
- 사용자가 아직 커밋/프로덕션 배포를 요청하지 않음

### 아키텍처 참고
- **인기 재료 API** (`/api/popular-ingredients`): `recipe_history` 테이블에서 최근 500건의 `ingredients` 배열을 집계하여 빈도 상위 5개 반환. 30분 서버 메모리 캐시. `SUPABASE_SERVICE_ROLE_KEY`로 RLS 우회 조회.
- **추천 재료**: `RECOMMENDED_INGREDIENTS = ["감자", "시금치", "고구마", "버섯", "닭가슴살"]` 하드코딩. 인기 재료와 겹치는 항목은 자동 제외.
- **로딩 플로우**: AI 로딩(`loading`) 중이면 `FullPageLoading` 전체 화면 오버레이. AI 완료 후 모든 콘텐츠 `animate-fade-in`.

### 다음 작업 후보
- 스테이징 배포 → 사용자 확인
- 프로덕션 배포 (사용자 요청 시)
- 커밋 (사용자 요청 시)

### VLive 프로토타입 아티팩트
- slug: `5c9d5389-f2cc-44a9-bc45-df4d0730e34e`
