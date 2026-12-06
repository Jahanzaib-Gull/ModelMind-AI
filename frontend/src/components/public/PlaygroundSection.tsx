"use client";

import { useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Cpu, Gauge, SlidersHorizontal, Sparkles, Trophy } from "lucide-react";
import {
  PLAYGROUND_CLASSIFICATION,
  PLAYGROUND_REGRESSION,
  type PlaygroundCandidate,
} from "../../lib/demo-data";
import { usePrefersReducedMotion } from "../motion-primitives";

export function PlaygroundSection() {
  const reduced = usePrefersReducedMotion();
  const [mode, setMode] = useState<"classification" | "regression">("classification");
  const [perfPriority, setPerfPriority] = useState(70);
  const [speedPriority, setSpeedPriority] = useState(20);
  const [resourcePriority, setResourcePriority] = useState(10);

  const candidates: PlaygroundCandidate[] =
    mode === "classification" ? PLAYGROUND_CLASSIFICATION : PLAYGROUND_REGRESSION;

  const totalWeight = Math.max(1, perfPriority + speedPriority + resourcePriority);
  const wPerf = perfPriority / totalWeight;
  const wSpeed = speedPriority / totalWeight;
  const wResource = resourcePriority / totalWeight;

  const ranked = useMemo(() => {
    return candidates
      .map((item) => {
        // Normalize predictive score into [0..1]
        const perfScore =
          mode === "classification"
            ? item.primaryMetric
            : Math.max(0, 1 - (item.primaryMetric - 3800) / 4000);
        const speedScore = 1 / (1 + item.fitSeconds / 2.2);
        const efficiencyScore = 1 - item.resourceCost;
        const utility = wPerf * perfScore + wSpeed * speedScore + wResource * efficiencyScore;

        return {
          ...item,
          perfScore,
          speedScore,
          efficiencyScore,
          utility,
        };
      })
      .sort((a, b) => b.utility - a.utility);
  }, [candidates, mode, wPerf, wSpeed, wResource]);

  const winner = ranked[0];
  const runnerUp = ranked[1];

  const chartData = ranked.map((r) => ({
    name: r.model.replace("Classifier", "").replace("Regressor", ""),
    Performance: Number((r.perfScore * 100).toFixed(1)),
    Speed: Number((r.speedScore * 100).toFixed(1)),
    Utility: Number((r.utility * 100).toFixed(1)),
  }));

  const tradeoffExplanation = useMemo(() => {
    if (wSpeed + wResource > 0.55) {
      return `Because speed & efficiency currently hold ${Math.round((wSpeed + wResource) * 100)}% combined priority, ${winner.model} overtakes heavier ensembles with a ${winner.fitSeconds}s fit and ${Math.round(winner.resourceCost * 100)}% compute footprint.`;
    }
    if (wPerf >= 0.6) {
      return `Predictive performance dominates at ${Math.round(wPerf * 100)}% weight, elevating ${winner.model} above ${runnerUp.model} by ${(winner.utility - runnerUp.utility).toFixed(3)} utility points.`;
    }
    return `Balanced priorities allow ${winner.model} to balance ${mode === "classification" ? `F1 (${winner.primaryMetric.toFixed(3)})` : `RMSE (${winner.primaryMetric})`} with ${winner.fitSeconds}s fit speed.`;
  }, [wPerf, wSpeed, wResource, winner, runnerUp, mode]);

  return (
    <section id="ml-playground" className="relative border-b border-[var(--border-subtle)] py-20 lg:py-28">
      <div className="mx-auto max-w-[1340px] px-5 sm:px-8">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-3xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 font-mono text-xs font-medium text-violet-300">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Interactive Utility Playground · Example Model Data</span>
            </div>
            <h2 className="font-display text-3xl font-bold tracking-[-0.03em] text-[var(--text-primary)] sm:text-4xl lg:text-5xl">
              Watch optimization priorities reshape the winning model.
            </h2>
            <p className="text-base text-[var(--text-secondary)]">
              Adjust predictive performance, training speed, and resource-efficiency priorities in real time to see how
              ModelMind&apos;s utility selector trades accuracy against compute cost.
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
            {(["classification", "regression"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-lg px-4 py-2 text-xs font-semibold capitalize transition-all ${
                  mode === m
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                {m} Mode
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[0.85fr_1.15fr]">
          {/* Left Controls + Winner Card */}
          <div className="space-y-5">
            <div className="glass-panel rounded-3xl p-6">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">Utility Priority Weights</h3>
                <span className="font-mono text-[11px] text-[var(--text-muted)]">Normalized live</span>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="mb-1.5 flex justify-between text-xs">
                    <span className="font-medium text-[var(--text-secondary)]">Predictive Performance Priority</span>
                    <span className="font-mono font-semibold text-indigo-300">{Math.round(wPerf * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={perfPriority}
                    onChange={(e) => setPerfPriority(Number(e.target.value))}
                    className="w-full accent-indigo-500"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex justify-between text-xs">
                    <span className="font-medium text-[var(--text-secondary)]">Training Speed Priority</span>
                    <span className="font-mono font-semibold text-cyan-300">{Math.round(wSpeed * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={speedPriority}
                    onChange={(e) => setSpeedPriority(Number(e.target.value))}
                    className="w-full accent-cyan-400"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex justify-between text-xs">
                    <span className="font-medium text-[var(--text-secondary)]">Resource-Efficiency Priority</span>
                    <span className="font-mono font-semibold text-emerald-300">{Math.round(wResource * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={resourcePriority}
                    onChange={(e) => setResourcePriority(Number(e.target.value))}
                    className="w-full accent-emerald-400"
                  />
                </div>
              </div>
            </div>

            {/* Dynamic Recommended Winner Explanation */}
            <div className="glass-panel rounded-3xl border-emerald-400/35 p-6">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase text-emerald-400">
                  <Trophy className="h-4 w-4" />
                  Recommended Winner
                </span>
                <span className="rounded-md bg-emerald-500/15 px-2.5 py-0.5 font-mono text-xs font-bold text-emerald-300">
                  Utility {winner.utility.toFixed(3)}
                </span>
              </div>
              <h3 className="mt-2 font-display text-2xl font-bold text-[var(--text-primary)]">{winner.model}</h3>
              <div className="mt-1 font-mono text-xs text-cyan-300">{winner.params}</div>
              <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">{tradeoffExplanation}</p>
              <div className="mt-4 grid grid-cols-3 gap-2 font-mono text-xs">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 p-2.5">
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {mode === "classification" ? "Val F1" : "Val RMSE"}
                  </div>
                  <div className="font-bold text-[var(--text-primary)]">{winner.primaryMetric}</div>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 p-2.5">
                  <div className="text-[10px] text-[var(--text-muted)]">Fit Time</div>
                  <div className="font-bold text-cyan-300">{winner.fitSeconds}s</div>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 p-2.5">
                  <div className="text-[10px] text-[var(--text-muted)]">Resource Cost</div>
                  <div className="font-bold text-amber-300">{Math.round(winner.resourceCost * 100)}%</div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Animated Leaderboard + Tradeoff Chart */}
          <div className="space-y-5">
            <div className="glass-panel rounded-3xl p-6">
              <div className="mb-4 flex items-center justify-between">
                <span className="flex items-center gap-2 font-display text-base font-bold text-[var(--text-primary)]">
                  <Sparkles className="h-4 w-4 text-cyan-400" />
                  Dynamic Candidate Rankings
                </span>
                <span className="font-mono text-[10px] text-[var(--text-muted)]">ILLUSTRATIVE BENCHMARK DATA</span>
              </div>

              <div className="space-y-2.5">
                {ranked.map((row, idx) => (
                  <motion.div
                    layout
                    key={row.model}
                    transition={{ type: "spring", stiffness: 320, damping: 28 }}
                    className={`rounded-2xl border p-3.5 transition-colors ${
                      idx === 0
                        ? "border-emerald-400/50 bg-emerald-500/10"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span
                          className={`flex h-7 w-7 items-center justify-center rounded-lg font-mono text-xs font-bold ${
                            idx === 0 ? "bg-emerald-500/20 text-emerald-300" : "bg-[var(--bg-elevated)] text-[var(--text-muted)]"
                          }`}
                        >
                          #{idx + 1}
                        </span>
                        <div>
                          <div className="font-display text-sm font-bold text-[var(--text-primary)]">{row.model}</div>
                          <div className="font-mono text-[10px] text-[var(--text-muted)]">
                            {row.family} · {row.strength}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 font-mono text-xs">
                        <div className="text-right">
                          <div className="text-[10px] text-[var(--text-muted)]">
                            {mode === "classification" ? "Val F1" : "RMSE"}
                          </div>
                          <div className="font-semibold text-[var(--text-primary)]">{row.primaryMetric}</div>
                        </div>
                        <div className="text-right">
                          <div className="text-[10px] text-[var(--text-muted)]">Time</div>
                          <div className="text-cyan-300">{row.fitSeconds}s</div>
                        </div>
                        <div className="text-right">
                          <div className="text-[10px] text-[var(--text-muted)]">Cost</div>
                          <div className="text-amber-300">{Math.round(row.resourceCost * 100)}%</div>
                        </div>
                        <div className="rounded-lg bg-indigo-500/20 px-2.5 py-1 text-right font-bold text-indigo-200">
                          {row.utility.toFixed(3)}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>

            <div className="glass-panel rounded-3xl p-5">
              <div className="mb-3 flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
                <span className="flex items-center gap-2">
                  <Gauge className="h-4 w-4 text-indigo-400" />
                  Performance vs Speed vs Composite Utility (%)
                </span>
                <span className="flex items-center gap-1 font-mono text-[10px] text-[var(--text-muted)]">
                  <Cpu className="h-3 w-3" /> Live Trade-off
                </span>
              </div>
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 6, right: 10, left: -20, bottom: 0 }}>
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        background: "#0b1020",
                        border: "1px solid rgba(148,163,184,0.2)",
                        borderRadius: 8,
                        fontSize: 11,
                      }}
                    />
                    <Bar dataKey="Performance" fill="#6366f1" radius={[4, 4, 0, 0]} isAnimationActive={!reduced} />
                    <Bar dataKey="Speed" fill="#22d3ee" radius={[4, 4, 0, 0]} isAnimationActive={!reduced} />
                    <Bar dataKey="Utility" fill="#10b981" radius={[4, 4, 0, 0]} isAnimationActive={!reduced} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
