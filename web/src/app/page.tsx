import Link from "next/link";

export default function Home() {
  return (
    <div className="relative isolate min-h-dvh overflow-hidden bg-background text-foreground">
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_60%_at_50%_0%,rgba(168,85,247,0.35),transparent_65%),radial-gradient(45%_45%_at_10%_30%,rgba(99,102,241,0.25),transparent_60%),radial-gradient(55%_55%_at_90%_20%,rgba(236,72,153,0.22),transparent_60%)]" />
      <div className="mx-auto flex max-w-6xl flex-col gap-12 px-6 py-20">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-fuchsia-500 to-indigo-500" />
            <div className="text-sm font-semibold tracking-tight">
              AI Viral Clip Studio
            </div>
          </div>
          <Link
            href="/studio"
            className="inline-flex h-10 items-center rounded-lg bg-foreground px-4 text-sm font-semibold text-background hover:opacity-90"
          >
            Open Studio
          </Link>
        </div>

        <div className="grid gap-10 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="space-y-6">
            <h1 className="text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
              Turn any YouTube video into viral-ready Shorts in one click.
            </h1>
            <p className="max-w-xl text-pretty text-base text-muted-foreground sm:text-lg">
              AI finds hooks, emotional moments, and storytelling peaks. Auto
              clips, reframes, subtitles in Indonesian slang, and adds PixVerse
              cinematic B-roll.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link
                href="/studio"
                className="inline-flex h-11 items-center justify-center rounded-lg bg-foreground px-5 text-sm font-semibold text-background hover:opacity-90"
              >
                Clip Now
              </Link>
              <Link
                href="/studio"
                className="inline-flex h-11 items-center justify-center rounded-lg border border-border bg-muted/30 px-5 text-sm font-semibold text-foreground hover:bg-muted/50"
              >
                See Workflow
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-muted/20 p-6">
            <div className="text-xs font-semibold text-muted-foreground">
              Pipeline
            </div>
            <ol className="mt-4 space-y-3 text-sm">
              <li className="rounded-lg border border-border bg-background/40 px-4 py-3">
                yt-dlp downloads video
              </li>
              <li className="rounded-lg border border-border bg-background/40 px-4 py-3">
                whisper.cpp transcript
              </li>
              <li className="rounded-lg border border-border bg-background/40 px-4 py-3">
                Gemini ranks timestamps
              </li>
              <li className="rounded-lg border border-border bg-background/40 px-4 py-3">
                FFmpeg clips + MediaPipe reframe
              </li>
              <li className="rounded-lg border border-border bg-background/40 px-4 py-3">
                Indonesian subtitles + PixVerse B-roll
              </li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
