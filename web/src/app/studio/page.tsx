import { AppShell } from "@/components/app-shell";
import { ClipNowForm } from "@/components/studio/clip-now-form";

export default function StudioPage() {
  return (
    <AppShell title="AI Viral Clip Studio">
      <div className="mx-auto w-full max-w-6xl px-4 py-8">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">Studio</h1>
          <p className="text-sm text-muted-foreground">
            Paste a YouTube URL, choose your format, then let AI find and create
            the most viral moments.
          </p>
        </div>
        <ClipNowForm />
      </div>
    </AppShell>
  );
}

