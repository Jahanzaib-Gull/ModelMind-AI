"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Activity,
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  Cpu,
  Database,
  Pause,
  Play,
  Sparkles,
  Trophy,
} from "lucide-react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { HERO_DEMO_STAGES } from "../../lib/demo-data";
import {
  PerspectivePanel,
  usePrefersReducedMotion,
  useWebGLSupport,
  WebGLErrorBoundary,
} from "../motion-primitives";
import { HeroSceneFallback } from "./HeroSceneFallback";

const HeroScene3D = dynamic(() => import("./HeroScene3D"), {
  ssr: false,
  loading: () => <HeroSceneFallback />,
});

export function HeroSection() {
  const containerRef = useRef<HTMLElement>(null);
  const [inView, setInView] = useState(true);
  const [isDesktop, setIsDesktop] = useState(true);
  const [stageIndex, setStageIndex] = useState(5);
  const [playing, setPlaying] = useState(true);

  const reduced = usePrefersReducedMotion();
  const webglSupported = useWebGLSupport();

  useEffect(() => {
    const checkWidth = () => setIsDesktop(window.innerWidth >= 768);
    checkWidth();
    window.addEventListener("resize", checkWidth, { passive: true });
    return () => window.removeEventListener("resize", checkWidth);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0.05 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || reduced) return;
    const id = setInterval(() => {
      setStageIndex((prev) => (prev + 1) % HERO_DEMO_STAGES.length);
    }, 2600);
    return () => clearInterval(id);
  }, [playing, reduced]);

  const stage = HERO_DEMO_STAGES[stageIndex];

  return (
    <section
      ref={containerRef}
      className="relative isolate flex min-h-[88vh] items-center overflow-hidden border-b border-[var(--border-subtle)] pt-24 pb-16 lg:pt-28 lg:pb-24"
    >
      {/* Background 3D scene (desktop + WebGL + no reduced motion) or lightweight SVG fallback */}
      {webglSupported && !reduced && isDesktop ? (
        <WebGLErrorBoundary fallback={<HeroSceneFallback />}>
          <HeroScene3D inView={inView} />
        </WebGLErrorBoundary>
      ) : (
        <HeroSceneFallback />
      )}

      {/* Subtle architectural grid overlay */}
      <div aria-hidden="true" className="bg-grid-pattern pointer-events-none absolute inset-0 opacity-45" />

      <div className="relative z-10 mx-auto grid w-full max-w-[1340px] items-center gap-10 px-5 sm:px-8 lg:grid-cols-[1.02fr_1.12fr] lg:gap-12">
        {/* Left Editorial Hero Copy */}
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-6"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-glass)] px-3.5 py-1.5 text-xs font-medium tracking-wide text-[var(--text-secondary)] backdrop-blur-md">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-cyan-400" />
            </span>
            <span>Autonomous ML Agent · Tabular Intelligence</span>
          </div>

          <h1 className="font-display text-4xl font-bold tracking-[-0.04em] text-[var(--text-primary)] sm:text-5xl lg:text-[3.75rem] lg:leading-[1.04]">
            From Raw Data to{" "}
            <span className="animate-gradient-text bg-gradient-to-r from-indigo-400 via-cyan-300 to-violet-400 bg-clip-text text-transparent">
              Optimized Intelligence.
            </span>
          </h1>

          <p className="max-w-[54ch] text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
            An autonomous intelligent agent that transforms your datasets into optimized, explainable, and
            reusable machine learning models.
          </p>

          <div className="flex flex-wrap items-center gap-3.5 pt-1">
            <Link
              href="/studio/login"
              className="group inline-flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-500 to-cyan-500 px-6 py-3.5 text-sm font-semibold text-white shadow-[0_12px_32px_-8px_rgba(99,102,241,0.65)] transition-all hover:-translate-y-0.5 hover:shadow-[0_16px_40px_-8px_rgba(34,211,238,0.6)]"
            >
              <span>Launch Studio</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>

            <a
              href="#inside-the-intelligence"
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-glass)] px-5 py-3.5 text-sm font-semibold text-[var(--text-primary)] backdrop-blur-md transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]"
            >
              <BrainCircuit className="h-4 w-4 text-cyan-400" />
              <span>Explore the Intelligence</span>
            </a>
          </div>

          {/* Pipeline stage selector indicator */}
          <div className="pt-3">
            <div className="mb-2 flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              <span>Live Studio Simulation Sequence · Demonstration Data</span>
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                aria-label={playing ? "Pause hero simulation" : "Play hero simulation"}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                {playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                <span>{playing ? "Pause" : "Play"}</span>
              </button>
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {HERO_DEMO_STAGES.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setPlaying(false);
                    setStageIndex(idx);
                  }}
                  title={item.stepLabel}
                  aria-label={`Select stage ${item.stepLabel}`}
                  className={`group flex flex-col gap-1 rounded-lg border px-2 py-1.5 text-left transition-all ${
                    idx === stageIndex
                      ? "border-cyan-400/60 bg-indigo-500/15 text-[var(--text-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 text-[var(--text-muted)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  <span className="font-mono text-[10px] font-semibold">0{idx + 1}</span>
                  <span className="h-1 w-full overflow-hidden rounded-full bg-[var(--border-subtle)]">
                    <span
                      className={`block h-full rounded-full transition-all duration-500 ${
                        idx <= stageIndex ? "w-full bg-gradient-to-r from-indigo-400 to-cyan-400" : "w-0"
                      }`}
                    />
                  </span>
                </button>
              ))}
            </div>
          </div>
        </motion.div>

        {/* Right Floating Layered Studio Interface */}
        <div className="relative">
          <PerspectivePanel intensity={5} depthOffset={6} className="relative space-y-3">
            {/* Top Header Strip */}
            <motion.div
              initial={reduced ? false : { opacity: 0, y: 18, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.6, delay: 0.12 }}
              className="glass-panel rounded-2xl p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-cyan-400 text-xs font-bold text-white">
                    M
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        ModelMind Studio Preview
                      </span>
                      <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[10px] text-indigo-300">
                        DEMO DATA
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)]">{stage.summary}</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 font-mono text-[11px] font-medium text-cyan-300">
                  <Sparkles className="h-3 w-3" />
                  {stage.stepLabel}
                </span>
              </div>

              {/* Layer 1: Dataset Analysis Panel + Layer 2: Live Agent Activity Panel */}
              <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
                {/* Dataset Analysis Panel */}
                <motion.div
                  initial={reduced ? false : { opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.5, delay: 0.22 }}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 p-3"
                >
                  <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <span className="flex items-center gap-1.5">
                      <Database className="h-3.5 w-3.5 text-cyan-400" />
                      Dataset Analysis
                    </span>
                    <span className="font-mono text-[10px] text-emerald-400">CSV READY</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {stage.datasetStats.map((stat) => (
                      <div
                        key={stat.label}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 px-2.5 py-1.5"
                      >
                        <div className="text-[10px] text-[var(--text-muted)]">{stat.label}</div>
                        <div className="truncate font-mono text-xs font-semibold text-[var(--text-primary)]">
                          {stat.value}
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.div>

                {/* Live Agent Activity Panel */}
                <motion.div
                  initial={reduced ? false : { opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.5, delay: 0.3 }}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 p-3"
                >
                  <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <span className="flex items-center gap-1.5">
                      <Activity className="h-3.5 w-3.5 text-indigo-400" />
                      Live Agent Activity
                    </span>
                    <span className="font-mono text-[10px] text-indigo-300">LOOP ACTIVE</span>
                  </div>
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={stage.id}
                      initial={reduced ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduced ? undefined : { opacity: 0, y: -6 }}
                      transition={{ duration: 0.25 }}
                      className="space-y-1.5"
                    >
                      {stage.agentLogs.map((log, i) => (
                        <div
                          key={i}
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/65 px-2.5 py-1.5 text-[11px]"
                        >
                          <div className="flex items-center justify-between font-mono text-[10px]">
                            <span className="font-semibold text-cyan-400">{log.phase}</span>
                            <span className="text-[var(--text-muted)]">{log.time}</span>
                          </div>
                          <p className="mt-0.5 line-clamp-1 text-[var(--text-secondary)]">{log.message}</p>
                        </div>
                      ))}
                    </motion.div>
                  </AnimatePresence>
                </motion.div>
              </div>

              {/* Layer 3: Model Leaderboard + Layer 4: Optimization Chart */}
              <div className="mt-3 grid gap-3 sm:grid-cols-[1.15fr_0.85fr]">
                {/* Model Leaderboard */}
                <motion.div
                  initial={reduced ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.36 }}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 p-3"
                >
                  <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <span className="flex items-center gap-1.5">
                      <Trophy className="h-3.5 w-3.5 text-amber-400" />
                      Model Leaderboard
                    </span>
                    <span className="font-mono text-[10px]">UTILITY RANK</span>
                  </div>
                  <div className="space-y-1.5">
                    {stage.leaderboard.map((row, rank) => (
                      <motion.div
                        layout
                        key={row.model}
                        transition={{ type: "spring", stiffness: 320, damping: 28 }}
                        className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs ${
                          row.active
                            ? "border-indigo-400/50 bg-indigo-500/10"
                            : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]/55"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[10px] text-[var(--text-muted)]">#{rank + 1}</span>
                          <span className="font-medium text-[var(--text-primary)]">{row.model}</span>
                        </div>
                        <div className="flex items-center gap-2 font-mono text-[11px]">
                          <span className="text-[var(--text-muted)]">
                            {row.metric > 0 ? `${row.metric.toFixed(3)} F1` : "Queued"}
                          </span>
                          <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-cyan-300">
                            {row.utility > 0 ? row.utility.toFixed(3) : "—"}
                          </span>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </motion.div>

                {/* Optimization Chart */}
                <motion.div
                  initial={reduced ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.44 }}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 p-3"
                >
                  <div className="mb-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <span className="flex items-center gap-1.5">
                      <Cpu className="h-3.5 w-3.5 text-violet-400" />
                      Utility Curve
                    </span>
                    <span className="font-mono text-[10px] text-emerald-400">
                      {stage.curve[stage.curve.length - 1].utility.toFixed(3)}
                    </span>
                  </div>
                  <div className="h-[108px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={stage.curve} margin={{ top: 6, right: 4, left: -28, bottom: 0 }}>
                        <defs>
                          <linearGradient id="heroUtilityGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.45} />
                            <stop offset="100%" stopColor="#6366f1" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <XAxis dataKey="trial" tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                        <YAxis domain={[0, 0.85]} tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                        <Tooltip
                          contentStyle={{
                            background: "#0b1020",
                            border: "1px solid rgba(148,163,184,0.2)",
                            borderRadius: 8,
                            fontSize: 11,
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="utility"
                          stroke="#22d3ee"
                          strokeWidth={2}
                          fill="url(#heroUtilityGrad)"
                          isAnimationActive={!reduced}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </motion.div>
              </div>
            </motion.div>

            {/* Floating Layer 5: Offset Recommended Model Card (depth parallax) */}
            <motion.div
              initial={reduced ? false : { opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.52 }}
              className="glass-panel ml-auto max-w-md rounded-2xl border-emerald-400/30 p-3.5 sm:-mt-5 sm:mr-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                        Recommended Model
                      </span>
                      <span className="font-mono text-[10px] text-[var(--text-muted)]">
                        {stage.recommended.fitTime}
                      </span>
                    </div>
                    <div className="font-display text-sm font-bold text-[var(--text-primary)]">
                      {stage.recommended.model}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{stage.recommended.rationale}</p>
                  </div>
                </div>
                <div className="shrink-0 text-right font-mono">
                  <div className="text-[10px] text-[var(--text-muted)]">{stage.recommended.metricLabel}</div>
                  <div className="text-sm font-bold text-cyan-300">{stage.recommended.metricValue}</div>
                  <div className="text-[10px] text-indigo-300">U: {stage.recommended.utility}</div>
                </div>
              </div>
            </motion.div>
          </PerspectivePanel>
        </div>
      </div>
    </section>
  );
}

