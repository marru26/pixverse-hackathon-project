"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/cn";

export function TopNav({
  title = "AI Viral Clip Studio",
  className,
}: {
  title?: string;
  className?: string;
}) {
  const { theme, setTheme } = useTheme();

  return (
    <header
      className={cn(
        "flex h-14 items-center justify-between border-b border-white/10 bg-black/20 px-4 backdrop-blur",
        className,
      )}
    >
      <div className="flex items-center gap-3">
        <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-fuchsia-500 to-indigo-500" />
        <div className="text-sm font-semibold tracking-tight">{title}</div>
      </div>
      <button
        type="button"
        onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
        className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 text-xs font-medium text-white/90 hover:bg-white/10"
      >
        <Sun className="h-4 w-4 dark:hidden" />
        <Moon className="hidden h-4 w-4 dark:block" />
        <span className="hidden sm:block">Theme</span>
      </button>
    </header>
  );
}

