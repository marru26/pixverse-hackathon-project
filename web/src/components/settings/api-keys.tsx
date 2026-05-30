"use client";

import { useEffect, useMemo, useState } from "react";

const GEMINI_KEY_STORAGE = "ai_viral_clip_studio:gemini_api_key";

export function ApiKeysSettings() {
  const [geminiKey, setGeminiKey] = useState("");
  const [saved, setSaved] = useState(false);

  const masked = useMemo(() => {
    if (!geminiKey) return "";
    if (geminiKey.length <= 8) return "*".repeat(geminiKey.length);
    return `${geminiKey.slice(0, 4)}${"*".repeat(Math.min(16, geminiKey.length - 8))}${geminiKey.slice(-4)}`;
  }, [geminiKey]);

  useEffect(() => {
    const current = localStorage.getItem(GEMINI_KEY_STORAGE) ?? "";
    setGeminiKey(current);
  }, []);

  function onSave() {
    localStorage.setItem(GEMINI_KEY_STORAGE, geminiKey.trim());
    setSaved(true);
    setTimeout(() => setSaved(false), 1200);
  }

  return (
    <div className="rounded-2xl border border-border bg-muted/10 p-5">
      <div className="text-sm font-semibold">Gemini API Key (user)</div>
      <p className="mt-2 text-sm text-muted-foreground">
        Key disimpan di browser kamu (localStorage) dan akan dikirim saat kamu
        klik Clip Now.
      </p>

      <div className="mt-4 grid gap-3">
        <label className="grid gap-2 text-sm">
          <span className="text-muted-foreground">API Key</span>
          <input
            value={geminiKey}
            onChange={(e) => setGeminiKey(e.target.value)}
            className="h-11 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-foreground/30"
            placeholder="AIza..."
            type="password"
          />
        </label>
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onSave}
            className="inline-flex h-10 items-center rounded-lg bg-foreground px-4 text-sm font-semibold text-background hover:opacity-90"
          >
            Save
          </button>
          <div className="text-xs text-muted-foreground">
            {saved ? "Saved" : masked ? `Saved key: ${masked}` : "No key saved"}
          </div>
        </div>
      </div>
    </div>
  );
}

export function getGeminiKeyFromStorage() {
  return localStorage.getItem(GEMINI_KEY_STORAGE) ?? "";
}

