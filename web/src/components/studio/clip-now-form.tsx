"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { getGeminiKeyFromStorage } from "@/components/settings/api-keys";

type JobEvent =
  | { type: "status"; status: { state: string; progress?: number; message?: string } }
  | { type: "log"; message: string }
  | {
      type: "result";
      result: {
        videoTitle?: string;
        timestamps?: Array<{ start: number; end: number; reason?: string }>;
        clips?: Array<{
          filePath: string;
          start: number;
          end: number;
          title?: string;
          subtitleVttPath?: string;
          subtitleJsonPath?: string;
          subtitleAssPath?: string;
        }>;
      };
    }
  | { type: "error"; error: string };

export function ClipNowForm() {
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [ytMeta, setYtMeta] = useState<{
    title: string | null;
    duration: number | null;
    thumbnailUrl: string | null;
  } | null>(null);
  const [ytMetaLoading, setYtMetaLoading] = useState(false);
  const [ytMetaError, setYtMetaError] = useState<string | null>(null);

  const [maxDurationSeconds, setMaxDurationSeconds] = useState(30);
  const [clipCount, setClipCount] = useState(5);
  const [ratio, setRatio] = useState<"16:9" | "9:16-crop" | "9:16-pad" | "1:1">(
    "9:16-crop",
  );
  const [quality, setQuality] = useState<"1080p" | "720p" | "480p">("1080p");

  const [jobId, setJobId] = useState<string | null>(null);
  const [status, setStatus] = useState<JobEvent | null>(null);
  const [logs, setLogs] = useState<string[]>([]);
  const [result, setResult] = useState<JobEvent & { type: "result" } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [clientAction, setClientAction] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const eventSourceRef = useRef<EventSource | null>(null);

  const canSubmit = useMemo(() => {
    try {
      new URL(youtubeUrl);
      return true;
    } catch {
      return false;
    }
  }, [youtubeUrl]);

  useEffect(() => {
    if (!canSubmit) {
      setYtMeta(null);
      setYtMetaError(null);
      setYtMetaLoading(false);
      return;
    }

    const handle = setTimeout(async () => {
      setYtMetaLoading(true);
      setYtMetaError(null);

      try {
        const res = await fetch(
          `/api/youtube/metadata?url=${encodeURIComponent(youtubeUrl)}`,
        );
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.ok) {
          setYtMeta(null);
          setYtMetaError(json?.error || "Failed to fetch metadata");
          return;
        }

        setYtMeta(json.data);
      } catch {
        setYtMeta(null);
        setYtMetaError("Failed to fetch metadata");
      } finally {
        setYtMetaLoading(false);
      }
    }, 500);

    return () => clearTimeout(handle);
  }, [canSubmit, youtubeUrl]);

  useEffect(() => {
    return () => {
      eventSourceRef.current?.close();
    };
  }, []);

  async function onClipNow() {
    setError(null);
    setLogs([]);
    setResult(null);
    setStatus(null);
    setClientAction("Mengirim job...");
    setBusy(true);

    const geminiApiKey = getGeminiKeyFromStorage().trim() || undefined;

    const res = await fetch("/api/jobs/clip-now", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        youtubeUrl,
        maxDurationSeconds,
        clipCount,
        ratio,
        quality,
        geminiApiKey,
      }),
    });

    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      setError(json?.error || "Failed to start job");
      setBusy(false);
      setClientAction(null);
      return;
    }

    const id = String(json.jobId);
    setJobId(id);
    setClientAction("Menyambungkan live progress...");

    eventSourceRef.current?.close();
    const es = new EventSource(`/api/jobs/${id}/events`);
    eventSourceRef.current = es;

    es.onmessage = (ev) => {
      const data = JSON.parse(ev.data) as JobEvent;
      if (data.type === "status") {
        setStatus(data);
        setClientAction(null);
        if (data.status.state === "done" || data.status.state === "error") {
          setBusy(false);
        }
      }
      if (data.type === "log") setLogs((prev) => [...prev, data.message]);
      if (data.type === "result") setResult(data);
      if (data.type === "error") {
        setError(data.error);
        setBusy(false);
        setClientAction(null);
      }
    };

    es.onerror = () => {
      es.close();
      setBusy(false);
    };
  }

  const progress =
    status?.type === "status" && typeof status.status.progress === "number"
      ? status.status.progress
      : null;

  const isRunning =
    status?.type === "status" &&
    status.status.state !== "done" &&
    status.status.state !== "error";

  const isDisabled = busy || isRunning || !canSubmit;

  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="rounded-2xl border border-border bg-muted/10 p-5">
        <div className="text-sm font-semibold">Input</div>
        <div className="mt-4 grid gap-3">
          <label className="grid gap-2 text-sm">
            <span className="text-muted-foreground">YouTube URL</span>
            <input
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              className="h-11 rounded-lg border border-border bg-background px-3 text-sm outline-none ring-0 focus:border-foreground/30"
              placeholder="https://www.youtube.com/watch?v=..."
            />
          </label>

          {ytMetaLoading ? (
            <div className="rounded-xl border border-border bg-background/40 p-3 text-sm">
              <div className="flex items-center gap-2">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-foreground/30 border-t-foreground" />
                <div className="font-semibold">Mengambil thumbnail...</div>
              </div>
            </div>
          ) : ytMetaError ? (
            <div className="rounded-xl border border-border bg-background/40 p-3 text-sm text-muted-foreground">
              {ytMetaError}
            </div>
          ) : ytMeta?.thumbnailUrl ? (
            <div className="flex gap-3 rounded-xl border border-border bg-background/40 p-3">
              <Image
                src={ytMeta.thumbnailUrl}
                alt=""
                width={112}
                height={64}
                className="h-16 w-28 rounded-lg object-cover"
              />
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold">
                  {ytMeta.title || "YouTube Video"}
                </div>
                {typeof ytMeta.duration === "number" ? (
                  <div className="mt-1 text-xs text-muted-foreground">
                    Durasi: {Math.round(ytMeta.duration)}s
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          <button
            type="button"
            disabled={isDisabled}
            onClick={onClipNow}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-foreground text-sm font-semibold text-background hover:opacity-90 disabled:opacity-60"
          >
            {busy || isRunning ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-background/40 border-t-background" />
            ) : null}
            {busy || isRunning ? "Processing..." : "Clip Now"}
          </button>

          {clientAction ? (
            <div className="rounded-xl border border-border bg-background/40 p-3 text-sm">
              <div className="flex items-center gap-2">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-foreground/30 border-t-foreground" />
                <div className="font-semibold">{clientAction}</div>
              </div>
            </div>
          ) : null}

          {status?.type === "status" ? (
            <div className="rounded-xl border border-border bg-background/40 p-3 text-sm">
              <div className="flex items-center justify-between gap-4">
                <div className="font-semibold">
                  {status.status.message || status.status.state}
                </div>
                {progress !== null ? (
                  <div className="text-xs text-muted-foreground">{progress}%</div>
                ) : null}
              </div>
              {progress !== null ? (
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full bg-foreground"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              ) : null}
            </div>
          ) : null}

          {error ? (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">
              {error}
            </div>
          ) : null}
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-muted/10 p-5">
        <div className="text-sm font-semibold">Settings</div>
        <div className="mt-4 grid gap-4">
          <Setting label="Max clip duration">
            <select
              value={String(maxDurationSeconds)}
              onChange={(e) => setMaxDurationSeconds(Number(e.target.value))}
              className="h-11 w-full rounded-lg border border-border bg-background px-3 text-sm"
            >
              <option value="15">15s</option>
              <option value="30">30s</option>
              <option value="45">45s</option>
              <option value="60">60s</option>
            </select>
          </Setting>
          <Setting label="Number of clips">
            <select
              value={String(clipCount)}
              onChange={(e) => setClipCount(Number(e.target.value))}
              className="h-11 w-full rounded-lg border border-border bg-background px-3 text-sm"
            >
              <option value="3">3</option>
              <option value="5">5</option>
              <option value="8">8</option>
              <option value="10">10</option>
            </select>
          </Setting>
          <Setting label="Output ratio">
            <select
              value={ratio}
              onChange={(e) =>
                setRatio(e.target.value as "16:9" | "9:16-crop" | "9:16-pad" | "1:1")
              }
              className="h-11 w-full rounded-lg border border-border bg-background px-3 text-sm"
            >
              <option value="16:9">16:9</option>
              <option value="9:16-crop">9:16 Crop &amp; Zoom</option>
              <option value="9:16-pad">9:16 Landscape</option>
              <option value="1:1">1:1</option>
            </select>
          </Setting>
          <Setting label="Quality">
            <select
              value={quality}
              onChange={(e) => setQuality(e.target.value as "1080p" | "720p" | "480p")}
              className="h-11 w-full rounded-lg border border-border bg-background px-3 text-sm"
            >
              <option value="1080p">1080p</option>
              <option value="720p">720p</option>
              <option value="480p">480p</option>
            </select>
          </Setting>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-muted/10 p-5 lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm font-semibold">Output</div>
          {jobId ? (
            <div className="text-xs text-muted-foreground">Job: {jobId}</div>
          ) : null}
        </div>

        {result?.result?.clips?.length ? (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {result.result.clips.map((c, idx) => (
              <div key={idx} className="rounded-xl border border-border bg-background/40 p-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs text-muted-foreground">
                    {Math.round(c.start)}s – {Math.round(c.end)}s
                  </div>
                  <div className="flex items-center gap-2">
                    {c.subtitleVttPath ? (
                      <a
                        href={c.subtitleVttPath}
                        download
                        className="rounded bg-yellow-500/10 px-1.5 py-0.5 text-xs font-semibold text-yellow-500"
                      >
                        🎤 SUB
                      </a>
                    ) : null}
                    {c.subtitleAssPath ? (
                      <a
                        href={c.subtitleAssPath}
                        download
                        className="rounded bg-blue-500/10 px-1.5 py-0.5 text-xs font-semibold text-blue-500"
                      >
                        .ASS
                      </a>
                    ) : null}
                  </div>
                </div>
                {c.title ? (
                  <div className="mt-1 text-sm font-semibold">{c.title}</div>
                ) : null}
                <div className="mt-2 flex items-center gap-2">
                  <video
                    className="w-full flex-1 rounded-lg"
                    src={c.filePath}
                    controls
                  />
                </div>
              </div>
            ))}
          </div>
        ) : result?.result?.timestamps?.length ? (
          <div className="mt-4 grid gap-2 text-sm">
            {result.result.timestamps.map((t, idx) => (
              <div
                key={idx}
                className="rounded-lg border border-border bg-background/40 px-3 py-2"
              >
                <div className="font-semibold">
                  {Math.round(t.start)}s – {Math.round(t.end)}s
                </div>
                {t.reason ? (
                  <div className="text-xs text-muted-foreground">{t.reason}</div>
                ) : null}
              </div>
            ))}
            <div className="text-xs text-muted-foreground">
              Clip files belum dibuat. Pastikan ffmpeg tersedia.
            </div>
          </div>
        ) : (
          <div className="mt-4 text-sm text-muted-foreground">
            Hasil clip akan muncul di sini.
          </div>
        )}

        {logs.length ? (
          <div className="mt-6">
            <div className="text-sm font-semibold">Logs</div>
            <div className="mt-2 max-h-56 overflow-auto rounded-xl border border-border bg-background/40 p-3 text-xs text-muted-foreground">
              {logs.slice(-200).map((l, i) => (
                <div key={i}>{l}</div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Setting({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-2 text-sm">
      <div className="text-muted-foreground">{label}</div>
      {children}
    </div>
  );
}

