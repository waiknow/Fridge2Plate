# 03. 시퀀스 다이어그램

> Mermaid 형식 — GitHub·노션(코드 블록 언어 Mermaid)에서 그림으로 보임 · 2026-10-22 기준(deploy/cloud-run 브랜치)

## 1. 레시피 검색 (전체 흐름)

결과 화면에 들어가면 세 요청을 동시에 보낸다.

```mermaid
sequenceDiagram
    autonumber
    actor U as 사용자
    participant B as 브라우저 (Next.js 화면)
    participant S as Cloud Run 서버
    participant DB as Supabase DB
    participant C as Claude API
    participant Y as YouTube API

    U->>B: 재료 입력 후 "레시피 찾기"
    B->>B: /recipes?ingredients=... 이동

    par 식약처 레시피
        B->>S: GET /api/recipes
        alt 메모리 캐시 없음 (1시간마다)
            S->>DB: 레시피 1,161개 + 재료 조회
        end
        S->>DB: 사진 숨김 목록 (10분 캐시)
        S->>S: 기본 양념 제외 일치율 계산, 50% 이상만
        S-->>B: 식약처 레시피 (상위 30개)
    and AI 레시피
        B->>S: POST /api/ai-recipes
        Note over S,C: 사용량 확인 → Claude 호출 (2번 그림)
        S-->>B: AI 레시피 3개 (약 12~15초)
        B->>B: sessionStorage에 결과 보관
    and 방송 셰프 영상
        B->>S: GET /api/tv-recipes
        S->>DB: tv_video_cache 조회
        alt 캐시 없음 또는 7일 지남
            S->>Y: 냉장고를 부탁해 검색
            S->>Y: 흑백요리사 검색
            S->>S: 공식 채널 + 제목에 재료 포함만
            S->>Y: 조회수 조회
            S->>DB: 캐시 저장
        end
        S-->>B: 영상 최대 4개 (조회수 순)
    end

    B-->>U: 식약처 → AI → 방송 영상 순서로 표시
```

## 2. AI 레시피 생성 (사용량 제한)

```mermaid
sequenceDiagram
    autonumber
    participant B as 브라우저
    participant S as Cloud Run 서버
    participant A as Supabase Auth
    participant DB as Supabase DB
    participant C as Claude API
    participant L as Cloud Logging

    B->>S: POST /api/ai-recipes (재료, 로그인 토큰)
    S->>S: 입력 검사 (재료 20개, 각 30자)
    alt 형식 오류
        S-->>B: 400 잘못된 요청
    end

    alt 로그인 토큰 있음
        S->>A: 토큰 확인
        A-->>S: 사용자 ID → 하루 10회
    else 체험판
        S->>S: 기기 쿠키 서명 확인 (없거나 위조면 새 기기 ID)
        S->>S: IP 해시 계산 → 기기 2회 / IP 20회
    end

    S->>DB: consume_ai_quota_v2 (전체 15 → IP → 기기/사용자)
    alt 한도 초과
        DB-->>S: 거절 (전체 / IP / 개인)
        S->>L: 기록 (limit_*)
        S-->>B: 429 안내 문구 (+ 새 기기 쿠키)
    else 허용
        DB-->>S: 남은 횟수
        S->>C: Sonnet 5.5 호출 (JSON 형식 지정)
        alt 성공
            C-->>S: 레시피 3개 + 토큰 수
            S->>L: 기록 (토큰, 비용, 처리 시간)
            S-->>B: 레시피 + 남은 횟수
        else 거절·오류
            S->>DB: refund_ai_quota_v2 (횟수 환불)
            S->>L: 기록 (refusal / error)
            S-->>B: 오류 안내
        end
    end
```

## 3. 레시피 상세 화면

```mermaid
sequenceDiagram
    autonumber
    actor U as 사용자
    participant B as 브라우저
    participant S as Cloud Run 서버
    participant DB as Supabase DB
    participant Y as YouTube API
    participant K as 쿠팡 (새 창)

    U->>B: 레시피 카드 클릭
    alt 식약처 레시피 (/recipes/숫자)
        B->>S: GET /api/recipes/{id}
        S->>DB: 레시피·재료·단계·영양 조회
        S->>S: 재료명 정리, 숨김 목록의 사진 제거
        S-->>B: 레시피 상세
    else AI 레시피 (/recipes/ai-...)
        B->>B: sessionStorage에서 꺼냄 (서버 호출 없음)
    end

    B->>S: GET /api/youtube?q=요리이름
    S->>DB: youtube_cache 조회
    alt 캐시 없음
        S->>Y: 검색 (외부 재생 허용 영상만)
        S->>DB: 캐시 저장
    end
    S-->>B: 영상 ID → 임베드 재생

    opt 로그인 사용자
        B->>DB: recipe_history 저장 (RLS: 본인만, 같은 레시피는 시간만 갱신)
    end

    U->>B: 부족한 재료 이름 클릭
    B->>K: 쿠팡 검색 결과 열기
```

## 4. Google 로그인

```mermaid
sequenceDiagram
    autonumber
    actor U as 사용자
    participant B as 브라우저
    participant A as Supabase Auth
    participant G as Google

    U->>B: "Google" 버튼
    B->>A: GET /auth/v1/settings (켜진 로그인 방식 확인)
    alt Google 꺼짐
        B-->>U: "준비 중이에요" 안내
    else 켜짐
        B->>A: signInWithOAuth(google)
        A->>G: 로그인 화면으로 이동
        U->>G: 구글 계정 로그인·동의
        G->>A: /auth/v1/callback (인증 코드)
        A->>A: 사용자 생성 또는 같은 이메일 계정에 연결
        A-->>B: 서비스 주소로 돌아옴 (세션 토큰)
        B->>B: 세션 저장 → 재료 입력 화면
    end
```
