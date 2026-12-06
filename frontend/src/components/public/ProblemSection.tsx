"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { AlertTriangle, FileWarning, GitBranch, Terminal, XCircle } from "lucide-react";
import { PROBLEM_STAGES } from "../../lib/demo-data";
import { usePrefersReducedMotion } from "../motion-primitives";

gsap.registerPlugin(ScrollTrigger);

const ACCUMULATING_SCRIPTS = [
  "01_load_raw.ipynb",
  "02_manual_impute_v2.py",
  "03_encode_fix_leak.py",
  "04_svm_loop_copy.py",
  "05_grid_overnight.sh",
  "06_metrics_scratch.csv",
  "07_final_v4_DO_NOT_TOUCH.pkl",
];

export function ProblemSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const stepRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [activeStage, setActiveStage] = useState(0);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    if (reduced || !sectionRef.current) return;

    const ctx = gsap.context(() => {
      const mm = gsap.matchMedia();

      mm.add("(min-width: 1024px)", () => {
        stepRefs.current.forEach((el, idx) => {
          if (!el) return;
          ScrollTrigger.create({
            trigger: el,
            start: "top center+=60",
            end: "bottom center+=60",
            onEnter: () => setActiveStage(idx),
            onEnterBack: () => setActiveStage(idx),
          });
        });
      });

      mm.add("(max-width: 1023px)", () => {
        gsap.from(".problem-step-card", {
          opacity: 0,
          y: 22,
          stagger: 0.08,
          duration: 0.5,
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 80%",
            once: true,
          },
        });
      });
    }, sectionRef);

    return () => ctx.revert();
  }, [reduced]);

  const current = PROBLEM_STAGES[activeStage];

  return (
    <section
      ref={sectionRef}
      id="the-problem"
      className="relative border-b border-[var(--border-subtle)] py-20 lg:py-28"
    >
      <div className="mx-auto max-w-[1340px] px-5 sm:px-8">
        <div className="mb-12 max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1 font-mono text-xs font-medium text-rose-400">
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>The Fragility of Manual ML Workflows</span>
          </div>
          <h2 className="font-display text-3xl font-bold tracking-[-0.03em] text-[var(--text-primary)] sm:text-4xl lg:text-5xl">
            Why traditional machine learning pipelines break down at scale.
          </h2>
          <p className="text-base text-[var(--text-secondary)] sm:text-lg">
            What begins as a clean CSV quickly spirals into tangled preprocessing scripts, blind hyperparameter grids,
            and unverified models. Scroll to watch workflow complexity compound.
          </p>
        </div>

        <div className="grid gap-10 lg:grid-cols-[0.95fr_1.05fr] lg:items-start">
          {/* Left Narrative Steps */}
          <div className="space-y-4">
            {PROBLEM_STAGES.map((stage, idx) => {
              const isActive = idx === activeStage;
              const isPast = idx < activeStage;
              return (
                <button
                  key={stage.step}
                  ref={(el) => {
                    stepRefs.current[idx] = el;
                  }}
                  type="button"
                  onClick={() => setActiveStage(idx)}
                  className={`problem-step-card group w-full rounded-2xl border p-5 text-left transition-all duration-300 ${
                    isActive
                      ? "border-rose-400/50 bg-[var(--bg-elevated)] shadow-[0_12px_40px_-14px_rgba(244,63,94,0.35)]"
                      : isPast
                        ? "border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 opacity-85"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 opacity-65 hover:opacity-100"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-lg font-mono text-xs font-bold ${
                          isActive
                            ? "bg-rose-500/20 text-rose-300"
                            : "bg-[var(--bg-canvas)] text-[var(--text-muted)]"
                        }`}
                      >
                        {stage.step}
                      </span>
                      <h3 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                        {stage.title}
                      </h3>
                    </div>
                    <span className="rounded-md border border-rose-500/25 bg-rose-500/10 px-2 py-0.5 font-mono text-[10px] text-rose-300">
                      {stage.errorTag}
                    </span>
                  </div>
                  <p className="mt-2.5 pl-11 text-sm leading-relaxed text-[var(--text-secondary)]">
                    {stage.description}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Right Sticky Escalating Complexity Visualizer */}
          <div className="lg:sticky lg:top-24">
            <div className="glass-panel relative overflow-hidden rounded-2xl p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
                <div>
                  <span className="font-mono text-[11px] uppercase tracking-wider text-rose-400">
                    Complexity Escalation · Stage {current.step} / 07
                  </span>
                  <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">{current.title}</h3>
                </div>
                <div className="flex gap-2 font-mono text-xs">
                  <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[var(--text-secondary)]">
                    Scripts: <strong className="text-amber-400">{current.metrics.scripts}</strong>
                  </span>
                  <span className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-rose-300">
                    Failures: <strong>{current.metrics.failures}</strong>
                  </span>
                </div>
              </div>

              {/* Animated branching SVG complexity graph */}
              <div className="relative my-5 h-56 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                <div className="bg-dot-matrix absolute inset-0 opacity-60" />
                <svg viewBox="0 0 460 190" className="relative z-10 h-full w-full" fill="none">
                  {/* Root CSV node */}
                  <rect x="14" y="75" width="76" height="38" rx="8" fill="var(--bg-elevated)" stroke="#64748b" />
                  <text x="52" y="98" textAnchor="middle" fill="var(--text-primary)" fontSize="10" fontFamily="monospace">
                    raw_data.csv
                  </text>

                  {/* Dynamic branching chaos nodes & failing arcs */}
                  {Array.from({ length: current.chaosLevel }).map((_, i) => {
                    const col = Math.floor(i / 2);
                    const x = 135 + col * 92;
                    const y = 24 + ((i * 53) % 130);
                    const isFailed = i >= 1 && i <= current.chaosLevel - 1;
                    return (
                      <g key={i}>
                        <path
                          d={`M 90 94 C ${108 + col * 20} ${94 + (i % 2 === 0 ? -40 : 40)}, ${x - 24} ${y + 15}, ${x} ${y + 15}`}
                          stroke={isFailed ? "#f43f5e" : "#f59e0b"}
                          strokeOpacity={0.65}
                          strokeWidth="1.5"
                          strokeDasharray={isFailed ? "4 3" : undefined}
                        />
                        {i > 0 && (
                          <path
                            d={`M ${x - 20} ${((i - 1) * 53) % 130 + 39} Q ${x - 10} 95 ${x} ${y + 15}`}
                            stroke="#fb7185"
                            strokeOpacity={0.35}
                            strokeWidth="1"
                          />
                        )}
                        <rect
                          x={x}
                          y={y}
                          width="82"
                          height="30"
                          rx="6"
                          fill="var(--bg-surface)"
                          stroke={isFailed ? "#f43f5e" : "#f59e0b"}
                          strokeWidth="1.2"
                        />
                        <text
                          x={x + 41}
                          y={y + 18}
                          textAnchor="middle"
                          fill={isFailed ? "#fda4af" : "var(--text-secondary)"}
                          fontSize="9"
                          fontFamily="monospace"
                        >
                          {isFailed ? `fail_trial_${i + 1}` : `branch_${i + 1}`}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                <div className="absolute right-3 bottom-2.5 z-10 flex items-center gap-1.5 rounded-md border border-rose-500/30 bg-rose-950/60 px-2.5 py-1 font-mono text-[10px] text-rose-300 backdrop-blur-sm">
                  <GitBranch className="h-3 w-3" />
                  <span>Manual overhead: {current.metrics.wastedHours}</span>
                </div>
              </div>

              {/* Accumulating fragile config & error log stack */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-muted)]">
                  <span className="flex items-center gap-1.5">
                    <Terminal className="h-3.5 w-3.5 text-amber-400" />
                    Accumulating Pipeline Fragmentation
                  </span>
                  <span className="font-mono text-[10px] text-rose-400">{current.errorTag}</span>
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {ACCUMULATING_SCRIPTS.slice(0, current.chaosLevel).map((file, i) => (
                    <div
                      key={file}
                      className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 px-3 py-1.5 font-mono text-[11px]"
                    >
                      <span className="flex items-center gap-1.5 truncate text-[var(--text-secondary)]">
                        <FileWarning className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                        <span className="truncate">{file}</span>
                      </span>
                      {i >= 1 ? (
                        <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                      ) : (
                        <span className="text-[10px] text-amber-300">untracked</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
