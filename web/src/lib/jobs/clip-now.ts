import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { z } from "zod";
import { jobStore } from "@/lib/jobs/store";
import { getServerEnv } from "@/lib/env";
import { runCommand } from "@/lib/exec/run";
import { geminiGenerateText } from "@/lib/gemini/client";
import { getBinaryPaths } from "@/lib/binaries/paths";

const chapterSchema = z.object({
  start_time: z.number().optional(),
  end_time: z.number().optional(),
  title: z.string().optional(),
});

const chaptersSchema = z.preprocess((v) => {
  if (!Array.isArray(v)) return [];
  return v;
}, z.array(chapterSchema));

const thumbnailSchema = z.object({
  url: z.string().optional(),
  width: z.number().optional(),
  height: z.number().optional(),
});

const thumbnailsSchema = z.preprocess((v) => {
  if (!Array.isArray(v)) return [];
  return v;
}, z.array(thumbnailSchema));

const ytdlpInfoSchema = z.object({
  title: z.string().optional(),
  duration: z.number().optional(),
  chapters: chaptersSchema.optional(),
  thumbnail: z.string().optional(),
  thumbnails: thumbnailsSchema.optional(),
  description: z.string().optional(),
});

const clipSchema = z.object({
  start: z.number().min(0),
  end: z.number().min(0),
  reason: z.string().optional(),
});

export type ClipNowInput = {
  youtubeUrl: string;
  maxDurationSeconds: number;
  clipCount: number;
  ratio: "16:9" | "9:16-crop" | "9:16-pad" | "1:1";
  quality: "1080p" | "720p" | "480p";
  geminiApiKey?: string;
};

function getWorkspaceRoot() {
  return path.resolve(process.cwd(), "workspace");
}

function clipDimensions(args: {
  ratio: ClipNowInput["ratio"];
  quality: ClipNowInput["quality"];
}) {
  const q =
    args.quality === "1080p" ? 1080 : args.quality === "720p" ? 720 : 480;
  const w16 = q === 1080 ? 1920 : q === 720 ? 1280 : 854;
  const h16 = q;

  if (args.ratio === "16:9") return { width: w16, height: h16 };
  if (args.ratio === "1:1") return { width: q, height: q };
  return { width: q, height: q === 1080 ? 1920 : q === 720 ? 1280 : 854 };
}

function buildFfmpegFilter(args: {
  ratio: ClipNowInput["ratio"];
  width: number;
  height: number;
}) {
  if (args.ratio === "16:9") return `scale=-2:${args.height}`;
  if (args.ratio === "9:16-pad") {
    return `scale=${args.width}:-2,pad=${args.width}:${args.height}:(ow-iw)/2:(oh-ih)/2`;
  }
  if (args.ratio === "9:16-crop") {
    return `scale=-2:${args.height},crop=${args.width}:${args.height}`;
  }
  return `scale=-2:${args.height},crop=${args.width}:${args.height}`;
}

function normalizeClips(
  clips: Array<{ start: number; end: number; reason?: string }>,
  maxDurationSeconds: number,
) {
  const out: Array<{ start: number; end: number; reason?: string }> = [];

  for (const c of clips) {
    const start = Math.max(0, Math.min(c.start, c.end));
    const end = Math.max(start, c.end);
    const dur = end - start;
    const finalEnd = dur > maxDurationSeconds ? start + maxDurationSeconds : end;
    out.push({ start, end: finalEnd, reason: c.reason });
  }

  return out;
}

function fallbackFromChapters(args: {
  chapters: Array<{ start_time?: number; end_time?: number; title?: string }>;
  maxDurationSeconds: number;
  clipCount: number;
}) {
  const picks: Array<{ start: number; end: number; reason?: string }> = [];
  for (const ch of args.chapters) {
    if (typeof ch.start_time !== "number") continue;
    const start = ch.start_time;
    const end = start + args.maxDurationSeconds;
    picks.push({ start, end, reason: ch.title });
    if (picks.length >= args.clipCount) break;
  }
  return picks;
}

function secondsToTimestamp(s: number) {
  const sec = Math.max(0, Math.floor(s));
  const hh = String(Math.floor(sec / 3600)).padStart(2, "0");
  const mm = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
  const ss = String(sec % 60).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

function timestampToSeconds(ts: string) {
  const m = ts.match(/^(\d{2}):(\d{2}):(\d{2})$/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  const ss = Number(m[3]);
  if (![hh, mm, ss].every((n) => Number.isFinite(n))) return null;
  return hh * 3600 + mm * 60 + ss;
}

function parseGeminiLines(text: string) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const out: Array<{ start: number; end: number; reason?: string }> = [];

  for (const line of lines) {
    const m = line.match(
      /^(\d{2}:\d{2}:\d{2})\s*-\s*(\d{2}:\d{2}:\d{2})\s+(.+)$/,
    );
    if (!m) continue;
    const start = timestampToSeconds(m[1]);
    const end = timestampToSeconds(m[2]);
    if (start === null || end === null) continue;
    out.push({ start, end, reason: m[3]?.trim() || undefined });
  }

  return out;
}

function assTimestamp(seconds: number) {
  const s = Math.max(0, seconds);
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = Math.floor(s % 60);
  const cs = Math.floor((s - Math.floor(s)) * 100);
  return `${hh}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

function escapeAssText(s: string) {
  return s.replaceAll("{", "(").replaceAll("}", ")").replaceAll("\n", " ");
}

function escapeFfmpegFilterPath(p: string) {
  return p
    .replaceAll("\\", "/")
    .replaceAll(":", "\\:")
    .replaceAll("'", "\\'");
}

function buildKaraokeAssFromSegments(args: {
  videoTitle: string;
  segments: Array<{ start: number; end: number; text: string }>;
}) {
  const header = [
    "[Script Info]",
    "ScriptType: v4.00+",
    "WrapStyle: 2",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    "Style: Default,Arial Black,56,&H00FFFFFF,&H00FFFF00,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,2.5,0,2,60,60,150,1",
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  ].join("\n");

  const events: string[] = [];

  for (const seg of args.segments) {
    const start = seg.start;
    const end = seg.end;
    const text = (seg.text ?? "").trim();
    if (!text) continue;

    const words = text.split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;

    const durCs = Math.max(1, Math.round((end - start) * 100));
    const weights = words.map((w) => Math.max(1, w.length));
    const totalWeight = weights.reduce((a, b) => a + b, 0);

    const wordDurations = weights.map((w) =>
      Math.max(1, Math.round((w / totalWeight) * durCs)),
    );
    const sum = wordDurations.reduce((a, b) => a + b, 0);
    wordDurations[wordDurations.length - 1] += durCs - sum;

    const karaoke = words
      .map((w, i) => `{\\kf${wordDurations[i]}}${escapeAssText(w)} `)
      .join("")
      .trimEnd();

    events.push(
      `Dialogue: 0,${assTimestamp(start)},${assTimestamp(end)},Default,,0,0,0,,${karaoke}`,
    );
  }

  return `${header}\n${events.join("\n")}\n`;
}

function parseWhisperJsonSegments(jsonRaw: unknown) {
  const segmentSchema = z.object({
    start: z.number().optional(),
    end: z.number().optional(),
    text: z.string().optional(),
  });

  const wrappedSchema = z.object({
    segments: z.array(segmentSchema).optional(),
    transcription: z.array(segmentSchema).optional(),
  });

  const arr = z.array(segmentSchema).safeParse(jsonRaw);
  if (arr.success) {
    return arr.data
      .filter((s) => typeof s.start === "number" && typeof s.end === "number")
      .map((s) => ({ start: s.start as number, end: s.end as number, text: s.text ?? "" }));
  }

  const wrapped = wrappedSchema.safeParse(jsonRaw);
  if (wrapped.success) {
    const segments = wrapped.data.segments ?? wrapped.data.transcription ?? [];
    return segments
      .filter((s) => typeof s.start === "number" && typeof s.end === "number")
      .map((s) => ({ start: s.start as number, end: s.end as number, text: s.text ?? "" }));
  }

  return [];
}

export async function startClipNowJob(jobId: string, input: ClipNowInput) {
  const env = getServerEnv();
  const { ytdlp, ffmpeg, ffprobe, whisper } = getBinaryPaths();

  try {
    await fs.mkdir(path.join(getWorkspaceRoot(), "videos"), { recursive: true });
    await fs.mkdir(path.join(getWorkspaceRoot(), "clips"), { recursive: true });
    await fs.mkdir(path.join(getWorkspaceRoot(), "clips_burned"), { recursive: true });

    jobStore.setStatus(jobId, {
      state: "fetching_metadata",
      progress: 5,
      message: "Mengambil metadata video...",
    });

    const info = await runCommand({
      cmd: ytdlp,
      argv: ["-J", "--skip-download", "--no-warnings", input.youtubeUrl],
    });

    if (info.exitCode !== 0) {
      throw new Error(info.stderr || "yt-dlp metadata failed");
    }

    const parsed = ytdlpInfoSchema.parse(JSON.parse(info.stdout));
    const title = parsed.title ?? "youtube_video";
    jobStore.log(jobId, `Video: ${title}`);

    const maxDurationSeconds = Math.max(5, Math.min(input.maxDurationSeconds, 90));
    const clipCount = Math.max(1, Math.min(input.clipCount, 10));

    jobStore.setStatus(jobId, {
      state: "analyzing",
      progress: 15,
      message: "Menganalisis bagian viral...",
    });

    const chapters = parsed.chapters ?? [];

    let clips: Array<{ start: number; end: number; reason?: string }> = [];
    const apiKey = input.geminiApiKey || env.GEMINI_API_KEY;

    if (apiKey) {
      const chapterLines = chapters
        .filter((c) => typeof c.start_time === "number")
        .slice(0, 120)
        .map((c) => {
          const s = secondsToTimestamp(Math.floor(c.start_time ?? 0));
          const end = secondsToTimestamp(
            Math.floor((c.start_time ?? 0) + maxDurationSeconds),
          );
          const t = c.title ?? "";
          return `${s} - ${end} ${t}`.trim();
        })
        .join("\n");

      const prompt = [
        `URL : ${input.youtubeUrl}`,
        `Mau berapa clip : ${clipCount}`,
        "",
        "[INFORMASI STRUKTUR & KONTEN VIDEO (OFFLINE fallback)]:",
        `Judul Video: ${parsed.title ?? ""}`,
        "",
        "*Catatan untuk AI: Karena keterbatasan koneksi ke YouTube, silakan gunakan data judul, bab, dan momen terpopuler di atas untuk memprediksi dan memilah klip terbaik.*",
        "",
        "[Prompt]:",
        "",
        "Bertindaklah sebagai Video Editor & Viral Strategist. Analisis video dari URL/metadata yang saya berikan dan buatkan daftar potongan clip terbaik.",
        "",
        "Ketentuan Format Output (WAJIB DIIKUTI PERSIS):",
        "- Tuliskan daftar klip dalam format satu baris per klip, persis seperti contoh berikut:",
        "[start_timestamp] - [end_timestamp] [Rekomendasi Judul Klip Singkat]",
        "",
        "Contoh:",
        "00:00:05 - 00:00:20 Aldi taher nyanyi pecah banget",
        "00:01:15 - 00:01:30 Obrolan seru dr tirta tentang kopi",
        "",
        `- Durasi setiap klip sebaiknya tidak melebihi ${maxDurationSeconds} detik.`,
        "- Judul klip harus menarik, viral-worthy, dan mendeskripsikan secara singkat isi momen klip tersebut.",
        "- JANGAN berikan penomoran list, JANGAN berikan penjelasan analisis panjang lebar di bawahnya, dan JANGAN berikan teks pembuka atau penutup apapun.",
        "",
        "[DATA BAB / TIMESTAMP (fallback)]:",
        chapterLines || "(no chapters)",
      ].join("\n");

      const text = await geminiGenerateText({
        apiKey,
        prompt,
        model: env.GEMINI_MODEL,
      });
      clips = parseGeminiLines(text);

      if (clips.length === 0) {
        const cleaned = text
          .trim()
          .replace(/^```json\s*/i, "")
          .replace(/^```\s*/i, "")
          .replace(/```$/i, "");

        const arr = z.array(clipSchema).safeParse(JSON.parse(cleaned));
        if (arr.success) clips = arr.data;
      }
    }

    if (clips.length === 0) {
      clips = fallbackFromChapters({
        chapters,
        maxDurationSeconds,
        clipCount,
      });
    }

    if (clips.length === 0) {
      clips = [{ start: 0, end: maxDurationSeconds, reason: "Intro" }];
    }

    clips = normalizeClips(clips, maxDurationSeconds).slice(0, clipCount);
    jobStore.setResult(jobId, { videoTitle: title, timestamps: clips });

    jobStore.setStatus(jobId, {
      state: "downloading",
      progress: 15,
      message: "Download video source...",
    });

    const safeTitle = title.replace(/[^\w\-]+/g, "_").slice(0, 60);
    const urlHash = crypto
      .createHash("sha1")
      .update(input.youtubeUrl)
      .digest("hex")
      .slice(0, 12);
    const videoOut = path.join(getWorkspaceRoot(), "videos", `${urlHash}_${safeTitle}.mp4`);

    const existing = await fs
      .stat(videoOut)
      .then((s) => (s.isFile() && s.size > 0 ? s : null))
      .catch(() => null);

    if (existing) {
      jobStore.setStatus(jobId, {
        state: "downloading",
        progress: 70,
        message: `Video sudah ada, skip download (${(existing.size / 1_000_000).toFixed(1)}MB)`,
      });
    } else {
      const dl = await runCommand({
        cmd: ytdlp,
        argv: [
          "--newline",
          "--ffmpeg-location",
          path.dirname(ffmpeg),
          "-f",
          "bv*+ba/b",
          "--merge-output-format",
          "mp4",
          "-o",
          videoOut,
          input.youtubeUrl,
        ],
        onStderrLine: (line) => {
          const percentMatch = line.match(/(\d+(?:\.\d+)?)%/);
          if (!percentMatch) return;
          const p = Number(percentMatch[1]);
          if (!Number.isFinite(p)) return;

          const downloadPercent = Math.max(0, Math.min(100, p));
          const overall = Math.round(15 + (downloadPercent / 100) * 55);

          const sizeMatch = line.match(
            /of\s+(\d+(?:\.\d+)?)\s*([kmg]i?b)\b/i,
          );
          const speedMatch = line.match(
            /\bat\s+(\d+(?:\.\d+)?)\s*([kmg]i?b)\/s\b/i,
          );
          const etaMatch = line.match(/\bETA\s+(\d+:\d+(?::\d+)?)\b/i);

          let message = "Download video source...";

          function toBytes(v: number, unitRaw: string) {
            const unit = unitRaw.toLowerCase();
            const k = unit.includes("ib") ? 1024 : 1000;
            if (unit.startsWith("k")) return v * k;
            if (unit.startsWith("m")) return v * k ** 2;
            if (unit.startsWith("g")) return v * k ** 3;
            return v;
          }

          if (sizeMatch) {
            const total = Number(sizeMatch[1]);
            const unit = sizeMatch[2];
            const totalBytes = toBytes(total, unit);
            const downloadedBytes = (downloadPercent / 100) * totalBytes;

            const downloadedMB = downloadedBytes / 1_000_000;
            const totalMB = totalBytes / 1_000_000;

            message = `Download video... ${downloadedMB.toFixed(1)}MB / ${totalMB.toFixed(1)}MB`;
          }

          if (speedMatch) {
            const speed = Number(speedMatch[1]);
            const unit = speedMatch[2];
            if (Number.isFinite(speed)) {
              message += ` • ${speed.toFixed(2)}${unit}/s`;
            }
          }

          if (etaMatch) {
            message += ` • ETA ${etaMatch[1]}`;
          }

          jobStore.setStatus(jobId, {
            state: "downloading",
            progress: overall,
            message,
          });
        },
      });

      if (dl.exitCode !== 0) {
        throw new Error(dl.stderr || "yt-dlp download failed");
      }
    }

    jobStore.setStatus(jobId, {
      state: "clipping",
      progress: 70,
      message: "Memotong klip dengan FFmpeg...",
    });

    const dims = clipDimensions({ ratio: input.ratio, quality: input.quality });
    const vf = buildFfmpegFilter({
      ratio: input.ratio,
      width: dims.width,
      height: dims.height,
    });

    const outClips: Array<{
      filePath: string;
      start: number;
      end: number;
      title?: string;
      subtitleVttPath?: string;
      subtitleJsonPath?: string;
      subtitleAssPath?: string;
    }> = [];

    for (let i = 0; i < clips.length; i++) {
      const c = clips[i];
      const outPath = path.join(
        getWorkspaceRoot(),
        "clips",
        `${jobId}_${String(i + 1).padStart(2, "0")}.mp4`,
      );

      const r = await runCommand({
        cmd: ffmpeg,
        argv: [
          "-y",
          "-ss",
          String(c.start),
          "-to",
          String(c.end),
          "-i",
          videoOut,
          "-map",
          "0:v:0",
          "-map",
          "0:a:0?",
          "-vf",
          vf,
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-crf",
          "23",
          "-movflags",
          "+faststart",
          "-c:a",
          "aac",
          "-b:a",
          "128k",
          outPath,
        ],
      });

      if (r.exitCode !== 0) {
        throw new Error(r.stderr || "ffmpeg clip failed");
      }

      outClips.push({
        filePath: `/api/jobs/${jobId}/asset?path=${encodeURIComponent(outPath)}`,
        start: c.start,
        end: c.end,
        title: c.reason,
      });

      const overall = Math.round(70 + ((i + 1) / clips.length) * 25);

      jobStore.setStatus(jobId, {
        state: "clipping",
        progress: overall,
        message: "Memotong klip dengan FFmpeg...",
      });
    }

    jobStore.setStatus(jobId, {
      state: "transcribing",
      progress: 95,
      message: "Membuat subtitle (Whisper)...",
    });

    await fs.mkdir(path.join(getWorkspaceRoot(), "subtitles"), { recursive: true });

    const modelPath = path.resolve(
      process.cwd(),
      "workspace",
      "binaries",
      "whisper",
      "models",
      "ggml-small.bin",
    );

    for (let i = 0; i < outClips.length; i++) {
      const clipInfo = outClips[i];
      const clipFile = path.resolve(
        process.cwd(),
        "workspace",
        "clips",
        `${jobId}_${String(i + 1).padStart(2, "0")}.mp4`,
      );

      const wavPath = path.join(
        getWorkspaceRoot(),
        "subtitles",
        `${jobId}_${String(i + 1).padStart(2, "0")}.wav`,
      );
      const outBase = path.join(
        getWorkspaceRoot(),
        "subtitles",
        `${jobId}_${String(i + 1).padStart(2, "0")}`,
      );

      const ap = await runCommand({
        cmd: ffprobe,
        argv: [
          "-v",
          "error",
          "-select_streams",
          "a",
          "-show_entries",
          "stream=index",
          "-of",
          "csv=p=0",
          clipFile,
        ],
      });

      if (ap.exitCode !== 0) {
        throw new Error(ap.stderr || "ffprobe failed");
      }

      const hasAudio = ap.stdout.trim().length > 0;
      if (!hasAudio) {
        jobStore.log(jobId, `Skip subtitle (no audio): clip ${i + 1}`);
        jobStore.setStatus(jobId, {
          state: "transcribing",
          progress: Math.round(95 + ((i + 1) / outClips.length) * 4),
          message: `Membuat subtitle (Whisper)... (${i + 1}/${outClips.length})`,
        });
        continue;
      }

      const ar = await runCommand({
        cmd: ffmpeg,
        argv: [
          "-y",
          "-i",
          clipFile,
          "-map",
          "0:a:0",
          "-vn",
          "-ac",
          "1",
          "-ar",
          "16000",
          "-c:a",
          "pcm_s16le",
          "-af",
          "highpass=f=180,lowpass=f=8000,afftdn=nf=-25,loudnorm",
          wavPath,
        ],
      });

      if (ar.exitCode !== 0) {
        throw new Error(ar.stderr || "ffmpeg audio extract failed");
      }

      const wr = await runCommand({
        cmd: whisper,
        argv: [
          "-m",
          modelPath,
          "-l",
          "id",
          "-ovtt",
          "-oj",
          "-of",
          outBase,
          wavPath,
        ],
      });

      if (wr.exitCode !== 0) {
        throw new Error(wr.stderr || "whisper failed");
      }

      const whisperJsonRaw = await fs.readFile(`${outBase}.json`, "utf8");
      const whisperJson = JSON.parse(whisperJsonRaw) as unknown;
      const segments = parseWhisperJsonSegments(whisperJson);
      jobStore.log(jobId, `Whisper segments: ${segments.length}`);

      let ass: string;
      if (segments.length > 0) {
        ass = buildKaraokeAssFromSegments({ videoTitle: title, segments });
      } else {
        jobStore.log(jobId, "Whisper: no segments, generating placeholder subtitle");
        ass = buildKaraokeAssFromSegments({
          videoTitle: title,
          segments: [{ start: 0, end: (outClips[i].end - outClips[i].start), text: "Subtitle unavailable" }],
        });
      }
      await fs.writeFile(`${outBase}.ass`, ass, "utf8");

      clipInfo.subtitleVttPath = `/api/jobs/${jobId}/asset?path=${encodeURIComponent(
        `${outBase}.vtt`,
      )}`;
      clipInfo.subtitleJsonPath = `/api/jobs/${jobId}/asset?path=${encodeURIComponent(
        `${outBase}.json`,
      )}`;
      clipInfo.subtitleAssPath = `/api/jobs/${jobId}/asset?path=${encodeURIComponent(
        `${outBase}.ass`,
      )}`;

      const burnedPath = path.join(
        getWorkspaceRoot(),
        "clips_burned",
        `${jobId}_${String(i + 1).padStart(2, "0")}.mp4`,
      );

      const burn = await runCommand({
        cmd: ffmpeg,
        argv: [
          "-y",
          "-i",
          clipFile,
          "-vf",
          `subtitles=filename='${escapeFfmpegFilterPath(`${outBase}.ass`)}'`,
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-crf",
          "23",
          "-movflags",
          "+faststart",
          "-c:a",
          "copy",
          burnedPath,
        ],
      });

      if (burn.exitCode !== 0) {
        throw new Error(burn.stderr || "subtitle burn-in failed");
      }

      clipInfo.filePath = `/api/jobs/${jobId}/asset?path=${encodeURIComponent(
        burnedPath,
      )}`;

      jobStore.setStatus(jobId, {
        state: "transcribing",
        progress: Math.round(95 + ((i + 1) / outClips.length) * 4),
        message: `Membuat subtitle (Whisper)... (${i + 1}/${outClips.length})`,
      });
    }

    jobStore.setResult(jobId, { videoTitle: title, timestamps: clips, clips: outClips });
    jobStore.setStatus(jobId, {
      state: "done",
      progress: 100,
      message: "Selesai",
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    jobStore.setError(jobId, message);
  }
}

