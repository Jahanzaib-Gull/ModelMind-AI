"use client";
import { experimentTitle, modelName } from "../../lib/report-labels";

import { useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  ArrowRight,
  BrainCircuit,
  Clock,
  Cpu,
  Database,
  FileSpreadsheet,
  FlaskConical,
  Layers,
  Plus,
  Sparkles,
  Trophy,
  UploadCloud,
} from "lucide-react";
import { format, type Report } from "../../lib/api";
import { AnimatedCounter, SpotlightCard } from "../motion-primitives";
import type { StudioSharedProps } from "./types";

const TASK_COLORS = ["#6366f1", "#22d3ee"];

export function StudioDashboard({
  history,
  historyLoaded,
  historyError,
  dataset,
  pending,
  onNavigate,
  onSelectReport,
  onLoadSample,
  onRetryHistory,
}: StudioSharedProps) {
  const [taskFilter, setTaskFilter] = useState<"all" | "classification" | "regression">("all");

  const filteredHistory = useMemo(
    () =>
      history.filter((item) => (taskFilter === "all" ? true : item.profile?.task === taskFilter)),
    [history, taskFilter]
  );

  const stats = useMemo(() => {
    const totalTrials = history.reduce((sum, r) => sum + (r.trials?.length ?? 0), 0);
    const bestUtility = history.reduce(
      (best, r) => Math.max(best, r.trials?.[0]?.utility ?? 0),
      0
    );
    const uniqueFamilies = new Set(
      history.flatMap((r) => (r.trials ?? []).map((t) => t.model))
    );
    return {
      totalRuns: history.length,
      totalTrials,
      bestUtility,
      uniqueFamilies: uniqueFamilies.size,
    };
  }, [history]);

  const performanceChartData = useMemo(
    () =>
      filteredHistory
        .slice(0, 8)
        .reverse()
        .map((r, i) => ({
          run: `${r.target.slice(0, 8)} #${i + 1}`,
          utility: Number(((r.trials?.[0]?.utility ?? 0) * 100).toFixed(1)),
          trials: r.trials?.length ?? 0,
          model: r.trials?.[0]?.model ?? "—",
        })),
    [filteredHistory]
  );

  const taskDistribution = useMemo(() => {
    const cls = history.filter((r) => r.profile?.task === "classification").length;
    const reg = history.filter((r) => r.profile?.task === "regression").length;
    return [
      { name: "Classification", value: cls },
      { name: "Regression", value: reg },
    ].filter((d) => d.value > 0);
  }, [history]);

  const recentRecommendations = useMemo(() => history.slice(0, 4), [history]);

  return (
    <div className="space-y-6">
      {/* Summary Counters */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Completed Experiments",
            value: stats.totalRuns,
            decimals: 0,
            suffix: "",
            icon: FlaskConical,
            accent: "text-indigo-400 bg-indigo-500/15",
            hint: historyError ? "History unavailable" : historyLoaded ? "Live workspace runs" : "Syncing workspace...",
          },
          {
            label: "Trials Evaluated",
            value: stats.totalTrials,
            decimals: 0,
            suffix: "",
            icon: Cpu,
            accent: "text-cyan-400 bg-cyan-500/15",
            hint: historyError ? "History unavailable" : "Across all search runs",
          },
          {
            label: "Peak Validation Utility",
            value: stats.bestUtility,
            decimals: 4,
            suffix: "",
            icon: Trophy,
            accent: "text-emerald-400 bg-emerald-500/15",
            hint: historyError ? "History unavailable" : stats.totalRuns > 0 ? "Best recorded utility" : "No runs recorded yet",
          },
          {
            label: "Distinct Estimators",
            value: stats.uniqueFamilies,
            decimals: 0,
            suffix: "",
            icon: Layers,
            accent: "text-violet-400 bg-violet-500/15",
            hint: historyError ? "History unavailable" : "Trained model classes",
          },
        ].map((card, idx) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={card.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: idx * 0.05 }}
            >
              <SpotlightCard className="p-5">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-xs font-medium text-[var(--text-muted)]">{card.label}</div>
                    <div className="mt-2 font-display text-3xl font-bold text-[var(--text-primary)]">
                      {historyLoaded && !historyError ? (
                        <AnimatedCounter
                          value={card.value}
                          decimals={card.decimals}
                          suffix={card.suffix}
                        />
                      ) : (
                        "—"
                      )}
                    </div>
                  </div>
                  <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${card.accent}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                </div>
                <div className="mt-3 font-mono text-[11px] text-[var(--text-muted)]">{card.hint}</div>
              </SpotlightCard>
            </motion.div>
          );
        })}
      </div>

      {/* Quick Actions + Active Dataset Card */}
      <div className="grid gap-5 lg:grid-cols-[1.35fr_0.85fr]">
        <div className="surface-card rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Quick Actions</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Start a fresh AutoML optimization run or inspect a bundled sample dataset.
              </p>
            </div>
            <button
              type="button"
              disabled={!!pending}
              onClick={() => onNavigate("new")}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 px-4 py-2 text-xs font-semibold text-white shadow-md hover:brightness-110 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>New Experiment</span>
            </button>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <button
              type="button"
              disabled={!!pending}
              onClick={() => onNavigate("upload")}
              className="flex items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5 text-left transition-colors hover:border-[var(--border-strong)]"
            >
              <UploadCloud className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">Upload CSV</div>
                <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">Inspect & profile data</div>
              </div>
            </button>

            <button
              type="button"
              disabled={!!pending}
              onClick={() => void onLoadSample("classification").then(() => onNavigate("upload"))}
              className="flex items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5 text-left transition-colors hover:border-[var(--border-strong)]"
            >
              <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">Sample Classification</div>
                <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">classification.csv (160)</div>
              </div>
            </button>

            <button
              type="button"
              disabled={!!pending}
              onClick={() => void onLoadSample("regression").then(() => onNavigate("upload"))}
              className="flex items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5 text-left transition-colors hover:border-[var(--border-strong)]"
            >
              <BrainCircuit className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">Sample Regression</div>
                <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">regression.csv (160)</div>
              </div>
            </button>
          </div>
        </div>

        {/* Dataset Overview Card */}
        <div className="surface-card flex flex-col justify-between rounded-2xl p-5">
          <div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-display text-base font-bold text-[var(--text-primary)]">
                <Database className="h-4 w-4 text-cyan-400" />
                Active Dataset
              </span>
              {dataset.profile && (
                <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                  PROFILED
                </span>
              )}
            </div>
            {dataset.file ? (
              <div className="mt-3 space-y-2 text-xs">
                <div className="font-mono font-semibold text-cyan-300">{dataset.file.name}</div>
                <div className="grid grid-cols-3 gap-2 font-mono">
                  <div className="rounded-lg bg-[var(--bg-canvas)]/80 p-2">
                    <div className="text-[10px] text-[var(--text-muted)]">Rows</div>
                    <div className="font-bold">{dataset.profile?.rows ?? "Pending"}</div>
                  </div>
                  <div className="rounded-lg bg-[var(--bg-canvas)]/80 p-2">
                    <div className="text-[10px] text-[var(--text-muted)]">Cols</div>
                    <div className="font-bold">{dataset.profile?.columns.length ?? "—"}</div>
                  </div>
                  <div className="rounded-lg bg-[var(--bg-canvas)]/80 p-2">
                    <div className="text-[10px] text-[var(--text-muted)]">Target</div>
                    <div className="truncate font-bold">{dataset.target || "—"}</div>
                  </div>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-xs leading-relaxed text-[var(--text-muted)]">
                No CSV currently staged in memory. Upload a file or load a sample dataset to analyze distributions and
                launch an experiment.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigate("upload")}
            className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-400 hover:underline"
          >
            <span>{dataset.file ? "Inspect dataset workbench" : "Go to Dataset Upload"}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main Content: Either Honest Empty State OR Live Data Charts & Activity */}
      {historyError ? (
        <div role="alert" className="surface-card flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-rose-500/35 p-5">
          <div>
            <h3 className="font-display font-bold text-[var(--text-primary)]">Experiment history is unavailable</h3>
            <p className="mt-1 text-sm text-[var(--text-muted)]">{historyError}</p>
          </div>
          {onRetryHistory && (
            <button type="button" onClick={onRetryHistory} className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-sm font-semibold hover:bg-[var(--bg-tint)]">
              Retry history
            </button>
          )}
        </div>
      ) : historyLoaded && history.length === 0 ? (
        <div className="surface-card flex flex-col items-center justify-center rounded-3xl border-dashed p-12 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400">
            <Sparkles className="h-7 w-7" />
          </div>
          <h3 className="mt-4 font-display text-2xl font-bold text-[var(--text-primary)]">
            No experiments in this workspace yet
          </h3>
          <p className="mt-2 max-w-md text-sm text-[var(--text-secondary)]">
            ModelMind never fabricates dashboard metrics. Upload a labeled CSV or try a sample dataset to run your first
            autonomous optimization experiment.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate("upload")}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              <UploadCloud className="h-4 w-4" />
              <span>Upload CSV Dataset</span>
            </button>
            <button
              type="button"
              onClick={() => void onLoadSample("classification").then(() => onNavigate("new"))}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 py-2.5 text-xs font-semibold text-[var(--text-primary)]"
            >
              <span>Load Sample & Configure</span>
            </button>
          </div>
        </div>
      ) : !historyLoaded ? (
        <div role="status" aria-live="polite" className="surface-card rounded-2xl p-8 text-center text-sm text-[var(--text-muted)]">
          Loading workspace history…
        </div>
      ) : (
        <>
          <div className="grid gap-5 lg:grid-cols-[1.35fr_0.65fr]">
            {/* Model Performance Across Runs */}
            <div className="surface-card rounded-2xl p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                    Validation Utility Across Runs
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Winning utility (%) across recent completed experiments
                  </p>
                </div>
                <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-[11px]">
                  {(["all", "classification", "regression"] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setTaskFilter(f)}
                      className={`rounded-md px-2.5 py-1 capitalize ${
                        taskFilter === f ? "bg-indigo-600 text-white" : "text-[var(--text-muted)]"
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <div className="h-60 w-full">
                {performanceChartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={performanceChartData} margin={{ top: 8, right: 10, left: -20, bottom: 0 }}>
                      <XAxis dataKey="run" tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          background: "#0b1020",
                          border: "1px solid rgba(148,163,184,0.2)",
                          borderRadius: 10,
                          fontSize: 12,
                        }}
                      />
                      <Bar dataKey="utility" fill="#6366f1" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
                    No runs matching {taskFilter} filter.
                  </div>
                )}
              </div>
            </div>

            {/* Experiment Task Distribution */}
            <div className="surface-card rounded-2xl p-5">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Task Distribution</h2>
              <p className="text-xs text-[var(--text-muted)]">Completed experiments by problem type</p>
              <div className="mt-2 h-48 w-full">
                {taskDistribution.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={taskDistribution}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={46}
                        outerRadius={72}
                        paddingAngle={4}
                      >
                        {taskDistribution.map((entry, index) => (
                          <Cell key={entry.name} fill={TASK_COLORS[index % TASK_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          background: "#0b1020",
                          border: "1px solid rgba(148,163,184,0.2)",
                          borderRadius: 10,
                          fontSize: 12,
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
                    Loading task breakdown...
                  </div>
                )}
              </div>
              <div className="flex justify-center gap-4 text-xs">
                {taskDistribution.map((d, i) => (
                  <span key={d.name} className="flex items-center gap-1.5 font-mono">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: TASK_COLORS[i % TASK_COLORS.length] }}
                    />
                    {d.name}: {d.value}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Recent Recommendations + Activity Timeline */}
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="surface-card rounded-2xl p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  Recent Model Recommendations
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate("history")}
                  className="text-xs font-medium text-cyan-400 hover:underline"
                >
                  View all →
                </button>
              </div>
              <div className="space-y-2.5">
                {recentRecommendations.map((item: Report) => {
                  const winner = item.trials?.[0];
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectReport(item, "results")}
                      className="flex w-full items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5 text-left transition-colors hover:border-[var(--border-strong)]"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-display text-sm font-bold text-[var(--text-primary)]">
                            {experimentTitle(item)}
                          </span>
                          <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[10px] uppercase text-indigo-300">
                            {item.options?.strategy}
                          </span>
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                          {modelName(winner?.model)} · target: {item.target} · {item.profile?.task} · {item.trials?.length ?? 0} trials
                        </div>
                      </div>
                      <div className="text-right font-mono text-xs">
                        <div className="font-bold text-emerald-400">
                          {item.metric.toUpperCase()} {format(item.test?.[item.metric])}
                        </div>
                        <div className="text-[11px] text-cyan-300">U {format(winner?.utility)}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="mb-4 flex items-center gap-2">
                <Activity className="h-4 w-4 text-cyan-400" />
                <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  Workspace Activity Timeline
                </h2>
              </div>
              <ol className="relative space-y-4 border-l border-[var(--border-subtle)] pl-5">
                {history.slice(0, 5).map((run) => (
                  <li key={run.id} className="relative">
                    <span className="absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full bg-cyan-400 ring-4 ring-[var(--bg-surface)]" />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => onSelectReport(run, "results")}
                        className="font-semibold text-[var(--text-primary)] hover:text-cyan-400"
                      >
                        Completed {run.options?.strategy} search on &ldquo;{run.target}&rdquo;
                      </button>
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--text-muted)]">
                        <Clock className="h-3 w-3" />
                        {run.elapsed?.toFixed(2)}s
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                      Winner: {run.trials?.[0]?.model} · {run.stop_reason ?? "Completed"} · ID {run.id.slice(0, 8)}
                    </p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

