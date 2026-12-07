# 코드 리뷰 결과

검토 기준은 `e842eeb`이다. API 라우트 6개, 유틸리티 9개, 컴포넌트 12개, `next.config.ts`를 읽고 관련 화면과 데이터베이스 권한 설정을 대조했다. 가장 먼저 고칠 부분은 초대 확인과 AI 비용 한도다. 두 정책 모두 화면에 표시되는 약속과 서버가 실제로 보장하는 범위가 다르다.

줄 번호는 검토 기준 커밋을 따른다. 검토 도중 별도 변경에서 초대코드 고정값을 제거하고 설정 누락 시 500을 반환하는 것을 확인했다. 아래 초대코드 항목 중 고정값 문제는 이 변경으로 해소되며, 시도 횟수 제한과 서버 측 초대 세션 확인은 여전히 필요하다.

## 보안 이슈 (심각도: 높음/보통/낮음)

| 심각도 | 발견 사항과 영향 | 조치 | 근거 |
|---|---|---|---|
| 높음 | **초대 여부를 서버에서 확인하지 않는다.** 초대 성공 응답에는 참·거짓만 있고 홈 화면은 브라우저 저장값으로 통과를 판단한다. AI 생성과 영상 검색은 초대받지 않은 요청에도 서비스 공용 한도를 배정한다. 정상 이용자에게 돌아갈 일일 사용량이 소진될 수 있다. | 초대 성공 시 만료 시간이 있는 서버 검증용 세션을 발급하고, 초대 전용 API에서 외부 호출이나 사용량 차감 전에 확인한다. | `src/app/api/invite/route.ts:12`, `src/components/InviteGate.tsx:31`, `src/app/page.tsx:75`, `src/app/api/ai-recipes/route.ts:144`, `src/app/api/tv-recipes/route.ts:129`, `src/app/api/youtube/route.ts:34` |
| 보통 | **초대코드 설정이 빠져도 고정 코드로 인증이 열린다.** 코드 비교 시도에도 서버 측 횟수 제한이 없다. 서버에서 초대 세션을 검증하더라도 이 발급 경로는 별도로 보호해야 한다. | 고정값을 없애고 설정 누락 시 발급을 중단한다. 실패 시도를 일정 시간 단위로 제한하고 코드 원문은 기록하지 않는다. | `src/app/api/invite/route.ts:3`, `src/app/api/invite/route.ts:11` |
| 보통 | **유료 AI 호출이 끝난 뒤에도 서비스 전체 한도가 복구된다.** 모델이 사용 토큰 수를 반환한 거절 응답이나 결과 해석 실패에도 공용 횟수를 돌려준다. 실제 사용 비용이 발생한 호출이 일일 예산 계산에서 빠질 수 있다. | 사용자에게 돌려줄 이용권과 서비스 비용 장부를 분리한다. 공급자가 사용량을 반환하면 결과의 성공 여부와 관계없이 비용에 반영한다. | `src/app/api/ai-recipes/route.ts:206`, `src/app/api/ai-recipes/route.ts:215`, `src/app/api/ai-recipes/route.ts:244`, `supabase/migrations/20261021_ai_quota_v2_device.sql:73` |
| 낮음 | **이미지 주소 검사가 설정한 출처보다 넓다.** 문자열 끝부분만 비교해 허용 이름으로 끝나는 다른 호스트도 통과하고 HTTPS도 강제하지 않는다. 카드와 상세 화면은 일반 이미지 태그를 써서 Next.js의 호스트 설정을 거치지 않는다. 잘못된 원본 주소가 저장되면 방문자의 브라우저가 의도하지 않은 출처에 이미지를 요청할 수 있다. | URL을 한 번 해석해 프로토콜과 호스트를 정확히 비교한다. 기존 HTTP 원본은 HTTPS 제공 여부를 확인한 뒤 전환한다. | `src/lib/safe-image.ts:4`, `src/components/RecipeCard.tsx:25`, `src/components/MfdsRecipeDetail.tsx:211`, `next.config.ts:23` |
| 낮음 | **보안 헤더의 보호 범위가 제한적이다.** 콘텐츠 보안 정책(CSP)은 외부 페이지가 앱을 프레임에 넣는 것만 차단한다. 스크립트·이미지·외부 프레임의 출처 제한과 HTTPS 강제 헤더(HSTS)는 앱 설정에 없다. 배포 앞단에서 HSTS를 추가하는지는 미확인이다. | 실제 응답 헤더를 확인한다. CSP를 보고 전용 모드로 먼저 적용해 로그인, 이미지, YouTube 재생을 점검한 뒤 강제하고, HTTPS 전용 운영 도메인에 HSTS를 적용한다. | `next.config.ts:10`, `next.config.ts:13`, `src/components/YoutubeEmbed.tsx:15` |

컴포넌트에서 사용자 입력을 HTML로 직접 삽입하는 경로는 발견하지 못했다. 재료명과 영상 제목은 React 텍스트로 표시하고, 구매 링크는 검색어를 인코딩하며, 영상 재생 주소는 고정 도메인과 검증한 영상 ID로 조립한다. 근거는 `src/components/IngredientInput.tsx:69`, `src/components/TvRecipeVideos.tsx:91`, `src/components/IngredientBuyLink.tsx:15`, `src/components/YoutubeEmbed.tsx:9`이다.

공개용 Supabase 키는 브라우저에서 쓰고 관리자 키는 서버 유틸리티에서 읽는다. 검토 범위에서 관리자 키를 응답이나 AI 로그에 넣는 코드는 발견하지 못했다. 조회 기록에는 본인 행만 읽고 바꾸는 데이터베이스 정책이 정의돼 있다. 운영 DB에 이 정책이 적용됐는지는 별도 확인이 필요하다. 근거는 `src/lib/supabase.ts:4`, `src/lib/supabase-admin.ts:11`, `src/lib/ai-log.ts:39`, `supabase/migrations/20261022_recipe_history.sql:20`이다. [Supabase 키 권한 설명](https://supabase.com/docs/guides/getting-started/api-keys)

## 코드 품질 이슈

| 문제 | 사용자 영향과 수정 방향 | 근거 |
|---|---|---|
| 방송 영상 검색 장애가 7일간 저장된다 | YouTube가 오류 상태를 보내면 검색 함수가 빈 배열을 반환한다. 한 프로그램만 실패해도 불완전한 결과가 정상 캐시를 덮어쓴다. 성공과 실패를 구분해 전체 검색 성공 시에만 캐시를 교체하고, 장애 시 이전 결과를 사용한다. 일반 영상 검색도 통신·JSON 해석 오류를 처리하고 검증된 영상 ID만 반환한다. | `src/app/api/tv-recipes/route.ts:32`, `src/app/api/tv-recipes/route.ts:73`, `src/app/api/tv-recipes/route.ts:157`, `src/app/api/youtube/route.ts:49`, `src/app/api/youtube/route.ts:64` |
| 상세 조회에서 입력 오류와 DB 장애가 모두 404로 보인다 | ID를 숫자로 변환한 뒤 유효성을 확인하지 않고 조회한다. DB 권한 오류나 연결 실패도 ‘레시피 없음’으로 표시한다. 양의 안전한 정수만 받고 잘못된 ID는 400, 정상 조회에서 행이 없으면 404, DB 장애는 5xx로 구분한다. 화면에도 재시도 가능한 상태를 표시한다. | `src/app/api/recipes/[id]/route.ts:11`, `src/app/api/recipes/[id]/route.ts:26`, `src/components/MfdsRecipeDetail.tsx:47`, `src/components/MfdsRecipeDetail.tsx:63` |
| AI 이용권 환불 실패를 놓치며 날짜가 달라질 수 있다 | 환불 함수가 DB의 오류 반환값을 확인하지 않는다. 한국 시각 자정 직전 차감한 요청이 다음 날 실패하면 환불이 다음 날 장부에 적용된다. 차감한 날짜와 요청 식별자를 보관하고 같은 요청은 한 번만 복구하며 실패는 운영 로그에 남긴다. | `src/lib/ai-quota.ts:116`, `src/app/api/ai-recipes/route.ts:244`, `supabase/migrations/20261021_ai_quota_v2_device.sql:74` |
| 인증 오류가 손님 사용량으로 넘어간다 | 토큰이 있어도 사용자 확인 오류를 읽지 않고 기기 기준 한도로 전환한다. 만료 토큰이면 재로그인을 안내하고, 인증 서비스 장애면 재시도 응답을 반환해야 로그인 사용자의 요청이 체험판으로 차감되지 않는다. | `src/lib/ai-quota.ts:63`, `src/lib/ai-quota.ts:77`, `src/app/api/ai-recipes/route.ts:156` |
| 화면에서 받은 재료를 API마다 다르게 처리한다 | 입력창은 개수와 길이를 제한하지 않는다. 일반 검색은 20개·30자 초과분을 제외하지만 AI는 요청 전체를 거절한다. 입력 단계에서 한도를 안내하고 두 경로에서 같은 검증 함수를 사용한다. 방송 검색의 3개·20자 제한은 화면에 따로 표시한다. | `src/components/IngredientInput.tsx:18`, `src/app/page.tsx:241`, `src/app/api/recipes/route.ts:45`, `src/app/api/ai-recipes/route.ts:128`, `src/app/api/tv-recipes/route.ts:97` |
| 이전 요청이 새 화면을 덮어쓸 수 있다 | 상세 화면과 영상 목록은 요청 취소나 최신 요청 확인 없이 결과를 반영한다. 재료나 레시피가 빠르게 바뀌면 이전 응답이 뒤늦게 표시된다. 요청을 취소하거나 최신 요청만 반영하고, 상세 기록에 쓰는 재료가 바뀌는 경우도 반영한다. | `src/components/MfdsRecipeDetail.tsx:24`, `src/components/MfdsRecipeDetail.tsx:49`, `src/components/TvRecipeVideos.tsx:24` |
| 재료 이름의 접두어를 기본 양념으로 오인한다 | 기본 양념 목록의 ‘파’로 시작하는 ‘파프리카’도 일치율 계산에서 제외된다. 그 재료만 가진 사용자는 관련 레시피를 놓칠 수 있다. 재료 이름을 정리한 뒤 양념 목록과 비교하고 ‘파’와 ‘파프리카’를 서로 다른 사례로 검사한다. | `src/lib/match.ts:5`, `src/lib/match.ts:57`, `src/lib/match.ts:61` |
| 데이터 형식과 쓰기 성공을 실제로 확인하지 않는다 | 사용량 응답과 조회 기록은 타입 단언으로 형식을 가정한다. 예전 형식의 기록이나 DB 함수 변경을 컴파일 단계에서 발견하기 어렵다. 조회 기록 저장은 DB가 돌려준 오류도 버린다. DB 스키마에서 타입을 생성하고 저장된 JSON의 필수 필드를 검사하며, 기록 저장 실패를 관찰할 수 있게 한다. | `src/lib/ai-quota.ts:112`, `src/lib/history.ts:35`, `src/lib/history.ts:56`, `src/app/api/recipes/route.ts:32` |
| 사용하지 않는 함수와 중복 타입이 있다 | 카드의 색상 함수에는 호출처가 없고, 방송 영상의 응답 타입은 서버와 화면에 각각 선언돼 있다. 미사용 함수를 제거하고 영상 응답 타입을 공유하면 응답 변경이 화면에도 반영된다. | `src/components/RecipeCard.tsx:5`, `src/app/api/tv-recipes/route.ts:40`, `src/components/TvRecipeVideos.tsx:6` |

## 개선 제안

1. **초대와 비용 한도부터 회귀 테스트로 고정한다.** 초대 세션 유무와 만료 여부에 따른 접근 결과, 공급자가 토큰을 사용한 뒤 실패했을 때의 비용 기록, 자정을 넘긴 이용권 환불을 검증한다. `src/app/api/invite/route.ts:5`, `src/app/api/ai-recipes/route.ts:214`, `src/lib/ai-quota.ts:116`.
2. **검색 캐시 갱신을 한 번만 실행한다.** 같은 서버에서 캐시가 만료된 직후 요청이 겹치면 각각 전체 레시피를 다시 읽는다. 진행 중인 갱신 작업을 공유하고 실패하면 다음 요청에서 다시 시도하게 한다. 이미지 숨김 목록도 장애 중에 매 요청마다 DB를 재조회하지 않도록 재시도 간격을 둔다. `src/app/api/recipes/route.ts:15`, `src/app/api/recipes/route.ts:40`, `src/lib/image-flags.ts:26`.
3. **서버 키의 용도를 분리한다.** 관리자 모듈에 브라우저 코드에서 가져오면 빌드가 실패하는 보호 장치를 둔다. 기기 쿠키 서명과 IP 식별에는 별도 비밀값을 쓰면 관리자 키 교체가 체험판 식별에 미치는 영향을 줄일 수 있다. `src/lib/supabase-admin.ts:1`, `src/lib/ai-quota.ts:28`, `src/lib/ai-quota.ts:50`.

**검증 기록.** 지정 경로에서 ESLint(코드 규칙 검사)는 오류 0건, 경고 6건이었다. 미사용 함수 1건, 화면 갱신 조건 누락 1건, 일반 이미지 태그 4건이다. 프로젝트 타입 검사(`tsc --noEmit --incremental false`)는 첫 실행에서 Next.js 타입 선언을 찾지 못했으나, 별도 의존성 변경을 확인한 뒤 같은 명령을 재실행해 통과했다. 운영 API 호출, 실사용 키 확인, 운영 응답 헤더 측정은 수행하지 않았다.
