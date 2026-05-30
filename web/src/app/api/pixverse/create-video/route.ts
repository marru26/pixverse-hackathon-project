import { NextResponse } from "next/server";
import { z } from "zod";
import { pixverseCreateVideo } from "@/lib/pixverse/cli";

const bodySchema = z.object({
  prompt: z.string().min(1),
  model: z.string().min(1).optional(),
  quality: z.string().min(1).optional(),
  aspectRatio: z.string().min(1).optional(),
  durationSeconds: z.number().int().min(1).max(15).optional(),
  noWait: z.boolean().optional(),
});

export async function POST(request: Request) {
  try {
    const body = bodySchema.parse(await request.json());
    const data = await pixverseCreateVideo(body);
    return NextResponse.json({ ok: true, data });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

