"use client";

import { useEffect, useState, type FormEvent } from "react";
import { motion } from "motion/react";
import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  BrainCircuit,
  Clock,
  Cpu,
  Gauge,
  Layers,
  Loader2,
  Play,
  Sparkles,
  Trophy,
} from "lucide-react";
import { format, type Report } from "../../lib/api";
import type { StudioPreferences, StudioSessionDataset, StudioSharedProps } from "./types";

interface ExperimentWorkspaceViewProps extends StudioSharedProps {
  preferences: StudioPreferences;
  onUpdateTargetTask: (target: string, task: "auto" | "classification" | "regression") => void;
  onRecommend: (target: string, task: "auto" | "classification" | "regression") => Promise<void>;
  onTrain: (opts: {
    experimentName: string;
    metric: string;
    strategy: "agent" | "grid" | "random";
    patience: number;
    trials: number;
    seconds: number;
    cost_weight: number;
    compareAll: boolean;
  }) => Promise<void>;
  error: string;
}

const PRESETS = {
  quick: { trials: 5, seconds: 20, label: "Quick (5 trials / 20s)" },
  balanced: { trials: 12, seconds: 60, label: "Balanced (12 trials / 60s)" },
  thorough: { trials: 30, seconds: 180, label: "Thorough (30 trials / 180s)" },
} as const;

const EXPERIMENT_DRAFT_KEY = "modelmind-experiment-draft";
const SEARCH_STRATEGIES = ["agent", "grid", "random"] as const;
const WORKFLOW_STAGES = ["Observe", "Reason", "Search", "Act", "Evaluate", "Adapt"];

export function ExperimentWorkspaceView({
  dataset,
  activeReport,
  comparison,
  pending,
  preferences,
  error,
  onUpdateTargetTask,
  onRecommend,
  onTrain,
  onSelectReport,
  onLoadSample,
  onNavigate,
}: ExperimentWorkspaceViewProps) {
  const [budget, setBudget] = useState<"quick" | "balanced" | "thorough">(preferences.defaultBudget);
  const [costWeight, setCostWeight] = useState<number>(preferences.defaultCostWeight);
  const [experimentName, setExperimentName] = useState("");
  const [strategy, setStrategy] = useState<(typeof SEARCH_STRATEGIES)[number]>("agent");
  const [metric, setMetric] = useState("");
  const [trials, setTrials] = useState<number>(PRESETS[preferences.defaultBudget].trials);
  const [seconds, setSeconds] = useState<number>(PRESETS[preferences.defaultBudget].seconds);
  const [patience, setPatience] = useState(0);
  const [draftRestored, setDraftRestored] = useState(false);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(EXPERIMENT_DRAFT_KEY);
      if (saved) {
        const draft: unknown = JSON.parse(saved);
        if (draft && typeof draft === "object") {
          const value = draft as Record<string, unknown>;
          if (typeof value.experimentName === "string" && value.experimentName.length <= 100) setExperimentName(value.experimentName);
          if (typeof value.strategy === "string" && SEARCH_STRATEGIES.includes(value.strategy as (typeof SEARCH_STRATEGIES)[number])) {
            setStrategy(value.strategy as (typeof SEARCH_STRATEGIES)[number]);
          }
          if (typeof value.metric === "string" && value.metric.length <= 64) setMetric(value.metric);
          if (value.budget === "quick" || value.budget === "balanced" || value.budget === "thorough") setBudget(value.budget);
          if (typeof value.trials === "number" && Number.isInteger(value.trials) && value.trials >= 1 && value.trials <= 40) setTrials(value.trials);
          if (typeof value.seconds === "number" && Number.isInteger(value.seconds) && value.seconds >= 1 && value.seconds <= 300) setSeconds(value.seconds);
          if (typeof value.patience === "number" && Number.isInteger(value.patience) && value.patience >= 0 && value.patience <= 40) setPatience(value.patience);
          if (typeof value.costWeight === "number" && Number.isFinite(value.costWeight) && value.costWeight >= 0 && value.costWeight <= 1) setCostWeight(value.costWeight);
        }
      }
    } catch (failure) {
      console.warn("Could not restore the experiment draft.", failure);
    } finally {
      setDraftRestored(true);
    }
  }, []);

  useEffect(() => {
    if (!draftRestored) return;
    try {
      sessionStorage.setItem(EXPERIMENT_DRAFT_KEY, JSON.stringify({
        experimentName,
        strategy,
        metric,
        budget,
        trials,
        seconds,
        patience,
        costWeight,
      }));
    } catch (failure) {
      console.warn("Could not save the experiment draft.", failure);
    }
  }, [budget, costWeight, draftRestored, experimentName, metric, patience, seconds, strategy, trials]);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!dataset.suggestion) return;
    const form = new FormData(e.currentTarget);
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const compareAll = submitter?.value === "compare";

    void onTrain({
      experimentName: String(form.get("experiment_name") ?? ""),
      metric: String(form.get("metric") || dataset.suggestion.metric),
      strategy: (form.get("strategy") as "agent" | "grid" | "random") || "agent",
      patience: Number(form.get("patience") || 0),
      trials: Number(form.get("trials") || PRESETS[budget].trials),
      seconds: Number(form.get("seconds") || PRESETS[budget].seconds),
      cost_weight: Number(form.get("cost_weight") ?? costWeight),
      compareAll,
    });
  };

  const chronologicalTrials = activeReport
    ? [...activeReport.trials].sort((a, b) => a.trial - b.trial)
    : [];

  const chartData = chronologicalTrials.map((t) => ({
    trial: `T${t.trial}`,
    utility: Number(t.utility.toFixed(4)),
    metric: Number(Number(t.validation?.[activeReport?.metric ?? ""] ?? 0).toFixed(4)),
  }));

  const isRunning = Boolean(pending);

  return (
    <div className="space-y-6">
      {/* Live Agent Workflow Bar */}
      <div className="surface-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BrainCircuit className="h-5 w-5 text-cyan-400" />
            <div>
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                Autonomous Agent Execution Pipeline
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {isRunning
                  ? `Active backend request: ${pending}. FastAPI executes trials synchronously and returns full trace telemetry upon completion.`
                  : activeReport
                    ? `Completed run ${activeReport.id.slice(0, 8)} · ${activeReport.trials.length} trials evaluated (${activeReport.stop_reason ?? "Finished"})`
                    : dataset.suggestion
                      ? "Target analyzed. Ready to launch training & heuristic search."
                      : dataset.profile
                        ? "Dataset profiled. Analyze target column to recommend task & metric."
                        : "Upload or select a dataset first to unlock experiment controls."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {WORKFLOW_STAGES.map((stage, idx) => {
              const completed = Boolean(activeReport);
              const inFlight = isRunning && idx <= 3;
              return (
                <span
                  key={stage}
                  className={`rounded-lg border px-2.5 py-1 font-mono text-[10px] font-semibold uppercase transition-all ${
                    completed
                      ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-300"
                      : inFlight
                        ? "border-cyan-400/50 bg-cyan-500/15 text-cyan-300 animate-pulse"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]"
                  }`}
                >
                  {stage}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {/* Dataset Precheck if missing */}
      {!dataset.profile && (
        <div className="surface-card flex flex-wrap items-center justify-between gap-4 rounded-2xl border-dashed p-6">
          <div>
            <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
              No active dataset inspected
            </h3>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Upload your own CSV in Dataset Upload or load a bundled sample right here to start training.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={isRunning}
              onClick={() => onNavigate("upload")}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              Go to Dataset Upload
            </button>
            <button
              type="button"
              disabled={isRunning}
              onClick={() => void onLoadSample("classification")}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)]"
            >
              Load classification.csv
            </button>
          </div>
        </div>
      )}

      {/* Multi-Panel Experiment Configuration + Live Telemetry */}
      {dataset.profile && (
        <div className="grid gap-6 lg:grid-cols-[0.92fr_1.08fr]">
          {/* Left Configuration Panel */}
          <div className="surface-card rounded-2xl p-6">
            <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">Experiment Configuration</h3>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Dataset: <span className="font-mono text-cyan-400">{dataset.file?.name}</span> ({dataset.profile.rows} rows)
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs">
                <span className="font-medium text-[var(--text-secondary)]">Target Column</span>
                <select
                  disabled={isRunning}
                  value={dataset.target}
                  onChange={(e) => onUpdateTargetTask(e.target.value, dataset.task)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                >
                  {dataset.profile.columns.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-medium text-[var(--text-secondary)]">Task Type</span>
                <select
                  disabled={isRunning}
                  value={dataset.task}
                  onChange={(e) =>
                    onUpdateTargetTask(dataset.target, e.target.value as StudioSessionDataset["task"])
                  }
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                >
                  <option value="auto">Auto detect</option>
                  <option value="classification">Classification</option>
                  <option value="regression">Regression</option>
                </select>
              </label>
            </div>

            <button
              type="button"
              disabled={isRunning}
              onClick={() => void onRecommend(dataset.target, dataset.task)}
              className="mt-3 w-full rounded-xl border border-indigo-400/40 bg-indigo-500/15 py-2 text-xs font-semibold text-indigo-300 hover:bg-indigo-500/25 disabled:opacity-50"
            >
              {dataset.suggestion ? "Re-analyze Target" : "Analyze Target & Unlock Training"}
            </button>

            {dataset.suggestion && (
              <form onSubmit={handleSubmit} className="mt-5 space-y-4 border-t border-[var(--border-subtle)] pt-4">
                <label className="block text-xs">
                  <span className="mb-1 block">Experiment name (optional)</span>
                  <input name="experiment_name" value={experimentName} onChange={(e) => setExperimentName(e.target.value)} maxLength={100} disabled={isRunning} placeholder={dataset.file?.name} className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"/>
                </label>
                <div className="rounded-xl border border-cyan-400/30 bg-cyan-500/10 p-3 text-xs">
                  <div className="font-mono font-bold uppercase text-cyan-300">
                    {dataset.suggestion.task} · {dataset.suggestion.metric.toUpperCase()} recommended
                  </div>
                  <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
                    {dataset.suggestion.imbalanced ? "Class imbalance detected · " : ""}
                    {Object.entries(dataset.suggestion.counts)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(" · ") || "Continuous numeric target"}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-[var(--text-secondary)]">Budget Preset</span>
                    <select
                      disabled={isRunning}
                      value={budget}
                      onChange={(e) => {
                        const next = e.target.value as keyof typeof PRESETS;
                        setBudget(next);
                        setTrials(PRESETS[next].trials);
                        setSeconds(PRESETS[next].seconds);
                      }}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                    >
                      {Object.entries(PRESETS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-[var(--text-secondary)]">Search Strategy</span>
                    <select
                      name="strategy"
                      disabled={isRunning}
                      value={strategy}
                      onChange={(e) => setStrategy(e.target.value as (typeof SEARCH_STRATEGIES)[number])}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                    >
                      <option value="agent">ModelMind Agent</option>
                      <option value="grid">Grid Search</option>
                      <option value="random">Random Search</option>
                    </select>
                  </label>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-[var(--text-secondary)]">Metric</span>
                    <select
                      key={dataset.suggestion.metric}
                      name="metric"
                      disabled={isRunning}
                      value={dataset.suggestion.metrics.includes(metric) ? metric : dataset.suggestion.metric}
                      onChange={(e) => setMetric(e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                    >
                      {dataset.suggestion.metrics.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-[var(--text-secondary)]">Trials</span>
                    <input
                      key={budget + "-t"}
                      name="trials"
                      type="number"
                      min={1}
                      max={40}
                      value={trials}
                      onChange={(e) => setTrials(Number(e.target.value))}
                      required
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                    />
                  </label>

                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-[var(--text-secondary)]">Max Seconds</span>
                    <input
                      key={budget + "-s"}
                      name="seconds"
                      type="number"
                      min={1}
                      max={300}
                      value={seconds}
                      onChange={(e) => setSeconds(Number(e.target.value))}
                      required
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                    />
                  </label>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-[var(--text-secondary)]">Patience (0 = off)</span>
                    <input
                      name="patience"
                      type="number"
                      min={0}
                      max={40}
                      value={patience}
                      onChange={(e) => setPatience(Number(e.target.value))}
                      required
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                    />
                  </label>

                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-[var(--text-secondary)]">
                      Cost Weight ({costWeight.toFixed(2)})
                    </span>
                    <input
                      name="cost_weight"
                      type="number"
                      min={0}
                      max={1}
                      step={0.01}
                      value={costWeight}
                      onChange={(e) => setCostWeight(Number(e.target.value))}
                      required
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap gap-2.5 pt-2">
                  <button
                    type="submit"
                    disabled={isRunning}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 px-4 py-2.5 text-xs font-semibold text-white shadow-md hover:brightness-110 disabled:opacity-50"
                  >
                    {isRunning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                    <span>{isRunning ? "Training..." : "Run Optimization"}</span>
                  </button>
                  <button
                    type="submit"
                    value="compare"
                    disabled={isRunning}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] disabled:opacity-50"
                  >
                    <Layers className="h-4 w-4 text-cyan-400" />
                    <span>Compare All 3</span>
                  </button>
                </div>
              </form>
            )}

            {error && (
              <div
                role="alert"
                className="mt-4 flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-300"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>

          {/* Right Live Execution / Optimization Telemetry Panel */}
          <div className="space-y-5">
            {isRunning && (
              <div className="surface-card rounded-2xl border-cyan-400/40 p-6">
                <div className="flex items-center gap-3">
                  <Loader2 className="h-6 w-6 animate-spin text-cyan-400" />
                  <div>
                    <div className="font-display text-base font-bold text-[var(--text-primary)]">{pending}</div>
                    <p className="text-xs text-[var(--text-muted)]">
                      Waiting on backend `/api/experiments`. Note: the current FastAPI endpoint does not stream
                      intermediate trial events via SSE/WebSocket; full trial telemetry appears immediately upon
                      completion.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {activeReport ? (
              <>
                {/* Resource & Optimization Progress Summary */}
                <div className="surface-card rounded-2xl p-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-[11px] uppercase text-emerald-400">
                        Optimization Complete · {activeReport.options.strategy}
                      </span>
                      <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
                        Winner: {activeReport.trials[0]?.model}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectReport(activeReport, "results")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                    >
                      <span>Open Model Explorer</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-mono text-xs">
                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-3">
                      <div className="flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
                        <Clock className="h-3 w-3" /> Elapsed
                      </div>
                      <div className="mt-1 font-bold">{activeReport.elapsed.toFixed(2)}s</div>
                    </div>
                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-3">
                      <div className="flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
                        <Cpu className="h-3 w-3" /> CPU Time
                      </div>
                      <div className="mt-1 font-bold">
                        {activeReport.process_cpu_seconds !== undefined
                          ? `${activeReport.process_cpu_seconds.toFixed(2)}s`
                          : "—"}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-3">
                      <div className="flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
                        <Gauge className="h-3 w-3" /> Peak RAM
                      </div>
                      <div className="mt-1 font-bold">
                        {activeReport.sampled_rss_mib !== undefined
                          ? `${activeReport.sampled_rss_mib.toFixed(1)} MiB`
                          : "—"}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-3">
                      <div className="flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
                        <Trophy className="h-3 w-3" /> Test {activeReport.metric.toUpperCase()}
                      </div>
                      <div className="mt-1 font-bold text-emerald-400">
                        {format(activeReport.test[activeReport.metric])}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Optimization Trajectory Chart */}
                <div className="surface-card rounded-2xl p-5">
                  <div className="mb-2 flex items-center justify-between text-xs font-semibold">
                    <span className="flex items-center gap-2 text-[var(--text-primary)]">
                      <Activity className="h-4 w-4 text-cyan-400" />
                      Trial-by-Trial Utility Trajectory
                    </span>
                    <span className="font-mono text-[11px] text-[var(--text-muted)]">
                      {activeReport.trials.length} trials · splits [{activeReport.splits.join(" / ")}]
                    </span>
                  </div>
                  <div className="h-48 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData}>
                        <XAxis dataKey="trial" tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                        <Tooltip
                          contentStyle={{
                            background: "#0b1020",
                            border: "1px solid rgba(148,163,184,0.2)",
                            borderRadius: 8,
                            fontSize: 11,
                          }}
                        />
                        <Line type="monotone" dataKey="utility" stroke="#22d3ee" strokeWidth={2.2} dot={{ r: 3 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Agent Decision Timeline */}
                <div className="surface-card rounded-2xl p-5">
                  <h4 className="mb-3 font-display text-sm font-bold text-[var(--text-primary)]">
                    Agent Decision Trace (Chronological)
                  </h4>
                  <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                    {chronologicalTrials.map((trial) => (
                      <motion.div
                        key={trial.trial}
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between font-mono">
                          <span className="font-bold text-cyan-300">
                            Trial #{trial.trial} · {trial.model}
                          </span>
                          <span className="text-emerald-400">
                            U {trial.utility.toFixed(4)} ({trial.seconds.toFixed(3)}s)
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-[var(--text-secondary)]">{trial.reason}</p>
                      </motion.div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              !isRunning && (
                <div className="surface-card flex h-full min-h-[280px] flex-col items-center justify-center rounded-2xl border-dashed p-8 text-center">
                  <Sparkles className="h-8 w-8 text-indigo-400" />
                  <h4 className="mt-3 font-display text-base font-bold text-[var(--text-primary)]">
                    Awaiting Experiment Execution
                  </h4>
                  <p className="mt-1 max-w-sm text-xs text-[var(--text-muted)]">
                    Analyze your target column on the left and launch a search run to populate trial curves, resource
                    telemetry, and agent decision logs.
                  </p>
                </div>
              )
            )}
          </div>
        </div>
      )}

      {/* Strategy Comparison Matrix when Compare All 3 was run */}
      {comparison.length > 0 && (
        <div className="surface-card rounded-2xl p-6">
          <h3 className="mb-4 font-display text-lg font-bold text-[var(--text-primary)]">
            Search Strategy Comparison (Agent vs Grid vs Random)
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                <tr>
                  <th className="py-2 pr-4">Strategy</th>
                  <th className="py-2 pr-4">Winning Model</th>
                  <th className="py-2 pr-4">Test {comparison[0].metric.toUpperCase()}</th>
                  <th className="py-2 pr-4">Best Utility</th>
                  <th className="py-2 pr-4">Trials</th>
                  <th className="py-2">Elapsed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {comparison.map((run: Report) => (
                  <tr key={run.id} className="hover:bg-[var(--bg-subtle)]">
                    <td className="py-2.5 pr-4">
                      <button
                        type="button"
                        onClick={() => onSelectReport(run, "results")}
                        className="rounded-lg bg-indigo-500/15 px-2.5 py-1 font-semibold uppercase text-indigo-300 hover:bg-indigo-500/25"
                      >
                        {run.options.strategy}
                      </button>
                    </td>
                    <td className="py-2.5 pr-4 font-semibold text-[var(--text-primary)]">{run.trials[0]?.model}</td>
                    <td className="py-2.5 pr-4 text-emerald-400">{format(run.test[run.metric])}</td>
                    <td className="py-2.5 pr-4 text-cyan-300">{format(run.trials[0]?.utility)}</td>
                    <td className="py-2.5 pr-4">{run.trials.length}</td>
                    <td className="py-2.5">{run.elapsed.toFixed(2)}s</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

