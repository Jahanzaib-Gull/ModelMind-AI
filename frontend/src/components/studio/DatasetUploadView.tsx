"use client";

import { useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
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
  AlertCircle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Database,
  FileSpreadsheet,
  Grid3X3,
  Loader2,
  Table as TableIcon,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import type { StudioSessionDataset, StudioSharedProps } from "./types";

interface DatasetUploadViewProps extends StudioSharedProps {
  onSelectFile: (file?: File) => void;
  onInspect: () => Promise<void>;
  onCancelUpload: () => void;
  onRecommend: (target: string, task: "auto" | "classification" | "regression") => Promise<void>;
  onUpdateTargetTask: (target: string, task: "auto" | "classification" | "regression") => void;
  isUploading: boolean;
  error: string;
}

export function DatasetUploadView({
  dataset,
  pending,
  isUploading,
  error,
  onSelectFile,
  onInspect,
  onCancelUpload,
  onRecommend,
  onUpdateTargetTask,
  onLoadSample,
  onNavigate,
}: DatasetUploadViewProps) {
  const pickerRef = useRef<HTMLInputElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const [selectedColumn, setSelectedColumn] = useState<string>("");
  const [page, setPage] = useState(0);
  const [activeTab, setActiveTab] = useState<"distributions" | "correlation" | "missing" | "preview">("distributions");
  const [statsExpanded, setStatsExpanded] = useState(true);

  const pageSize = 10;
  const parsed = dataset.parsed;
  const profile = dataset.profile;

  const activeColName = useMemo(() => {
    if (selectedColumn && parsed?.columnStats[selectedColumn]) return selectedColumn;
    return parsed?.headers[0] ?? profile?.columns[0]?.name ?? "";
  }, [selectedColumn, parsed, profile]);

  const activeColStats = parsed?.columnStats[activeColName];

  const missingData = useMemo(() => {
    if (!profile) return [];
    return profile.columns.map((c) => ({
      name: c.name,
      missing: c.missing,
      present: Math.max(0, profile.rows - c.missing),
    }));
  }, [profile]);

  const classDistData = useMemo(() => {
    if (!dataset.suggestion?.counts || !Object.keys(dataset.suggestion.counts).length) return [];
    return Object.entries(dataset.suggestion.counts).map(([label, count]) => ({ label, count }));
  }, [dataset.suggestion]);

  const totalPages = parsed ? Math.max(1, Math.ceil(parsed.rows.length / pageSize)) : 1;
  const pagedRows = parsed ? parsed.rows.slice(page * pageSize, (page + 1) * pageSize) : [];

  const onDropZoneMouseMove = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (!dropRef.current) return;
    const rect = dropRef.current.getBoundingClientRect();
    dropRef.current.style.setProperty("--spot-x", `${e.clientX - rect.left}px`);
    dropRef.current.style.setProperty("--spot-y", `${e.clientY - rect.top}px`);
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[1.45fr_0.85fr]">
        {/* Drag-and-Drop Upload Panel */}
        <div className="surface-card rounded-2xl p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">Dataset Ingestion</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Upload a labeled CSV (max 50,000 rows, 200 columns, 25 MiB) or load a sample file.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!!pending}
                onClick={() => void onLoadSample("classification")}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:opacity-50"
              >
                Sample Classification
              </button>
              <button
                type="button"
                disabled={!!pending}
                onClick={() => void onLoadSample("regression")}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:opacity-50"
              >
                Sample Regression
              </button>
            </div>
          </div>

          <div
            ref={dropRef}
            onMouseMove={onDropZoneMouseMove}
            onDragOver={(e) => {
              e.preventDefault();
              if (!pending) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              if (!pending) {
                setPage(0);
                onSelectFile(e.dataTransfer.files[0]);
              }
            }}
            className={`spotlight-card rounded-2xl border-2 border-dashed transition-all ${
              dragging
                ? "border-cyan-400 bg-cyan-500/10"
                : dataset.file
                  ? "border-indigo-400/50 bg-indigo-500/5"
                  : "border-[var(--border-strong)] bg-[var(--bg-canvas)]/60"
            }`}
          >
            <button
              type="button"
              disabled={!!pending}
              onClick={() => pickerRef.current?.click()}
              className="flex w-full flex-col items-center justify-center gap-2 px-6 py-10 text-center disabled:opacity-60"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-400/35 bg-cyan-500/15 text-cyan-400">
                {dataset.file ? <FileSpreadsheet className="h-6 w-6" /> : <UploadCloud className="h-6 w-6" />}
              </div>
              <div className="font-display text-base font-bold text-[var(--text-primary)]">
                {dataset.file ? dataset.file.name : "Drop your CSV file here"}
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                {dataset.file
                  ? `${(dataset.file.size / 1024).toFixed(1)} KB · Click to replace file`
                  : "or click to browse local CSV files"}
              </div>
            </button>
            <input
              hidden
              aria-label="Dataset CSV file"
              ref={pickerRef}
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => {
                setPage(0);
                onSelectFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>

          {dataset.file && (
            <p className="mt-2 text-xs text-[var(--text-muted)]">
              The CSV stays in this browser tab for privacy. Refreshing clears it, so reselect the file to continue.
            </p>
          )}

          {/* Real Upload Progress + Cancellation */}
          <AnimatePresence>
            {isUploading && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="mt-4 overflow-hidden rounded-xl border border-cyan-400/30 bg-cyan-500/10 p-3.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 font-mono text-cyan-300">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Uploading & inspecting dataset... {dataset.uploadProgress}%
                  </span>
                  <button
                    type="button"
                    onClick={onCancelUpload}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/25"
                  >
                    <X className="h-3 w-3" />
                    Cancel
                  </button>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400 transition-all duration-200"
                    style={{ width: `${dataset.uploadProgress}%` }}
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Validation & Actions */}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!dataset.file || !!pending}
              onClick={() => void onInspect()}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 px-5 py-2.5 text-xs font-semibold text-white shadow-md hover:brightness-110 disabled:opacity-50"
            >
              <Database className="h-4 w-4" />
              <span>{profile ? "Re-inspect CSV" : "Inspect & Profile CSV"}</span>
            </button>

            {dataset.file && (
              <button
                type="button"
                disabled={!!pending}
                onClick={() => onSelectFile(undefined)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-rose-400 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear</span>
              </button>
            )}

            {profile && (
              <button
                type="button"
                disabled={!!pending}
                onClick={() => onNavigate("new")}
                className="ml-auto inline-flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
              >
                <span>Configure Experiment</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-300"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {profile && !error && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Dataset validated: {profile.rows.toLocaleString()} rows · {profile.columns.length} columns ·{" "}
                {profile.duplicates} duplicate rows.
              </span>
            </motion.div>
          )}
        </div>

        {/* Right Inspector & Target Recommendation Card */}
        <aside className="surface-card flex flex-col justify-between rounded-2xl p-6">
          <div>
            <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">Dataset Profile</h3>
            <dl className="mt-4 divide-y divide-[var(--border-subtle)] text-xs">
              {[
                ["File", dataset.file?.name],
                ["Size", dataset.file ? `${(dataset.file.size / 1024).toFixed(1)} KB` : undefined],
                ["Rows", profile?.rows.toLocaleString() ?? parsed?.totalRowCount.toLocaleString()],
                ["Columns", profile?.columns.length ?? parsed?.headers.length],
                ["Duplicates", profile?.duplicates],
              ].map(([k, v]) => (
                <div key={String(k)} className="flex items-center justify-between py-2.5">
                  <dt className="text-[var(--text-muted)]">{k}</dt>
                  <dd className="font-mono font-semibold text-[var(--text-primary)]">{v ?? "—"}</dd>
                </div>
              ))}
            </dl>

            {profile && (
              <div className="mt-5 space-y-3 border-t border-[var(--border-subtle)] pt-4">
                <div className="font-mono text-[11px] font-semibold uppercase text-cyan-400">
                  Target & Task Detection
                </div>
                <label className="block space-y-1 text-xs">
                  <span className="text-[var(--text-secondary)]">Target Column</span>
                  <select
                    disabled={!!pending}
                    value={dataset.target}
                    onChange={(e) => onUpdateTargetTask(e.target.value, dataset.task)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
                  >
                    {profile.columns.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name} ({c.dtype})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1 text-xs">
                  <span className="text-[var(--text-secondary)]">Task Mode</span>
                  <select
                    disabled={!!pending}
                    value={dataset.task}
                    onChange={(e) =>
                      onUpdateTargetTask(dataset.target, e.target.value as StudioSessionDataset["task"])
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
                  >
                    <option value="auto">Auto detect</option>
                    <option value="classification">Classification</option>
                    <option value="regression">Regression</option>
                  </select>
                </label>

                <button
                  type="button"
                  disabled={!!pending || !dataset.target}
                  onClick={() => void onRecommend(dataset.target, dataset.task)}
                  className="w-full rounded-xl border border-indigo-400/40 bg-indigo-500/15 py-2 text-xs font-semibold text-indigo-300 hover:bg-indigo-500/25 disabled:opacity-50"
                >
                  Analyze Target & Recommend Metric
                </button>

                {dataset.suggestion && (
                  <div className="rounded-xl border border-cyan-400/30 bg-cyan-500/10 p-3 text-xs">
                    <div className="font-mono font-bold uppercase text-cyan-300">
                      {dataset.suggestion.task} · {dataset.suggestion.metric.toUpperCase()}
                    </div>
                    {dataset.suggestion.imbalanced && (
                      <div className="mt-1 text-[11px] text-amber-300">Class imbalance detected</div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Interactive Dataset Statistical Workbench (Real Data Only) */}
      {parsed && parsed.headers.length > 0 && (
        <div className="surface-card rounded-2xl p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
            <div>
              <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
                Interactive Dataset Analysis Workbench
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Computed directly from {parsed.rows.length.toLocaleString()} parsed records in{" "}
                <span className="font-mono text-cyan-400">{dataset.file?.name}</span>
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1">
              {[
                { id: "distributions", label: "Distributions", icon: BarChart3 },
                { id: "correlation", label: "Correlation Matrix", icon: Grid3X3 },
                { id: "missing", label: "Missing Values", icon: AlertCircle },
                { id: "preview", label: "Data Preview", icon: TableIcon },
              ].map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id as typeof activeTab)}
                    aria-pressed={activeTab === tab.id}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      activeTab === tab.id
                        ? "bg-indigo-600 text-white"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {activeTab === "distributions" && (
            <div className="space-y-5">
              {/* Column selector */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-[var(--text-muted)]">Column:</span>
                {parsed.headers.map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setSelectedColumn(h)}
                    className={`rounded-lg border px-2.5 py-1 font-mono text-xs transition-colors ${
                      activeColName === h
                        ? "border-cyan-400 bg-cyan-500/15 text-cyan-300"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {h}
                  </button>
                ))}
              </div>

              {activeColStats && (
                <div className="grid gap-5 lg:grid-cols-[0.85fr_1.15fr]">
                  {/* Expandable statistical summary */}
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4">
                    <button
                      type="button"
                      onClick={() => setStatsExpanded((s) => !s)}
                      className="flex w-full items-center justify-between text-xs font-semibold text-[var(--text-primary)]"
                    >
                      <span>Statistical Summary · {activeColStats.name}</span>
                      <span className="font-mono text-[11px] text-cyan-400">
                        {statsExpanded ? "Hide" : "Expand"} ({activeColStats.kind})
                      </span>
                    </button>

                    {statsExpanded && (
                      <dl className="mt-3 grid grid-cols-2 gap-2 font-mono text-xs">
                        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                          <dt className="text-[10px] text-[var(--text-muted)]">Non-null</dt>
                          <dd className="font-bold">{activeColStats.nonNullCount}</dd>
                        </div>
                        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                          <dt className="text-[10px] text-[var(--text-muted)]">Missing</dt>
                          <dd className="font-bold">{activeColStats.missingCount}</dd>
                        </div>
                        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                          <dt className="text-[10px] text-[var(--text-muted)]">Unique</dt>
                          <dd className="font-bold">{activeColStats.uniqueCount}</dd>
                        </div>
                        {activeColStats.kind === "numeric" ? (
                          <>
                            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                              <dt className="text-[10px] text-[var(--text-muted)]">Mean</dt>
                              <dd className="font-bold">{activeColStats.mean?.toFixed(2)}</dd>
                            </div>
                            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                              <dt className="text-[10px] text-[var(--text-muted)]">Median</dt>
                              <dd className="font-bold">{activeColStats.median?.toFixed(2)}</dd>
                            </div>
                            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                              <dt className="text-[10px] text-[var(--text-muted)]">Std Dev</dt>
                              <dd className="font-bold">{activeColStats.stdDev?.toFixed(2)}</dd>
                            </div>
                            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                              <dt className="text-[10px] text-[var(--text-muted)]">Min</dt>
                              <dd className="font-bold">{activeColStats.min}</dd>
                            </div>
                            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                              <dt className="text-[10px] text-[var(--text-muted)]">Max</dt>
                              <dd className="font-bold">{activeColStats.max}</dd>
                            </div>
                          </>
                        ) : (
                          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                            <dt className="text-[10px] text-[var(--text-muted)]">Top Label</dt>
                            <dd className="truncate font-bold">{activeColStats.topValues?.[0]?.label ?? "—"}</dd>
                          </div>
                        )}
                      </dl>
                    )}
                  </div>

                  {/* Feature Distribution Bar Chart */}
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4">
                    <div className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">
                      {activeColStats.kind === "numeric" ? "Histogram Distribution" : "Category Frequency"}
                    </div>
                    <div className="h-56 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={
                            activeColStats.kind === "numeric"
                              ? (activeColStats.histogram ?? []).map((h) => ({ bucket: h.bin, count: h.count }))
                              : (activeColStats.topValues ?? []).map((v) => ({ bucket: v.label, count: v.count }))
                          }
                        >
                          <XAxis
                            dataKey="bucket"
                            tick={{ fontSize: 10, fill: "#94a3b8" }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                          <Tooltip
                            contentStyle={{
                              background: "#0b1020",
                              border: "1px solid rgba(148,163,184,0.2)",
                              borderRadius: 8,
                              fontSize: 11,
                            }}
                          />
                          <Bar dataKey="count" fill="#22d3ee" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
              )}

              {/* Class Distribution Chart when target counts returned */}
              {classDistData.length > 0 && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4">
                  <div className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">
                    Target Class Distribution · {dataset.target}
                  </div>
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={classDistData}>
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                        <Tooltip
                          contentStyle={{
                            background: "#0b1020",
                            border: "1px solid rgba(148,163,184,0.2)",
                            borderRadius: 8,
                            fontSize: 11,
                          }}
                        />
                        <Bar dataKey="count" fill="#6366f1" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === "correlation" && (
            <div>
              {parsed.correlation.columns.length >= 2 ? (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse font-mono text-xs">
                    <thead>
                      <tr>
                        <th className="p-2 text-left text-[var(--text-muted)]">Feature</th>
                        {parsed.correlation.columns.map((c) => (
                          <th key={c} className="p-2 text-center text-[var(--text-secondary)]">
                            {c}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {parsed.correlation.columns.map((rowCol, i) => (
                        <tr key={rowCol}>
                          <th className="p-2 text-left text-[var(--text-secondary)]">{rowCol}</th>
                          {parsed.correlation.values[i].map((val, j) => {
                            const alpha = Math.min(0.8, Math.abs(val) * 0.75 + 0.08);
                            const bg =
                              val >= 0
                                ? `rgba(34, 211, 238, ${alpha.toFixed(2)})`
                                : `rgba(244, 63, 94, ${alpha.toFixed(2)})`;
                            return (
                              <td
                                key={`${i}-${j}`}
                                style={{ backgroundColor: bg }}
                                className="border border-[var(--border-subtle)] p-2.5 text-center font-semibold text-white"
                              >
                                {val.toFixed(2)}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                  At least 2 numeric columns are needed to compute a Pearson correlation heatmap.
                </p>
              )}
            </div>
          )}

          {activeTab === "missing" && (
            <div className="h-64 w-full">
              {missingData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={missingData}>
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        background: "#0b1020",
                        border: "1px solid rgba(148,163,184,0.2)",
                        borderRadius: 8,
                        fontSize: 11,
                      }}
                    />
                    <Bar dataKey="missing" name="Missing cells" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="present" name="Present cells" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                  Click &ldquo;Inspect & Profile CSV&rdquo; to inspect missing counts from the backend.
                </p>
              )}
            </div>
          )}

          {activeTab === "preview" && (
            <div className="space-y-3">
              <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
                <table className="w-full text-left font-mono text-xs">
                  <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                    <tr>
                      <th className="px-3 py-2 text-[var(--text-muted)]">#</th>
                      {parsed.headers.map((h) => (
                        <th key={h} className="px-3 py-2">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {pagedRows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-[var(--bg-subtle)]">
                        <td className="px-3 py-2 text-[var(--text-muted)]">{page * pageSize + idx + 1}</td>
                        {parsed.headers.map((h) => (
                          <td key={h} className="px-3 py-2 text-[var(--text-primary)]">
                            {row[h] === "" ? <span className="text-rose-400">null</span> : row[h]}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>
                  Page {page + 1} of {totalPages} ({parsed.rows.length} rows parsed)
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={page === 0}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages - 1}
                    onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 disabled:opacity-40"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

