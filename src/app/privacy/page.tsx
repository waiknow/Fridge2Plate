import type { Metadata } from "next";
import PolicyLayout from "@/components/PolicyLayout";
import { CONTACT_EMAIL, OPERATOR_NAME, POLICY_EFFECTIVE_DATE, orTodo } from "@/lib/site";

export const metadata: Metadata = {
  title: "개인정보처리방침 — 냉장고를 털어라",
};

// 초안: 실제 코드가 저장·전송하는 항목을 기준으로 작성했다. 공개 전 운영자 검토가 필요하다.
export default function PrivacyPage() {
  return (
    <PolicyLayout title="개인정보처리방침" effectiveDate={POLICY_EFFECTIVE_DATE}>
      <p>
        {orTodo(OPERATOR_NAME)}(이하 &quot;운영자&quot;)는 &quot;냉장고를 털어라&quot;(이하 &quot;서비스&quot;)를 운영하면서
        이용자의 개인정보를 「개인정보 보호법」에 따라 처리하고 보호합니다.
      </p>

      <section>
        <h2>1. 처리하는 개인정보 항목</h2>
        <table>
          <thead>
            <tr>
              <th>구분</th>
              <th>항목</th>
              <th>수집 방법</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>회원(로그인)</td>
              <td>이메일, 이름 또는 닉네임, 프로필 사진 주소, 로그인 서비스(구글·카카오)의 회원 식별값, 가입·최근 로그인 일시</td>
              <td>구글·카카오 간편 로그인 시 해당 서비스로부터 제공받음</td>
            </tr>
            <tr>
              <td>회원 이용 기록</td>
              <td>본 레시피 이름, 검색할 때 입력한 재료, 본 시각</td>
              <td>레시피 상세 화면을 볼 때 자동 저장</td>
            </tr>
            <tr>
              <td>사용량 집계</td>
              <td>날짜별 AI 레시피 이용 횟수 (회원은 회원 식별값, 체험판은 무작위 기기 식별값과 IP 주소를 변환한 값 기준)</td>
              <td>AI 레시피 요청 시 자동 생성</td>
            </tr>
            <tr>
              <td>기기·접속 정보</td>
              <td>로그인 유지 정보, 초대 확인 쿠키, 체험판 기기 식별 쿠키, 체험판 이용 횟수(브라우저에만 저장)</td>
              <td>서비스 이용 시 브라우저에 저장</td>
            </tr>
          </tbody>
        </table>
        <p className="text-xs text-muted-foreground mt-2">
          IP 주소는 원래 값을 저장하지 않고, 되돌릴 수 없는 값으로 변환해 횟수 제한에만 씁니다.
        </p>
      </section>

      <section>
        <h2>2. 처리 목적</h2>
        <ul>
          <li>회원 식별과 로그인 유지</li>
          <li>본 레시피 기록 저장과 다시 보기 기능 제공</li>
          <li>AI 레시피 하루 이용 횟수 제한과 서비스 남용 방지</li>
          <li>
            인기 재료 안내: 여러 이용자가 입력한 재료를 개인을 알아볼 수 없게 합산해, 많이 검색된 재료 이름만
            메인 화면에 보여 줍니다.
          </li>
        </ul>
      </section>

      <section>
        <h2>3. 보유 및 이용 기간</h2>
        <ul>
          <li>회원 정보와 본 레시피 기록: 회원 탈퇴 시까지. 탈퇴하면 지체 없이 삭제합니다.</li>
          <li>회원의 AI 이용 횟수 기록: 회원 탈퇴 시 함께 삭제합니다.</li>
          <li>체험판 이용 횟수 기록: {orTodo("")} (보관 기간을 정해 기재)</li>
          <li>본 레시피 기록은 회원이 마이 화면이나 기록 화면에서 언제든 직접 삭제할 수 있습니다.</li>
        </ul>
      </section>

      <section>
        <h2>4. 개인정보 처리 위탁과 국외 이전</h2>
        <p>서비스 운영을 위해 아래 업체의 서비스를 이용합니다.</p>
        <table>
          <thead>
            <tr>
              <th>업체</th>
              <th>맡기는 일</th>
              <th>전달되는 정보</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Supabase Inc.</td>
              <td>회원 인증, 데이터베이스 저장</td>
              <td>1번의 회원·이용 기록·사용량 정보 (저장 지역: {orTodo("")})</td>
            </tr>
            <tr>
              <td>Vercel Inc. (미국)</td>
              <td>웹사이트 호스팅</td>
              <td>접속 과정에서 처리되는 IP 주소 등 접속 정보</td>
            </tr>
            <tr>
              <td>Anthropic PBC (미국)</td>
              <td>AI 레시피 생성</td>
              <td>입력한 재료와 레시피 영상 정보 (이름·이메일 등 회원 정보는 보내지 않음)</td>
            </tr>
            <tr>
              <td>Google LLC (미국)</td>
              <td>구글 로그인, 유튜브 영상 검색</td>
              <td>로그인 과정의 인증 정보, 레시피 이름(검색어)</td>
            </tr>
            <tr>
              <td>㈜카카오</td>
              <td>카카오 로그인</td>
              <td>로그인 과정의 인증 정보</td>
            </tr>
          </tbody>
        </table>
        <p className="text-xs text-muted-foreground mt-2">
          국외로 전달되는 정보는 서비스 이용 시점에 네트워크를 통해 전송되며, 각 업체의 보관 기간과 정책을 따릅니다.
        </p>
      </section>

      <section>
        <h2>5. 개인정보의 파기</h2>
        <p>
          보유 기간이 끝나거나 회원이 탈퇴하면 데이터베이스에서 지체 없이 삭제합니다. 전자적 파일은 복구할 수 없는
          방법으로 지웁니다.
        </p>
      </section>

      <section>
        <h2>6. 이용자의 권리와 행사 방법</h2>
        <ul>
          <li>마이 화면의 &quot;내가 제공한 정보 보기&quot;에서 저장된 정보를 확인할 수 있습니다.</li>
          <li>본 레시피 기록은 마이 화면 또는 기록 화면에서 개별·전체 삭제할 수 있습니다.</li>
          <li>마이 화면 맨 아래 &quot;회원 탈퇴&quot;로 계정과 모든 기록을 삭제할 수 있습니다.</li>
          <li>그 밖의 열람·정정·처리정지 요청은 아래 연락처로 보내 주시면 지체 없이 처리합니다.</li>
        </ul>
        <p className="text-xs text-muted-foreground mt-2">
          구글·카카오 계정의 앱 연결 해제는 각 서비스의 계정 설정에서도 할 수 있습니다.
        </p>
      </section>

      <section>
        <h2>7. 안전성 확보 조치</h2>
        <ul>
          <li>데이터베이스 행 단위 접근 제어로 본인 기록만 조회·삭제할 수 있게 합니다.</li>
          <li>관리용 키는 서버에서만 사용하며, 통신은 HTTPS로 암호화합니다.</li>
          <li>서버 기록에는 재료 이름, IP 주소, 회원 식별값의 원래 값을 남기지 않습니다.</li>
        </ul>
      </section>

      <section>
        <h2>8. 개인정보 보호책임자</h2>
        <ul>
          <li>책임자: {orTodo(OPERATOR_NAME)}</li>
          <li>연락처: {orTodo(CONTACT_EMAIL)}</li>
        </ul>
        <p className="text-xs text-muted-foreground mt-2">
          개인정보 침해 신고·상담은 개인정보침해신고센터(국번 없이 118), 개인정보분쟁조정위원회(1833-6972)에도 할 수
          있습니다.
        </p>
      </section>

      <section>
        <h2>9. 방침의 변경</h2>
        <p>이 방침을 바꿀 때는 시행 7일 전부터 서비스 화면에 알립니다.</p>
      </section>
    </PolicyLayout>
  );
}
