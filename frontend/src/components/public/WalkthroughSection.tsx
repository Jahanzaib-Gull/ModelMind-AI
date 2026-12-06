"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { motion, AnimatePresence } from "motion/react";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Check,
  Code2,
  Copy,
  Cpu,
  Database,
  FileSpreadsheet,
  PackageCheck,
  SlidersHorizontal,
  Sparkles,
  Trophy,
} from "lucide-react";
import { usePrefersReducedMotion } from "../motion-primitives";

gsap.registerPlugin(ScrollTrigger);

const WALKTHROUGH_STAGES = [
  {
    step: 1,
    key: "upload",
    title: "Upload Dataset",
    subtitle: "CSV validation & schema ingestion",
    description:
      "Drag a labeled CSV into Studio. ModelMind parses up to 50,000 rows and 200 columns, checks delimiters, and stages an instant schema preview.",
    icon: FileSpreadsheet,
  },
  {
    step: 2,
    key: "analyze",
    title: "Analyze Data",
    subtitle: "Distributions, missingness & data quality",
    description:
      "Inspect duplicate rows, missing-value ratios, numeric ranges, and categorical cardinality before fitting a single estimator.",
    icon: Database,
  },
  {
    step: 3,
    key: "configure",
    title: "Configure the Agent",
    subtitle: "Auto task detection & metric recommendation",
    description:
      "Target profiling automatically separates classification from regression, detects class imbalance, picks Macro F1 or RMSE, and isolates 70/15/15 splits.",
    icon: SlidersHorizontal,
  },
  {
    step: 4,
    key: "optimize",
    title: "Train and Optimize",
    subtitle: "Heuristic trial search & parameter adaptation",
    description:
      "The agent probes diverse model families first, then explores distance-1 hyperparameter neighbors around top utility leaders inside your time budget.",
    icon: Cpu,
  },
  {
    step: 5,
    key: "compare",
    title: "Compare Results",
    subtitle: "Dynamic validation leaderboard & test scoring",
    description:
      "Every evaluated pipeline is ranked by validation utility, balancing predictive score against fit latency and verified on held-out test rows.",
    icon: Trophy,
  },
  {
    step: 6,
    key: "export",
    title: "Export and Predict",
    subtitle: "Reusable Python scripts, JSON & joblib bundle",
    description:
      "Download a portable ZIP containing the trained scikit-learn pipeline, feature importance, PDF report, and standalone prediction script.",
    icon: PackageCheck,
  },
];

const FEATURE_DIST = [
  { bucket: "18-24", count: 28 },
  { bucket: "25-32", count: 44 },
  { bucket: "33-40", count: 52 },
  { bucket: "41-55", count: 36 },
];

const LEADERBOARD_BY_TRIAL = [
  { model: "RandomForest", f1: 0.824, time: "0.17s", utility: 0.679, rank: 1 },
  { model: "GradientBoosting", f1: 0.801, time: "0.21s", utility: 0.655, rank: 2 },
  { model: "DecisionTree", f1: 0.746, time: "0.04s", utility: 0.628, rank: 3 },
  { model: "LogisticRegression", f1: 0.691, time: "0.03s", utility: 0.583, rank: 4 },
];

const PYTHON_EXPORT_SNIPPET = `import joblib, json, pandas as pd
from pathlib import Path
from app.services.datasets import features

profile = json.loads(Path("report.json").read_text())["profile"]
frame = features(pd.read_csv("new_rows.csv"), profile["numeric"], profile["categorical"])
model = joblib.load("trained_model.joblib")
pd.DataFrame({"prediction": model.predict(frame)}).to_csv("predictions.csv", index=False)`;

const JSON_EXPORT_SNIPPET = `{
  "target": "approved",
  "task": "classification",
  "model": "RandomForestClassifier",
  "metric": "f1",
  "parameters": { "n_estimators": 100, "max_depth": 10, "random_state": 42 },
  "options": { "strategy": "agent", "trials": 12, "cost_weight": 0.15 }
}`;

export function WalkthroughSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const triggerRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [exportTab, setExportTab] = useState<"python" | "json" | "bundle">("python");
  const [copied, setCopied] = useState(false);
  const [sortFast, setSortFast] = useState(false);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    if (reduced || !sectionRef.current) return;

    const ctx = gsap.context(() => {
      const mm = gsap.matchMedia();
      mm.add("(min-width: 1024px)", () => {
        triggerRefs.current.forEach((el, idx) => {
          if (!el) return;
          ScrollTrigger.create({
            trigger: el,
            start: "top center+=40",
            end: "bottom center+=40",
            onEnter: () => setActiveIdx(idx),
            onEnterBack: () => setActiveIdx(idx),
          });
        });
      });
    }, sectionRef);

    return () => ctx.revert();
  }, [reduced]);

  const activeStage = WALKTHROUGH_STAGES[activeIdx];
  const sortedBoard = [...LEADERBOARD_BY_TRIAL].sort((a, b) =>
    sortFast ? parseFloat(a.time) - parseFloat(b.time) : b.utility - a.utility
  );

  const handleCopy = (text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <section
      ref={sectionRef}
      id="product-walkthrough"
      className="relative border-b border-[var(--border-subtle)] py-20 lg:py-28"
    >
      <div className="mx-auto max-w-[1340px] px-5 sm:px-8">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 font-mono text-xs font-medium text-indigo-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Interactive Product Walkthrough</span>
            </div>
            <h2 className="font-display text-3xl font-bold tracking-[-0.03em] text-[var(--text-primary)] sm:text-4xl lg:text-5xl">
              Six deterministic stages from CSV to export.
            </h2>
          </div>

          {/* Clickable step pill bar for direct exploration without scrolling */}
          <div className="flex flex-wrap gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5">
            {WALKTHROUGH_STAGES.map((stage, idx) => (
              <button
                key={stage.key}
                type="button"
                onClick={() => setActiveIdx(idx)}
                className={`rounded-lg px-2.5 py-1.5 font-mono text-xs font-semibold transition-all ${
                  idx === activeIdx
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                }`}
              >
                0{stage.step} · {stage.title.split(" ")[0]}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-10 lg:grid-cols-[0.82fr_1.18fr] lg:items-start">
          {/* Left Scroll / Click Step List */}
          <div className="space-y-3.5">
            {WALKTHROUGH_STAGES.map((stage, idx) => {
              const Icon = stage.icon;
              const isActive = idx === activeIdx;
              return (
                <button
                  key={stage.key}
                  ref={(el) => {
                    triggerRefs.current[idx] = el;
                  }}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  className={`w-full rounded-2xl border p-5 text-left transition-all duration-300 ${
                    isActive
                      ? "border-cyan-400/50 bg-[var(--bg-elevated)] shadow-[0_14px_40px_-16px_rgba(34,211,238,0.25)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/65 opacity-75 hover:opacity-100"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
                          isActive
                            ? "border-cyan-400/50 bg-cyan-500/15 text-cyan-300"
                            : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                          Stage 0{stage.step}
                        </div>
                        <h3 className="font-display text-base font-bold text-[var(--text-primary)]">{stage.title}</h3>
                      </div>
                    </div>
                    <span className="font-mono text-[11px] text-indigo-300">{stage.subtitle}</span>
                  </div>
                  <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">{stage.description}</p>
                </button>
              );
            })}
          </div>

          {/* Right Sticky Interactive Workspace Frame */}
          <div className="lg:sticky lg:top-24">
            <div className="glass-panel overflow-hidden rounded-3xl">
              {/* Simulated Studio Chrome Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="flex gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-400/70" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400/70" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/70" />
                  </div>
                  <span className="font-mono text-xs text-[var(--text-secondary)]">
                    modelmind-studio / stage-0{activeStage.step}-{activeStage.key}
                  </span>
                </div>
                <span className="rounded-md bg-cyan-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-cyan-300">
                  SAMPLE RUN DEMO
                </span>
              </div>

              {/* Progress Rail */}
              <div className="h-1 w-full bg-[var(--bg-canvas)]">
                <motion.div
                  className="h-full bg-gradient-to-r from-indigo-500 via-violet-500 to-cyan-400"
                  animate={{ width: `${((activeIdx + 1) / WALKTHROUGH_STAGES.length) * 100}%` }}
                  transition={{ duration: 0.4 }}
                />
              </div>

              {/* Dynamic Stage Content */}
              <div className="min-h-[380px] p-6">
                <AnimatePresence mode="wait">
                  {activeIdx === 0 && (
                    <motion.div
                      key="stage-0"
                      initial={reduced ? false : { opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduced ? undefined : { opacity: 0, y: -12 }}
                      transition={{ duration: 0.25 }}
                      className="space-y-4"
                    >
                      <motion.div
                        initial={reduced ? false : { y: -16, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        transition={{ duration: 0.45, ease: "easeOut" }}
                        className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-cyan-400/45 bg-cyan-500/5 p-6 text-center"
                      >
                        <FileSpreadsheet className="h-10 w-10 text-cyan-400" />
                        <div className="mt-2 font-display text-base font-bold text-[var(--text-primary)]">
                          classification.csv ingested
                        </div>
                        <div className="font-mono text-xs text-[var(--text-muted)]">
                          3.3 KB · 160 rows · 4 columns · UTF-8 validated
                        </div>
                      </motion.div>

                      <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70">
                        <table className="w-full text-left font-mono text-xs">
                          <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                            <tr>
                              <th className="px-3 py-2">age</th>
                              <th className="px-3 py-2">income</th>
                              <th className="px-3 py-2">region</th>
                              <th className="px-3 py-2 text-cyan-400">approved (target)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--border-subtle)] text-[var(--text-secondary)]">
                            <tr><td className="px-3 py-1.5">18</td><td className="px-3 py-1.5">20000</td><td className="px-3 py-1.5">urban</td><td className="px-3 py-1.5">no</td></tr>
                            <tr><td className="px-3 py-1.5">34</td><td className="px-3 py-1.5">63408</td><td className="px-3 py-1.5">rural</td><td className="px-3 py-1.5 text-emerald-400">yes</td></tr>
                            <tr><td className="px-3 py-1.5">39</td><td className="px-3 py-1.5">76973</td><td className="px-3 py-1.5">urban</td><td className="px-3 py-1.5 text-emerald-400">yes</td></tr>
                          </tbody>
                        </table>
                      </div>
                    </motion.div>
                  )}

                  {activeIdx === 1 && (
                    <motion.div
                      key="stage-1"
                      initial={reduced ? false : { opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduced ? undefined : { opacity: 0, y: -12 }}
                      transition={{ duration: 0.25 }}
                      className="space-y-4"
                    >
                      <div className="grid grid-cols-3 gap-3">
                        {[
                          ["Total Rows", "160", "0 duplicates"],
                          ["Missing Cells", "0", "100% dense"],
                          ["Feature Types", "2 Num · 1 Cat", "Auto encoded"],
                        ].map(([lbl, val, sub]) => (
                          <div key={lbl} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3">
                            <div className="text-[11px] text-[var(--text-muted)]">{lbl}</div>
                            <div className="font-display text-lg font-bold text-[var(--text-primary)]">{val}</div>
                            <div className="font-mono text-[10px] text-emerald-400">{sub}</div>
                          </div>
                        ))}
                      </div>
                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4">
                        <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
                          <span>Feature Distribution · Age Buckets</span>
                          <span className="font-mono text-[10px] text-cyan-400">No outliers detected</span>
                        </div>
                        <div className="h-44 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={FEATURE_DIST}>
                              <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                              <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                              <Tooltip
                                contentStyle={{ background: "#0b1020", border: "1px solid rgba(148,163,184,0.2)", borderRadius: 8, fontSize: 11 }}
                              />
                              <Bar dataKey="count" fill="#22d3ee" radius={[6, 6, 0, 0]} isAnimationActive={!reduced} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {activeIdx === 2 && (
                    <motion.div
                      key="stage-2"
                      initial={reduced ? false : { opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduced ? undefined : { opacity: 0, y: -12 }}
                      transition={{ duration: 0.25 }}
                      className="space-y-4"
                    >
                      <div className="rounded-xl border border-indigo-400/35 bg-indigo-500/10 p-4">
                        <div className="font-mono text-xs font-semibold text-indigo-300">AGENT CONFIGURATION INFERRED</div>
                        <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
                          {[
                            ["Problem Type", "Classification"],
                            ["Target Metric", "Macro F1"],
                            ["Data Splits", "112 / 24 / 24"],
                            ["Cost Weight", "0.15"],
                          ].map(([k, v]) => (
                            <div key={k} className="rounded-lg bg-[var(--bg-canvas)]/70 p-2.5">
                              <div className="text-[10px] text-[var(--text-muted)]">{k}</div>
                              <div className="font-mono text-xs font-bold text-[var(--text-primary)]">{v}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="space-y-2">
                        <div className="text-xs font-semibold text-[var(--text-muted)]">Selected Candidate Families</div>
                        <div className="flex flex-wrap gap-2">
                          {[
                            "LogisticRegression",
                            "DecisionTreeClassifier",
                            "RandomForestClassifier",
                            "KNeighborsClassifier",
                            "GradientBoostingClassifier",
                            "SVC (RBF)",
                            "GaussianNB",
                          ].map((fam) => (
                            <span
                              key={fam}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/30 bg-[var(--bg-canvas)]/80 px-3 py-1.5 font-mono text-xs text-cyan-300"
                            >
                              <Check className="h-3 w-3 text-emerald-400" />
                              {fam}
                            </span>
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {activeIdx === 3 && (
                    <motion.div
                      key="stage-3"
                      initial={reduced ? false : { opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduced ? undefined : { opacity: 0, y: -12 }}
                      transition={{ duration: 0.25 }}
                      className="space-y-3"
                    >
                      {[
                        { trial: "Trial 01", model: "LogisticRegression", params: "C=1.0, max_iter=700", pct: 100, note: "Sample eligible family · U=0.583" },
                        { trial: "Trial 03", model: "RandomForest", params: "n_estimators=50, max_depth=5", pct: 100, note: "Sample eligible family · U=0.634" },
                        { trial: "Trial 08", model: "RandomForest", params: "n_estimators=100, max_depth=10", pct: 86, note: "Distance-1 neighbor climb · U=0.679" },
                      ].map((item) => (
                        <div key={item.trial} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-3.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono font-bold text-cyan-300">
                              {item.trial} · {item.model}
                            </span>
                            <span className="font-mono text-[11px] text-[var(--text-muted)]">{item.params}</span>
                          </div>
                          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                            <motion.div
                              initial={{ width: "15%" }}
                              animate={{ width: `${item.pct}%` }}
                              transition={{ duration: 0.9, ease: "easeOut" }}
                              className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400"
                            />
                          </div>
                          <div className="mt-1.5 text-[11px] text-[var(--text-secondary)]">{item.note}</div>
                        </div>
                      ))}
                    </motion.div>
                  )}

                  {activeIdx === 4 && (
                    <motion.div
                      key="stage-4"
                      initial={reduced ? false : { opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduced ? undefined : { opacity: 0, y: -12 }}
                      transition={{ duration: 0.25 }}
                      className="space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[var(--text-muted)]">
                          Click to simulate re-ranking criterion
                        </span>
                        <button
                          type="button"
                          onClick={() => setSortFast((s) => !s)}
                          className="rounded-lg border border-indigo-400/40 bg-indigo-500/15 px-3 py-1 font-mono text-xs text-indigo-300 hover:bg-indigo-500/25"
                        >
                          Order by: {sortFast ? "Fastest Fit" : "Highest Utility"}
                        </button>
                      </div>
                      <div className="space-y-2">
                        {sortedBoard.map((row, idx) => (
                          <motion.div
                            layout
                            key={row.model}
                            transition={{ type: "spring", stiffness: 320, damping: 28 }}
                            className={`flex items-center justify-between rounded-xl border px-4 py-3 ${
                              idx === 0
                                ? "border-emerald-400/50 bg-emerald-500/10"
                                : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70"
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <span className="font-mono text-xs font-bold text-cyan-400">#{idx + 1}</span>
                              <span className="text-sm font-semibold text-[var(--text-primary)]">{row.model}</span>
                            </div>
                            <div className="flex items-center gap-4 font-mono text-xs">
                              <span className="text-[var(--text-secondary)]">F1 {row.f1.toFixed(3)}</span>
                              <span className="text-[var(--text-muted)]">{row.time}</span>
                              <span className="rounded bg-indigo-500/20 px-2 py-0.5 text-indigo-300">
                                U {row.utility.toFixed(3)}
                              </span>
                            </div>
                          </motion.div>
                        ))}
                      </div>
                    </motion.div>
                  )}

                  {activeIdx === 5 && (
                    <motion.div
                      key="stage-5"
                      initial={reduced ? false : { opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduced ? undefined : { opacity: 0, y: -12 }}
                      transition={{ duration: 0.25 }}
                      className="space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex gap-1.5">
                          {(["python", "json", "bundle"] as const).map((tab) => (
                            <button
                              key={tab}
                              type="button"
                              onClick={() => setExportTab(tab)}
                              className={`rounded-lg px-3 py-1 font-mono text-xs font-semibold ${
                                exportTab === tab
                                  ? "bg-indigo-600 text-white"
                                  : "border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]"
                              }`}
                            >
                              {tab === "python" ? "predict.py" : tab === "json" ? "configuration.json" : "export.zip"}
                            </button>
                          ))}
                        </div>
                        {exportTab !== "bundle" && (
                          <button
                            type="button"
                            onClick={() =>
                              handleCopy(exportTab === "python" ? PYTHON_EXPORT_SNIPPET : JSON_EXPORT_SNIPPET)
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono text-xs text-[var(--text-secondary)]"
                          >
                            {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                            <span>{copied ? "Copied" : "Copy"}</span>
                          </button>
                        )}
                      </div>

                      {exportTab === "bundle" ? (
                        <div className="grid gap-2 sm:grid-cols-2">
                          {[
                            ["trained_model.joblib", "Serialized pipeline + ColumnTransformer"],
                            ["report.json", "Full metrics, splits & feature importance"],
                            ["agent_decisions.json", "Chronological trial selection reasons"],
                            ["experiment_report.pdf", "Formatted ReportLab summary document"],
                            ["predict.py / train_model.py", "Standalone CLI inference & refit scripts"],
                            ["requirements.txt", "Pinned scikit-learn & pandas versions"],
                          ].map(([file, desc]) => (
                            <div
                              key={file}
                              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-3"
                            >
                              <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-cyan-300">
                                <Code2 className="h-3.5 w-3.5" />
                                {file}
                              </div>
                              <div className="mt-1 text-[11px] text-[var(--text-muted)]">{desc}</div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <pre className="max-h-60 overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 font-mono text-xs leading-relaxed text-cyan-200">
                          {exportTab === "python" ? PYTHON_EXPORT_SNIPPET : JSON_EXPORT_SNIPPET}
                        </pre>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

