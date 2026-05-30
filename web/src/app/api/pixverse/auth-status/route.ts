import { NextResponse } from "next/server";
import { pixverseAuthStatus } from "@/lib/pixverse/cli";

export async function GET() {
  try {
    const data = await pixverseAuthStatus();
    return NextResponse.json({ ok: true, data });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

