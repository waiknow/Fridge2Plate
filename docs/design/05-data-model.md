# 05. 데이터 모델

> Supabase PostgreSQL (`public` 스키마) · 2026-10-22 기준 · 테이블 9개 + 로그인 사용자(`auth.users`)

## 1. ERD

```mermaid
erDiagram
    recipes ||--o{ ingredients : "재료"
    recipes ||--o{ recipe_steps : "조리 순서"
    recipes ||--|| nutrition : "영양 정보"
    recipes ||--o| recipe_image_flags : "사진 오류 표시"
    auth_users ||--o{ recipe_history : "조회 기록"

    recipes {
        bigint id PK
        text name "요리명"
        text cooking_method "조리 방법 (끓이기 등)"
        text category "분류 (국&찌개 등)"
        text weight
        text calories
        text image_large "대표 사진 URL (식약처)"
        text image_small
        text ingredients_raw "원본 재료 문자열"
        timestamptz created_at
    }
    ingredients {
        bigint id PK
        bigint recipe_id FK
        text name
        text amount
        text type "main | sauce"
    }
    recipe_steps {
        bigint id PK
        bigint recipe_id FK
        int step_order
        text description
        text image "단계 사진 URL"
    }
    nutrition {
        bigint id PK
        bigint recipe_id FK
        text calories
        text carbs
        text protein
        text fat
        text sodium
    }
    recipe_image_flags {
        bigint recipe_id PK "FK → recipes"
        boolean hide_main "대표 사진 숨김"
        int_array hide_steps "숨길 단계 번호"
        text reason
        timestamptz flagged_at
        timestamptz reported_at "식약처 신고일"
        timestamptz resolved_at "원본 수정 확인일"
        text note
    }
    auth_users {
        uuid id PK "Supabase Auth 사용자"
    }
    recipe_history {
        bigint id PK
        uuid user_id FK "→ auth.users (삭제 시 함께 삭제)"
        text source "mfds | ai"
        text recipe_key "식약처 id 또는 ai-…"
        text name
        jsonb snapshot "목록 요약 + AI 레시피 전체"
        text_array ingredients "검색했던 재료"
        timestamptz viewed_at
    }
    ai_usage {
        text subject PK "user:… / device:… / guest-ip:… / __global__ / youtube… / tv…"
        date usage_date PK "한국 시간 기준"
        int count
    }
    youtube_cache {
        int id PK
        text query UK "요리 이름"
        text video_id
        timestamptz created_at
    }
    tv_video_cache {
        text query_key PK "정렬한 재료 조합"
        jsonb videos "방송 영상 목록"
        timestamptz created_at
    }
```

> `ai_usage`, `youtube_cache`, `tv_video_cache`는 다른 테이블과 외래키 관계가 없는 독립 테이블이다.

## 2. 테이블 요약

| 그룹 | 테이블 | 규모 | 쓰는 곳 | 접근 권한 (RLS) |
| --- | --- | --- | --- | --- |
| 식약처 레시피 | `recipes` | 1,161 | 검색·상세 | 누구나 읽기만 |
| | `ingredients` | 13,162 | 검색(일치율)·상세 | 누구나 읽기만 |
| | `recipe_steps` | 6,733 | 상세 | 누구나 읽기만 |
| | `nutrition` | 1,161 | 상세 | 누구나 읽기만 |
| 데이터 품질 | `recipe_image_flags` | — | 검색·상세(사진 숨김), 신고 스크립트 | 서버만 |
| 사용자 | `recipe_history` | — | 상세(저장), `/history` | 본인 것만 읽기·쓰기 |
| 운영 | `ai_usage` | — | AI 레시피 사용량 | 서버만 |
| 캐시 | `youtube_cache` | — | 상세 화면 영상 | 서버만 |
| | `tv_video_cache` | — | 방송 셰프 영상 (7일) | 서버만 |

## 3. 주요 규칙

| 테이블 | 규칙 |
| --- | --- |
| `recipe_history` | `(user_id, source, recipe_key)` 고유 → 같은 레시피를 다시 보면 `viewed_at`만 갱신. snapshot 32KB, 재료 20개 제한 |
| `ai_usage` | `(subject, usage_date)` 기본키. 함수 `consume_ai_quota_v2`가 전체 → IP → 개인 순서로 1씩 차감하고, 하나라도 넘으면 되돌린 뒤 거절. `refund_ai_quota_v2`로 실패 시 환불 |
| `recipe_image_flags` | `resolved_at`이 비어 있는 항목만 숨김에 적용 |
| `ingredients` | 원본의 소제목·기호("• [추가 재료] 감자(", "소스 : 마요네즈")와 요리명과 같은 항목은 DB는 그대로 두고 API에서 정리 |

## 4. 데이터 흐름

| 데이터 | 생성 | 갱신 |
| --- | --- | --- |
| 식약처 레시피 | 식약처 COOKRCP01에서 한 번 적재 (적재 API는 보안 점검 후 삭제, git 기록에 보관) | 없음 (읽기 전용) |
| AI 레시피 | Claude가 요청마다 생성 → DB 저장 안 함, 브라우저 탭 세션에 보관 | 로그인 사용자가 상세를 열면 `recipe_history.snapshot`에 저장 |
| 사용량 | AI 요청마다 서버가 차감 | 날짜가 바뀌면 새 줄 |
| 캐시 | 처음 검색할 때 서버가 저장 | 방송 영상 7일 후 재검색 |
| 영상 검색 횟수 | 캐시에 없어 유튜브를 새로 검색할 때 `ai_usage`에 차감 (`youtube:`·`tv:` 이름) | 날짜가 바뀌면 새 줄 |

## 5. 마이그레이션 파일

| 파일 (`supabase/migrations/`) | 내용 |
| --- | --- |
| (DB에만 기록) `create_recipes_table`, `create_youtube_cache_table` | 초기 레시피·유튜브 캐시 테이블 — 저장소에 SQL 파일 없음 |
| `20261021_ai_usage_quota.sql` | 사용량 테이블·함수 v1 |
| `20261021_tighten_permissions.sql` | 공개 키 쓰기 권한 회수 |
| `20261021_ai_quota_v2_device.sql` | 기기·IP 사용량 함수 v2 |
| `20261022_recipe_history.sql` | 조회 기록 |
| `20261022_tv_video_cache.sql` | 방송 영상 캐시 |
| `20261022_recipe_image_flags.sql` | 사진 오류 숨김·신고 관리 |
| `20261022_api_quota_youtube.sql` | 유튜브 검색 횟수 제한 함수 `consume_api_quota` |
