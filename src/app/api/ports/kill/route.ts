import { NextRequest, NextResponse } from "next/server";
import { killProcess, killPort } from "@/lib/scanner";

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { pid, port } = body;

  if (port) {
    const result = await killPort(port);
    return NextResponse.json(result);
  }

  if (pid) {
    const result = await killProcess(pid);
    return NextResponse.json(result);
  }

  return NextResponse.json(
    { success: false, message: "pid 또는 port가 필요합니다" },
    { status: 400 }
  );
}
