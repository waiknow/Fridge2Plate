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

### 4-1. 레시피 검색 실패: Supabase 프로젝트 주소가 없음

- `/api/recipes`가 `{"error":"레시피 검색 중 오류가 발생했습니다."}` 반환
- Supabase 주소 `irkjisxmewxdatlytukr.supabase.co`가 DNS에서 조회되지 않음 (`NXDOMAIN`). 로컬에서도 같은 결과
- **배포 문제가 아니라 Supabase 프로젝트 상태 문제**. 무료 플랜 프로젝트가 장기간 미사용으로 일시 정지된 것으로 추정
- Supabase를 쓰는 로그인 기능과 기존 배포 버전도 같은 영향을 받음
- 조치: Supabase 대시보드에서 프로젝트 상태 확인 → 일시 정지면 복원(Restore). 복원 후 재배포 없이 바로 동작해야 함 (주소·키가 그대로라면)

---

## 5. 남은 할 일

- [ ] Supabase 프로젝트 복원 후 `/api/recipes` 재확인
- [ ] Supabase 대시보드 → Authentication → URL Configuration에 서비스 URL 추가 (로그인 후 돌아올 주소)
- [ ] (선택) 레시피 적재 API용 `ADMIN_SECRET`, `COOKRCP_API_KEY`를 `env.yaml`에 추가 (코드는 이 이름을 쓰는데 `.env.local`에는 `FOOD_DATA_API_KEY`만 있음)

---

## 부록: 다시 배포할 때

코드를 고친 뒤 다시 배포하려면, `deploy/cloud-run` 브랜치에서 3-1의 명령을 그대로 실행하면 됩니다.
API 활성화와 권한 부여(2-2, 2-4, 3-2)는 처음 한 번만 하면 됩니다.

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
