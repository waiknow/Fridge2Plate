import { redirect } from "next/navigation";

// 예전 "내 기록" 주소 → 레시피북으로
export default function HistoryRedirect() {
  redirect("/book");
}
