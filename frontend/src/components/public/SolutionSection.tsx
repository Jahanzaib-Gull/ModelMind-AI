"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  Activity,
  ArrowRight,
  BrainCircuit,
  Compass,
  Cpu,
  Database,
  FileSpreadsheet,
  Layers,
  RefreshCw,
  SearchCheck,
  Sparkles,
} from "lucide-react";
import { usePrefersReducedMotion } from "../motion-primitives";

gsap.registerPlugin(ScrollTrigger);

const AGENT_LOOP = [
  {
    id: "observe",
    label: "Observe",
    icon: Database,
    color: "text-cyan-400 border-cyan-400/40 bg-cyan-500/10",
    summary: "Ingests CSV schema, missing values, duplicates, numeric/categorical columns, and target distribution.",
  },
  {
    id: "reason",
    label: "Reason",
    icon: BrainCircuit,
    color: "text-indigo-400 border-indigo-400/40 bg-indigo-500/10",
    summary: "Applies rule-based priors to detect classification vs regression, handle imbalance, and recommend metrics.",
  },
  {
    id: "search",
    label: "Search",
    icon: Compass,
    color: "text-violet-400 border-violet-400/40 bg-violet-500/10",
    summary: "Explores baseline model families first, then prioritizes distance-1 hyperparameter neighbors.",
  },
  {
    id: "act",
    label: "Act",
    icon: Cpu,
    color: "text-sky-400 border-sky-400/40 bg-sky-500/10",
    summary: "Constructs zero-leakage ColumnTransformer + scikit-learn pipelines and executes timed training runs.",
  },
  {
    id: "evaluate",
    label: "Evaluate",
    icon: SearchCheck,
    color: "text-emerald-400 border-emerald-400/40 bg-emerald-500/10",
    summary: "Computes validation score and utility U = (1 - w)·Perf - w·t/(1 + t), balancing accuracy and cost.",
  },
  {
    id: "adapt",
    label: "Adapt",
    icon: RefreshCw,
    color: "text-amber-400 border-amber-400/40 bg-amber-500/10",
    summary: "Updates internal memory, tracks stagnation patience, pivots toward top-utility families, and refits the winner.",
  },
];

const CHAOS_FRAGMENTS = [
  { label: "Manual Imputation", x: "-translate-x-8 -translate-y-6 -rotate-6" },
  { label: "Blind Grid Loops", x: "translate-x-6 -translate-y-8 rotate-6" },
  { label: "Ad-hoc Metrics", x: "-translate-x-10 translate-y-4 rotate-3" },
  { label: "Leakage Risks", x: "translate-x-8 translate-y-6 -rotate-3" },
  { label: "Untracked Pickles", x: "translate-y-8 rotate-2" },
];

export function SolutionSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const [unified, setUnified] = useState(false);
  const [activePhase, setActivePhase] = useState(0);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    if (reduced) {
      setUnified(true);
      return;
    }
    if (!sectionRef.current) return;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: sectionRef.current,
          start: "top 65%",
          end: "center center",
          onEnter: () => setUnified(true),
          onLeaveBack: () => setUnified(false),
        },
      });

      tl.fromTo(
        ".solution-stage-node",
        { opacity: 0, y: 26, scale: 0.94 },
        { opacity: 1, y: 0, scale: 1, stagger: 0.14, duration: 0.65, ease: "power3.out" }
      );
    }, sectionRef);

    return () => ctx.revert();
  }, [reduced]);

  const phase = AGENT_LOOP[activePhase];

  return (
    <section
      ref={sectionRef}
      id="the-solution"
      className="relative overflow-hidden border-b border-[var(--border-subtle)] py-20 lg:py-28"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 h-[420px] w-[760px] -translate-x-1/2 rounded-full bg-indigo-500/10 blur-[140px]"
      />

      <div className="relative z-10 mx-auto max-w-[1340px] px-5 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-3xl space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 font-mono text-xs font-medium text-cyan-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Autonomous Convergence</span>
            </div>
            <h2 className="font-display text-3xl font-bold tracking-[-0.03em] text-[var(--text-primary)] sm:text-4xl lg:text-5xl">
              Collapse fragmented scripts into one intelligent loop.
            </h2>
            <p className="text-base text-[var(--text-secondary)] sm:text-lg">
              ModelMind replaces trial-and-error notebooks with a unified autonomous agent that profiles, searches,
              evaluates utility, and emits production-ready pipelines.
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
            <button
              type="button"
              onClick={() => setUnified(false)}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                !unified
                  ? "bg-rose-500/15 text-rose-300"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              Scattered Manual
            </button>
            <button
              type="button"
              onClick={() => setUnified(true)}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                unified
                  ? "bg-indigo-500/20 text-cyan-300"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              Unified Agent
            </button>
          </div>
        </div>

        {/* Transformation Stage */}
        <div className="glass-panel relative mt-12 overflow-hidden rounded-3xl p-6 sm:p-8 lg:p-10">
          <div className="bg-grid-pattern pointer-events-none absolute inset-0 opacity-35" />

          {/* Scattered fragments that collapse into the unified pipeline */}
          <div
            className={`relative z-10 mb-6 flex flex-wrap items-center justify-center gap-2.5 transition-all duration-700 ${
              unified ? "pointer-events-none max-h-0 overflow-hidden opacity-0 scale-75" : "max-h-40 opacity-100 scale-100"
            }`}
          >
            {CHAOS_FRAGMENTS.map((frag) => (
              <span
                key={frag.label}
                className={`inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 font-mono text-xs text-rose-300 transition-transform duration-700 ${
                  unified ? "translate-x-0 translate-y-0 rotate-0" : frag.x
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                {frag.label}
              </span>
            ))}
          </div>

          {/* Unified Pipeline: Dataset -> Intelligent Agent -> Optimized ML Models -> Explainable Results */}
          <div className="relative z-10 grid items-center gap-4 lg:grid-cols-[1fr_auto_1.15fr_auto_1fr_auto_1fr]">
            {[
              {
                title: "Dataset",
                subtitle: "Raw CSV Ingestion",
                detail: "Schema, missingness, class balance & clean splits",
                icon: FileSpreadsheet,
                accent: "border-cyan-400/40 text-cyan-400",
              },
              {
                title: "Intelligent Agent",
                subtitle: "Observe · Reason · Search",
                detail: "Heuristic utility pruning within budget constraints",
                icon: BrainCircuit,
                accent: "border-indigo-400/60 text-indigo-400 shadow-[0_0_32px_-8px_rgba(99,102,241,0.55)]",
              },
              {
                title: "Optimized ML Models",
                subtitle: "Zero-Leakage Pipelines",
                detail: "Ranked scikit-learn ensembles & tuned estimators",
                icon: Cpu,
                accent: "border-violet-400/40 text-violet-400",
              },
              {
                title: "Explainable Results",
                subtitle: "Transparent & Reusable",
                detail: "Feature importance, PDF report & joblib export",
                icon: Activity,
                accent: "border-emerald-400/40 text-emerald-400",
              },
            ].map((node, idx) => {
              const Icon = node.icon;
              return (
                <div key={node.title} className="contents">
                  <div
                    className={`solution-stage-node rounded-2xl border bg-[var(--bg-surface)]/90 p-5 transition-all duration-700 ${
                      unified ? node.accent : "border-dashed border-rose-400/30 opacity-60 blur-[1px]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="font-mono text-[10px] text-[var(--text-muted)]">0{idx + 1}</span>
                    </div>
                    <h3 className="mt-4 font-display text-lg font-bold text-[var(--text-primary)]">{node.title}</h3>
                    <div className="font-mono text-[11px] text-cyan-400">{node.subtitle}</div>
                    <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">{node.detail}</p>
                  </div>

                  {idx < 3 && (
                    <div className="hidden items-center justify-center lg:flex" aria-hidden="true">
                      <div className="relative flex h-6 w-12 items-center justify-center">
                        <svg viewBox="0 0 48 20" className="h-5 w-12 overflow-visible">
                          <path
                            d="M 2 10 L 42 10"
                            stroke="url(#solGrad)"
                            strokeWidth="2"
                            strokeDasharray="4 4"
                          />
                          {unified && !reduced && (
                            <circle r="3" fill="#22d3ee">
                              <animateMotion dur="1.4s" repeatCount="indefinite" path="M 2 10 L 42 10" />
                            </circle>
                          )}
                          <defs>
                            <linearGradient id="solGrad" x1="0" y1="0" x2="1" y2="0">
                              <stop offset="0%" stopColor="#22d3ee" />
                              <stop offset="100%" stopColor="#6366f1" />
                            </linearGradient>
                          </defs>
                        </svg>
                        <ArrowRight className="absolute right-0 h-3.5 w-3.5 text-indigo-400" />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* 6-Phase Autonomous Loop Interactive Strip */}
          <div className="relative z-10 mt-8 border-t border-[var(--border-subtle)] pt-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Inside the Decision Cycle · Click any phase
              </span>
              <span className="font-mono text-xs text-cyan-400">{phase.label.toUpperCase()} PHASE</span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
              {AGENT_LOOP.map((item, idx) => {
                const Icon = item.icon;
                const active = idx === activePhase;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActivePhase(idx)}
                    className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left transition-all ${
                      active
                        ? item.color
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="text-xs font-semibold">{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 px-4 py-3 text-sm text-[var(--text-secondary)]">
              <strong className="font-mono text-xs uppercase text-cyan-400">{phase.label}: </strong>
              {phase.summary}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
