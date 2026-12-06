"use client";
import { experimentTitle, metricName, metricValue, modelName, runDate } from "../../lib/report-labels";

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowRight,
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  Database,
  Download,
  FileCode2,
  FileSpreadsheet,
  FlaskConical,
  Layers,
  RefreshCw,
  Search,
  Server,
  Settings,
  Trophy,
} from "lucide-react";
import { api, checkHealth, format, type Report } from "../../lib/api";
import { ThemeToggle } from "../theme";
import type { StudioPreferences, StudioSharedProps } from "./types";

export function DatasetsView({ dataset, pending, onLoadSample, onNavigate }: StudioSharedProps) {
  const samples = [
    {
      kind: "classification" as const,
      name: "classification.csv",
      rows: "160 rows",
      cols: "age, income, region, approved",
      desc: "Binary loan approval dataset ideal for F1 / ROC AUC classification benchmarks.",
    },
    {
      kind: "regression" as const,
      name: "regression.csv",
      rows: "160 rows",
      cols: "area, rooms, region, price",
      desc: "Structured housing price dataset for RMSE / R² regression modeling.",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="surface-card rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">Active Session Dataset</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Datasets inspected in your current browser session appear here for rapid profiling and experiment launches.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("upload")}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
          >
            Upload New CSV
          </button>
        </div>

        {dataset.file ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-cyan-400/35 bg-cyan-500/10 p-4">
            <div className="flex items-center gap-3">
              <FileSpreadsheet className="h-6 w-6 text-cyan-400" />
              <div>
                <div className="font-mono text-sm font-bold text-[var(--text-primary)]">{dataset.file.name}</div>
                <div className="font-mono text-xs text-[var(--text-secondary)]">
                  {(dataset.file.size / 1024).toFixed(1)} KB ·{" "}
                  {dataset.profile ? `${dataset.profile.rows} rows · ${dataset.profile.columns.length} cols` : "Pending inspection"}
                </div>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onNavigate("upload")}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold"
              >
                Open Workbench
              </button>
              <button
                type="button"
                onClick={() => onNavigate("new")}
                className="rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950"
              >
                Train Model
              </button>
            </div>
          </div>
        ) : (
          <p className="mt-4 rounded-xl border border-dashed border-[var(--border-subtle)] p-5 text-center text-xs text-[var(--text-muted)]">
            No custom dataset staged yet. Upload a CSV or load a sample below.
          </p>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {samples.map((s) => (
          <div key={s.name} className="surface-card flex flex-col justify-between rounded-2xl p-6">
            <div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-cyan-400">
                  <Database className="h-4 w-4" />
                  BUNDLED SAMPLE
                </span>
                <span className="font-mono text-xs text-[var(--text-muted)]">{s.rows}</span>
              </div>
              <h3 className="mt-2 font-display text-lg font-bold text-[var(--text-primary)]">{s.name}</h3>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">{s.desc}</p>
              <div className="mt-3 rounded-lg bg-[var(--bg-canvas)] px-3 py-2 font-mono text-[11px] text-indigo-300">
                Columns: {s.cols}
              </div>
            </div>
            <button
              type="button"
              disabled={!!pending}
              onClick={() => void onLoadSample(s.kind).then(() => onNavigate("upload"))}
              className="mt-4 inline-flex w-fit items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-tint)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-indigo-500/20"
            >
              <span>Load & Inspect Sample</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AgentInspectorView({ activeReport, history, onSelectReport, onNavigate }: StudioSharedProps) {
  const report = activeReport ?? history[0];

  if (!report) {
    return (
      <div className="surface-card rounded-2xl border-dashed p-10 text-center">
        <BrainCircuit className="mx-auto h-10 w-10 text-indigo-400" />
        <h3 className="mt-3 font-display text-xl font-bold">No agent traces recorded yet</h3>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Run an experiment with the ModelMind Agent strategy to inspect real heuristic decision sequences.
        </p>
        <button
          type="button"
          onClick={() => onNavigate("new")}
          className="mt-5 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white"
        >
          Launch New Experiment
        </button>
      </div>
    );
  }

  const orderedTrials = [...report.trials].sort((a, b) => a.trial - b.trial);

  return (
    <div className="space-y-6">
      <div className="surface-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
        <div>
          <span className="font-mono text-xs text-cyan-400">
            REAL BACKEND DECISION TRACE · {report.options.strategy.toUpperCase()}
          </span>
          <h2 className="mt-1 font-display text-xl font-bold text-[var(--text-primary)]">
            Target &ldquo;{report.target}&rdquo; · {orderedTrials.length} Trial Decisions
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Stop reason: {report.stop_reason ?? "Completed"} · Splits [{report.splits.join(" / ")}] · Cost Weight{" "}
            {report.options.cost_weight}
          </p>
        </div>

        <select
          value={report.id}
          onChange={(e) => {
            const found = history.find((h) => h.id === e.target.value);
            if (found) onSelectReport(found, "agent");
          }}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
        >
          {history.map((h) => (
            <option key={h.id} value={h.id}>
              {h.target} · {h.options.strategy} · {h.id.slice(0, 8)}
            </option>
          ))}
        </select>
      </div>

      <div className="surface-card rounded-2xl p-6">
        <ol className="relative space-y-4 border-l border-[var(--border-strong)] pl-6">
          {orderedTrials.map((trial) => {
            const isWinner = trial.trial === report.trials[0]?.trial;
            return (
              <li key={trial.trial} className="relative">
                <span
                  className={`absolute -left-[30px] top-1.5 h-3 w-3 rounded-full ring-4 ring-[var(--bg-surface)] ${
                    isWinner ? "bg-emerald-400" : "bg-cyan-400"
                  }`}
                />
                <div
                  className={`rounded-xl border p-4 ${
                    isWinner
                      ? "border-emerald-400/50 bg-emerald-500/10"
                      : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
                    <span className="font-bold text-[var(--text-primary)]">
                      Trial #{trial.trial} · {trial.model} {isWinner ? "★ WINNER" : ""}
                    </span>
                    <span className="text-cyan-300">
                      {report.metric.toUpperCase()} {format(trial.validation[report.metric])} · Utility{" "}
                      {format(trial.utility)} · {trial.seconds.toFixed(3)}s
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-[var(--text-secondary)]">{trial.reason}</p>
                  <pre className="mt-2 overflow-x-auto rounded-lg bg-[var(--bg-surface)] p-2 font-mono text-[11px] text-indigo-200">
                    {JSON.stringify(trial.parameters)}
                  </pre>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

export function LeaderboardView({ history, onSelectReport, onNavigate }: StudioSharedProps) {
  const [search, setSearch] = useState("");
  const rows = useMemo(
    () =>
      history.filter((r) =>
        (r.target + " " + r.trials[0]?.model + " " + r.options.strategy)
          .toLowerCase()
          .includes(search.toLowerCase())
      ),
    [history, search]
  );

  if (!history.length) {
    return (
      <div className="surface-card rounded-2xl border-dashed p-10 text-center">
        <Trophy className="mx-auto h-10 w-10 text-amber-400" />
        <h3 className="mt-3 font-display text-xl font-bold">Leaderboard awaits your first experiment</h3>
        <button
          type="button"
          onClick={() => onNavigate("new")}
          className="mt-4 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white"
        >
          Run Experiment
        </button>
      </div>
    );
  }

  return (
    <div className="surface-card rounded-2xl p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">Workspace Model Leaderboard</h2>
          <p className="text-xs text-[var(--text-muted)]">Top winning pipeline from each saved experiment run.</p>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter target or model..."
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-2 pr-3 pl-9 text-xs"
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left font-mono text-xs">
          <thead className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
            <tr>
              <th className="py-2.5 pr-4">Target</th>
              <th className="py-2.5 pr-4">Task</th>
              <th className="py-2.5 pr-4">Strategy</th>
              <th className="py-2.5 pr-4">Best Model</th>
              <th className="py-2.5 pr-4">Test Metric</th>
              <th className="py-2.5 pr-4">Utility</th>
              <th className="py-2.5">Inspect</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {rows.map((run) => (
              <tr key={run.id} className="hover:bg-[var(--bg-subtle)]">
                <td className="py-3 pr-4 font-semibold text-[var(--text-primary)]">{run.target}</td>
                <td className="py-3 pr-4 capitalize text-[var(--text-secondary)]">{run.profile.task}</td>
                <td className="py-3 pr-4 uppercase text-indigo-300">{run.options.strategy}</td>
                <td className="py-3 pr-4 font-semibold text-cyan-300">{run.trials[0]?.model}</td>
                <td className="py-3 pr-4 text-emerald-400">
                  {run.metric.toUpperCase()} {format(run.test[run.metric])}
                </td>
                <td className="py-3 pr-4">{format(run.trials[0]?.utility)}</td>
                <td className="py-3">
                  <button
                    type="button"
                    onClick={() => onSelectReport(run, "results")}
                    className="rounded-lg bg-indigo-500/15 px-3 py-1 text-indigo-300 hover:bg-indigo-500/25"
                  >
                    Explore →
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function HistoryView({ history, historyLoaded, onSelectReport, onNavigate }: StudioSharedProps) {
  const [query, setQuery] = useState("");
  const [strategyFilter, setStrategyFilter] = useState("all");

  const filtered = useMemo(
    () =>
      history.filter(
        (item) =>
          (strategyFilter === "all" || item.options.strategy === strategyFilter) &&
          [experimentTitle(item), item.dataset_name, item.target, modelName(item.trials[0]?.model), item.id].join(" ")
            .toLowerCase()
            .includes(query.toLowerCase())
      ),
    [history, query, strategyFilter]
  );

  if (historyLoaded && history.length === 0) {
    return (
      <div className="surface-card rounded-2xl border-dashed p-10 text-center">
        <FlaskConical className="mx-auto h-10 w-10 text-indigo-400" />
        <h3 className="mt-3 font-display text-xl font-bold">No experiments yet</h3>
        <p className="mt-1 text-xs text-[var(--text-muted)]">Train a model to save its full report to history.</p>
        <button
          type="button"
          onClick={() => onNavigate("new")}
          className="mt-4 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white"
        >
          Start New Experiment
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by experiment, dataset, target, or model..."
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-2.5 pr-3 pl-9 text-xs"
          />
        </div>

        <div className="flex gap-1.5">
          {["all", "agent", "grid", "random"].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStrategyFilter(s)}
              className={`rounded-lg px-3 py-1.5 font-mono text-xs uppercase ${
                strategyFilter === s
                  ? "bg-indigo-600 text-white"
                  : "border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {filtered.map((item) => (
          <div
            key={item.id}
            className="surface-card flex flex-col justify-between rounded-2xl p-5 transition-colors hover:border-[var(--border-strong)]"
          >
            <div>
              <div className="flex items-center justify-between font-mono text-[11px]">
                <span className="rounded bg-indigo-500/15 px-2 py-0.5 uppercase text-indigo-300">
                  {item.options.strategy} · {item.profile.task}
                </span>
                <span className="text-[var(--text-muted)]">ID {item.id.slice(0, 8)}</span>
              </div>
              <h3 className="mt-2 font-display text-lg font-bold text-[var(--text-primary)]">
                {experimentTitle(item)}
              </h3>
              <p className="mt-1 break-all text-xs text-[var(--text-muted)]">
                {[item.dataset_name, `Target: ${item.target}`, runDate(item)].filter(Boolean).join(" · ")}
              </p>
              <p className="mt-1 text-xs">Recommended model: {modelName(item.trials[0]?.model)}</p>
              <div className="mt-2 flex flex-wrap gap-3 font-mono text-xs">
                <span className="text-emerald-400">
                  Test {metricName(item.metric)}: {metricValue(item.metric, item.test[item.metric])}
                </span>
                <span className="text-cyan-300" title="Combines validation performance and training time.">Selection score: {format(item.trials[0]?.utility)}</span>
                <span className="text-[var(--text-muted)]">{item.trials.length} trials · {item.elapsed.toFixed(2)}s</span>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-3">
              <button
                type="button"
                onClick={() => onSelectReport(item, "results")}
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                Open Results
              </button>
              <button
                type="button"
                onClick={() => onSelectReport(item, "predictions")}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-semibold"
              >
                Predict
              </button>
              <a
                href={`${api}/experiments/${item.id}/export`}
                className="ml-auto inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-semibold text-cyan-400"
              >
                <Download className="h-3.5 w-3.5" />
                ZIP
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ModelLibraryView({ history, onSelectReport, onNavigate }: StudioSharedProps) {
  if (!history.length) {
    return (
      <div className="surface-card rounded-2xl border-dashed p-10 text-center">
        <Layers className="mx-auto h-10 w-10 text-indigo-400" />
        <h3 className="mt-3 font-display text-xl font-bold">Model Library is empty</h3>
        <button
          type="button"
          onClick={() => onNavigate("new")}
          className="mt-4 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white"
        >
          Train First Model
        </button>
      </div>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {history.map((run) => {
        const best = run.trials[0];
        return (
          <div key={run.id} className="surface-card flex flex-col justify-between rounded-2xl p-5">
            <div>
              <div className="font-mono text-[10px] uppercase text-cyan-400">
                {run.profile.task} · {run.target}
              </div>
              <h3 className="mt-1 font-display text-lg font-bold text-[var(--text-primary)]">{best?.model}</h3>
              <div className="mt-2 font-mono text-xs text-emerald-400">
                Test {run.metric.toUpperCase()}: {format(run.test[run.metric])}
              </div>
              <pre className="mt-3 max-h-24 overflow-auto rounded-lg bg-[var(--bg-canvas)] p-2 font-mono text-[10px] text-[var(--text-secondary)]">
                {JSON.stringify(best?.parameters, null, 2)}
              </pre>
            </div>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => onSelectReport(run, "results")}
                className="flex-1 rounded-lg bg-indigo-600 py-2 text-xs font-semibold text-white"
              >
                Inspect
              </button>
              <button
                type="button"
                onClick={() => onSelectReport(run, "predictions")}
                className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-2 text-xs font-semibold"
              >
                Predict
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ExportsView({ history, onNavigate }: StudioSharedProps) {
  const bundleFiles = [
    ["trained_model.joblib", "Serialized ColumnTransformer + fitted estimator"],
    ["report.json", "Complete metrics, splits, trials & feature importance"],
    ["model_comparison.csv", "Validation ranking table across evaluated trials"],
    ["configuration.json", "Target, task, winning model & option settings"],
    ["agent_decisions.json", "Chronological agent reasoning per trial"],
    ["feature_importance.csv", "Permutation importance scores"],
    ["experiment_report.pdf", "Formatted ReportLab summary report"],
    ["predict.py / train_model.py", "Standalone CLI scripts + pinned requirements.txt"],
  ];

  return (
    <div className="space-y-6">
      <div className="surface-card rounded-2xl p-6">
        <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">Bundle Manifest</h2>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Every exported `.zip` bundle contains reproducible artifacts generated directly by the FastAPI reporting
          service:
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {bundleFiles.map(([name, desc]) => (
            <div key={name} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3">
              <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-cyan-300">
                <FileCode2 className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{name}</span>
              </div>
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">{desc}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="surface-card rounded-2xl p-6">
        <h3 className="mb-4 font-display text-lg font-bold text-[var(--text-primary)]">Completed Experiment Exports</h3>
        {history.length === 0 ? (
          <div className="py-6 text-center text-xs text-[var(--text-muted)]">
            No completed runs available to export yet.{" "}
            <button type="button" onClick={() => onNavigate("new")} className="text-cyan-400 underline">
              Run an experiment
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {history.map((run: Report) => (
              <div
                key={run.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4 text-xs"
              >
                <div>
                  <div className="font-display text-sm font-bold text-[var(--text-primary)]">
                    {run.trials[0]?.model} · target &ldquo;{run.target}&rdquo;
                  </div>
                  <div className="font-mono text-[11px] text-[var(--text-muted)]">
                    Run {run.id} · {run.options.strategy} · Test {run.metric.toUpperCase()} {format(run.test[run.metric])}
                  </div>
                </div>
                <a
                  href={`${api}/experiments/${run.id}/export`}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download ZIP</span>
                </a>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function StudioAboutView() {
  return (
    <div className="space-y-6">
      <div className="surface-card rounded-2xl p-6">
        <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">About ModelMind Studio</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--text-secondary)]">
          ModelMind Studio is the execution environment for ModelMind AI, an autonomous machine learning optimization
          project built at the Department of Computer Science, University of Engineering and Technology, Lahore. It
          combines FastAPI, scikit-learn, and PostgreSQL Row-Level Security with an interactive client workspace.
        </p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 font-mono text-xs">
          {[
            ["Jahanzaib Gull", "2025(s)-CS-63"],
            ["Talal Ahmed", "2025(s)-CS-67"],
            ["Haleema Zubair", "2025(s)-CS-85"],
            ["Bashair Ghaffar", "2025(s)-CS-107"],
          ].map(([n, id]) => (
            <div key={id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-3">
              <div className="font-bold text-[var(--text-primary)]">{n}</div>
              <div className="text-cyan-400">{id}</div>
            </div>
          ))}
        </div>
        <div className="mt-4 text-xs text-[var(--text-muted)]">Supervisor: Ms. Nimra Akram</div>
      </div>
    </div>
  );
}

export function StudioDocsView() {
  return (
    <div className="surface-card space-y-5 rounded-2xl p-6">
      <div className="flex items-center gap-2">
        <BookOpen className="h-5 w-5 text-cyan-400" />
        <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">Studio Quick Reference</h2>
      </div>
      <div className="grid gap-4 md:grid-cols-2 text-xs leading-relaxed text-[var(--text-secondary)]">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4">
          <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">1. CSV Limits & Validation</h3>
          <p className="mt-1">
            Files must be UTF-8 CSV up to 25 MiB, max 50,000 rows, and max 200 columns. At least 40 unique labeled rows
            and 2 target values are required.
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4">
          <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">2. Utility Function</h3>
          <p className="mt-1">
            Models rank by <code className="text-cyan-300">U = (1 - w) * Perf - w * t / (1 + t)</code>. Increase{" "}
            <code className="text-cyan-300">cost_weight</code> to prioritize faster models.
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4">
          <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">3. Keyboard Shortcuts</h3>
          <p className="mt-1">
            Press <kbd className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5">Ctrl+K</kbd> for Command
            Palette, <kbd className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5">Ctrl+B</kbd> to
            toggle sidebar.
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4">
          <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">4. Standalone CLI Export</h3>
          <p className="mt-1">
            Unzip any downloaded bundle and run <code className="text-cyan-300">python predict.py input.csv</code> using
            pinned versions in <code className="text-cyan-300">requirements.txt</code>.
          </p>
        </div>
      </div>
    </div>
  );
}

export function StudioSettingsView({
  preferences,
  onUpdatePreferences,
}: {
  preferences: StudioPreferences;
  onUpdatePreferences: (next: StudioPreferences) => void;
}) {
  const [health, setHealth] = useState<"checking" | "ready" | "error">("checking");

  const runHealthCheck = async () => {
    setHealth("checking");
    try {
      const res = await checkHealth();
      setHealth(res.status === "ready" ? "ready" : "error");
    } catch {
      setHealth("error");
    }
  };

  useEffect(() => {
    void runHealthCheck();
  }, []);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="surface-card space-y-4 rounded-2xl p-6">
        <div className="flex items-center gap-2">
          <Settings className="h-5 w-5 text-cyan-400" />
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">Workspace Preferences</h2>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4">
          <div>
            <div className="text-xs font-semibold text-[var(--text-primary)]">Interface Theme</div>
            <div className="text-[11px] text-[var(--text-muted)]">Switch between dark-first obsidian and crisp light mode</div>
          </div>
          <ThemeToggle />
        </div>

        <label className="block space-y-1 text-xs">
          <span className="font-semibold text-[var(--text-secondary)]">Default Search Budget Preset</span>
          <select
            value={preferences.defaultBudget}
            onChange={(e) =>
              onUpdatePreferences({
                ...preferences,
                defaultBudget: e.target.value as StudioPreferences["defaultBudget"],
              })
            }
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
          >
            <option value="quick">Quick (5 trials / 20s)</option>
            <option value="balanced">Balanced (12 trials / 60s)</option>
            <option value="thorough">Thorough (30 trials / 180s)</option>
          </select>
        </label>

        <label className="block space-y-1 text-xs">
          <span className="font-semibold text-[var(--text-secondary)]">
            Default Training Cost Weight ({preferences.defaultCostWeight.toFixed(2)})
          </span>
          <input
            type="range"
            min={0}
            max={0.5}
            step={0.05}
            value={preferences.defaultCostWeight}
            onChange={(e) =>
              onUpdatePreferences({ ...preferences, defaultCostWeight: Number(e.target.value) })
            }
            className="w-full accent-cyan-400"
          />
        </label>
      </div>

      <div className="surface-card space-y-4 rounded-2xl p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Server className="h-5 w-5 text-indigo-400" />
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">Backend Connection</h2>
          </div>
          <button
            type="button"
            onClick={() => void runHealthCheck()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Check
          </button>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-4 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[var(--text-muted)]">API Endpoint</span>
            <code className="font-mono text-cyan-300">{api}</code>
          </div>
          <div className="mt-3 flex items-center justify-between">
            <span className="text-[var(--text-muted)]">PostgreSQL & FastAPI Status</span>
            <span
              className={`inline-flex items-center gap-1.5 font-mono font-bold ${
                health === "ready"
                  ? "text-emerald-400"
                  : health === "checking"
                    ? "text-amber-300"
                    : "text-rose-400"
              }`}
            >
              {health === "ready" && <CheckCircle2 className="h-3.5 w-3.5" />}
              {health === "checking" && <Activity className="h-3.5 w-3.5 animate-pulse" />}
              {health.toUpperCase()}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}


