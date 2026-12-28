"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import {
  Activity,
  ArrowLeft,
  BookOpen,
  BrainCircuit,
  Command,
  Database,
  Download,
  FileArchive,
  FlaskConical,
  History,
  Info,
  Keyboard,
  Layers,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Sparkles,
  Trophy,
  UploadCloud,
  X,
} from "lucide-react";
import {
  api,
  cancelExperiment,
  getExperimentStatus,
  request,
  uploadWithProgress,
  type Profile,
  type Recommendation,
  type Report,
  type JobStatus,
} from "../../lib/api";
import { analyzeCsvFile } from "../../lib/csv";
import { Account } from "../account";
import { ThemeToggle } from "../theme";
import { DatasetUploadView } from "./DatasetUploadView";
import { ExperimentWorkspaceView } from "./ExperimentWorkspaceView";
import { PredictionsView } from "./PredictionsView";
import { ResultsExplorerView } from "./ResultsExplorerView";
import { StudioDashboard } from "./StudioDashboard";
import {
  AgentInspectorView,
  DatasetsView,
  ExportsView,
  LeaderboardView,
  ModelLibraryView,
  StudioAboutView,
  StudioDocsView,
  StudioSettingsView,
} from "./StudioSubViews";
import {
  STUDIO_NAV_ITEMS,
  type StudioPreferences,
  type StudioSectionId,
  type StudioSessionDataset,
} from "./types";

import { ActivityHistory, DatasetCatalog } from "./DatabaseViews";

const NAV_ICONS: Record<StudioSectionId, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  new: Plus,
  upload: UploadCloud,
  datasets: Database,
  experiments: FlaskConical,
  agent: BrainCircuit,
  leaderboard: Trophy,
  results: Sparkles,
  explorer: Sparkles,
  predictions: Activity,
  history: History,
  models: Layers,
  exports: FileArchive,
  about: Info,
  docs: BookOpen,
  settings: Settings,
};

const GROUPS: ("Workspace" | "Intelligence" | "Management" | "Resources")[] = [
  "Workspace",
  "Intelligence",
  "Management",
  "Resources",
];

function resolveSection(rawSection?: string): StudioSectionId {
  if (!rawSection) return "dashboard";
  if (rawSection === "explorer") return "results";
  if (rawSection === "experiments") return "history";
  const match = STUDIO_NAV_ITEMS.find((item) => item.id === rawSection);
  return match ? match.id : "dashboard";
}

export function StudioShell({ username, onSignOut }: { username: string; onSignOut: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const [, , rawSection, runId] = pathname.split("/");
  const section = resolveSection(rawSection);
  const activeNav = STUDIO_NAV_ITEMS.find((i) => i.id === section) ?? STUDIO_NAV_ITEMS[0];

  // Layout & Modals
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  // Studio Backend Data State
  const [history, setHistory] = useState<Report[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [report, setReport] = useState<Report>();
  const [comparison, setComparison] = useState<Report[]>([]);
  const [predictions, setPredictions] = useState<(string | number)[]>([]);
  const [pending, setPending] = useState("");
  const [activeJob, setActiveJob] = useState<JobStatus>();
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState("");

  const [dataset, setDataset] = useState<StudioSessionDataset>({
    target: "",
    task: "auto",
    uploadProgress: 0,
  });

  const [preferences, setPreferences] = useState<StudioPreferences>({
    defaultBudget: "balanced",
    defaultCostWeight: 0.15,
  });
  const preferencesLoaded = useRef(false);

  const uploadAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("modelmind-studio-preferences");
      if (saved) {
        const parsed: Partial<StudioPreferences> = JSON.parse(saved);
        const validBudget = parsed.defaultBudget === "quick" || parsed.defaultBudget === "balanced" || parsed.defaultBudget === "thorough";
        const validWeight = typeof parsed.defaultCostWeight === "number" &&
          Number.isFinite(parsed.defaultCostWeight) &&
          parsed.defaultCostWeight >= 0 &&
          parsed.defaultCostWeight <= 0.5;
        if (validBudget && validWeight) {
          setPreferences({
            defaultBudget: parsed.defaultBudget as StudioPreferences["defaultBudget"],
            defaultCostWeight: parsed.defaultCostWeight as number,
          });
        }
      }
    } catch (failure) {
      console.warn("Could not restore Studio preferences.", failure);
    } finally {
      preferencesLoaded.current = true;
    }
  }, []);

  useEffect(() => {
    if (!preferencesLoaded.current) return;
    try {
      localStorage.setItem("modelmind-studio-preferences", JSON.stringify(preferences));
    } catch (failure) {
      console.warn("Could not save Studio preferences.", failure);
    }
  }, [preferences]);

  const navigate = (next: StudioSectionId, id?: string) => {
    setMobileMenuOpen(false);
    const targetId =
      id ?? ((next === "results" || next === "predictions") && report?.id ? report.id : undefined);
    const base = next === "dashboard" ? "/studio" : `/studio/${next}`;
    router.push(targetId ? `${base}/${targetId}` : base);
  };

  const runAction = async (label: string, fn: () => Promise<void>) => {
    setError("");
    setPending(label);
    try {
      await fn();
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setError(pending.includes("training") || pending.includes("search") ? "Training cancelled." : "Upload cancelled.");
      } else {
        setError(err instanceof Error ? err.message : "Request failed.");
      }
    } finally {
      setPending("");
    }
  };

  const loadHistory = async () => {
    try {
      const items = await request<Report[]>("/experiments");
      setHistory(items);
      setHistoryError("");
    } catch (failure) {
      setHistoryError(failure instanceof Error ? failure.message : "Could not load experiment history.");
    } finally {
      setHistoryLoaded(true);
    }
  };

  useEffect(() => {
    void loadHistory();
  }, []);

  useEffect(() => {
    if (!activeJob || ["completed", "failed", "cancelled"].includes(activeJob.status)) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const next = await getExperimentStatus(activeJob.id);
        if (stopped) return;
        setActiveJob(next);
        setPending(
          `${next.status === "queued" ? "Queued" : "Running"} ${next.current_model ?? "search"} · ${next.current_trial}/${next.total_trials} (${next.progress_percent}%)`
        );
        if (next.status === "completed" && next.report) {
          setReport(next.report);
          setPredictions([]);
          setComparison((previous) =>
            previous.length ? [...previous.filter((item) => item.id !== next.report?.id), next.report as Report] : previous
          );
          void loadHistory();
          navigate("results", next.report.id);
        } else if (next.status === "failed" || next.status === "cancelled") {
          setError(next.failure_reason || (next.status === "cancelled" ? "Training cancelled." : "Training failed."));
          setPending("");
        }
        if (!["completed", "failed", "cancelled"].includes(next.status)) {
          timer = setTimeout(poll, 1500);
        }
      } catch (err) {
        if (!stopped) {
          setError(err instanceof Error ? err.message : "Could not refresh job status.");
          setPending("");
        }
      }
    };
    timer = setTimeout(poll, 500);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [activeJob?.id, activeJob?.status]);

  useEffect(() => {
    if ((section !== "results" && section !== "predictions") || !runId || report?.id === runId) return;
    void runAction("Loading experiment report", async () => {
      const loaded = await request<Report>(`/experiments/${encodeURIComponent(runId)}`);
      setReport(loaded);
      setPredictions([]);
    });
  }, [section, runId, report?.id]);

  // Keyboard shortcuts (Ctrl+K Command Palette, Ctrl+B Sidebar Toggle, Esc close)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((p) => !p);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setCollapsed((c) => !c);
      } else if (e.key === "Escape") {
        setPaletteOpen(false);
        setShortcutsOpen(false);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const selectFile = (file?: File, root?: string) => {
    if (!file) {
      setDataset({ target: "", task: "auto", uploadProgress: 0 });
      setError("");
      return;
    }
    if (!file.name.toLowerCase().endsWith(".csv")) {
      setError("Choose a valid .csv file.");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setError("CSV must be 25 MiB or smaller.");
      return;
    }
    setError("");
    setDataset({
      file, root,
      target: "",
      task: "auto",
      uploadProgress: 0,
    });
    void analyzeCsvFile(file)
      .then((parsed) => {
        setDataset((prev) => (prev.file === file ? { ...prev, parsed } : prev));
      })
      .catch((failure: unknown) => {
        setError(failure instanceof Error ? `Could not read this CSV: ${failure.message}` : "Could not read this CSV.");
      });
  };

  const loadSample = async (kind: "classification" | "regression") => {
    await runAction(`Loading ${kind}.csv sample`, async () => {
      const res = await fetch(`/samples/${kind}.csv`);
      if (!res.ok) throw new Error("Sample CSV could not be loaded.");
      const blob = await res.blob();
      const sampleFile = new File([blob], `${kind}.csv`, { type: "text/csv" });
      const parsed = await analyzeCsvFile(sampleFile);
      const body = new FormData();
      body.set("file", sampleFile);
      const profile = await request<Profile>("/datasets/inspect", body);
      const defaultTarget = profile.columns[profile.columns.length - 1]?.name ?? profile.columns[0]?.name ?? "";
      setDataset({
        file: sampleFile,
        profile,
        parsed,
        target: defaultTarget,
        task: "auto",
        uploadProgress: 100,
      });
    });
  };

  const inspectDataset = async () => {
    if (!dataset.file) return;
    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setIsUploading(true);
    setDataset((prev) => ({ ...prev, uploadProgress: 0 }));

    await runAction("Uploading & inspecting CSV", async () => {
      const body = new FormData();
      body.set("file", dataset.file!);
      const profile = await uploadWithProgress<Profile>(
        "/datasets/inspect",
        body,
        (pct) => setDataset((prev) => ({ ...prev, uploadProgress: pct })),
        controller.signal
      );
      const defaultTarget = profile.columns[profile.columns.length - 1]?.name ?? profile.columns[0]?.name ?? "";
      setDataset((prev) => ({
        ...prev,
        profile,
        target: prev.target || defaultTarget,
        suggestion: undefined,
        uploadProgress: 100,
      }));
    });

    setIsUploading(false);
    uploadAbortRef.current = null;
  };

  const cancelUpload = () => {
    uploadAbortRef.current?.abort();
    setIsUploading(false);
  };

  const updateTargetTask = (target: string, task: StudioSessionDataset["task"]) => {
    setDataset((prev) => ({ ...prev, target, task, suggestion: undefined }));
  };

  const recommendTarget = async (target: string, task: StudioSessionDataset["task"]) => {
    if (!dataset.file) return;
    await runAction("Analyzing target column", async () => {
      const body = new FormData();
      body.set("file", dataset.file!);
      body.set("target", target);
      body.set("task", task);
      const suggestion = await request<Recommendation>("/datasets/recommend", body);
      setDataset((prev) => ({ ...prev, target, task, suggestion }));
    });
  };

  const runTraining = async (opts: {
    experimentName: string;
    metric: string;
    strategy: "agent" | "grid" | "random";
    patience: number;
    trials: number;
    seconds: number;
    cost_weight: number;
    compareAll: boolean;
  }) => {
    if (!dataset.file || !dataset.suggestion) return;
    setComparison([]);
    await runAction("Running autonomous optimization", async () => {
      const strategies = opts.compareAll ? (["agent", "grid", "random"] as const) : [opts.strategy];
      const completed: Report[] = [];

      for (const strategy of strategies) {
        const body = new FormData();
        body.set("file", dataset.file!);
        body.set("target", dataset.target);
        if (dataset.root) body.set("dataset_id", dataset.root);
        body.set("experiment_name", opts.experimentName.trim());
        body.set(
          "options",
          JSON.stringify({
            task: dataset.suggestion!.task,
            metric: opts.metric,
            strategy,
            patience: opts.patience,
            trials: opts.trials,
            seconds: opts.seconds,
            cost_weight: opts.cost_weight,
          })
        );
        setPending(`Running ${strategy} search (${completed.length + 1}/${strategies.length})`);
        const queued = await request<{ id: string }>("/experiments/jobs", body);
        let status: JobStatus;
        do {
          await new Promise((resolve) => setTimeout(resolve, 1200));
          status = await getExperimentStatus(queued.id);
          setActiveJob(status);
          setPending(
            `${strategy} ${status.status} · ${status.current_trial}/${status.total_trials} (${status.progress_percent}%)`
          );
        } while (!["completed", "failed", "cancelled"].includes(status.status));

        if (status.status === "cancelled") {
          throw new DOMException("Training cancelled.", "AbortError");
        }
        if (status.status === "failed") {
          throw new Error(status.failure_reason || "Training failed.");
        }
        if (!status.report) throw new Error("Training completed without a result report.");
        completed.push(status.report);
        setReport(status.report);
        if (opts.compareAll) setComparison([...completed]);
      }

      setReport(completed[0]);
      setPredictions([]);
      setActiveJob(undefined);
      void loadHistory();
      navigate("results", completed[0].id);
    });
  };

  const cancelActiveJob = async () => {
    if (!activeJob) return;
    try {
      const result = await cancelExperiment(activeJob.id);
      setActiveJob((current) =>
        current ? { ...current, status: result.status as JobStatus["status"], cancel_requested: result.cancel_requested } : current
      );
      setPending(result.cancel_requested ? "Cancellation requested..." : "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel training.");
    }
  };

  const runPredictions = async (reportId: string, file: File) => {
    await runAction("Running batch predictions", async () => {
      const body = new FormData();
      body.set("file", file);
      const res = await request<{ predictions: (string | number)[] }>(
        `/experiments/${encodeURIComponent(reportId)}/predict`,
        body
      );
      setPredictions(res.predictions);
    });
  };

  const selectReport = (next: Report, dest: StudioSectionId = "results") => {
    setReport(next);
    setPredictions([]);
    navigate(dest, next.id);
  };

  const activeReport = useMemo(() => {
    if (runId && report?.id === runId) return report;
    if (runId) return history.find((h) => h.id === runId);
    return report ?? history[0];
  }, [runId, report, history]);

  const paletteResults = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase();
    const navMatches = STUDIO_NAV_ITEMS.filter(
      (i) => i.label.toLowerCase().includes(q) || i.group.toLowerCase().includes(q)
    );
    const runMatches = history
      .filter((h) => (h.target + " " + h.trials[0]?.model + " " + h.id).toLowerCase().includes(q))
      .slice(0, 5);
    return { navMatches, runMatches };
  }, [paletteQuery, history]);

  const sharedProps = {
    history,
    historyLoaded,
    historyError,
    activeReport,
    comparison,
    pending,
    dataset,
    onNavigate: navigate,
    onSelectReport: selectReport,
    onLoadSample: loadSample,
    onRetryHistory: () => void loadHistory(),
    activeJob,
    onCancelJob: cancelActiveJob,
  };

  const workflowActive = section === "results" && activeReport
      ? 3
      : pending.toLowerCase().includes("upload")
        ? 0
        : pending.toLowerCase().includes("analyz")
          ? 1
          : pending
            ? 2
            : dataset.suggestion
              ? 2
              : dataset.profile
                ? 1
                : 0;
  const workflowSteps = [
    { label: "Upload CSV", complete: Boolean(dataset.file), disabled: false, navigate: () => navigate("upload") },
    { label: "Inspect & choose target", complete: Boolean(dataset.suggestion), disabled: !dataset.profile, navigate: () => navigate("new") },
    { label: "Train models", complete: Boolean(activeReport), disabled: !dataset.suggestion, navigate: () => navigate("new") },
    { label: "Review results", complete: Boolean(activeReport), disabled: !activeReport, navigate: () => navigate("results", activeReport?.id) },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        {/* Desktop Collapsible Sidebar */}
        <aside
          className={`sticky top-0 hidden h-dvh shrink-0 self-start flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-all duration-300 lg:flex ${
            collapsed ? "w-[74px]" : "w-[252px]"
          }`}
        >
          <div className="flex h-16 items-center justify-between border-b border-[var(--border-subtle)] px-4">
            <Link href="/studio" className="flex items-center gap-2.5 overflow-hidden">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-400 font-display text-sm font-bold text-white">
                M
              </span>
              {!collapsed && (
                <span className="truncate font-display text-sm font-bold tracking-tight">
                  ModelMind <span className="text-cyan-400">Studio</span>
                </span>
              )}
            </Link>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
          </div>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-3 py-4">
            <Link
              href="/"
              className="flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-cyan-400"
              title="Back to Public Website"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
              {!collapsed && <span>Back to Website</span>}
            </Link>

            {GROUPS.map((group) => (
              <div key={group} className="space-y-1">
                {!collapsed && (
                  <div className="px-3 pb-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    {group}
                  </div>
                )}
                {STUDIO_NAV_ITEMS.filter((item) => item.group === group).map((item) => {
                  const Icon = NAV_ICONS[item.id];
                  const isActive = section === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={!!pending}
                      title={item.label}
                      onClick={() => navigate(item.id)}
                      className={`relative flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors disabled:opacity-50 ${
                        isActive
                          ? "text-[var(--text-primary)]"
                          : "text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]/60 hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="studio-sidebar-pill"
                          transition={{ type: "spring", stiffness: 360, damping: 30 }}
                          className="absolute inset-0 -z-0 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-tint)]"
                        />
                      )}
                      <Icon className={`relative z-10 h-4 w-4 shrink-0 ${isActive ? "text-cyan-400" : ""}`} />
                      {!collapsed && <span className="relative z-10 truncate">{item.label}</span>}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </aside>

        {/* Mobile Sidebar Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              role="dialog"
              aria-modal="true"
              aria-label="Studio mobile navigation"
              className="fixed inset-0 z-50 flex bg-black/60 backdrop-blur-sm lg:hidden"
            >
              <motion.div
                initial={{ x: "-100%" }}
                animate={{ x: 0 }}
                exit={{ x: "-100%" }}
                transition={{ type: "spring", damping: 28, stiffness: 320 }}
                className="flex w-72 flex-col bg-[var(--bg-surface)] p-4"
              >
                <div className="mb-4 flex items-center justify-between">
                  <span className="font-display text-base font-bold">ModelMind Studio</span>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-lg p-1.5 text-[var(--text-muted)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex-1 space-y-4 overflow-y-auto">
                  <Link
                    href="/"
                    className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" /> Back to Website
                  </Link>
                  {GROUPS.map((group) => (
                    <div key={group} className="space-y-1">
                      <div className="px-2 font-mono text-[10px] uppercase text-[var(--text-muted)]">{group}</div>
                      {STUDIO_NAV_ITEMS.filter((i) => i.group === group).map((item) => {
                        const Icon = NAV_ICONS[item.id];
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => navigate(item.id)}
                            className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs ${
                              section === item.id ? "bg-[var(--bg-tint)] text-cyan-300" : "text-[var(--text-secondary)]"
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </motion.div>
              <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Workspace Desk */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Application Bar */}
          <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] px-4 backdrop-blur-xl sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                aria-label="Open studio navigation"
                onClick={() => setMobileMenuOpen(true)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>

              {/* Breadcrumbs */}
              <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 truncate text-xs">
                <span className="text-[var(--text-muted)]">Studio</span>
                <span className="text-[var(--text-muted)]">/</span>
                <span className="hidden text-[var(--text-muted)] sm:inline">{activeNav.group}</span>
                <span className="hidden text-[var(--text-muted)] sm:inline">/</span>
                <strong className="truncate font-semibold text-[var(--text-primary)]">{activeNav.label}</strong>
              </nav>
            </div>

            <div className="flex items-center gap-2">
              {/* Global Search / Command Palette Trigger */}
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                <Search className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Command / Search</span>
                <kbd className="hidden rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[10px] sm:inline">
                  Ctrl+K
                </kbd>
              </button>

              {/* Contextual Export button when a report is active */}
              {activeReport && section === "results" && (
                <a
                  href={`${api}/experiments/${activeReport.id}/export`}
                  className="hidden items-center gap-1.5 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-300 md:inline-flex"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export</span>
                </a>
              )}

              <button
                type="button"
                aria-label="Keyboard shortcuts"
                onClick={() => setShortcutsOpen(true)}
                className="hidden h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] sm:inline-flex"
              >
                <Keyboard className="h-3.5 w-3.5" />
              </button>

              <ThemeToggle compact />
              <Account username={username} disabled={!!pending} onSignOut={onSignOut}/>
            </div>
          </header>

          {/* Main View Body */}
          <main className="mx-auto w-full max-w-[1360px] flex-1 p-4 sm:p-6 lg:p-8">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
                  {activeNav.label}
                </h1>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  {section === "dashboard"
                    ? "Workspace metrics, model performance distribution, and recent autonomous experiments."
                    : section === "upload"
                      ? "Upload, inspect, and statistically explore your tabular CSV dataset."
                      : section === "new" || section === "experiments"
                        ? "Configure optimization budgets, strategies, and evaluate candidate models."
                        : section === "results"
                          ? "Deep-dive rankings, model comparisons, confusion matrices, and feature importance."
                          : "Interactive autonomous ML engineering workspace."}
                </p>
              </div>
              {pending && (
                <div role="status" aria-live="polite" className="min-w-[240px] space-y-2">
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-cyan-400/40 bg-cyan-500/10 px-3.5 py-2 font-mono text-xs text-cyan-300">
                    <span className="flex items-center gap-2">
                      <span className="h-2 w-2 animate-ping rounded-full bg-cyan-400" />
                      {pending}
                    </span>
                    {activeJob && ["pending", "queued", "running"].includes(activeJob.status) && (
                      <button
                        type="button"
                        onClick={() => void cancelActiveJob()}
                        className="rounded-md border border-rose-500/40 px-2 py-1 text-[10px] font-bold text-rose-300 hover:bg-rose-500/15"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                  {activeJob && (
                    <div className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400 transition-all"
                        style={{ width: `${activeJob.progress_percent}%` }}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            {historyError && section !== "dashboard" && (
              <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-sm text-[var(--text-secondary)]">
                <span>Saved experiment history could not be loaded: {historyError}</span>
                <button type="button" onClick={() => void loadHistory()} className="rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold hover:bg-[var(--bg-tint)]">
                  Retry history
                </button>
              </div>
            )}

            {["dashboard", "upload", "new", "experiments", "results", "history"].includes(section) && (
              <nav aria-label="Experiment workflow" className="mb-6 overflow-x-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
                <ol className="flex min-w-max items-center gap-2 sm:min-w-0 sm:justify-between">
                  {workflowSteps.map((step, index) => (
                    <li key={step.label} className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={step.disabled}
                        aria-current={workflowActive === index ? "step" : undefined}
                        onClick={step.navigate}
                        className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                          workflowActive === index
                            ? "bg-indigo-500/20 text-cyan-300"
                            : step.complete
                              ? "text-emerald-300 hover:bg-emerald-500/10"
                              : "text-[var(--text-muted)] hover:bg-[var(--bg-tint)]"
                        }`}
                      >
                        <span className="grid h-6 w-6 place-items-center rounded-full border border-current font-mono">{step.complete ? "✓" : index + 1}</span>
                        {step.label}
                      </button>
                      {index < workflowSteps.length - 1 && <span aria-hidden="true" className="text-[var(--text-muted)]">→</span>}
                    </li>
                  ))}
                </ol>
              </nav>
            )}

            {error && section !== "upload" && section !== "new" && section !== "experiments" && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-300"
              >
                {error}
              </div>
            )}

            <AnimatePresence mode="wait">
              <motion.div
                key={section + (activeReport?.id ?? "")}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
              >
                {section === "dashboard" && <StudioDashboard {...sharedProps} />}

                {section === "upload" && (
                  <DatasetUploadView
                    {...sharedProps}
                    isUploading={isUploading}
                    error={error}
                    onSelectFile={selectFile}
                    onInspect={inspectDataset}
                    onCancelUpload={cancelUpload}
                    onRecommend={recommendTarget}
                    onUpdateTargetTask={updateTargetTask}
                  />
                )}

                {(section === "new" || section === "experiments") && (
                  <ExperimentWorkspaceView
                    {...sharedProps}
                    preferences={preferences}
                    error={error}
                    onUpdateTargetTask={updateTargetTask}
                    onRecommend={recommendTarget}
                    onTrain={runTraining}
                  />
                )}

                {section === "datasets" && <div className="space-y-6"><DatasetCatalog stage={selectFile}/><DatasetsView {...sharedProps} /></div>}
                {section === "agent" && <AgentInspectorView {...sharedProps} />}
                {section === "leaderboard" && <LeaderboardView {...sharedProps} />}

                {section === "results" &&
                  (activeReport ? (
                    <ResultsExplorerView
                      report={activeReport}
                      comparison={comparison}
                      onPredict={(id) => navigate("predictions", id)}
                      onSelectReport={(r) => selectReport(r, "results")}
                    />
                  ) : (
                    <div className="surface-card rounded-2xl border-dashed p-10 text-center">
                      <Sparkles className="mx-auto h-10 w-10 text-indigo-400" />
                      <h3 className="mt-3 font-display text-xl font-bold">No experiment selected</h3>
                      <p className="mt-1 text-xs text-[var(--text-muted)]">
                        Launch a new experiment or open a completed run from history.
                      </p>
                      <div className="mt-4 flex justify-center gap-3">
                        <button
                          type="button"
                          onClick={() => navigate("new")}
                          className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white"
                        >
                          New Experiment
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate("history")}
                          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2 text-xs font-semibold"
                        >
                          Browse History
                        </button>
                      </div>
                    </div>
                  ))}

                {section === "predictions" &&
                  (activeReport ? (
                    <PredictionsView
                      report={activeReport}
                      predictions={predictions}
                      pending={pending}
                      onPredictFile={runPredictions}
                      onNavigateResults={(id) => navigate("results", id)}
                    />
                  ) : (
                    <div className="surface-card rounded-2xl border-dashed p-10 text-center">
                      <Activity className="mx-auto h-10 w-10 text-cyan-400" />
                      <h3 className="mt-3 font-display text-xl font-bold">Select a trained model first</h3>
                      <p className="mt-1 text-xs text-[var(--text-muted)]">
                        Open a completed experiment from History to run batch predictions.
                      </p>
                      <button
                        type="button"
                        onClick={() => navigate("history")}
                        className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white"
                      >
                        Choose Saved Model
                      </button>
                    </div>
                  ))}

                {section === "history" && <ActivityHistory/>}
                {section === "models" && <ModelLibraryView {...sharedProps} />}
                {section === "exports" && <ExportsView {...sharedProps} />}
                {section === "about" && <StudioAboutView />}
                {section === "docs" && <StudioDocsView />}

                {section === "settings" && (
                  <StudioSettingsView preferences={preferences} onUpdatePreferences={setPreferences} />
                )}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>

        {/* Command Palette Modal (Ctrl+K) */}
        <AnimatePresence>
          {paletteOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 p-4 pt-20 backdrop-blur-sm"
              onClick={() => setPaletteOpen(false)}
            >
              <motion.div
                initial={{ opacity: 0, y: -12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.98 }}
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-label="Command palette"
                className="glass-panel w-full max-w-xl overflow-hidden rounded-2xl"
              >
                <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-4 py-3">
                  <Command className="h-4 w-4 text-cyan-400" />
                  <input
                    autoFocus
                    type="text"
                    value={paletteQuery}
                    onChange={(e) => setPaletteQuery(e.target.value)}
                    placeholder="Jump to view, experiment target, or model..."
                    className="flex-1 bg-transparent text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
                  />
                  <button
                    type="button"
                    onClick={() => setPaletteOpen(false)}
                    className="rounded-md border border-[var(--border-subtle)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)]"
                  >
                    ESC
                  </button>
                </div>

                <div className="max-h-80 overflow-y-auto p-2 text-xs">
                  <div className="px-2 py-1 font-mono text-[10px] uppercase text-[var(--text-muted)]">
                    Navigation
                  </div>
                  {paletteResults.navMatches.map((item) => {
                    const Icon = NAV_ICONS[item.id];
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setPaletteOpen(false);
                          navigate(item.id);
                        }}
                        className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left hover:bg-[var(--bg-elevated)]"
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon className="h-4 w-4 text-cyan-400" />
                          <span className="font-medium text-[var(--text-primary)]">{item.label}</span>
                        </span>
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">{item.group}</span>
                      </button>
                    );
                  })}

                  {paletteResults.runMatches.length > 0 && (
                    <>
                      <div className="mt-2 px-2 py-1 font-mono text-[10px] uppercase text-[var(--text-muted)]">
                        Saved Experiments
                      </div>
                      {paletteResults.runMatches.map((run) => (
                        <button
                          key={run.id}
                          type="button"
                          onClick={() => {
                            setPaletteOpen(false);
                            selectReport(run, "results");
                          }}
                          className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left hover:bg-[var(--bg-elevated)]"
                        >
                          <span className="font-medium text-[var(--text-primary)]">
                            {run.trials[0]?.model} · target {run.target}
                          </span>
                          <span className="font-mono text-[10px] text-emerald-400">{run.id.slice(0, 8)}</span>
                        </button>
                      ))}
                    </>
                  )}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Keyboard Shortcuts Modal */}
        <AnimatePresence>
          {shortcutsOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
              onClick={() => setShortcutsOpen(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-label="Keyboard shortcuts"
                className="glass-panel w-full max-w-md rounded-2xl p-6"
              >
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
                  <span className="font-display text-base font-bold">Keyboard Shortcuts</span>
                  <button type="button" onClick={() => setShortcutsOpen(false)}>
                    <X className="h-4 w-4 text-[var(--text-muted)]" />
                  </button>
                </div>
                <div className="mt-4 space-y-2.5 font-mono text-xs">
                  {[
                    ["Ctrl / Cmd + K", "Open Command Palette & Search"],
                    ["Ctrl / Cmd + B", "Collapse or Expand Sidebar"],
                    ["Escape", "Close Active Overlay / Palette"],
                  ].map(([keys, desc]) => (
                    <div key={keys} className="flex items-center justify-between">
                      <span className="text-[var(--text-secondary)]">{desc}</span>
                      <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-cyan-300">
                        {keys}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}


