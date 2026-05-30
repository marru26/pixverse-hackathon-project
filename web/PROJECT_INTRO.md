# AI Viral Clip Studio — Project Introduction

**TRAE x PixVerse Video Generation Track**

---

## 1. Creative Concept & Problem Statement

### The Problem
Content creators spend **hours manually** finding viral moments in long-form YouTube videos — scrubbing timelines, guessing which 15-second segments will resonate, then separately downloading, clipping, transcribing, adding subtitles, and exporting. The average TikTok/Reels creator juggles **4–7 separate tools** just to produce one clip.

### The Solution
**AI Viral Clip Studio** transforms a YouTube URL into 8–10 viral-ready clips in under **5 minutes** — fully automated, one-click. From URL paste to burned-in karaoke subtitles to downloadable MP4, the entire pipeline runs server-side with AI-assisted viral timestamp discovery.

### Core Differentiator
Unlike simple trim tools, this studio uses **Gemini AI to analyze video metadata, chapters, and heatmap signals** to rank which moments are most likely to go viral (hooks, emotional peaks, surprising facts), then automatically transcribes with Whisper, burns in TikTok-viral karaoke subtitles, and enriches clips with PixVerse-generated B-roll.

---

## 2. User Workflow

```
[User Pastes YouTube URL]
         │
         ▼
┌─────────────────────────┐
│  Auto-fetch metadata     │  ← Thumbnail, title, chapters
│  + thumbnail preview     │
└───────────┬─────────────┘
            ▼
┌──────────────────────────────────────────┐
│  User selects:                           │
│  • Max clip duration  (15s / 30s / 60s)  │
│  • Number of clips    (3 / 5 / 8 / 10)   │
│  • Output ratio       (16:9, 9:16, 1:1)  │
│  • Quality            (1080p / 720p / 480p) │
└───────────┬──────────────────────────────┘
            ▼
┌──────────────────────────────────────────┐
│  [ CLIP NOW ]                            │
└───────────┬──────────────────────────────┘
            ▼
┌──────────────────────────────────────────┐
│  AI Processing Pipeline (A–G)             │
│                                         │
│  A. yt-dlp metadata fetch                │
│     → chapters, title, heatmap hints     │
│                                         │
│  B. Gemini AI viral timestamp ranking     │
│     → outputs ranked clips with titles    │
│                                         │
│  C. yt-dlp download (cached by URL hash) │
│     → only if not already downloaded      │
│                                         │
│  D. FFmpeg clipping                      │
│     → respecting ratio + quality settings  │
│                                         │
│  E. Whisper.cpp transcription            │
│     → word-level timestamps for karaoke  │
│                                         │
│  F. Karaoke ASS subtitle generation      │
│     → TikTok-viral style, burned in      │
│                                         │
│  G. PixVerse CLI B-roll generation       │
│     → context-aware cinematic cutaways   │
└───────────┬──────────────────────────────┘
            ▼
┌──────────────────────────────────────────┐
│  Preview + Download                      │
│  • Video player with burned-in subtitles  │
│  • Download MP4 / VTT / ASS              │
│  • Clip titles from Gemini               │
└──────────────────────────────────────────┘
```

---

## 3. TRAE Usage Highlights

### How TRAE was used across the development lifecycle

#### Architecture & Planning
- **Workflow decomposition**: Analyzed MVP workflows (mvp-03 through mvp-07) and mapped them into a clean Next.js architecture — separating concerns between API routes, job processing, binary execution, and UI components.
- **Decision-making**: TRAE helped choose the server-side job architecture (in-memory store + SSE) over Supabase for job state, making the app work without external DB dependency.

#### Code Generation & Implementation
- **Pipeline orchestration**: Wrote the entire 700+ line AI processing pipeline (`clip-now.ts`) —YtDlp metadata → Gemini timestamp parsing → FFmpeg clipping → Whisper transcription → ASS karaoke generation → FFmpeg burn-in — all orchestrated with proper error handling and progress streaming.
- **Windows path handling**: Fixed critical FFmpeg ASS filter bug on Windows where `subtitles=` filter rejected `C:\...` paths; resolved with proper path escaping (`filename='...'`).
- **TypeScript architecture**: Built complete type-safe job store, API routes, SSE streaming, and binary path resolution utilities.

#### Tool Integration
- **yt-dlp**: Configured with `--ffmpeg-location` to use bundled binary, proper caching via URL hash, progress parsing with `onStderrLine`.
- **Whisper.cpp**: Pipeline setup with audio preprocessing (highpass/lowpass/denoise), word-level segment extraction for karaoke timing.
- **FFmpeg**: ASS subtitle burn-in with proper Windows path handling, video/audio stream mapping with graceful fallback when audio absent.
- **Gemini API**: Dynamic model resolution (tries 2.5-flash, falls back to `ListModels`), user-provided API key support via Settings page.

#### UI/UX
- **Progress UX**: Implemented 0–100% progress bar with granular step labels (fetching, analyzing, downloading with MB/s/ETA, clipping, transcribing).
- **Responsive dark-mode SaaS shell**: Modern interface with Tailwind, Lucide icons, theme provider.
- **Thumbnail preview**: Auto-fetches YouTube metadata on URL paste with debounce.

### Efficiency Gains
| Task | Manual Time | With AI Viral Clip Studio |
|------|------------|---------------------------|
| Find viral moments | 20–60 min | ~30 sec (Gemini analysis) |
| Download video | 5–30 min | Automatic (cached) |
| Add subtitles | 10–30 min | ~10 sec (Whisper) |
| Karaoke sync | 15–45 min | Automatic |
| Export clips | 5–15 min | Automatic |
| **Total** | **~1–3 hours** | **~3–5 minutes** |

---

## 4. Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 15 (App Router, TypeScript) |
| Styling | TailwindCSS, next-themes |
| AI Timestamp Ranking | Gemini 2.5 Flash API (user-provided key) |
| Transcription | Whisper.cpp (local, bundled) |
| Video Processing | FFmpeg (bundled binary) |
| Video Download | yt-dlp (bundled binary) |
| Video Enhancement | PixVerse CLI (authenticated) |
| State Management | In-memory job store + SSE streaming |
| Backend | Next.js API Routes (server-side binary execution) |

---

## 5. Key Files

| File | Purpose |
|------|---------|
| `src/lib/jobs/clip-now.ts` | Core AI pipeline: metadata → Gemini → download → clip → transcribe → burn-in |
| `src/lib/jobs/store.ts` | Job state management + SSE event broadcasting |
| `src/lib/gemini/client.ts` | Gemini API client with auto model resolution |
| `src/lib/binaries/paths.ts` | Binary path resolution (workspace/binaries folder) |
| `src/components/studio/clip-now-form.tsx` | Studio UI: URL input, settings, live progress, clip player |
| `src/app/api/jobs/[jobId]/events/route.ts` | SSE endpoint for live job progress streaming |
| `src/app/api/jobs/[jobId]/asset/route.ts` | Serves video/subtitle files with Range support |
| `src/components/settings/api-keys.tsx` | User-configurable Gemini API key (localStorage) |
| `workspace/binaries/` | Bundled executables: yt-dlp.exe, ffmpeg.exe, whisper/*.exe |
