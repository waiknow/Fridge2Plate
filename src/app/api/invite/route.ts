import { NextRequest, NextResponse } from "next/server";
import { setInviteSession } from "@/lib/invite-session";

const INVITE_CODE = process.env.INVITE_CODE;

export async function POST(request: NextRequest) {
  if (!INVITE_CODE) {
    return NextResponse.json(
      { valid: false, error: "초대코드가 설정되지 않았습니다." },
      { status: 500 },
    );
  }

  try {
    const { code } = await request.json();
    if (typeof code !== "string" || code.trim().length === 0) {
      return NextResponse.json({ valid: false }, { status: 400 });
    }
    const valid = code.trim().toLowerCase() === INVITE_CODE.toLowerCase();
    if (!valid) return NextResponse.json({ valid: false });
    const res = NextResponse.json({ valid: true });
    return setInviteSession(res);
  } catch {
    return NextResponse.json({ valid: false }, { status: 400 });
  }
}
