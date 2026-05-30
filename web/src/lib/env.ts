import { z } from "zod";

function emptyToUndefined(v: unknown) {
  if (typeof v === "string" && v.trim() === "") return undefined;
  return v;
}

const optionalNonEmptyString = z.preprocess(
  emptyToUndefined,
  z.string().min(1).optional(),
);
const optionalUrlFixed = z.preprocess(
  emptyToUndefined,
  z.string().url().optional(),
);

const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: optionalUrlFixed,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: optionalNonEmptyString,
});

const serverSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: optionalNonEmptyString,
  GEMINI_API_KEY: optionalNonEmptyString,
  GEMINI_MODEL: optionalNonEmptyString,
  PIXVERSE_API_KEY: optionalNonEmptyString,
  PIXVERSE_CLI_PATH: optionalNonEmptyString,
  YTDLP_PATH: optionalNonEmptyString,
  FFMPEG_PATH: optionalNonEmptyString,
  FFPROBE_PATH: optionalNonEmptyString,
  WHISPER_CPP_PATH: optionalNonEmptyString,
});

export function getPublicEnv() {
  return publicSchema.parse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
}

export function getServerEnv() {
  return serverSchema.parse({
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_MODEL: process.env.GEMINI_MODEL,
    PIXVERSE_API_KEY: process.env.PIXVERSE_API_KEY,
    PIXVERSE_CLI_PATH: process.env.PIXVERSE_CLI_PATH,
    YTDLP_PATH: process.env.YTDLP_PATH,
    FFMPEG_PATH: process.env.FFMPEG_PATH,
    FFPROBE_PATH: process.env.FFPROBE_PATH,
    WHISPER_CPP_PATH: process.env.WHISPER_CPP_PATH,
  });
}

