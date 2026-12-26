"use client";
import { experimentTitle, metricName, metricValue, modelName } from "../../lib/report-labels";

import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import {
  ArrowRight,
  CheckSquare,
  ChevronDown,
  Download,
  FileCode2,
  GitCompare,
  Info,
  Layers,
  Search,
  Sparkles,
  Square,
  Trophy,
} from "lucide-react";
import { api, format, type Report, type Trial } from "../../lib/api";

interface ResultsExplorerViewProps {
  report: Report;
  comparison?: Report[];
  onPredict: (reportId: string) => void;
  onSelectReport?: (report: Report) => void;
}

export function ResultsExplorerView({
  report,
  comparison = [],
  onPredict,
  onSelectReport,
}: ResultsExplorerViewProps) {
  const [tab, setTab] = useState<"leaderboard" | "compare" | "diagnostics" | "internals">("leaderboard");
  const [sortBy, setSortBy] = useState<"utility" | "seconds" | "trial">("utility");
  const [query, setQuery] = useState("");
  const [expandedTrial, setExpandedTrial] = useState<number | null>(report.trials[0]?.trial ?? null);
  const [featureLimit, setFeatureLimit] = useState(10);
  const [selectedTrials, setSelectedTrials] = useState<number[]>(() =>
    report.trials.slice(0, 3).map((t) => t.trial)
  );

  const best = report.trials[0];
  const isClassification = report.profile?.task === "classification";

  const ranked = useMemo(() => {
    return report.trials
      .filter((t) => t.model.toLowerCase().includes(query.toLowerCase()))
      .sort((a, b) => (sortBy === "utility" ? b.utility - a.utility : a[sortBy] - b[sortBy]));
  }, [report.trials, query, sortBy]);

  const topFamilies = useMemo(() => {
    const seen = new Set<string>();
    const list: Trial[] = [];
    for (const t of report.trials) {
      if (!seen.has(t.model)) {
        seen.add(t.model);
        list.push(t);
      }
      if (list.length >= 3) break;
    }
    return list;
  }, [report.trials]);

  const compareList = useMemo(() => {
    const map = new Map(report.trials.map((t) => [t.trial, t]));
    return selectedTrials.map((id) => map.get(id)).filter((t): t is Trial => Boolean(t));
  }, [report.trials, selectedTrials]);

  const toggleCompare = (trialNum: number) => {
    setSelectedTrials((prev) => {
      if (prev.includes(trialNum)) {
        return prev.length > 1 ? prev.filter((id) => id !== trialNum) : prev;
      }
      if (prev.length >= 3) return [...prev.slice(1), trialNum];
      return [...prev, trialNum];
    });
  };

  const featureData = useMemo(
    () =>
      (report.feature_importance ?? []).map(([name, val]) => ({
        name,
        importance: Number(Math.abs(val).toFixed(4)),
        raw: val,
      })),
    [report.feature_importance]
  );

  const scatterData = useMemo(
    () =>
      report.trials.map((t) => ({
        name: `${t.model} (#${t.trial})`,
        seconds: Number(t.seconds.toFixed(3)),
        utility: Number(t.utility.toFixed(4)),
        metric: Number(Number(t.validation?.[report.metric] ?? 0).toFixed(4)),
      })),
    [report.trials, report.metric]
  );

  const costWeight = report.options?.cost_weight ?? 0.15;
  const bestTimePenalty = costWeight * (best.seconds / (1 + best.seconds));
  const bestPerfTerm = best.utility + bestTimePenalty;

  const testNumericEntries = Object.entries(report.test ?? {}).filter(
    ([, val]) => typeof val === "number"
  );

  return (
    <div className="space-y-6">
      {/* Strategy Comparison Strip if Compare All 3 was run */}
      {comparison.length > 1 && (
        <div className="surface-card rounded-2xl p-5">
          <div className="mb-3 font-mono text-xs font-semibold uppercase text-cyan-400">
            Cross-Strategy Benchmark Active
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {comparison.map((run) => (
              <button
                key={run.id}
                type="button"
                onClick={() => onSelectReport?.(run)}
                className={`rounded-xl border p-3.5 text-left transition-all ${
                  run.id === report.id
                    ? "border-cyan-400 bg-cyan-500/10"
                    : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="flex items-center justify-between font-mono text-xs">
                  <span className="font-bold uppercase text-indigo-300">{run.options.strategy}</span>
                  <span className="text-[var(--text-muted)]">{run.elapsed.toFixed(2)}s</span>
                </div>
                <div className="mt-1 font-display text-sm font-bold text-[var(--text-primary)]">
                  {modelName(run.trials[0]?.model)}
                </div>
                <div className="mt-1 font-mono text-xs text-emerald-400">
                  Test {metricName(run.metric)}: {metricValue(run.metric, run.test[run.metric])} · U {format(run.trials[0]?.utility)}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Hero Recommendation Header */}
      <div className="surface-card rounded-2xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2.5 py-0.5 font-semibold text-emerald-300">
                <Trophy className="h-3.5 w-3.5" /> Recommended Model
              </span>
              <span className="text-[var(--text-muted)]">
                {report.profile?.task} · target &ldquo;{report.target}&rdquo; · {report.options?.strategy} search
              </span>
            </div>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[var(--text-primary)]">
              {experimentTitle(report)} results
            </h2>
            {report.dataset_name && <p className="mt-1 break-all text-xs text-[var(--text-muted)]">{report.dataset_name}</p>}
            <h3 className="mt-2 text-lg font-semibold" title={best.model}>{modelName(best.model)}</h3>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Trial {best.trial} ranked first across {report.trials.length} configurations. Its validation {metricName(report.metric)} was {metricValue(report.metric,best.validation[report.metric])}.
              With {Math.round(costWeight*100)}% weight on training time, its utility was {format(best.utility)}.
              After refitting on {report.splits[0]+report.splits[1]} rows, its {metricName(report.metric)} on {report.splits[2]} held-out rows was {metricValue(report.metric,report.test[report.metric])}.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <a
              href={`${api}/experiments/${report.id}/export`}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-indigo-500/20"
            >
              <Download className="h-4 w-4 text-cyan-400" />
              <span>Export ZIP Bundle</span>
            </a>
            <button
              type="button"
              onClick={() => onPredict(report.id)}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 px-4 py-2.5 text-xs font-semibold text-white shadow-md hover:brightness-110"
            >
              <span>Run Predictions</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-4">
            <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
              Held-out test {metricName(report.metric)}
            </div>
            <div className="mt-1 font-display text-2xl font-bold text-emerald-400">
              {format(report.test[report.metric]) || "—"}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-4">
            <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]" title="Combines validation performance and training time.">Selection score</div>
            <div className="mt-1 font-display text-2xl font-bold text-cyan-300">{format(best.utility)}</div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-4">
            <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Configurations Tried</div>
            <div className="mt-1 font-display text-2xl font-bold text-[var(--text-primary)]">
              {report.trials.length}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-4">
            <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Total Runtime & Memory</div>
            <div className="mt-1 font-display text-2xl font-bold text-[var(--text-primary)]">
              {report.elapsed.toFixed(2)}s
            </div>
            {report.sampled_rss_mib !== undefined && (
              <div className="font-mono text-[10px] text-[var(--text-muted)]">
                RSS {report.sampled_rss_mib.toFixed(1)} MiB · CPU {format(report.process_cpu_seconds)}s
              </div>
            )}
          </div>
        </div>

        {/* Top 3 Family Leaders */}
        <div className="mt-5 grid gap-3 md:grid-cols-3">
          {topFamilies.map((trial, idx) => (
            <div
              key={trial.trial}
              className={`rounded-xl border p-4 ${
                idx === 0
                  ? "border-emerald-400/40 bg-emerald-500/5"
                  : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60"
              }`}
            >
              <div className="flex items-center justify-between font-mono text-[10px]">
                <span className="font-bold uppercase text-cyan-400">Family Rank #{idx + 1}</span>
                <span className="text-[var(--text-muted)]">{trial.seconds.toFixed(3)}s</span>
              </div>
              <div className="mt-1 font-display text-base font-bold text-[var(--text-primary)]">{modelName(trial.model)}</div>
              <div className="mt-1 flex items-center justify-between font-mono text-xs">
                <span className="text-[var(--text-secondary)]">
                  Val {report.metric.toUpperCase()}: {format(trial.validation[report.metric])}
                </span>
                <span className="text-indigo-300">U {format(trial.utility)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
          {[
            { id: "leaderboard", label: "Leaderboard & Trade-offs", icon: Sparkles },
            { id: "compare", label: `Compare Selected (${compareList.length})`, icon: GitCompare },
            { id: "diagnostics", label: "Test Metrics & Matrix", icon: Layers },
            { id: "internals", label: "Feature Importance & Weights", icon: FileCode2 },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
                aria-pressed={tab === item.id}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all ${
                  tab === item.id
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content */}
      <AnimatePresence mode="wait">
        {tab === "leaderboard" && (
          <motion.div
            key="tab-leaderboard"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className="space-y-5"
          >
            <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
              {/* Utility vs Time Scatter Chart */}
              <div className="surface-card rounded-2xl p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                    Fit Latency vs Validation Utility
                  </h3>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">All {report.trials.length} trials</span>
                </div>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart margin={{ top: 10, right: 16, bottom: 10, left: -16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                      <XAxis
                        type="number"
                        dataKey="seconds"
                        name="Fit Time (s)"
                        tick={{ fontSize: 10, fill: "#94a3b8" }}
                      />
                      <YAxis
                        type="number"
                        dataKey="utility"
                        name="Utility"
                        tick={{ fontSize: 10, fill: "#94a3b8" }}
                      />
                      <ZAxis dataKey="name" name="Model" />
                      <Tooltip
                        cursor={{ strokeDasharray: "3 3" }}
                        contentStyle={{
                          background: "#0b1020",
                          border: "1px solid rgba(148,163,184,0.2)",
                          borderRadius: 8,
                          fontSize: 11,
                        }}
                      />
                      <Scatter data={scatterData} fill="#22d3ee" />
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Utility Breakdown Card */}
              <div className="surface-card rounded-2xl p-5">
                <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                  Utility Score Breakdown (Winner)
                </h3>
                <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)]">
                  U = (1 - w)·Perf - w·t/(1 + t) · w = {costWeight.toFixed(2)}
                </p>
                <div className="mt-4 space-y-3 text-xs">
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-3">
                    <div className="flex justify-between font-mono">
                      <span className="text-[var(--text-secondary)]">Performance Term (weight {format(1 - costWeight)})</span>
                      <span className="font-bold text-emerald-400">+{bestPerfTerm.toFixed(4)}</span>
                    </div>
                  </div>
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-3">
                    <div className="flex justify-between font-mono">
                      <span className="text-[var(--text-secondary)]">Time Penalty (weight {format(costWeight)})</span>
                      <span className="font-bold text-amber-400">-{bestTimePenalty.toFixed(4)}</span>
                    </div>
                  </div>
                  <div className="rounded-xl border border-cyan-400/35 bg-cyan-500/10 p-3">
                    <div className="flex justify-between font-mono">
                      <span className="font-semibold text-cyan-200">Net Validation Utility</span>
                      <span className="font-bold text-cyan-300">{best.utility.toFixed(4)}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive Ranked Leaderboard */}
            <div className="surface-card rounded-2xl p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
                    Validation Rankings & Trial Configurations
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    Check up to 3 trials to compare side by side, or expand any row to inspect hyperparameters.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                    <input
                      type="search"
                      aria-label="Filter models"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Filter models..."
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-1.5 pr-3 pl-8 text-xs"
                    />
                  </div>
                  <select
                    aria-label="Sort trials"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
                  >
                    <option value="utility">Highest Utility</option>
                    <option value="seconds">Fastest Fit</option>
                    <option value="trial">Trial Order</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                {ranked.length === 0 && (
                  <div role="status" className="rounded-xl border border-dashed border-[var(--border-subtle)] p-8 text-center text-xs text-[var(--text-muted)]">
                    No trials match "{query}".
                  </div>
                )}
                {ranked.map((trial, idx) => {
                  const isExpanded = expandedTrial === trial.trial;
                  const isChecked = selectedTrials.includes(trial.trial);
                  return (
                    <motion.div
                      layout
                      key={trial.trial}
                      className={`rounded-xl border transition-colors ${
                        idx === 0 && sortBy === "utility"
                          ? "border-emerald-400/45 bg-emerald-500/5"
                          : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]/65"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => toggleCompare(trial.trial)}
                            aria-label={`Select trial ${trial.trial} for comparison`}
                            className="text-cyan-400 hover:text-cyan-300"
                          >
                            {isChecked ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4 text-[var(--text-muted)]" />}
                          </button>
                          <span className="font-mono text-[11px] text-[var(--text-muted)]">T{trial.trial}</span>
                          <button
                            type="button"
                            onClick={() => setExpandedTrial(isExpanded ? null : trial.trial)}
                            className="flex items-center gap-1.5 font-display text-sm font-bold text-[var(--text-primary)] hover:text-cyan-400"
                          >
                            <span title={trial.model}>{modelName(trial.model)}</span>
                            <ChevronDown
                              className={`h-3.5 w-3.5 transition-transform ${isExpanded ? "rotate-180" : ""}`}
                            />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-4 font-mono">
                          <span className="text-[var(--text-secondary)]">
                            {report.metric.toUpperCase()}: {format(trial.validation[report.metric])}
                          </span>
                          <span className="text-[var(--text-muted)]">{trial.seconds.toFixed(3)}s</span>
                          <span className="rounded bg-indigo-500/20 px-2 py-0.5 font-bold text-indigo-300">
                            U {format(trial.utility)}
                          </span>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 px-4 py-3 text-xs">
                          <div className="mb-2 text-[var(--text-secondary)]">
                            <strong className="font-mono text-[11px] text-cyan-400">Agent Decision: </strong>
                            {trial.reason}
                          </div>
                          <pre className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono text-[11px] text-cyan-200">
                            {JSON.stringify(trial.parameters, null, 2)}
                          </pre>
                        </div>
                      )}
                    </motion.div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}

        {tab === "compare" && (
          <motion.div
            key="tab-compare"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className="surface-card rounded-2xl p-6"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  Side-by-Side Model Configuration Comparison
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Comparing {compareList.length} selected trial(s) from experiment {report.id.slice(0, 8)}. Select or
                  deselect trials in the Leaderboard tab.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-xs">
                <thead className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                  <tr>
                    <th className="py-2.5 pr-4">Attribute</th>
                    {compareList.map((t) => (
                      <th key={t.trial} className="py-2.5 pr-4 text-cyan-300">
                        T{t.trial} · {t.model}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  <tr>
                    <td className="py-2.5 pr-4 text-[var(--text-muted)]">Validation Utility</td>
                    {compareList.map((t) => (
                      <td key={t.trial} className="py-2.5 pr-4 font-bold text-emerald-400">
                        {format(t.utility)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-[var(--text-muted)]">Val {report.metric.toUpperCase()}</td>
                    {compareList.map((t) => (
                      <td key={t.trial} className="py-2.5 pr-4">
                        {format(t.validation[report.metric])}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-[var(--text-muted)]">Fit Time</td>
                    {compareList.map((t) => (
                      <td key={t.trial} className="py-2.5 pr-4">
                        {t.seconds.toFixed(4)} s
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-[var(--text-muted)]">Class Weight</td>
                    {compareList.map((t) => (
                      <td key={t.trial} className="py-2.5 pr-4">
                        {String(t.parameters?.class_weight ?? (report.profile?.imbalanced ? "default (imbalanced data)" : "uniform / N/A"))}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-[var(--text-muted)]">Preprocessing</td>
                    {compareList.map((t) => (
                      <td key={t.trial} className="py-2.5 pr-4 text-[11px] text-[var(--text-secondary)]">
                        Median+Scaler ({report.profile?.numeric?.length ?? 0} num) · OneHot ({report.profile?.categorical?.length ?? 0} cat)
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 align-top text-[var(--text-muted)]">Hyperparameters</td>
                    {compareList.map((t) => (
                      <td key={t.trial} className="py-2.5 pr-4">
                        <pre className="rounded-lg bg-[var(--bg-canvas)] p-2 text-[10px] text-cyan-200">
                          {JSON.stringify(t.parameters, null, 2)}
                        </pre>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-[var(--text-muted)]">Learned Params & Artifacts</td>
                    {compareList.map((t) => (
                      <td key={t.trial} className="py-2.5 pr-4 text-[11px] text-[var(--text-secondary)]">
                        {t.trial === best.trial
                          ? `${Object.keys(report.learned_parameters ?? {}).length ? "coef_/intercept_ saved" : "Tree/kernel state"} · Exportable .joblib`
                          : "Evaluated during search (winner refitted for export)"}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </motion.div>
        )}

        {tab === "diagnostics" && (
          <motion.div
            key="tab-diagnostics"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className="grid gap-5 lg:grid-cols-2"
          >
            <div className="surface-card rounded-2xl p-6">
              <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">Held-Out Test Metrics</h3>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Measured on the reserved {report.splits[2]} test rows after refitting on train+validation.
              </p>
              <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {testNumericEntries.map(([key, val]) => (
                  <div key={key} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-3">
                    <dt className="font-mono text-[10px] uppercase text-[var(--text-muted)]">{key}</dt>
                    <dd className="mt-1 font-mono text-lg font-bold text-cyan-300">{format(val)}</dd>
                  </div>
                ))}
              </dl>

              <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 p-3.5 text-xs text-[var(--text-secondary)]">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
                <span>
                  {isClassification
                    ? `ROC AUC (${format(report.test.roc_auc)}) is recorded as a scalar score. Raw threshold FPR/TPR curve coordinates are not stored by the current backend schema.`
                    : `R² (${format(report.test.r2)}) and error scores (RMSE ${format(report.test.rmse)}, MAE ${format(report.test.mae)}) come directly from held-out evaluation. Use Predictions to inspect row-level outputs.`}
                </span>
              </div>
            </div>

            {Array.isArray(report.test.matrix) ? (
              <div className="surface-card rounded-2xl p-6">
                <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">Confusion Matrix</h3>
                <p className="mt-1 text-xs text-[var(--text-muted)]">Actual class (rows) vs Predicted class (columns)</p>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full border-collapse font-mono text-xs">
                    <thead>
                      <tr>
                        <th className="p-2 text-left text-[var(--text-muted)]">Actual \ Pred</th>
                        {(report.test.labels as string[]).map((label) => (
                          <th key={label} className="p-2 text-center text-cyan-300">
                            {label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(report.test.matrix as number[][]).map((row, i) => (
                        <tr key={i}>
                          <th className="p-2 text-left text-indigo-300">{(report.test.labels as string[])[i]}</th>
                          {row.map((cell, j) => (
                            <td
                              key={j}
                              className={`border border-[var(--border-subtle)] p-3 text-center text-sm font-bold ${
                                i === j
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : cell > 0
                                    ? "bg-rose-500/15 text-rose-300"
                                    : "bg-[var(--bg-canvas)]/60 text-[var(--text-muted)]"
                              }`}
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="surface-card rounded-2xl p-6">
                <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  Trial Validation {report.metric.toUpperCase()} Progression
                </h3>
                <div className="mt-4 h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={[...report.trials]
                        .sort((a, b) => a.trial - b.trial)
                        .map((t) => ({
                          trial: `T${t.trial}`,
                          score: Number(Number(t.validation[report.metric] ?? 0).toFixed(4)),
                        }))}
                    >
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
                      <Bar dataKey="score" fill="#6366f1" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </motion.div>
        )}

        {tab === "internals" && (
          <motion.div
            key="tab-internals"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className="grid gap-5 lg:grid-cols-2"
          >
            <div className="surface-card rounded-2xl p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  Permutation Feature Importance
                </h3>
                <select
                  aria-label="Number of features to display"
                  value={featureLimit}
                  onChange={(event) => setFeatureLimit(Number(event.target.value))}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-xs"
                >
                  <option value={5}>Top 5</option>
                  <option value={10}>Top 10</option>
                  <option value={20}>Top 20</option>
                  <option value={50}>Top 50</option>
                </select>
              </div>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Mean validation score drop when each feature column is randomly shuffled.
              </p>
              <div className="mt-4 h-64 w-full">
                {featureData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={featureData.slice(0, featureLimit)} layout="vertical" margin={{ left: 20, right: 20 }}>
                      <XAxis type="number" tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={90}
                        tick={{ fontSize: 11, fill: "#cbd5e1" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          background: "#0b1020",
                          border: "1px solid rgba(148,163,184,0.2)",
                          borderRadius: 8,
                          fontSize: 11,
                        }}
                      />
                      <Bar dataKey="importance" fill="#22d3ee" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="text-xs text-[var(--text-muted)]">No feature importance recorded.</p>
                )}
              </div>
            </div>

            <div className="surface-card space-y-4 rounded-2xl p-6">
              <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
                Defaults vs Selected Settings & Learned Parameters
              </h3>
              <div>
                <div className="mb-1.5 font-mono text-[11px] text-cyan-400">Defaults vs Selected</div>
                <pre className="max-h-48 overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono text-[11px] text-[var(--text-secondary)]">
                  {JSON.stringify({ defaults: report.defaults, selected: best.parameters }, null, 2)}
                </pre>
              </div>
              {Object.keys(report.learned_parameters ?? {}).length > 0 && (
                <div>
                  <div className="mb-1.5 font-mono text-[11px] text-emerald-400">Learned Coefficients & Intercept</div>
                  <pre className="max-h-48 overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono text-[11px] text-emerald-200">
                    {JSON.stringify(report.learned_parameters, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

