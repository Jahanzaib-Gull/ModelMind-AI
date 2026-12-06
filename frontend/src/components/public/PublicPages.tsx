"use client";

import Link from "next/link";
import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ArrowRight,
  BookOpen,
  BrainCircuit,
  Check,
  ChevronDown,
  Copy,
  Cpu,
  Database,
  FileCode2,
  GitBranch,
  GraduationCap,
  Layers,
  Search,
  Server,
  ShieldCheck,
  Sparkles,
  Terminal,
  Users,
} from "lucide-react";
import { AnimatedDivider, SpotlightCard } from "../motion-primitives";
import { HeroSection } from "./HeroSection";
import { HeroBreaker } from "./HeroBreaker";
import { ProblemSection } from "./ProblemSection";
import { SolutionSection } from "./SolutionSection";
import { WalkthroughSection } from "./WalkthroughSection";
import { BentoFeatureGrid } from "./BentoFeatureGrid";
import { AgentArchitectureSection } from "./AgentArchitectureSection";
import { PlaygroundSection } from "./PlaygroundSection";

export function HomePageView() {
  return (
    <>
      <HeroSection />
      <HeroBreaker />
      <AnimatedDivider />
      <ProblemSection />
      <SolutionSection />
      <WalkthroughSection />
      <BentoFeatureGrid />
      <AgentArchitectureSection />
      <PlaygroundSection />

      {/* Closing CTA */}
      <section className="relative overflow-hidden py-24">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 h-80 w-[640px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-500/15 blur-[130px]"
        />
        <div className="relative z-10 mx-auto max-w-4xl px-5 text-center sm:px-8">
          <div className="glass-panel rounded-3xl p-8 sm:p-12">
            <span className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 font-mono text-xs text-cyan-300">
              <Sparkles className="h-3.5 w-3.5" />
              Ready for Real Experiments
            </span>
            <h2 className="mt-4 font-display text-3xl font-bold tracking-[-0.03em] text-[var(--text-primary)] sm:text-5xl">
              Your data. Autonomous intelligence.
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-base text-[var(--text-secondary)]">
              Enter ModelMind Studio to upload your own labeled CSV, compare heuristic agent search against grid and
              random baselines, and export reusable scikit-learn pipelines.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <Link
                href="/studio/login"
                className="inline-flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 px-6 py-3.5 text-sm font-semibold text-white shadow-[0_12px_32px_-8px_rgba(99,102,241,0.65)] transition-all hover:brightness-110"
              >
                <span>Launch ModelMind Studio</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/docs"
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3.5 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              >
                <BookOpen className="h-4 w-4 text-cyan-400" />
                <span>Read Documentation</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

export function FeaturesPageView() {
  const [selectedFamilyTask, setSelectedFamilyTask] = useState<"classification" | "regression">("classification");

  const families =
    selectedFamilyTask === "classification"
      ? [
          { name: "LogisticRegression", configs: "C ∈ {1, 0.1, 10}, class_weight ∈ {None, balanced}", note: "Regularized linear baseline" },
          { name: "DecisionTreeClassifier", configs: "max_depth ∈ {5, 10, None}, min_samples_leaf ∈ {1, 3}", note: "Interpretable non-linear splits" },
          { name: "RandomForestClassifier", configs: "n_estimators ∈ {50, 100, 200}, max_depth ∈ {5, 10, 20}", note: "Bagged variance-reducing ensemble" },
          { name: "KNeighborsClassifier", configs: "n_neighbors ∈ {5, 9, 15}, weights ∈ {uniform, distance}", note: "Distance-weighted local classification" },
          { name: "GradientBoostingClassifier", configs: "n_estimators ∈ {50, 100}, max_depth ∈ {2, 3}", note: "Sequential residual boosting" },
          { name: "SVC / GaussianNB", configs: "SVC(C ∈ {0.1, 1, 10}, ≤3500 rows), GNB var_smoothing", note: "Margin & probabilistic classifiers" },
        ]
      : [
          { name: "LinearRegression", configs: "Closed-form OLS baseline", note: "Fast linear projection" },
          { name: "DecisionTreeRegressor", configs: "max_depth ∈ {5, 10, None}, min_samples_leaf ∈ {1, 3}", note: "Piecewise non-linear partitions" },
          { name: "RandomForestRegressor", configs: "n_estimators ∈ {50, 100, 200}, max_depth ∈ {5, 10, 20}", note: "Robust tabular ensemble" },
          { name: "KNeighborsRegressor", configs: "n_neighbors ∈ {5, 9, 15}, weights ∈ {uniform, distance}", note: "Local continuous smoothing" },
          { name: "GradientBoostingRegressor", configs: "n_estimators ∈ {50, 100}, max_depth ∈ {2, 3}", note: "High-accuracy boosted trees" },
          { name: "SVR / PolynomialRegression", configs: "SVR(C ∈ {0.1, 1, 10}), PolynomialFeatures(d=2, 3)", note: "Kernel & polynomial basis expansion" },
        ];

  return (
    <div className="pt-28 pb-20">
      <section className="mx-auto max-w-[1340px] px-5 pb-12 sm:px-8">
        <div className="max-w-3xl space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full border border-indigo-400/30 bg-indigo-500/10 px-3 py-1 font-mono text-xs text-indigo-300">
            <Layers className="h-3.5 w-3.5" />
            Platform Capabilities
          </span>
          <h1 className="font-display text-4xl font-bold tracking-[-0.04em] sm:text-6xl">
            Engineered for disciplined tabular ML.
          </h1>
          <p className="text-base text-[var(--text-secondary)] sm:text-lg">
            From zero-leakage preprocessing inside scikit-learn ColumnTransformers to budget-bounded heuristic search
            and portable ZIP exports.
          </p>
        </div>
      </section>

      <BentoFeatureGrid />

      <section className="mx-auto max-w-[1340px] px-5 py-16 sm:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-bold tracking-tight">Supported Estimator Catalog</h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Actual scikit-learn estimator families and hyperparameter spaces evaluated by the backend search engine.
            </p>
          </div>
          <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
            {(["classification", "regression"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setSelectedFamilyTask(t)}
                className={`rounded-lg px-4 py-1.5 text-xs font-semibold capitalize ${
                  selectedFamilyTask === t ? "bg-indigo-600 text-white" : "text-[var(--text-muted)]"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {families.map((fam) => (
            <SpotlightCard key={fam.name} className="p-5">
              <div className="font-display text-lg font-bold text-[var(--text-primary)]">{fam.name}</div>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">{fam.note}</p>
              <div className="mt-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-2.5 font-mono text-[11px] text-cyan-300">
                {fam.configs}
              </div>
            </SpotlightCard>
          ))}
        </div>

        <div className="mt-12 flex justify-center">
          <Link
            href="/studio/login?next=/studio/upload"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 px-6 py-3.5 text-sm font-semibold text-white"
          >
            <span>Test With Your Dataset in Studio</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}

export function HowItWorksPageView() {
  return (
    <div className="pt-28 pb-16">
      <section className="mx-auto max-w-[1340px] px-5 pb-12 sm:px-8">
        <div className="max-w-3xl space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1 font-mono text-xs text-cyan-300">
            <BrainCircuit className="h-3.5 w-3.5" />
            Execution Architecture
          </span>
          <h1 className="font-display text-4xl font-bold tracking-[-0.04em] sm:text-6xl">
            How ModelMind turns raw CSVs into verified models.
          </h1>
          <p className="text-base text-[var(--text-secondary)] sm:text-lg">
            Every experiment runs a deterministic split pipeline (70% train, 15% validation, 15% held-out test),
            prevents preprocessing leakage, and optimizes validation utility under explicit compute budgets.
          </p>
        </div>

        {/* 70 / 15 / 15 Split Guarantee Strip */}
        <div className="glass-panel mt-10 rounded-2xl p-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
            <span className="font-mono uppercase tracking-wider text-cyan-300">Zero-Leakage Evaluation Splits</span>
            <span className="font-mono text-[var(--text-muted)]">Stratified for classification · Seed 42</span>
          </div>
          <div className="flex h-10 w-full overflow-hidden rounded-xl border border-[var(--border-subtle)] font-mono text-xs font-bold">
            <div className="flex w-[70%] items-center justify-center bg-indigo-600/80 text-white">70% Train Fit</div>
            <div className="flex w-[15%] items-center justify-center bg-cyan-500/75 text-slate-950">15% Val</div>
            <div className="flex w-[15%] items-center justify-center bg-emerald-500/75 text-slate-950">15% Test</div>
          </div>
          <p className="mt-3 text-xs text-[var(--text-muted)]">
            Search strategies only observe the 15% validation split when computing utility. The winning configuration is
            then refitted on train+validation before scoring once on the isolated 15% test split.
          </p>
        </div>
      </section>

      <WalkthroughSection />
      <AgentArchitectureSection />
      <PlaygroundSection />
    </div>
  );
}

export function AboutPageView() {
  const team = [
    { name: "Jahanzaib Gull", id: "2025(s)-CS-63", role: "System Architecture & Agent Core" },
    { name: "Talal Ahmed", id: "2025(s)-CS-67", role: "ML Pipeline & Backend Engineering" },
    { name: "Haleema Zubair", id: "2025(s)-CS-85", role: "Dataset Profiling & Evaluation Metrics" },
    { name: "Bashair Ghaffar", id: "2025(s)-CS-107", role: "Reporting, Exports & Interface QA" },
  ];

  const stack = [
    { layer: "Frontend Interface", tech: "Next.js 15, React 19, TypeScript, Tailwind CSS v4", icon: Layers },
    { layer: "Interactive Motion & 3D", tech: "GSAP ScrollTrigger, Motion, Three.js / R3F, React Flow, Recharts", icon: Sparkles },
    { layer: "Autonomous Backend API", tech: "FastAPI, Uvicorn, Pydantic v2, Joblib, ReportLab PDF", icon: Server },
    { layer: "ML & Storage Layer", tech: "scikit-learn, pandas, numpy, PostgreSQL with Row-Level Security", icon: Database },
  ];

  return (
    <div className="pt-28 pb-20">
      <div className="mx-auto max-w-[1340px] space-y-16 px-5 sm:px-8">
        <section className="max-w-3xl space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full border border-indigo-400/30 bg-indigo-500/10 px-3 py-1 font-mono text-xs text-indigo-300">
            <GraduationCap className="h-3.5 w-3.5" />
            UET Lahore · Department of Computer Science
          </span>
          <h1 className="font-display text-4xl font-bold tracking-[-0.04em] sm:text-6xl">
            Making autonomous tabular ML transparent and reproducible.
          </h1>
          <p className="text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
            ModelMind AI was created to bridge the gap between opaque AutoML black boxes and tedious manual
            experimentation—giving students, researchers, and developers full visibility into every heuristic choice,
            utility trade-off, and exported artifact.
          </p>
        </section>

        {/* System Architecture Overview */}
        <section className="glass-panel rounded-3xl p-6 sm:p-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-mono text-xs uppercase tracking-wider text-cyan-400">End-to-End Architecture</span>
              <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                Three-Tier Workspace & Inference Stack
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 font-mono text-xs text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              PostgreSQL RLS Workspace Isolation
            </span>
          </div>

          <div className="grid gap-4 md:grid-cols-4">
            {stack.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.layer}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-5"
                >
                  <div className="flex items-center justify-between">
                    <Icon className="h-5 w-5 text-cyan-400" />
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">TIER 0{idx + 1}</span>
                  </div>
                  <h3 className="mt-4 font-display text-base font-bold text-[var(--text-primary)]">{item.layer}</h3>
                  <p className="mt-2 font-mono text-xs leading-relaxed text-[var(--text-secondary)]">{item.tech}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Objectives */}
        <section className="grid gap-5 md:grid-cols-3">
          {[
            [
              "Resource-Bounded Search",
              "Enforce strict trial caps, wall-clock seconds limits, early stopping patience, and time-cost utility weighting.",
            ],
            [
              "Leakage-Free Pipelines",
              "Encapsulate median/constant imputation, StandardScaler, and OneHotEncoder inside every fitted scikit-learn Pipeline.",
            ],
            [
              "Complete Portability",
              "Export serialized .joblib pipelines alongside pinned requirements.txt, PDF reports, agent decision logs, and Python CLI scripts.",
            ],
          ].map(([title, copy]) => (
            <SpotlightCard key={title} className="p-6">
              <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">{copy}</p>
            </SpotlightCard>
          ))}
        </section>

        {/* Project Team */}
        <section className="glass-panel rounded-3xl p-6 sm:p-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 font-mono text-xs text-indigo-300">
                <Users className="h-3.5 w-3.5" /> Project Team
              </span>
              <h2 className="mt-1 font-display text-2xl font-bold">Research & Engineering Contributors</h2>
            </div>
            <div className="rounded-xl border border-cyan-400/30 bg-cyan-500/10 px-4 py-2 text-xs">
              <span className="text-[var(--text-muted)]">Supervised by </span>
              <strong className="font-semibold text-cyan-300">Ms. Nimra Akram</strong>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {team.map((member) => (
              <div
                key={member.id}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-4"
              >
                <div className="font-display text-base font-bold text-[var(--text-primary)]">{member.name}</div>
                <div className="mt-0.5 font-mono text-xs text-cyan-400">{member.id}</div>
                <p className="mt-2 text-xs text-[var(--text-muted)]">{member.role}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

const DOC_TOPICS = [
  {
    id: "getting-started",
    category: "Workflow",
    title: "Getting started",
    body: "Open ModelMind Studio, upload a labeled CSV or load a sample dataset (classification.csv / regression.csv), inspect column statistics, select your target column, and configure your search budget.",
  },
  {
    id: "dataset-requirements",
    category: "Data",
    title: "Dataset requirements",
    body: "Provide a valid UTF-8 CSV with header column names, up to 50,000 rows and 200 columns (25 MiB max). At least 40 unique labeled rows and 2 target values are required for training.",
  },
  {
    id: "utility-formula",
    category: "Agent",
    title: "Validation utility & cost weight",
    body: "Every candidate trial is ranked by validation utility: U = (1 - w) · Performance - w · t / (1 + t), where w is cost_weight (0..1) and t is fit duration in seconds. Regression errors are normalized as 1 / (1 + error / scale).",
  },
  {
    id: "search-strategies",
    category: "Agent",
    title: "Search strategies (Agent vs Grid vs Random)",
    body: "The ModelMind agent samples each eligible model family once, then expands distance-1 hyperparameter neighbors around top-performing families. Grid and Random evaluate candidates in deterministic or shuffled order for benchmarking.",
  },
  {
    id: "exports-cli",
    category: "Exports",
    title: "Exporting & running standalone predictions",
    body: "Downloading an experiment ZIP gives you trained_model.joblib, report.json, model_comparison.csv, configuration.json, agent_decisions.json, experiment_report.pdf, and standalone predict.py / train_model.py scripts.",
  },
  {
    id: "api-reference",
    category: "API",
    title: "Backend REST endpoints",
    body: "POST /api/datasets/inspect, POST /api/datasets/recommend, POST /api/experiments, GET /api/experiments, GET /api/experiments/{id}, POST /api/experiments/{id}/predict, and GET /api/experiments/{id}/export.",
  },
];

export function DocsPageView() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [copied, setCopied] = useState(false);

  const categories = ["All", "Workflow", "Data", "Agent", "Exports", "API"];
  const filtered = DOC_TOPICS.filter(
    (t) =>
      (category === "All" || t.category === category) &&
      (t.title + " " + t.body).toLowerCase().includes(query.trim().toLowerCase())
  );

  const cliCode = `# Run exported pipeline locally on new CSV rows\npip install -r requirements.txt\npython predict.py new_features.csv\n# Refit winning configuration on updated labeled data\npython train_model.py updated_dataset.csv`;

  const copyCli = () => {
    navigator.clipboard?.writeText(cliCode).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="pt-28 pb-20">
      <div className="mx-auto max-w-[1340px] px-5 sm:px-8">
        <div className="mb-10 max-w-3xl space-y-3">
          <span className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1 font-mono text-xs text-cyan-300">
            <BookOpen className="h-3.5 w-3.5" />
            Documentation Reference
          </span>
          <h1 className="font-display text-4xl font-bold tracking-[-0.04em] sm:text-5xl">
            Guides, formulas & export workflows.
          </h1>
        </div>

        <div className="grid gap-8 lg:grid-cols-[260px_1fr]">
          <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search docs..."
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2.5 pr-3 pl-9 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`rounded-lg px-2.5 py-1 font-mono text-[11px] ${
                    category === cat
                      ? "bg-indigo-600 text-white"
                      : "border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <ul className="space-y-1 text-xs">
              {filtered.map((t) => (
                <li key={t.id}>
                  <a
                    href={`#${t.id}`}
                    className="block rounded-lg px-2.5 py-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-cyan-400"
                  >
                    {t.title}
                  </a>
                </li>
              ))}
            </ul>
          </aside>

          <div className="space-y-5">
            {filtered.map((topic) => (
              <section
                key={topic.id}
                id={topic.id}
                className="glass-panel scroll-mt-24 rounded-2xl p-6"
              >
                <span className="font-mono text-[10px] uppercase tracking-wider text-cyan-400">{topic.category}</span>
                <h2 className="mt-1 font-display text-2xl font-bold text-[var(--text-primary)]">{topic.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">{topic.body}</p>
              </section>
            ))}

            <section className="glass-panel rounded-2xl p-6">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-mono text-xs font-semibold text-indigo-300">
                  <Terminal className="h-4 w-4" />
                  <span>CLI Export Usage</span>
                </div>
                <button
                  type="button"
                  onClick={copyCli}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono text-xs text-[var(--text-secondary)]"
                >
                  {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </button>
              </div>
              <pre className="mt-3 overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 font-mono text-xs leading-relaxed text-cyan-200">
                {cliCode}
              </pre>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

const FAQ_ITEMS = [
  {
    q: "Do I need a specific dataset format?",
    a: "Upload any UTF-8 labeled CSV with header column names, at least 40 unique non-null target rows, and up to 50,000 rows / 200 columns.",
  },
  {
    q: "How does ModelMind choose between classification and regression?",
    a: "In Auto mode, non-numeric targets or numeric targets with low unique cardinality (≤ min(20, rows/5)) are treated as classification; continuous targets default to regression. You can override this manually.",
  },
  {
    q: "How is the winning model chosen?",
    a: "Candidates are ranked by validation utility U = (1 - w) · Perf - w · t / (1 + t), balancing held-out validation metric accuracy against training speed according to your cost_weight.",
  },
  {
    q: "Can I compare the Agent against Grid and Random search?",
    a: "Yes. Inside Studio's New Experiment view, click 'Compare all 3 strategies' to execute Agent, Grid, and Random search on identical splits and compare test metrics, utility, and runtime.",
  },
  {
    q: "How are private workspaces isolated?",
    a: "Authenticated accounts use salted scrypt hashes, HTTP-only session cookies, and PostgreSQL Row-Level Security policies scoped to your workspace username.",
  },
  {
    q: "How do I reuse an exported model offline?",
    a: "Download the experiment ZIP bundle from Results or Exports, install requirements.txt, and execute python predict.py your_data.csv.",
  },
];

export function FaqPageView() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [search, setSearch] = useState("");
  const filtered = FAQ_ITEMS.filter((item) => (item.q + item.a).toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="pt-28 pb-20">
      <div className="mx-auto max-w-4xl px-5 sm:px-8">
        <div className="mb-8 space-y-3">
          <span className="inline-flex items-center gap-2 rounded-full border border-indigo-400/30 bg-indigo-500/10 px-3 py-1 font-mono text-xs text-indigo-300">
            <GitBranch className="h-3.5 w-3.5" />
            Frequently Asked Questions
          </span>
          <h1 className="font-display text-4xl font-bold tracking-[-0.04em] sm:text-5xl">
            Answers on data, search & reproducibility.
          </h1>
          <div className="relative pt-2">
            <Search className="pointer-events-none absolute top-[60%] left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter questions..."
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-3 pr-4 pl-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
          </div>
        </div>

        <div className="space-y-3">
          {filtered.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div key={item.q} className="glass-panel overflow-hidden rounded-2xl">
                <button
                  type="button"
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left"
                >
                  <span className="font-display text-base font-semibold text-[var(--text-primary)]">{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-cyan-400 transition-transform ${isOpen ? "rotate-180" : ""}`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22 }}
                      className="overflow-hidden"
                    >
                      <div className="border-t border-[var(--border-subtle)] px-6 py-4 text-sm leading-relaxed text-[var(--text-secondary)]">
                        {item.a}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}


