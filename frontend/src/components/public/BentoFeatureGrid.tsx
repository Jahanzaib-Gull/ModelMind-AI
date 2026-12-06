"use client";

import { useState } from "react";
import { motion } from "motion/react";
import {
  Bar,
  BarChart,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  BrainCircuit,
  Cpu,
  DatabaseZap,
  FileCode2,
  Gauge,
  RotateCw,
  Sliders,
  Sparkles,
  Trophy,
} from "lucide-react";
import { SpotlightCard, usePrefersReducedMotion } from "../motion-primitives";

const COL_STATS = [
  { col: "age", dtype: "int64", missing: 0, range: "18–55", unique: 38 },
  { col: "income", dtype: "int64", missing: 0, range: "20k–120k", unique: 158 },
  { col: "region", dtype: "object", missing: 2, range: "urban / rural / sub", unique: 3 },
  { col: "approved", dtype: "target", missing: 0, range: "yes (80) / no (80)", unique: 2 },
];

const MISSING_BARS = [
  { col: "age", completeness: 100 },
  { col: "income", completeness: 100 },
  { col: "region", completeness: 98.7 },
  { col: "approved", completeness: 100 },
];

const OPT_CURVE = [
  { t: "T1", utility: 0.58 },
  { t: "T2", utility: 0.61 },
  { t: "T3", utility: 0.63 },
  { t: "T4", utility: 0.62 },
  { t: "T6", utility: 0.65 },
  { t: "T8", utility: 0.67 },
  { t: "T10", utility: 0.69 },
];

const FEATURE_IMP = [
  { feature: "income", importance: 0.412, detail: "Strongest split boundary across loan approval thresholds." },
  { feature: "age", importance: 0.289, detail: "Secondary non-linear interaction with income bracket." },
  { feature: "region_urban", importance: 0.084, detail: "Moderate regional prior captured via OneHotEncoder." },
];

const HP_TRIALS = [
  { step: "Trial 01 · Init", model: "RandomForest", n_estimators: 50, max_depth: 5, utility: 0.634 },
  { step: "Trial 04 · Expand", model: "RandomForest", n_estimators: 100, max_depth: 10, utility: 0.679 },
  { step: "Trial 07 · Refine", model: "RandomForest", n_estimators: 200, max_depth: 10, utility: 0.684 },
];

export function BentoFeatureGrid() {
  const reduced = usePrefersReducedMotion();
  const [selectedCol, setSelectedCol] = useState(0);
  const [agentStep, setAgentStep] = useState(0);
  const [curveKey, setCurveKey] = useState(0);
  const [bySpeed, setBySpeed] = useState(false);
  const [selectedFeature, setSelectedFeature] = useState(0);
  const [exportFormat, setExportFormat] = useState<"py" | "json" | "joblib">("py");
  const [costWeight, setCostWeight] = useState(0.15);
  const [hpIndex, setHpIndex] = useState(1);

  const comparisonRows = [
    { name: "RandomForest", score: 0.824, speed: 0.17 },
    { name: "GradientBoosting", score: 0.801, speed: 0.21 },
    { name: "DecisionTree", score: 0.746, speed: 0.04 },
  ].sort((a, b) => (bySpeed ? a.speed - b.speed : b.score - a.score));

  const perfShare = Math.round((1 - costWeight) * 100);
  const speedShare = Math.round(costWeight * 100);

  return (
    <section id="features-bento" className="relative border-b border-[var(--border-subtle)] py-20 lg:py-28">
      <div className="mx-auto max-w-[1340px] px-5 sm:px-8">
        <div className="mb-12 max-w-3xl space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 font-mono text-xs font-medium text-indigo-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Interactive Feature Matrix</span>
          </div>
          <h2 className="font-display text-3xl font-bold tracking-[-0.03em] text-[var(--text-primary)] sm:text-4xl lg:text-5xl">
            Every capability engineered as a live instrument.
          </h2>
          <p className="text-base text-[var(--text-secondary)]">
            Explore real-time interactive previews of how ModelMind profiles datasets, reasons over hyperparameters,
            enforces resource weights, and packages reproducible artifacts.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-6 lg:grid-cols-12">
          {/* 1. Dataset Analysis Card */}
          <SpotlightCard className="p-6 md:col-span-6 lg:col-span-7">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 font-mono text-xs font-semibold text-cyan-400">
                  <DatabaseZap className="h-4 w-4" />
                  <span>01 · DATASET ANALYSIS</span>
                </div>
                <h3 className="mt-1 font-display text-xl font-bold text-[var(--text-primary)]">
                  Automated Schema & Completeness Profiling
                </h3>
              </div>
              <span className="rounded-md bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] text-cyan-300">DEMO</span>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-[1.15fr_0.85fr]">
              <div className="space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  {COL_STATS.map((c, idx) => (
                    <button
                      key={c.col}
                      type="button"
                      onClick={() => setSelectedCol(idx)}
                      className={`rounded-lg border px-2.5 py-1 font-mono text-xs transition-colors ${
                        selectedCol === idx
                          ? "border-cyan-400 bg-cyan-500/15 text-cyan-300"
                          : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]"
                      }`}
                    >
                      {c.col}
                    </button>
                  ))}
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-3 font-mono text-xs">
                  <div className="flex justify-between text-[var(--text-secondary)]">
                    <span>dtype: {COL_STATS[selectedCol].dtype}</span>
                    <span>unique: {COL_STATS[selectedCol].unique}</span>
                  </div>
                  <div className="mt-1.5 text-[var(--text-muted)]">
                    Range: <strong className="text-[var(--text-primary)]">{COL_STATS[selectedCol].range}</strong> ·
                    Missing: {COL_STATS[selectedCol].missing}
                  </div>
                </div>
              </div>

              <div className="h-28 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 p-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={MISSING_BARS}>
                    <XAxis dataKey="col" tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                    <Bar dataKey="completeness" fill="#22d3ee" radius={[4, 4, 0, 0]} isAnimationActive={!reduced} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </SpotlightCard>

          {/* 2. Intelligent Agent Card */}
          <SpotlightCard className="p-6 md:col-span-6 lg:col-span-5">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2 font-mono text-xs font-semibold text-indigo-400">
                  <BrainCircuit className="h-4 w-4" />
                  <span>02 · INTELLIGENT AGENT</span>
                </div>
                <h3 className="mt-1 font-display text-xl font-bold text-[var(--text-primary)]">
                  Sensor-Reasoner-Actuator Loop
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAgentStep((s) => (s + 1) % 4)}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono text-[11px] text-indigo-300 hover:border-indigo-400/50"
              >
                Pulse Next →
              </button>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              {[
                ["Sensors", "Read schema & skewness"],
                ["Reasoning", "Select metric & priors"],
                ["Knowledge", "Match eligible families"],
                ["Actuators", "Fit & export pipelines"],
              ].map(([name, desc], idx) => (
                <div
                  key={name}
                  onClick={() => setAgentStep(idx)}
                  className={`cursor-pointer rounded-xl border p-3 transition-all ${
                    agentStep === idx
                      ? "border-indigo-400 bg-indigo-500/15 shadow-[0_0_24px_-6px_rgba(99,102,241,0.55)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-[var(--text-primary)]">{name}</span>
                    <span
                      className={`h-2 w-2 rounded-full ${
                        agentStep === idx ? "bg-cyan-400 animate-ping" : "bg-slate-600"
                      }`}
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--text-muted)]">{desc}</p>
                </div>
              ))}
            </div>
          </SpotlightCard>

          {/* 3. Model Optimization Card */}
          <SpotlightCard className="p-6 md:col-span-3 lg:col-span-5">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2 font-mono text-xs font-semibold text-emerald-400">
                  <Sparkles className="h-4 w-4" />
                  <span>03 · MODEL OPTIMIZATION</span>
                </div>
                <h3 className="mt-1 font-display text-xl font-bold text-[var(--text-primary)]">
                  Monotonic Utility Convergence
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCurveKey((k) => k + 1)}
                aria-label="Replay optimization curve"
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1.5 text-[var(--text-muted)] hover:text-emerald-400"
              >
                <RotateCw className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="mt-4 h-36 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-2">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart key={curveKey} data={OPT_CURVE} margin={{ top: 8, right: 12, left: -24, bottom: 0 }}>
                  <XAxis dataKey="t" tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0.5, 0.75]} tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{ background: "#0b1020", border: "1px solid rgba(148,163,184,0.2)", borderRadius: 8, fontSize: 11 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="utility"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: "#22d3ee" }}
                    isAnimationActive={!reduced}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </SpotlightCard>

          {/* 4. Model Comparison Card */}
          <SpotlightCard className="p-6 md:col-span-3 lg:col-span-7">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 font-mono text-xs font-semibold text-amber-400">
                  <Trophy className="h-4 w-4" />
                  <span>04 · MODEL COMPARISON</span>
                </div>
                <h3 className="mt-1 font-display text-xl font-bold text-[var(--text-primary)]">
                  Live Multi-Family Leaderboard
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setBySpeed((v) => !v)}
                className="rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-1 font-mono text-xs text-amber-300"
              >
                Sort: {bySpeed ? "Fit Latency" : "Validation F1"}
              </button>
            </div>

            <div className="mt-4 space-y-2">
              {comparisonRows.map((row, idx) => (
                <motion.div
                  layout
                  key={row.name}
                  transition={{ type: "spring", stiffness: 300, damping: 25 }}
                  className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 px-4 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-bold text-cyan-400">#{idx + 1}</span>
                    <span className="font-semibold text-[var(--text-primary)]">{row.name}</span>
                  </div>
                  <div className="flex items-center gap-4 font-mono">
                    <span className="text-emerald-400">F1 {row.score.toFixed(3)}</span>
                    <span className="text-[var(--text-muted)]">{row.speed.toFixed(2)}s</span>
                  </div>
                </motion.div>
              ))}
            </div>
          </SpotlightCard>

          {/* 5. Explainability Card */}
          <SpotlightCard className="p-6 md:col-span-3 lg:col-span-6">
            <div className="flex items-center gap-2 font-mono text-xs font-semibold text-violet-400">
              <Sparkles className="h-4 w-4" />
              <span>05 · EXPLAINABILITY</span>
            </div>
            <h3 className="mt-1 font-display text-xl font-bold text-[var(--text-primary)]">
              Permutation Feature Importance
            </h3>
            <div className="mt-4 space-y-2.5">
              {FEATURE_IMP.map((item, idx) => (
                <button
                  key={item.feature}
                  type="button"
                  onClick={() => setSelectedFeature(idx)}
                  className="w-full text-left"
                >
                  <div className="mb-1 flex justify-between font-mono text-xs">
                    <span className={selectedFeature === idx ? "text-cyan-300" : "text-[var(--text-secondary)]"}>
                      {item.feature}
                    </span>
                    <span className="text-[var(--text-muted)]">{item.importance.toFixed(3)}</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        selectedFeature === idx
                          ? "bg-gradient-to-r from-violet-500 to-cyan-400"
                          : "bg-indigo-500/60"
                      }`}
                      style={{ width: `${(item.importance / 0.45) * 100}%` }}
                    />
                  </div>
                </button>
              ))}
            </div>
            <p className="mt-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3 py-2 text-xs text-[var(--text-secondary)]">
              {FEATURE_IMP[selectedFeature].detail}
            </p>
          </SpotlightCard>

          {/* 6. Model Export Card */}
          <SpotlightCard className="p-6 md:col-span-3 lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 font-mono text-xs font-semibold text-sky-400">
                  <FileCode2 className="h-4 w-4" />
                  <span>06 · MODEL EXPORT</span>
                </div>
                <h3 className="mt-1 font-display text-xl font-bold text-[var(--text-primary)]">
                  Reproducible Portable Artifacts
                </h3>
              </div>
              <div className="flex gap-1">
                {(["py", "json", "joblib"] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setExportFormat(fmt)}
                    className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-semibold ${
                      exportFormat === fmt
                        ? "bg-sky-500/20 text-sky-300"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    .{fmt}
                  </button>
                ))}
              </div>
            </div>
            <pre className="mt-4 overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 p-3.5 font-mono text-[11px] leading-relaxed text-sky-200">
              {exportFormat === "py"
                ? `model = joblib.load("trained_model.joblib")\npreds = model.predict(features_df)\n# Outputs clean predictions.csv`
                : exportFormat === "json"
                  ? `{\n  "model": "RandomForestClassifier",\n  "utility": 0.6841,\n  "scikit_learn": "1.6.x"\n}`
                  : `trained_model.joblib (ColumnTransformer + Estimator)\n+ model_comparison.csv + experiment_report.pdf`}
            </pre>
          </SpotlightCard>

          {/* 7. Resource-Aware Optimization Card */}
          <SpotlightCard className="p-6 md:col-span-3 lg:col-span-5">
            <div className="flex items-center gap-2 font-mono text-xs font-semibold text-cyan-400">
              <Gauge className="h-4 w-4" />
              <span>07 · RESOURCE-AWARE</span>
            </div>
            <h3 className="mt-1 font-display text-xl font-bold text-[var(--text-primary)]">
              Time Budget & Cost Weighting
            </h3>
            <div className="mt-4 space-y-3">
              <label className="block text-xs text-[var(--text-secondary)]">
                <div className="mb-1.5 flex justify-between font-mono">
                  <span>Training Cost Weight (w)</span>
                  <span className="text-cyan-300">{costWeight.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.5}
                  step={0.05}
                  value={costWeight}
                  onChange={(e) => setCostWeight(Number(e.target.value))}
                  className="w-full accent-cyan-400"
                />
              </label>
              <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-2.5">
                  <div className="text-[10px] text-[var(--text-muted)]">Accuracy Weight</div>
                  <div className="text-base font-bold text-indigo-300">{perfShare}%</div>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-2.5">
                  <div className="text-[10px] text-[var(--text-muted)]">Speed Weight</div>
                  <div className="text-base font-bold text-cyan-300">{speedShare}%</div>
                </div>
              </div>
            </div>
          </SpotlightCard>

          {/* 8. Hyperparameter Optimization Card */}
          <SpotlightCard className="p-6 md:col-span-3 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 font-mono text-xs font-semibold text-indigo-400">
                  <Sliders className="h-4 w-4" />
                  <span>08 · HYPERPARAMETER OPTIMIZATION</span>
                </div>
                <h3 className="mt-1 font-display text-xl font-bold text-[var(--text-primary)]">
                  Distance-1 Local Search Trajectory
                </h3>
              </div>
              <div className="flex gap-1.5">
                {HP_TRIALS.map((item, idx) => (
                  <button
                    key={item.step}
                    type="button"
                    onClick={() => setHpIndex(idx)}
                    className={`rounded-lg px-2.5 py-1 font-mono text-[11px] ${
                      hpIndex === idx
                        ? "bg-indigo-600 text-white"
                        : "border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]"
                    }`}
                  >
                    T{idx === 0 ? "1" : idx === 1 ? "4" : "7"}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["Estimator", HP_TRIALS[hpIndex].model],
                ["n_estimators", String(HP_TRIALS[hpIndex].n_estimators)],
                ["max_depth", String(HP_TRIALS[hpIndex].max_depth)],
                ["Utility", HP_TRIALS[hpIndex].utility.toFixed(3)],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 p-3">
                  <div className="font-mono text-[10px] text-[var(--text-muted)]">{k}</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-cyan-300">{v}</div>
                </div>
              ))}
            </div>
          </SpotlightCard>
        </div>
      </div>
    </section>
  );
}
