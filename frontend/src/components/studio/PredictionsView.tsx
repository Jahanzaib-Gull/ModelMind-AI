"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import { motion } from "motion/react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Download, FileSpreadsheet, Loader2, Play, Sparkles, UploadCloud } from "lucide-react";
import type { Report } from "../../lib/api";
import { analyzeCsvFile, type ParsedDataset } from "../../lib/csv";

interface PredictionsViewProps {
  report: Report;
  predictions: (string | number)[];
  pending: string;
  onPredictFile: (reportId: string, file: File) => Promise<void>;
  onNavigateResults: (reportId: string) => void;
}

export function PredictionsView({
  report,
  predictions,
  pending,
  onPredictFile,
  onNavigateResults,
}: PredictionsViewProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const [parsed, setParsed] = useState<ParsedDataset>();
  const [schemaError, setSchemaError] = useState("");
  const requiredFeatures = useMemo(
    () => [...(report.profile.numeric ?? []), ...(report.profile.categorical ?? [])],
    [report.profile.numeric, report.profile.categorical]
  );

  const pickFile = async (next?: File) => {
    if (!next) return;
    if (!next.name.toLowerCase().endsWith(".csv")) {
      setSchemaError("Choose a valid .csv file.");
      return;
    }
    if (next.size > 25 * 1024 * 1024) {
      setSchemaError("CSV must be 25 MiB or smaller.");
      return;
    }
    setFile(next);
    setSchemaError("");
    const data = await analyzeCsvFile(next, 200).catch(() => undefined);
    setParsed(data);
    if (data) {
      const missing = requiredFeatures.filter((feature) => !data.headers.includes(feature));
      setSchemaError(missing.length ? `Missing required feature(s): ${missing.join(", ")}` : "");
    }
  };

  const loadSamplePredictionCsv = async () => {
    const res = await fetch("/samples/prediction.csv");
    if (!res.ok) return;
    const blob = await res.blob();
    const f = new File([blob], "prediction.csv", { type: "text/csv" });
    await pickFile(f);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!file) return;
    if (schemaError) return;
    if (!parsed?.headers.length) {
      setSchemaError("The selected CSV has no readable column headers.");
      return;
    }
    const missing = requiredFeatures.filter((feature) => !parsed.headers.includes(feature));
    if (missing.length) {
      setSchemaError(`Missing required feature(s): ${missing.join(", ")}`);
      return;
    }
    void onPredictFile(report.id, file);
  };

  const distribution = useMemo(() => {
    if (!predictions.length) return [];
    const counts = new Map<string, number>();
    predictions.forEach((p) => {
      const k = String(p);
      counts.set(k, (counts.get(k) ?? 0) + 1);
    });
    return [...counts.entries()].slice(0, 12).map(([label, count]) => ({ label, count }));
  }, [predictions]);

  const downloadCsv = () => {
    const headers = parsed ? [...parsed.headers, "prediction"] : ["prediction"];
    const escape = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const lines = predictions.map((value, index) => {
      const source = parsed ? parsed.headers.map((header) => escape(parsed.rows[index]?.[header])) : [];
      return [...source, escape(value)].join(",");
    });
    const url = URL.createObjectURL(
      new Blob([[headers.map(escape).join(","), ...lines].join("\n")], { type: "text/csv;charset=utf-8" })
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `predictions-${report.id.slice(0, 8)}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-6">
      <div className="surface-card rounded-2xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <span className="font-mono text-xs text-cyan-400">
              Active Pipeline · {report.trials[0]?.model} ({report.profile.task})
            </span>
            <h2 className="mt-1 font-display text-2xl font-bold text-[var(--text-primary)]">
              Batch Inference on New Data
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Upload a CSV containing the required input features (leave out target &ldquo;{report.target}&rdquo;).
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void loadSamplePredictionCsv()}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
            >
              Load prediction.csv sample
            </button>
            <button
              type="button"
              onClick={() => onNavigateResults(report.id)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-semibold text-[var(--text-secondary)]"
            >
              Back to Results
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!!pending}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)]/70 px-4 py-3 text-xs font-medium text-[var(--text-primary)] hover:border-cyan-400"
            >
              {file ? <FileSpreadsheet className="h-4 w-4 text-cyan-400" /> : <UploadCloud className="h-4 w-4 text-indigo-400" />}
              <span>{file ? `${file.name} (${(file.size / 1024).toFixed(1)} KB)` : "Choose feature CSV..."}</span>
            </button>
            <input
              hidden
              aria-label="Prediction feature CSV"
              ref={inputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => void pickFile(e.target.files?.[0])}
            />

            <button
              type="submit"
              disabled={!file || !!pending || !!schemaError}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 px-5 py-3 text-xs font-semibold text-white shadow-md hover:brightness-110 disabled:opacity-50"
            >
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              <span>{pending ? "Scoring rows..." : "Run Batch Predictions"}</span>
            </button>
          </div>

          {schemaError && (
            <div role="alert" className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
              {schemaError}
            </div>
          )}

          {/* Required schema pills */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-mono text-[11px] text-[var(--text-muted)]">Required features:</span>
            {[...(report.profile.numeric ?? []), ...(report.profile.categorical ?? [])].map((col) => (
              <span
                key={col}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[11px] text-cyan-300"
              >
                {col}
              </span>
            ))}
          </div>
        </form>
      </div>

      {/* Prediction Results & Distribution */}
      {predictions.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]"
        >
          <div className="surface-card rounded-2xl p-6">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-emerald-400" />
                <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  {predictions.length} Rows Predicted
                </h3>
              </div>
              <button
                type="button"
                onClick={downloadCsv}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download CSV</span>
              </button>
            </div>

            <div className="max-h-72 overflow-auto rounded-xl border border-[var(--border-subtle)]">
              <table className="w-full text-left font-mono text-xs">
                <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    {parsed?.headers.slice(0, 4).map((h) => (
                      <th key={h} className="px-3 py-2">
                        {h}
                      </th>
                    ))}
                    <th className="px-3 py-2 text-emerald-400">Prediction</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {predictions.slice(0, 50).map((val, idx) => (
                    <tr key={idx} className="hover:bg-[var(--bg-subtle)]">
                      <td className="px-3 py-2 text-[var(--text-muted)]">{idx + 1}</td>
                      {parsed?.headers.slice(0, 4).map((h) => (
                        <td key={h} className="px-3 py-2 text-[var(--text-secondary)]">
                          {parsed.rows[idx]?.[h] ?? "—"}
                        </td>
                      ))}
                      <td className="px-3 py-2 font-bold text-emerald-300">{String(val)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="surface-card rounded-2xl p-6">
            <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">Prediction Output Distribution</h3>
            <p className="mt-1 text-xs text-[var(--text-muted)]">Frequency across predicted outputs</p>
            <div className="mt-4 h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={distribution}>
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      background: "#0b1020",
                      border: "1px solid rgba(148,163,184,0.2)",
                      borderRadius: 8,
                      fontSize: 11,
                    }}
                  />
                  <Bar dataKey="count" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
}
