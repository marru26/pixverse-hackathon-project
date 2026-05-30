import { NextResponse } from "next/server";
import { z } from "zod";
import { runCommand } from "@/lib/exec/run";
import { getBinaryPaths } from "@/lib/binaries/paths";

const thumbSchema = z.object({
  url: z.string().optional(),
  width: z.number().optional(),
  height: z.number().optional(),
});

const infoSchema = z.object({
  title: z.string().optional(),
  duration: z.number().optional(),
  thumbnail: z.string().optional(),
  thumbnails: z
    .preprocess((v) => (Array.isArray(v) ? v : []), z.array(thumbSchema))
    .optional(),
});

function pickBestThumbnail(parsed: z.infer<typeof infoSchema>) {
  if (parsed.thumbnail) return parsed.thumbnail;
  const thumbs = parsed.thumbnails ?? [];
  const scored = thumbs
    .filter((t) => typeof t.url === "string" && t.url.length > 0)
    .map((t) => ({
      url: t.url as string,
      score: (t.width ?? 0) * (t.height ?? 0),
    }))
    .sort((a, b) => b.score - a.score);
  return scored[0]?.url;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const videoUrl = url.searchParams.get("url") ?? "";

  const parsedUrl = z.string().url().safeParse(videoUrl);
  if (!parsedUrl.success) {
    return NextResponse.json({ ok: false, error: "Invalid url" }, { status: 400 });
  }

  const { ytdlp } = getBinaryPaths();

  const info = await runCommand({
    cmd: ytdlp,
    argv: ["-J", "--skip-download", "--no-warnings", parsedUrl.data],
  });

  if (info.exitCode !== 0) {
    return NextResponse.json(
      { ok: false, error: info.stderr || "yt-dlp metadata failed" },
      { status: 500 },
    );
  }

  const parsed = infoSchema.parse(JSON.parse(info.stdout));

  return NextResponse.json({
    ok: true,
    data: {
      title: parsed.title ?? null,
      duration: parsed.duration ?? null,
      thumbnailUrl: pickBestThumbnail(parsed) ?? null,
    },
  });
}

