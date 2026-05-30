import { AppShell } from "@/components/app-shell";

export default function LibraryPage() {
  return (
    <AppShell title="AI Viral Clip Studio">
      <div className="mx-auto w-full max-w-6xl px-4 py-8">
        <h1 className="text-2xl font-semibold tracking-tight">Library</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Your processed videos and generated clips will appear here.
        </p>
      </div>
    </AppShell>
  );
}

