import { NextRequest, NextResponse } from "next/server";
import { dockerAction } from "@/lib/scanner";

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { containerId, action } = body;

  if (!containerId || !action) {
    return NextResponse.json(
      { success: false, message: "containerId와 action이 필요합니다" },
      { status: 400 }
    );
  }

  if (!["stop", "start", "restart", "remove"].includes(action)) {
    return NextResponse.json(
      { success: false, message: "유효하지 않은 action입니다" },
      { status: 400 }
    );
  }

  const result = await dockerAction(containerId, action);
  return NextResponse.json(result);
}
