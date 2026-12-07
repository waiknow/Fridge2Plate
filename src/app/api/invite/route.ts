import { NextRequest, NextResponse } from "next/server";

const INVITE_CODE = process.env.INVITE_CODE || "clearfridge2024";

export async function POST(request: NextRequest) {
  try {
    const { code } = await request.json();
    if (typeof code !== "string" || code.trim().length === 0) {
      return NextResponse.json({ valid: false }, { status: 400 });
    }
    const valid = code.trim().toLowerCase() === INVITE_CODE.toLowerCase();
    return NextResponse.json({ valid });
  } catch {
    return NextResponse.json({ valid: false }, { status: 400 });
  }
}
