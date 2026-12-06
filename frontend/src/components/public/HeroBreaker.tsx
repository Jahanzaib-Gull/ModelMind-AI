"use client";

import { useState } from "react";
import {
  BrainCircuit,
  Compass,
  DatabaseZap,
  FileCode2,
  Gauge,
  Pause,
  Play,
  Sparkles,
} from "lucide-react";
import { usePrefersReducedMotion } from "../motion-primitives";

const CAPABILITIES = [
  {
    label: "Autonomous Intelligence",
    detail: "Observe → Reason → Adapt",
    icon: BrainCircuit,
    color: "text-indigo-400",
  },
  {
    label: "Dataset Analysis",
    detail: "Schema, Skew & Missingness",
    icon: DatabaseZap,
    color: "text-cyan-400",
  },
  {
    label: "Heuristic Search",
    detail: "Distance-1 Neighborhood Pruning",
    icon: Compass,
    color: "text-violet-400",
  },
  {
    label: "Model Optimization",
    detail: "Utility-Guided Tuning",
    icon: Gauge,
    color: "text-emerald-400",
  },
  {
    label: "Explainable Results",
    detail: "Feature Importance & Weights",
    icon: Sparkles,
    color: "text-amber-400",
  },
  {
    label: "Reusable Exports",
    detail: "Joblib, PDF Report & Python",
    icon: FileCode2,
    color: "text-sky-400",
  },
];

export function HeroBreaker() {
  const [paused, setPaused] = useState(false);
  const reduced = usePrefersReducedMotion();

  return (
    <section
      aria-label="Core product capabilities"
      className="relative border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/75 py-4 backdrop-blur-md"
    >
      {/* Subtle top glowing sweep border */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 h-px w-3/4 -translate-x-1/2 bg-gradient-to-r from-transparent via-indigo-400/50 to-transparent"
      />

      <div className="mx-auto flex max-w-[1440px] items-center gap-3 px-4">
        <div
          className="relative flex-1 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          {reduced ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {CAPABILITIES.map((cap) => {
                const Icon = cap.icon;
                return (
                  <div
                    key={cap.label}
                    className="flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3 py-2"
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${cap.color}`} />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-[var(--text-primary)]">{cap.label}</div>
                      <div className="truncate text-[10px] text-[var(--text-muted)]">{cap.detail}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className={`marquee-track gap-4 ${paused ? "paused" : ""}`}>
              {[...CAPABILITIES, ...CAPABILITIES].map((cap, idx) => {
                const Icon = cap.icon;
                return (
                  <div
                    key={`${cap.label}-${idx}`}
                    className="group flex shrink-0 items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 px-4 py-2.5 transition-colors hover:border-[var(--border-strong)]"
                  >
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
                      <Icon className={`h-4 w-4 ${cap.color}`} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                        <span>{cap.label}</span>
                        <span className="h-1.5 w-1.5 rounded-full bg-cyan-400/80" />
                      </div>
                      <div className="font-mono text-[10px] text-[var(--text-muted)]">{cap.detail}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {!reduced && (
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? "Resume capability marquee" : "Pause capability marquee"}
            className="hidden shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] sm:inline-flex"
          >
            {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            <span className="sr-only">{paused ? "Resume" : "Pause"}</span>
          </button>
        )}
      </div>
    </section>
  );
}
