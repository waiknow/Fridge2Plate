# 04. 아키텍처 다이어그램

> 2026-10-22 기준 · `deploy/cloud-run` 브랜치 · 배포 리비전 `fridge2plate-00009-mhh` (6-8 ~ 6-11 기능은 로컬만)

## 1. 시스템 구성도

```mermaid
flowchart LR
    U(["👤 사용자<br/>휴대폰·PC 브라우저"])

    subgraph GCP["Google Cloud"]
        direction TB
        SM["Secret Manager<br/>Claude API 키"]
        subgraph RUN["Cloud Run (us-central1)"]
            direction TB
            WEB["Next.js 16 화면<br/>/ · /recipes · /recipes/[id] · /history"]
            API["API Routes<br/>recipes · ai-recipes<br/>youtube · tv-recipes"]
            MEM[("메모리 캐시<br/>레시피 1시간 · 사진 숨김 10분")]
            WEB -->|fetch| API
            API --- MEM
        end
        LOG["Cloud Logging<br/>AI 요청 기록"]
        SM -.->|환경변수| RUN
        API -->|구조화 로그| LOG
    end

    subgraph RIGHT["연결 서비스"]
        direction TB
        subgraph SB["Supabase"]
            direction LR
            AUTH["Auth<br/>Google 로그인"]
            PG[("PostgreSQL + RLS<br/>레시피 · 사용량 · 기록 · 캐시")]
        end
        subgraph EXT["외부 API"]
            direction LR
            CLAUDE["Anthropic API<br/>Claude Sonnet 5.5"]
            YT["YouTube<br/>Data API · 임베드"]
        end
        subgraph LINK["브라우저가 직접 여는 곳"]
            direction LR
            MFDS["식약처 이미지 서버"]
            CP["쿠팡 검색"]
        end
    end

    U -->|https| WEB
    API -->|service_role| PG
    API -->|토큰 확인| AUTH
    API -->|레시피 생성| CLAUDE
    API -->|영상 검색| YT
    U -.->|"로그인 · 내 기록 (RLS)"| SB
    U -.->|"사진 · 영상 · 구매 링크"| LINK
```

> 서버 사양: 1 vCPU · 512MB · 요청 동시 처리 80 · 최대 3대 자동 확장

## 2. 계층별 구성

| 계층 | 구성 요소 | 역할 |
| --- | --- | --- |
| 화면 | `src/app/*/page.tsx`, `src/components/*` | 인트로·로그인·재료 입력, 결과(식약처→AI→방송 영상), 상세, 내 기록 |
| 서버 API | `src/app/api/*/route.ts` | 검색·상세·AI 생성·영상 검색. 비밀 키는 서버에서만 사용 |
| 도메인 로직 | `src/lib/match.ts` | 재료명 정리, 일치율(기본 양념 제외, 동의어) |
| | `src/lib/ai-quota.ts` | 사용자/기기/IP 구분, 사용량 차감·환불 |
| | `src/lib/ai-log.ts` | AI 요청 구조화 로그 |
| | `src/lib/image-flags.ts` | 식약처 사진 오류 숨김 목록 |
| | `src/lib/history.ts` | 조회 기록 저장·조회·삭제 (브라우저 → Supabase, RLS) |
| 데이터 | Supabase PostgreSQL | 05-data-model.md 참고 |
| 외부 | Claude, YouTube, 식약처 이미지, 쿠팡 | 생성·영상·사진·구매 검색 |

## 3. 배포 구조

```mermaid
flowchart LR
    DEV["로컬 개발<br/>deploy/cloud-run 브랜치"] -->|"gcloud run deploy --source ."| UP["소스 업로드<br/>(.gcloudignore로 비밀파일·media·docs 제외)"]
    UP --> CB["Cloud Build<br/>Dockerfile 3단계 빌드"]
    CB --> AR["Artifact Registry<br/>컨테이너 이미지"]
    AR --> CR["Cloud Run 새 리비전<br/>트래픽 100% 전환"]
    ENV["env.yaml<br/>(서버 전용 키)"] -.-> CR
    SEC["Secret Manager<br/>Claude_Fridge2Plate"] -.-> CR
    PUB[".env.production<br/>(NEXT_PUBLIC_*, 빌드 시 포함)"] -.-> CB
```

## 4. 보안 경계

| 경계 | 방식 |
| --- | --- |
| 비밀 키 | Claude 키는 Secret Manager, Supabase service_role·YouTube 키는 Cloud Run 환경변수. git·업로드 제외 |
| DB 접근 | 공개 키(anon): 레시피 읽기만 · 로그인 사용자: 본인 기록만 · 사용량·캐시·숨김 목록: 서버(service_role)만 |
| AI 비용 | 서버에서 사용량 4단계(전체 15/IP 20/기기 2/사용자 10, 하루) + Anthropic 콘솔 월 15달러 |
| 체험판 식별 | HMAC 서명 기기 쿠키(HttpOnly·Secure), IP는 해시로만 저장 |
| 외부 콘텐츠 | 사진은 식약처 주소만, 영상은 재생 허용·공식 채널만 임베드 |
| 영상 검색 | 캐시에 없는 새 검색만 하루 횟수 제한 (상세 영상: IP 15·전체 40, 방송 영상: IP 8·전체 25) → 유튜브 하루 사용량 보호 |
| 브라우저 보호 | 다른 사이트 안에 띄우기 금지(X-Frame-Options·frame-ancestors), nosniff, Referrer-Policy, 카메라·마이크·위치 차단, X-Powered-By 숨김 |
| 부품 버전 | Next.js 16.4.2 (16.2.11의 심각 취약점 해결), `npm audit` 0건 (2026-10-22) |
