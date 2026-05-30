import path from "node:path";
import { getServerEnv } from "@/lib/env";

function workspaceBin(...parts: string[]) {
  return path.resolve(process.cwd(), "workspace", "binaries", ...parts);
}

export function getBinaryPaths() {
  const env = getServerEnv();

  const ytdlp = env.YTDLP_PATH || workspaceBin("yt-dlp.exe");
  const ffmpeg = env.FFMPEG_PATH || workspaceBin("ffmpeg.exe");
  const ffprobe = env.FFPROBE_PATH || workspaceBin("ffprobe.exe");
  const whisper =
    env.WHISPER_CPP_PATH || workspaceBin("whisper", "whisper-cli.exe");

  return { ytdlp, ffmpeg, ffprobe, whisper };
}

