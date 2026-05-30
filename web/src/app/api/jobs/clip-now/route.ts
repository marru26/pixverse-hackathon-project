import { NextResponse } from "next/server";
import { z } from "zod";
import { jobStore } from "@/lib/jobs/store";
import { startClipNowJob, type ClipNowInput } from "@/lib/jobs/clip-now";

const bodySchema = z.object({
  youtubeUrl: z.string().url(),
  maxDurationSeconds: z.number().int().min(5).max(90),
  clipCount: z.number().int().min(1).max(10),
  ratio: z.enum(["16:9", "9:16-crop", "9:16-pad", "1:1"]),
  quality: z.enum(["1080p", "720p", "480p"]),
  geminiApiKey: z.string().min(1).optional(),
});

export async function POST(request: Request) {
  const body = bodySchema.parse(await request.json());

  const job = jobStore.createJob();
  const input: ClipNowInput = {
    youtubeUrl: body.youtubeUrl,
    maxDurationSeconds: body.maxDurationSeconds,
    clipCount: body.clipCount,
    ratio: body.ratio,
    quality: body.quality,
    geminiApiKey: body.geminiApiKey,
  };

  setTimeout(() => {
    void startClipNowJob(job.id, input);
  }, 0);

  return NextResponse.json({ ok: true, jobId: job.id });
}

