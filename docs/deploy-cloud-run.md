# Cloud Run 배포 기록

냉장고를털어라(Fridge2Plate)를 Google Cloud Run에 배포한 과정을 정리한 문서입니다.
기존 배포 버전(`main` 브랜치)은 그대로 두고, `deploy/cloud-run` 브랜치에서 별도로 배포합니다.

- 작업일: 2026-10-21
- GCP 프로젝트: `fridge2plate-512301`
- 리전: `us-central1`
- Cloud Run 서비스 이름: `fridge2plate`
- 브랜치: `deploy/cloud-run`

---

## 1. 배포 준비 (코드 변경)

### 1-1. 브랜치 분리

원래 배포 버전에 영향을 주지 않도록 별도 브랜치에서 작업했습니다.

```bash
git switch -c deploy/cloud-run
```

> Cloud Run 배포 명령(`gcloud run deploy --source .`)은 **현재 폴더의 파일**을 올립니다.
> 반드시 `deploy/cloud-run` 브랜치에서 실행해야 합니다 (`git branch`로 확인).

### 1-2. 추가·변경한 파일

| 파일 | 역할 | git 커밋 |
|---|---|---|
| `next.config.ts` | `output: "standalone"` (실행에 필요한 파일만 모음), `outputFileTracingRoot: __dirname` (상위 폴더의 다른 lock 파일 때문에 결과물 경로가 꼬이는 문제 방지) | O |
| `Dockerfile` | 3단계 빌드 (의존성 설치 → 빌드 → 실행). Node 22, 포트 8080 | O |
| `.dockerignore`, `.gcloudignore` | 업로드 제외 목록. `.env.local`, `env.yaml` 등 비밀값 파일 제외 | O |
| `.env.production` | 브라우저에서 쓰는 공개값만 (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`). 빌드 시점에 코드에 들어감 | X |
| `env.yaml` | 서버 전용 비밀값 (Supabase service role, YouTube, 식약처, Unsplash, SerpAPI 키). 배포 시 `--env-vars-file`로 전달 | X |

`.env.production`과 `env.yaml`은 `.env.local`에서 만든 파일이며 git에 올라가지 않습니다.
업로드 목록은 `gcloud meta list-files-for-upload`로 확인했습니다 (`.env.local`, `env.yaml` 제외 확인).

### 1-3. AI 레시피 생성: OpenAI → Claude 교체

`src/app/api/ai-recipes/route.ts`

| 항목 | 전 | 후 |
|---|---|---|
| 패키지 | `openai` | `@anthropic-ai/sdk` |
| 모델 | `gpt-4o-mini` | `claude-opus-5-5` |
| 환경변수 | `OPENAI_API_KEY` | `ANTHROPIC_API_KEY` |

- 응답을 JSON 스키마로 고정 (`output_config.format`) → 파싱 오류 방지
- `effort: "low"` → 응답 속도 우선
- 안전 거절 시 다른 모델로 자동 대체 (`fallbacks: "default"`), 최종 거절 시 안내 문구 반환

### 1-4. 로컬 테스트

1. 시크릿 값을 화면에 출력하지 않고 `.env.local`에 추가

   ```bash
   echo "ANTHROPIC_API_KEY=$(gcloud secrets versions access latest --secret=Claude_Fridge2Plate)" >> .env.local
   ```

   > **주의**: `.env.local` 마지막 줄에 줄바꿈이 없으면 새 키가 앞줄 끝에 붙어 버립니다.
   > 실제로 `SERPAPI_KEY` 줄 끝에 붙는 문제가 생겨 줄바꿈을 넣어 분리했습니다.

2. `npm run dev` 후 API 호출

   ```bash
   curl -X POST http://localhost:3000/api/ai-recipes \
     -H "Content-Type: application/json" \
     -d '{"ingredients":["계란","두부","김치"]}'
   ```

3. 결과: HTTP 200, 약 22초, 레시피 3개 (김치두부찌개 / 김치 계란말이 / 두부김치) 정상 생성

---

## 2. Google Cloud 설정

### 2-1. 현재 설정 확인

```bash
gcloud config get-value project     # fridge2plate-512301
gcloud config get-value run/region  # us-central1
```

### 2-2. API 활성화

| API | 상태 |
|---|---|
| Artifact Registry (`artifactregistry.googleapis.com`) | 이미 켜져 있음 |
| Cloud Build (`cloudbuild.googleapis.com`) | 이미 켜져 있음 |
| Secret Manager (`secretmanager.googleapis.com`) | 이미 켜져 있음 |
| Cloud Run (`run.googleapis.com`) | 꺼져 있어서 켬 |

```bash
gcloud services enable run.googleapis.com
```

### 2-3. 시크릿

- 시크릿 이름: `Claude_Fridge2Plate` (Claude API 키, 2026-10-21 생성)
- 배포 시 `ANTHROPIC_API_KEY` 환경변수로 연결

### 2-4. 시크릿 읽기 권한 부여

Cloud Run 서버는 기본 서비스 계정 `922992771698-compute@developer.gserviceaccount.com`으로 실행됩니다.
이 계정이 시크릿을 읽을 수 있도록 **이 시크릿 하나에만** 권한을 줍니다.

```bash
gcloud secrets add-iam-policy-binding Claude_Fridge2Plate \
  --member="serviceAccount:922992771698-compute@developer.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
```

> 이 명령은 Claude Code의 자동 안전 검사에서 막혀, 사용자가 직접 실행했습니다 (완료).

---

## 3. 배포

### 3-1. 배포 명령

`deploy/cloud-run` 브랜치에서 실행합니다.

```bash
gcloud run deploy fridge2plate \
  --source . \
  --region us-central1 \
  --allow-unauthenticated \
  --env-vars-file env.yaml \
  --set-secrets ANTHROPIC_API_KEY=Claude_Fridge2Plate:latest \
  --quiet
```

| 옵션 | 의미 |
|---|---|
| `--source .` | 로컬 Docker 없이 Cloud Build가 `Dockerfile`로 빌드 |
| `--allow-unauthenticated` | 누구나 접속 가능한 공개 서비스 |
| `--env-vars-file env.yaml` | 서버 전용 비밀값 전달 |
| `--set-secrets` | Secret Manager의 Claude 키를 `ANTHROPIC_API_KEY`로 연결 |
| `--quiet` | 이미지 저장소 자동 생성 등 확인 질문에 기본값으로 진행 |

> `--timeout`은 지정하지 않음 (기본 300초). AI 레시피 생성이 약 22초 걸리므로 60초 제한은 위험합니다.

### 3-2. 1차 시도 실패: 소스 읽기 권한 없음 (11:52)

```
ERROR: (gcloud.run.deploy) INVALID_ARGUMENT: Invalid build request. could not resolve source:
googleapi: Error 403: 922992771698-compute@developer.gserviceaccount.com does not have
storage.objects.get access to the Google Cloud Storage object.
```

- 이미지 저장소 생성과 소스 업로드까지는 성공
- 새 프로젝트는 빌드에 쓰이는 기본 서비스 계정에 권한이 거의 없어서, 업로드한 소스를 읽지 못함
- 해결: 서비스 계정에 Cloud Build 서비스 계정 역할 부여 (사용자가 직접 실행)

```bash
gcloud projects add-iam-policy-binding fridge2plate-512301 \
  --member="serviceAccount:922992771698-compute@developer.gserviceaccount.com" \
  --role="roles/cloudbuild.builds.builder" \
  --condition=None
```

### 3-3. 2차 시도: 성공 (12:04 ~ 12:07, 약 2분 40초)

```
Service [fridge2plate] revision [fridge2plate-00001-46g] has been deployed and is serving 100 percent of traffic.
Service URL: https://fridge2plate-922992771698.us-central1.run.app
```

- 서비스 URL: **https://fridge2plate-922992771698.us-central1.run.app**
- 리비전: `fridge2plate-00001-46g`

---

## 4. 배포 후 확인

| 확인 항목 | 결과 |
|---|---|
| 메인 페이지 `/` | 200 |
| 레시피 목록 `/recipes` | 200 |
| 이미지·영상 (`/fridge_crop.png`, `/open.mp4`) | 200 |
| AI 레시피 `POST /api/ai-recipes` (감자·양파·돼지고기) | 200, 약 20초, 레시피 3개 정상 (돼지고기 감자조림 / 고추장찌개 / 감자채볶음) |
| 레시피 검색 `GET /api/recipes` | **500 실패** (아래 4-1 참고) |

### 4-1. 레시피 검색 실패 원인 ①: Supabase 프로젝트 일시 정지

- `/api/recipes`가 `{"error":"레시피 검색 중 오류가 발생했습니다."}` 반환
- Supabase 주소 `irkjisxmewxdatlytukr.supabase.co`가 DNS에서 조회되지 않음 (`NXDOMAIN`)
- 무료 플랜 프로젝트가 장기간 미사용으로 일시 정지된 상태였음
- 조치: 사용자가 Supabase 대시보드에서 프로젝트 복원(Restore)

### 4-2. 레시피 검색 실패 원인 ②: Supabase 키가 실제 키가 아니었음

복원 후에도 500. Supabase에 직접 요청하니 `401 Invalid API key`.

| 파일 | 공개 키 (`NEXT_PUBLIC_SUPABASE_ANON_KEY`) | 서버용 키 (`SUPABASE_SERVICE_ROLE_KEY`) |
|---|---|---|
| `.env.local` | 안내 문구(placeholder) | 비어 있음 |
| `.env.production`, `env.yaml` | `.env.local`에서 복사해 같은 상태 | 같은 상태 |

- 원래 배포 버전은 배포 서비스 쪽 설정에 실제 키가 따로 들어 있었던 것으로 추정
- 조치:
  1. 사용자가 Supabase 대시보드 → Project Settings → API Keys에서 anon, service_role 키를 복사해 `.env.local`에 직접 입력
  2. 키 확인 (값 출력 없이): 두 키 모두 JWT 형식, Supabase 조회 200, 레시피 1,161개 확인
  3. `.env.production`, `env.yaml`을 `.env.local`에서 다시 생성
  4. **재배포** (공개 키는 빌드 시점에 코드에 들어가므로 재배포 필수)

> 교훈: `.env.local`에서 배포용 파일을 만들 때, 값이 실제 키 형식인지(길이, `eyJ`로 시작 등) 먼저 확인할 것.

### 4-3. 재배포 후 최종 확인 (12:37 ~ 12:40, 리비전 `fridge2plate-00002-x2w`)

| 확인 항목 | 결과 |
|---|---|
| 메인 페이지 `/` | 200 |
| 레시피 검색 `/api/recipes` (계란·두부) | 200, 약 2초, 55개 |
| 레시피 상세 API·화면 (`/api/recipes/1954`, `/recipes/1954`) | 200 |
| AI 레시피 `/api/ai-recipes` (계란·두부) | 200, 약 17초, 3개 |

### 4-4. YouTube 키 추가 (14:03, 리비전 `fridge2plate-00003-2jr`)

- `.env.local`의 `YOUTUBE_API_KEY`도 비어 있었음 → 사용자가 GCP 콘솔(`fridge2plate-512301`)에서 YouTube Data API v3를 켜고 API 키 발급 후 입력
- `FOOD_DATA_API_KEY`는 코드에서 쓰지 않아 제거 (식약처 적재 API는 `COOKRCP_API_KEY`를 씀)
- 서버 전용 키만 바뀌었으므로 **재빌드 없이 환경변수만 업데이트** (약 14초)

```bash
gcloud run services update fridge2plate --region us-central1 \
  --update-env-vars "YOUTUBE_API_KEY=$YOUTUBE_API_KEY" \
  --remove-env-vars FOOD_DATA_API_KEY
```

- 확인: `/api/youtube?q=김치찌개` → 200, 영상 ID 반환

> 공개 키(`NEXT_PUBLIC_*`)가 바뀌면 재배포(재빌드)가 필요하고, 서버 전용 키만 바뀌면 `services update`로 충분합니다.

## 5. 남은 할 일

- [x] Supabase 프로젝트 복원 및 키 교체 후 `/api/recipes` 재확인
- [x] `YOUTUBE_API_KEY` 입력 및 반영 (4-4 참고)
- [x] Supabase 대시보드 → Authentication → URL Configuration에 서비스 URL 추가 (로그인 후 돌아올 주소, 사용자가 직접 추가)
- [x] ~~레시피 적재 API용 `ADMIN_SECRET`, `COOKRCP_API_KEY`~~ → 적재 API 자체를 삭제 (6-13, 다시 채울 일이 생기면 git 기록에서 복원)

---

## 6. 기능 수정 배포 기록

### 6-1. UI 개선 (14:20, 리비전 `fridge2plate-00004-cgn`)

| 수정 | 파일 |
|---|---|
| 상세 화면 이미지 출처 문구: "Photo by ○○ on Unsplash" → "출처: ○○" (실제 출처는 Google 이미지 검색) | `src/app/recipes/[id]/page.tsx` |
| 상세 화면 조리 순서에 타임라인 연결선 | `src/app/recipes/[id]/page.tsx` |
| AI 레시피 로딩 화면: 진행 단계 문구 + 4초마다 바뀌는 요리 팁 + 카드 모양 자리표시(반짝임 효과) | `src/app/recipes/page.tsx`, `src/app/globals.css` |
| 레시피 카드: 조리시간·인분을 사진 하단에 겹쳐 표시, 설명은 2줄까지 | `src/app/recipes/page.tsx` |
| 로그인 화면 제목 위 슬로건 "있는 재료로 차리는 한 끼" | `src/components/AuthForm.tsx` |

- 확인: 로컬에서 모바일(390px)·PC(1280px) 화면 캡처, 배포 후 서비스 주소에서 로딩 화면·카드·상세·로그인 화면 확인
- 참고: `src/app/recipes/page.tsx`, `src/app/recipes/[id]/page.tsx`의 lint 오류 2건(`react-hooks/set-state-in-effect`)은 수정 전부터 있던 것

### 6-2. AI 사용량 제한·비용 상한·요청 기록 (14:41~14:50, 리비전 `fridge2plate-00006-wkb`)

**사용량 제한** (서버에서 확인, Supabase `ai_usage` 테이블, 한국 시간 자정 초기화)

| 대상 | 하루 한도 | 구분 방법 |
|---|---|---|
| 로그인 사용자 | 10회 | Supabase 로그인 토큰 확인 |
| 손님 | 3회 | 접속 IP (해시로만 저장) |
| 서비스 전체 | 15회 | 30일 비용 상한 10달러용 (`AI_GLOBAL_DAILY_LIMIT`로 변경 가능) |

- 모델: Opus 5.5 → Sonnet 5.5 (1회 약 0.02달러 실측, 30일 최대 약 9달러) → **Haiku 5.5** (2026-12-08부터, 단가 20분의 1 · 1회 약 0.0014달러 추정)
- 입력 제한: 재료 20개, 재료당 30자
- AI 호출 실패 시 차감한 횟수 환불
- Anthropic 콘솔 월 한도 15달러 (사용자가 직접 설정)
- DB 변경: `supabase/migrations/20261021_ai_usage_quota.sql` (Supabase MCP로 적용)

**시험 결과**: 손님 4번째 요청 429, `X-Forwarded-For` 위조 요청도 429, 재료 21개·31자 재료 400

**배포 실패 1회**: 서버 전용 Supabase 클라이언트를 모듈 로드 시 생성 → 빌드 시점에는 `SUPABASE_SERVICE_ROLE_KEY`가 없어 `supabaseKey is required` 오류. 처음 사용할 때 생성하도록 수정.
> 교훈: 배포 전 `.env.local`을 잠시 치우고 빌드해 보면 Cloud Build와 같은 조건을 재현할 수 있음.

**AI 요청 기록** (`src/lib/ai-log.ts`): 요청마다 JSON 한 줄을 Cloud Logging에 남김

| 필드 | 내용 |
|---|---|
| `outcome` | success / invalid_input / limit_user / limit_global / quota_error / refusal / empty_response / error |
| `user_type`, `user_hash` | guest/user, 사용자 구분용 해시 10자 (원문 ID·IP 없음) |
| `ingredient_count`, `remaining` | 재료 개수, 남은 횟수 (재료 이름은 기록 안 함) |
| `model`, `input_tokens`, `output_tokens`, `cost_usd`, `duration_ms` | 모델, 토큰, 예상 비용, 처리 시간 |

조회 예시:

```bash
gcloud logging read 'resource.type="cloud_run_revision" AND resource.labels.service_name="fridge2plate" AND jsonPayload.event="ai_recipe"' --freshness=7d
```

**권한 정리 (15:00 적용)**: Supabase MCP로 적용. 레시피 4개 테이블 쓰기 권한 회수, 유튜브 캐시·사용량 테이블 공개 키 접근 차단, 유튜브 캐시 정책 대상을 service_role로 변경, `rls_auto_enable()` 외부 실행 차단. 공개 키로 레시피 읽기만 되고 나머지는 401 확인. `drop policy`가 들어간 마이그레이션은 MCP 확인 창 문제로 3회 취소되어 정책은 삭제 대신 대상만 변경 (`supabase/migrations/20261021_tighten_permissions.sql`)

### 6-3. AI 추천 / 식약처 레시피 탭 분리 (15:15, 리비전 `fridge2plate-00007-q7d`)

- 결과 화면에 **✨ AI 추천 / 📖 식약처 레시피** 탭. 두 목록을 동시에 불러오고, 선택한 탭은 주소(`&tab=mfds`)에 남아 뒤로 가기 후에도 유지
- 식약처 상세 화면 복원 (`src/components/MfdsRecipeDetail.tsx`): 재료(메인/양념), 부족한 재료, 조리 순서(단계 사진), 영양 정보, 유튜브. 상세 주소의 id가 숫자면 식약처, `ai-`면 AI 레시피
- AI 레시피 횟수 제한에 걸리면 "식약처 레시피 보기"로 안내 (식약처 검색은 횟수 제한 없음)

**함께 고친 기존 문제**

| 문제 | 수정 |
|---|---|
| 식약처 검색이 1,161개 중 앞 200개만 검색 | 전체를 1시간 메모리 캐시로 불러와 검색 (첫 요청 약 1~4초, 이후 즉시) |
| 양념 없는 레시피가 재료와 무관하게 30%로 섞임 | 겹치는 재료가 하나도 없으면 제외 |
| 원본 데이터 소제목("●양념장 :") 81건이 재료로 표시 | 화면에 보낼 때 소제목 제거, 뒤에 붙은 재료만 남김 (DB 원본은 그대로) |
| 조리 단계 원문의 "1." 번호가 화면 번호와 중복 | 앞 번호 제거 |
| 식약처 상세의 영양 정보가 모두 "-" | 1:1 관계라 객체로 오는 값을 배열로 읽던 버그 수정 |
| 상세 화면에서 뒤로 오면 AI 재호출 → 횟수 차감 | AI 결과를 탭 세션에 보관해 재사용. 생성 중 다른 화면에 다녀와도 진행 중인 요청 결과를 기다림 |

**남은 과제**: 식약처 일치율은 "레시피 재료 중 가진 비율"이라 재료가 적은 레시피(샐러드·음료)가 위로 올라오는 경향 (예: 감자·양파·돼지고기 → 감자요거트 샐러드 1위)

### 6-4. 레시피 구성·로그인·입력 오류 수정 (리비전 00008에서 배포)

> 이 단계부터는 사용자가 요청할 때만 배포합니다.

| 요청 | 반영 |
|---|---|
| 소셜 로그인 | 로그인 화면 하단 "간편 로그인" 버튼 (`src/components/SocialLogin.tsx`): **Google(완료)**, 카카오(보류). Supabase에서 꺼진 방식은 "준비 중" 안내. 네이버·Apple은 제외 (아래 참고) |
| 저작권: 식약처·AI 레시피로만 | AI 레시피 사진을 구글 이미지 검색(SerpAPI)으로 가져오던 기능 삭제 (`/api/unsplash` 삭제, `env.yaml`에서 `SERPAPI_KEY`·`UNSPLASH_ACCESS_KEY` 제거) |
| 식약처 우선, AI는 하단에 이미지 없이 | 탭 제거 → 식약처 레시피(사진 카드) 위, AI 추천 레시피(글 카드) 아래. AI 상세 화면도 이미지 없음 |
| 일치율 60% 이상 → 새 계산 + 기준 낮춤 | 기본 양념(소금·간장·마늘·대파 등)은 가진 것으로 보고 "장 봐야 하는 재료" 중 가진 비율로 계산, **50% 이상**만 표시. 동의어(계란=달걀, 소고기=쇠고기 등) 인식 |
| 유튜브 영상이 안 보이는 결과 | 원인: 외부 재생 금지(embeddable=false) 영상. 검색에 `videoEmbeddable=true`·`videoSyndicated=true` 추가, 캐시의 재생 금지 영상 3건은 비워 재검색되게 함, 영상 아래 "YouTube에서 보기" 링크 |
| "감자" 입력 시 "자"가 추가됨 | 한글 조합 중 Enter(`isComposing`)를 무시 |

**소셜 로그인 진행 기록**

| 방식 | 상태 | 내용 |
|---|---|---|
| Google | 완료 | GCP `fridge2plate-512301`에서 OAuth 동의 화면·웹 클라이언트 생성, 리디렉션 URI `https://irkjisxmewxdatlytukr.supabase.co/auth/v1/callback`. Supabase Google 켬, Redirect URLs에 `http://localhost:3100` 추가. 같은 이메일의 기존 계정에 자동 연결됨 |
| 카카오 | 보류 | Supabase가 `account_email`을 항상 요청 → 이메일 동의항목이 없으면 **KOE205**. 해결하려면 "개인 개발자 비즈 앱" 전환 후 이메일 동의항목 켜기. Supabase의 Kakao는 꺼 두기 |
| 네이버 | 제외 | Supabase 기본 미지원. Custom OAuth로 붙여도 네이버 사용자 정보가 `response` 안에 감싸여 와서 읽지 못할 가능성 높음 |
| Apple | 제외 | Apple 개발자 프로그램(연 99달러) 필요 |

**함께 정리**: 식약처 재료명의 소제목·기호 약 340건("• [추가 재료] 감자(", "- 주재료 : 돼지고기 목심", "소스 : 마요네즈")을 화면에 보낼 때 정리 (`cleanIngredientName`)

### 6-5. 간편 로그인 전용·체험판·재료 다시 입력 (리비전 00008에서 배포)

| 요청 | 반영 |
|---|---|
| 결과 화면 → 재료 입력으로 돌아가기 | 재료 태그 옆 "✏️ 재료 수정", 맨 아래 "재료 바꿔서 다시 찾기", 왼쪽 위 화살표. `/?ingredients=…`로 이동해 냉장고 화면을 건너뛰고 재료가 채워진 입력 화면으로 |
| 이메일 로그인·회원가입 삭제 | `AuthForm`을 간편 로그인(구글·카카오) 전용으로 재작성 |
| 로그인 없이 체험판 하루 2회 | 로그인 화면 맨 아래 작은 "로그인 없이 체험판으로 둘러보기 (하루 2회)". 화면(`GUEST_MAX_SEARCHES`)·서버(`GUEST_DAILY_LIMIT`) 모두 3 → 2. 다 쓰고 돌아오면 인트로 없이 로그인 안내 |

**참고**: 기존 이메일 가입자 3명은 같은 이메일의 구글 계정으로 로그인하면 기존 계정에 연결됨. Supabase 대시보드에서 Email 가입을 꺼 두면 API로 직접 가입하는 것도 막을 수 있음

### 6-6. 체험판을 기기 기준으로 (리비전 00008에서 배포)

- 요청: 같은 네트워크(IP)가 아니라 기기 기준으로 체험판 횟수 계산. MAC 주소는 브라우저가 웹사이트에 제공하지 않아 불가 → **기기 ID 쿠키** 방식
- 처음 방문한 브라우저에 서버가 무작위 기기 ID + 서명(HMAC)을 쿠키(`f2p_device`, HttpOnly·Secure·1년)로 저장. 서명이 틀리면 새 기기로 취급
- 상한 3단계 (DB 함수 `consume_ai_quota_v2` / `refund_ai_quota_v2`, `supabase/migrations/20261021_ai_quota_v2_device.sql`, MCP로 적용)

| 상한 | 값 |
|---|---|
| 서비스 전체 | 하루 15회 |
| 같은 IP (체험판 합계) | 하루 20회 — 시크릿 창 반복 등 악용 방지 |
| 기기(체험판) / 로그인 사용자 | 하루 2회 / 10회 |

- 시험: 같은 기기 3번째 요청 429, 서명 위조 쿠키 → 새 기기로 처리(새 쿠키 발급), DB에서 기기·IP 집계 확인. 기존 v1 함수는 배포 전 버전이 쓰므로 유지
- 로그에 `limit_ip` 결과 추가

### 6-7. 인트로 영상 교체 + 6-4~6-6 배포 (17:23, 리비전 `fridge2plate-00008-wnz` → 00009)

- 새 인트로: Vertex AI **Veo 3.1 Fast**(`veo-3.1-fast-generate-001`, 4초·16:9·소리 포함)로 콘티 11장면 생성 → ffmpeg로 편집 (컷당 약 0.7초, 1.15배속, 컷마다 살짝 줌인, 소리 크기 통일, 마지막 킹크랩 약 2초 후 페이드). 9.0초·3.1MB
  - 콘티: 재료 쏟기 → 오이 → 양상추 → 고추 → 웍(짬뽕) → 김치찌개 → 어묵 → 삼겹살 → 석쇠 스테이크 → 스테이크 플레이팅 → 킹크랩 플레이팅
  - 구도: 아이소메트릭(위 45도), 어두운 배경. 슬로모션은 쓰지 않음(사용자 요청)
  - 생성 비용: 시험 포함 약 19장면, 대략 8~10달러 (구글 클라우드 크레딧)
- 기존 인트로는 `media/archive/open-v1.mp4`로 보관(git). 원본 장면·생성/편집 스크립트는 `media/intro-v3-clips/`(로컬 전용, git·배포 제외)
- 편집에서 속도를 맞췄으므로 코드의 1.4배속 재생 제거
- 첫 배포(00008)에서 영상 끝에 검은 화면 1.3초가 붙어 있어 잘라내고 재배포(00009)
- 배포 후 확인: 인트로 9.0초, `/api/unsplash` 404, 식약처 검색(김치·돼지고기·두부 → 3개), 유튜브 재생 가능 영상, 체험판 기기 쿠키 발급(Secure·HttpOnly), Supabase 로그인은 Google만 켜짐

### 6-8. 내 레시피 기록 (리비전 00010에서 배포)

- 로그인 사용자가 레시피 상세 화면을 열면 자동 기록 (식약처·AI 모두, 체험판은 기록 안 함)
- AI 레시피는 따로 저장되지 않으므로 내용 전체를 `snapshot`에 저장 → 기록에서 다시 열 수 있음
- 같은 레시피를 다시 보면 새 줄 대신 시간만 갱신 (`user_id, source, recipe_key` 고유)
- `/history`: 날짜별(오늘·어제·날짜) 목록, 개별 삭제·전체 삭제. 메인 화면·결과 화면에 "📋 내 기록" 링크(로그인 시만)
- DB: `recipe_history` 테이블 (`supabase/migrations/20261022_recipe_history.sql`, MCP로 적용). RLS로 본인 기록만 조회·추가·수정·삭제, 비로그인(anon) 접근 차단 확인
- 참고: 사용자 전환을 흉내 내는 RLS 시험 SQL은 MCP에서 확인 필요 명령으로 막혀 실행 못함 → 정책 정의 조회 + 실제 로그인 사용으로 확인

### 6-9. 부족한 재료 쿠팡 검색 링크 (리비전 00010에서 배포)

- 식약처 상세 "부족한 재료 확인"(양념·메인 재료)과 AI 상세 "추가 필요" 재료의 **이름 자체를 링크**로 (점선 밑줄 + ↗). 화면에 "쿠팡" 글자는 노출하지 않음(사용자 요청), 화면 낭독기용 설명에만 "쿠팡, 새 창" 표시 (`src/components/IngredientBuyLink.tsx`)
- 누르면 쿠팡 검색 결과를 새 창으로. 검색어는 괄호 설명 제거("돼지고기(앞다리살 또는 목살)" → "돼지고기"), 물·생수·얼음은 링크 없음
- 제휴 링크 아님(수익 없음). 쿠팡 파트너스 승인 후 `coupangSearchUrl`만 교체하고 "쿠팡 파트너스 활동의 일환으로 수수료를 제공받습니다" 안내 문구 표시 필요
- 여러 재료를 한 번에 여는 기능은 브라우저 팝업 차단 때문에 넣지 않음, 장바구니 바로 담기는 쿠팡이 외부 기능을 제공하지 않아 불가

### 6-10. 방송 셰프 레시피 영상 (리비전 00010에서 배포)

- 결과 화면 맨 아래 "📺 방송 셰프 레시피 영상": 흑백요리사·냉장고를 부탁해 **공식 유튜브 채널** 영상만 (`src/app/api/tv-recipes/route.ts`, `src/components/TvRecipeVideos.tsx`)
  - 허용 채널: JTBC Entertainment, JTBC Voyage (냉장고를 부탁해) / Netflix Korea, Netflix K-Content (흑백요리사). 비슷한 이름의 비공식 채널 제외
  - 제목에 입력한 재료(동의어 포함)가 들어간 영상만 → 조회수 순 최대 4개. "호평"은 근거 데이터가 없어 조회수로 표시
  - 저작권: 내용을 복사하지 않고 YouTube 임베드로만 재생
- 재료 조합별 결과 7일 캐시 (`tv_video_cache`, 서버 전용) — 새 조합 1회에 YouTube 검색 2번(200 units), 하루 무료 한도로 새 조합 약 50개
- 한계: 넷플릭스 채널은 영상 제목에 재료명을 거의 쓰지 않아 흑백요리사 영상은 시험한 재료에서 0개 → 현재는 대부분 냉장고를 부탁해 영상
- **2026-12-10 확대 (음식 종류를 가리지 않게)**: 방송 셰프 공식 채널 8곳 추가 (`src/lib/chef-channels.ts`)
  - 한식: 백종원, MBN 알토란, EBS 최고의 요리비결, KBS 편스토랑X / 중식: 이연복, 여가네(여경래·박은영) / 일식: 정호영 / 양식: 레이먼킴
  - 매일 04:00(KST) `/api/cron/sync-chef-videos`가 채널별 최신 영상 최대 1,000개의 제목을 `chef_videos` 표(서버 전용)에 모음 — 하루 최대 160 units
  - 검색 시 이 표에서 제목으로 찾으므로 셰프 채널 검색에는 YouTube 검색 사용량이 들지 않음. 결과 최대 8개, 채널·프로그램당 2개, 재료 일치 수 → 조회수 순
  - 캐시 키에 `v2:`를 붙여 예전 결과(두 프로그램만)를 다시 쓰지 않음

### 6-11. 식약처 사진 오류 숨김 + 신고 관리 (리비전 00010에서 배포)

- 계기: 된장국(1957)의 대표·3단계 사진이 하얀 국물(사골국처럼 보임). 식약처 원본 데이터 문제로 확인 (사진 번호 일치, 1·2단계 사진은 레시피와 일치)
- `recipe_image_flags` 테이블(서버 전용): 숨길 대표 사진·단계 번호, 이유, 신고일(`reported_at`), 해결일(`resolved_at`). 검색·상세 API가 10분마다 읽어 숨김 → 목록 변경에 배포 불필요. 숨긴 자리는 "사진 준비 중"
- 관리 스크립트 `scripts/mfds-image-report.mjs`
  - `npm run images:flag -- <레시피ID> "<이유>" [--steps 3]` : 숨김 목록 추가
  - `npm run images:report` : 미신고 항목으로 공공데이터포털 신고 문안 생성 → `docs/mfds-reports/YYYY-MM-DD.md`
  - `npm run images:report -- --mark-reported` : 신고 완료 표시
  - `npm run images:report -- --resolved <레시피ID>` : 원본 수정 확인 후 해결 처리(숨김 해제)
- 함께 정리: 재료 목록 첫 줄에 요리 이름이 섞인 경우("된장국" 레시피의 재료 "된장국") 제외 (3개 레시피)

### 6-12. 6-8 ~ 6-11 배포 (2026-10-22 07:32, 리비전 `fridge2plate-00010-7mp`)

- 사전 점검: 서버 키 없이 빌드 성공, 업로드 61개 파일(비밀 파일·media·docs·scripts 제외)
- 배포 후 확인 (AI 호출 없이):
  - `/`, `/history` 200 · 비로그인 상태의 `recipe_history` 조회 401(차단)
  - 된장국: 대표·3단계 사진 숨김, "사진 준비 중", 재료 첫 줄의 "된장국" 제거
  - 부족 재료 이름 링크 5개, 화면의 "쿠팡" 글자 0개
  - 방송 셰프 영상: 두부·계란 → 4개 (0.6초), 결과 화면에 카드 4개
  - 페이지 오류 없음

### 6-13. 보안 점검 후 수정 (리비전 00011에서 배포)

점검 결과: 비밀 키(git 기록 전체에 없음)·DB 권한(RLS·함수 실행 권한)·기기 쿠키 서명·IP 해시·새 창 링크는 문제없음. 아래 4가지를 수정.

| # | 문제 | 수정 |
| --- | --- | --- |
| 1 | Next.js 16.2.11에 심각(critical) 취약점 — 이미지 최적화 원격 코드 실행·SSRF, 캐시 오염 등. sharp·postcss 등 high 4건 | `next`·`eslint-config-next` 16.4.2, `npm audit fix` → **취약점 0건** |
| 2 | 유튜브 검색(`/api/youtube`, `/api/tv-recipes`)에 횟수 제한 없음 → 유튜브 하루 사용량(10,000) 소진 가능 | 캐시에 없는 새 검색만 DB 함수 `consume_api_quota`로 차감. 상세 영상 IP 15·전체 40, 방송 영상 IP 8·전체 25 (합계 약 9,000 단위). 넘으면 영상 없음(방송 영상은 지난 캐시) |
| 3 | 보안 헤더 없음, `X-Powered-By: Next.js` 노출 | `next.config.ts`에 X-Frame-Options DENY, `frame-ancestors 'none'`, nosniff, Referrer-Policy, Permissions-Policy, `poweredByHeader: false` |
| 4 | 쓰지 않는 레시피 적재 API(`/api/seed-cookrcp`) | 삭제 (404 확인). 옛 사용량 함수 v1은 `drop`이 MCP 확인 창 문제로 취소되어 유지 — 실행 권한은 이미 회수됨 |

- 로컬 확인: 빌드 성공, 헤더 5종 확인, 캐시된 검색은 차감 없음·새 검색만 1회 차감, 한도 초과 시 거절 + 전체 횟수 되돌림(SQL 시험, 시험용 `selftest` 줄 2개 남음), 상세 영상·인트로 정상, 페이지 오류 없음
- 참고: `.next` 폴더에 지운 API의 옛 타입 파일이 남아 빌드가 실패 → `rm -rf .next` 후 빌드 (Cloud Build는 새로 빌드하므로 영향 없음)

### 6-14. AI 레시피 지시문 v1 (리비전 00011에서 배포)

- `experiments/rsi-prompt`의 축소판 RSI 실험에서 확인용 점수가 가장 높았던 v1 지시문으로 교체 (4.00 → 4.25)
- 로컬 실측 1회 0.027달러·17초 (이전 약 0.021달러). 하루 전체 상한 15회는 유지 (30일 최대 약 12달러, 콘솔 월 15달러가 최종 안전장치)

### 6-15. 6-13 ~ 6-14 배포 (2026-10-22, 리비전 `fridge2plate-00011-ztk`)

- 첫 시도는 빌드 성공 후 리비전 생성 전에 세션이 끊겨 중단 → 이전 리비전(00010)이 계속 서비스, 다시 실행해 완료
- 사전 점검: 서버 키 없이 빌드 성공, 업로드 61개 파일(`.env.production` 외 비밀 파일·media·docs·scripts·experiments 제외)
- 배포 후 확인:
  - 보안 헤더 5종 적용, `X-Powered-By` 없음, `/api/seed-cookrcp` 404
  - `/`, `/history` 200, 방송 셰프 영상 4개, 상세 영상 정상, 식약처 검색 정상
  - AI 레시피 1회(콩나물·계란): 국·볶음·비빔밥으로 서로 다른 조리법, 단계 8~9개, 19.7초

### 6-16. 서비스 일시 중단 (2026-10-26)

- 사용자 요청으로 외부 접속 차단: `gcloud run services update fridge2plate --project fridge2plate-512301 --region us-central1 --ingress internal`
- 서비스·리비전(00011)·설정은 그대로 두고 인터넷에서 오는 요청만 막음 → 서비스 주소 접속 시 404. 요청이 없으니 AI·YouTube 비용도 생기지 않음
- 다시 열기: 같은 명령에서 `--ingress all`
- 참고: 이때 gcloud 기본 프로젝트가 다른 프로젝트(`friend-agent-course-512202`)로 바뀌어 있어, 명령에 `--project fridge2plate-512301`을 직접 지정함

---

## 부록: 다시 배포할 때

코드를 고친 뒤 다시 배포하려면, `deploy/cloud-run` 브랜치에서 3-1의 명령을 그대로 실행하면 됩니다.
API 활성화와 권한 부여(2-2, 2-4, 3-2)는 처음 한 번만 하면 됩니다.
`.env.local`의 키를 바꿨다면 `.env.production`(공개값)과 `env.yaml`(서버 비밀값)을 먼저 다시 만들어야 합니다.

```bash
git branch                    # deploy/cloud-run 인지 확인
gcloud run deploy fridge2plate --source . --region us-central1 --allow-unauthenticated \
  --env-vars-file env.yaml --set-secrets ANTHROPIC_API_KEY=Claude_Fridge2Plate:latest --quiet
```

배포 기록과 로그 확인:

```bash
gcloud run services describe fridge2plate --region us-central1   # 서비스 정보
gcloud run services logs read fridge2plate --region us-central1  # 서버 로그
```
