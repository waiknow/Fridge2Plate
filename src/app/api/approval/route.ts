import { NextRequest, NextResponse } from "next/server";
import { getApprovalStatus, isAdmin, userFromRequest } from "@/lib/approval";

// 로그인한 본인의 가입 승인 상태
export async function GET(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const status = await getApprovalStatus(user);
    return NextResponse.json({ status, isAdmin: isAdmin(user) });
  } catch {
    return NextResponse.json({ error: "approval_unavailable" }, { status: 500 });
  }
}
