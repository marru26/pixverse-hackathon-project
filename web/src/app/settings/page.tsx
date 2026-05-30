import { AppShell } from "@/components/app-shell";
import { ApiKeysSettings } from "@/components/settings/api-keys";

export default function SettingsPage() {
  return (
    <AppShell title="AI Viral Clip Studio">
      <div className="mx-auto w-full max-w-6xl px-4 py-8">
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Untuk PixVerse, kita pakai PixVerse CLI (bukan Supabase). Install dan
          login dulu dari terminal, lalu cek status dari halaman ini.
        </p>

        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <ApiKeysSettings />
          <div className="rounded-2xl border border-border bg-muted/10 p-5">
            <div className="text-sm font-semibold">PixVerse CLI</div>
            <div className="mt-3 grid gap-2 text-sm text-muted-foreground">
              <div>1) npm install -g pixverse</div>
              <div>2) pixverse auth login</div>
              <div>3) pixverse auth status</div>
            </div>
            <div className="mt-4">
              <a
                className="inline-flex h-10 items-center rounded-lg border border-border bg-background px-4 text-sm font-semibold hover:bg-muted/40"
                href="/api/pixverse/auth-status"
                target="_blank"
                rel="noreferrer"
              >
                Open auth status (JSON)
              </a>
            </div>
          </div>
          <div className="rounded-2xl border border-border bg-muted/10 p-5 lg:col-span-2">
            <div className="text-sm font-semibold">Local Binaries</div>
            <p className="mt-2 text-sm text-muted-foreground">
              App akan otomatis pakai binaries dari folder:
              <span className="ml-2 rounded-md border border-border bg-background/50 px-2 py-0.5 font-mono text-xs">
                workspace/binaries
              </span>
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              Kalau kamu mau override, isi YTDLP_PATH / FFMPEG_PATH / FFPROBE_PATH
              / WHISPER_CPP_PATH di .env.local.
            </p>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

