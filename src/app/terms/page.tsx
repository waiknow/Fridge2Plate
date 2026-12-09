import type { Metadata } from "next";
import PolicyLayout from "@/components/PolicyLayout";
import { CONTACT_EMAIL, OPERATOR_NAME, POLICY_EFFECTIVE_DATE, orTodo } from "@/lib/site";

export const metadata: Metadata = {
  title: "이용약관 — 냉장고를 털어라",
};

// 초안: 공개 전 운영자 검토가 필요하다.
export default function TermsPage() {
  return (
    <PolicyLayout title="이용약관" effectiveDate={POLICY_EFFECTIVE_DATE}>
      <section>
        <h2>제1조 (목적)</h2>
        <p>
          이 약관은 {orTodo(OPERATOR_NAME)}(이하 &quot;운영자&quot;)가 제공하는 &quot;냉장고를 털어라&quot;(이하
          &quot;서비스&quot;)의 이용 조건과 절차, 운영자와 이용자의 권리·의무를 정합니다.
        </p>
      </section>

      <section>
        <h2>제2조 (서비스 내용)</h2>
        <ul>
          <li>입력한 재료로 만들 수 있는 레시피 검색 (식품의약품안전처 조리식품 레시피 공공데이터 활용)</li>
          <li>AI가 레시피 영상을 참고해 만든 레시피 제안</li>
          <li>레시피 관련 유튜브 영상 안내</li>
          <li>회원의 본 레시피 기록 저장</li>
        </ul>
      </section>

      <section>
        <h2>제3조 (회원 가입과 탈퇴)</h2>
        <ul>
          <li>회원 가입은 구글 또는 카카오 계정으로 로그인하면 신청되며, 운영자가 승인한 뒤부터 회원 기능을 이용할 수 있습니다.</li>
          <li>운영자는 서비스 운영 상황에 따라 가입 신청을 승인하지 않거나, 이 약관을 위반한 회원의 승인을 취소할 수 있습니다.</li>
          <li>로그인하지 않은 이용자는 체험판으로 하루 정해진 횟수만큼 이용할 수 있습니다.</li>
          <li>회원은 마이 화면에서 언제든 탈퇴할 수 있으며, 탈퇴하면 계정과 기록은 바로 삭제되어 복구할 수 없습니다.</li>
        </ul>
      </section>

      <section>
        <h2>제4조 (이용 제한)</h2>
        <ul>
          <li>AI 레시피는 하루 이용 횟수가 정해져 있으며, 서비스 전체 사용량에 따라 일시적으로 이용이 제한될 수 있습니다.</li>
          <li>자동화된 방법으로 대량 요청하거나 서비스 운영을 방해하는 경우 이용을 제한할 수 있습니다.</li>
        </ul>
      </section>

      <section>
        <h2>제5조 (AI 레시피와 정보의 한계)</h2>
        <ul>
          <li>
            AI가 만든 레시피는 참고용이며 재료 분량, 조리 시간, 조리 방법이 정확하지 않을 수 있습니다. 조리 전에 내용을
            확인해 주세요.
          </li>
          <li>알레르기, 식이 제한, 식품 안전(익힘 정도, 보관 상태 등)은 이용자가 직접 판단해야 합니다.</li>
          <li>유튜브 영상과 외부 자료의 저작권은 각 권리자에게 있습니다.</li>
        </ul>
      </section>

      <section>
        <h2>제6조 (서비스 변경과 중단)</h2>
        <p>
          운영자는 운영상·기술상 필요에 따라 서비스 내용을 바꾸거나 중단할 수 있으며, 중요한 변경은 사전에 서비스 화면에
          알립니다.
        </p>
      </section>

      <section>
        <h2>제7조 (책임의 제한)</h2>
        <p>
          운영자는 무료로 제공되는 서비스와 관련해 고의 또는 중대한 과실이 없는 한, 이용자가 서비스 정보를 이용해 생긴
          손해에 대해 책임을 지지 않습니다.
        </p>
      </section>

      <section>
        <h2>제8조 (개인정보 보호)</h2>
        <p>개인정보 처리에 관한 사항은 개인정보처리방침을 따릅니다.</p>
      </section>

      <section>
        <h2>제9조 (문의)</h2>
        <p>서비스 이용 문의: {orTodo(CONTACT_EMAIL)}</p>
      </section>

      <section>
        <h2>부칙</h2>
        <p>이 약관은 {POLICY_EFFECTIVE_DATE}부터 시행합니다.</p>
      </section>
    </PolicyLayout>
  );
}
