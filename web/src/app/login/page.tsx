"use client";

import Link from "next/link";
import { useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "sent" | "error">(
    "idle",
  );

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("loading");

    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: `${location.origin}/auth/callback` },
      });
      if (error) throw error;
      setStatus("sent");
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-6">
      <div className="rounded-2xl border border-border bg-muted/10 p-6">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-fuchsia-500 to-indigo-500" />
          <div>
            <div className="text-sm font-semibold tracking-tight">
              AI Viral Clip Studio
            </div>
            <div className="text-xs text-muted-foreground">
              Sign in to save jobs and clips.
            </div>
          </div>
        </div>

        <form onSubmit={onSubmit} className="mt-6 grid gap-3">
          <label className="grid gap-2 text-sm">
            <span className="text-muted-foreground">Email</span>
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-11 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-foreground/30"
              placeholder="you@domain.com"
              type="email"
              required
            />
          </label>
          <button
            type="submit"
            disabled={status === "loading"}
            className="inline-flex h-11 items-center justify-center rounded-lg bg-foreground text-sm font-semibold text-background disabled:opacity-60"
          >
            {status === "loading" ? "Sending..." : "Send magic link"}
          </button>
        </form>

        {status === "sent" ? (
          <div className="mt-4 text-sm text-muted-foreground">
            Check your inbox for the login link.
          </div>
        ) : null}

        {status === "error" ? (
          <div className="mt-4 text-sm text-red-400">
            Failed to send link. Check Supabase env and try again.
          </div>
        ) : null}

        <div className="mt-6 text-xs text-muted-foreground">
          <Link href="/" className="hover:text-foreground">
            Back to home
          </Link>
        </div>
      </div>
    </div>
  );
}

