"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const current = document.documentElement.dataset.theme === "light" ? "light" : "dark";
    setTheme(current);
    setMounted(true);
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const followSystem = () => {
      let saved: string | null = null;
      try {
        saved = localStorage.getItem("modelmind-theme");
      } catch {
        saved = null;
      }
      if (!saved) {
        const next = media.matches ? "dark" : "light";
        document.documentElement.dataset.theme = next;
        setTheme(next);
      }
    };
    media.addEventListener("change", followSystem);
    return () => media.removeEventListener("change", followSystem);
  }, []);

  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("modelmind-theme", next);
    } catch {
      // ignore storage errors
    }
    setTheme(next);
  };

  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      aria-pressed={!isDark}
      className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
    >
      {mounted ? (
        isDark ? (
          <Sun className="h-3.5 w-3.5 text-cyan-400" />
        ) : (
          <Moon className="h-3.5 w-3.5 text-indigo-600" />
        )
      ) : (
        <span className="h-3.5 w-3.5" />
      )}
      {!compact && <span>{mounted ? (isDark ? "Light" : "Dark") : "Theme"}</span>}
    </button>
  );
}
