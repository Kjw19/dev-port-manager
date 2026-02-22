import { NextRequest, NextResponse } from "next/server";
import { restartOnPort } from "@/lib/scanner";

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { pid, oldPort, newPort } = body;

  if (!pid || !oldPort || !newPort) {
    return NextResponse.json(
      { success: false, message: "pid, oldPort, newPort가 모두 필요합니다" },
      { status: 400 }
    );
  }

  if (newPort < 1 || newPort > 65535) {
    return NextResponse.json(
      { success: false, message: "포트 번호는 1~65535 사이여야 합니다" },
      { status: 400 }
    );
  }

  const result = await restartOnPort(pid, oldPort, newPort);
  return NextResponse.json(result);
}
