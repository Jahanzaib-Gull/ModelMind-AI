"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { Activity, ArrowUpRight, Boxes, ChartNoAxesCombined, Cpu, Database, FlaskConical, FolderArchive, Gauge, GitFork, LayoutDashboard, RefreshCw, Server, Users, X } from "lucide-react";
import "./console.css";
import { SpotlightCard } from "../../components/SpotlightCard";
import { ThemeToggle } from "../../components/theme";
import { Account } from "../../components/account";
import { request, SESSION_EXPIRED } from "../../lib/api";

const labels = {
  overview: "Overview",
  cluster: "Cluster / Citus",
  jobs: "ML jobs",
  users: "Users",
  datasets: "Datasets",
  experiments: "Experiments",
  trials: "Model trials",
  artifacts: "Model artifacts",
  schema: "Schema explorer",
  audit: "Audit log",
  plan: "Query performance",
};
const icons = {
  overview: LayoutDashboard,
  cluster: Server,
  jobs: Cpu,
  users: Users,
  datasets: Database,
  experiments: FlaskConical,
  trials: ChartNoAxesCombined,
  artifacts: FolderArchive,
  schema: GitFork,
  audit: Activity,
  plan: Gauge,
};
type Section = keyof typeof labels;
type Params = Record<string, string>;
type Row = Record<string, string | number | boolean | null>;
type Relation = { source: string; target: string; destination: string; constraint_name: string };
type Table = { name: string; size: string; rls: boolean; keys: string[]; indexes: string[]; relationships: Relation[]; columns: { name: string; type: string; nullable: boolean; tags: string[] }[] };
type ClusterPayload = {
  mode: string;
  citus_installed: boolean;
  citus_version: string | null;
  coordinator: { status: string; role: string };
  workers: { nodeid: number; nodename: string; nodeport: number; noderole: string; isactive: boolean; shouldhaveshards: boolean }[];
  registered_workers: number;
  distributed_tables: { table_name: string; distribution_method: string; colocationid: number; shard_count: number }[];
  shard_placements: { table_name: string; nodename: string; nodeport: number; shards: number }[];
  db_stats: Record<string, string | number>;
  table_sizes: { table_name: string; total_size: string; total_bytes: number; approx_rows: number }[];
  pool: Record<string, string | number | boolean>;
};
type Payload = {
  database?: Record<string, string | number>;
  counts?: Record<string, number>;
  citus_installed?: boolean;
  pool?: Record<string, string | number | boolean>;
  tables?: Table[];
  rows?: Row[];
  jobs?: Row[];
  more?: boolean;
  query?: string;
  plan?: Record<string, unknown>;
} & Partial<ClusterPayload>;
type Entry = { data: Payload; time: number };
const card = "surface-card min-w-0 rounded-xl border border-[var(--border-subtle)] p-5";
const control = "rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-sm hover:bg-[var(--bg-tint)]";
const muted = "text-sm text-[var(--text-muted)]";
const accent = "text-indigo-400 underline underline-offset-4";
function href(section: Section, params: Params = {}) {
  return "/admin?" + new URLSearchParams({ section, ...params });
}

function Overview({ database, counts, citusInstalled }: { database: Record<string, string | number>; counts: Record<string, number>; citusInstalled?: boolean }) {
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  const [hover, setHover] = useState("");
  return <div className="grid gap-4">
    <div className="admin-hero glass-panel">
      <div><Database size={22} /><h2>{database.name}</h2><p>PostgreSQL {database.version} <span>·</span> {database.size} <span>·</span> {citusInstalled ? "Citus distributed" : "Standalone node"}</p></div>
      <Link className="admin-orbit" aria-label="Explore database schema" href={href("schema")}><i /><i /><GitFork size={32} /></Link>
    </div>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">{(["users", "datasets", "experiments", "trials", "artifacts", "schema"] as const).map(k => {
      const Icon = icons[k];
      return <SpotlightCard key={k} className="admin-metric"><Link href={href(k)}>
        <span className="flex items-center justify-between"><Icon size={19} /><ArrowUpRight size={15} /></span>
        <strong>{database[k === "schema" ? "tables" : k].toLocaleString()}</strong>
        <span className={muted}>{k === "schema" ? "Database tables" : labels[k]}</span>
      </Link></SpotlightCard>;
    })}</div>
    <article className={card}><h2 className="mb-4 font-semibold">Experiment activity</h2>
      {total > 0 ? <div className="space-y-3">{Object.entries(counts).map(([status, n]) => <Link
        key={status} href={href("experiments", { status })} className="admin-status"
        onFocus={() => setHover(status)} onBlur={() => setHover("")} onMouseEnter={() => setHover(status)} onMouseLeave={() => setHover("")}>
        <span>{status}</span><span className="admin-track"><i style={{ width: (100 * n / total) + "%" }} /></span>
        <b>{hover === status ? Math.round(100 * n / total) + "%" : n}</b><ArrowUpRight size={14} />
      </Link>)}</div> : <p className={muted}>No experiments yet.</p>}
    </article>
  </div>;
}

function ClusterView({ data }: { data: ClusterPayload }) {
  return <div className="grid gap-4">
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <div className={card}><p className={muted}>Mode</p><p className="mt-1 text-lg font-bold">{data.citus_installed ? "Citus Distributed" : "Single PostgreSQL"}</p><p className={muted}>{data.citus_version ?? "Extension not installed"}</p></div>
      <div className={card}><p className={muted}>Coordinator</p><p className="mt-1 text-lg font-bold capitalize">{data.coordinator.status}</p><p className={muted}>{data.coordinator.role.replaceAll("_", " ")}</p></div>
      <div className={card}><p className={muted}>Registered workers</p><p className="mt-1 text-lg font-bold">{data.registered_workers}</p><p className={muted}>{data.workers.length} total nodes</p></div>
      <div className={card}><p className={muted}>Database size</p><p className="mt-1 text-lg font-bold">{String(data.db_stats.database_size ?? "—")}</p><p className={muted}>{String(data.db_stats.active_connections ?? 0)} active connections</p></div>
    </div>

    <div className="grid gap-4 lg:grid-cols-2">
      <article className={card + " space-y-2"}>
        <h2 className="font-semibold">PostgreSQL runtime statistics</h2>
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <div><dt className={muted}>Commits</dt><dd className="font-mono">{String(data.db_stats.commits ?? 0)}</dd></div>
          <div><dt className={muted}>Rollbacks</dt><dd className="font-mono">{String(data.db_stats.rollbacks ?? 0)}</dd></div>
          <div><dt className={muted}>Disk reads</dt><dd className="font-mono">{String(data.db_stats.disk_reads ?? 0)}</dd></div>
          <div><dt className={muted}>Cache hits</dt><dd className="font-mono">{String(data.db_stats.cache_hits ?? 0)}</dd></div>
        </dl>
      </article>
      <article className={card + " space-y-2"}>
        <h2 className="font-semibold">Connection pool</h2>
        <dl className="grid grid-cols-2 gap-2 text-sm">
          {Object.entries(data.pool || {}).slice(0, 8).map(([k, v]) => (
            <div key={k}><dt className={muted}>{k.replaceAll("_", " ")}</dt><dd className="font-mono">{String(v)}</dd></div>
          ))}
        </dl>
      </article>
    </div>

    {data.citus_installed ? <>
      <article className={card + " space-y-3 overflow-auto"}>
        <h2 className="font-semibold">Worker nodes (pg_dist_node)</h2>
        <table className="w-full text-left text-sm"><thead><tr><th className="py-2">ID</th><th>Node</th><th>Port</th><th>Role</th><th>Active</th><th>Shards?</th></tr></thead>
          <tbody>{data.workers.map(w => <tr key={w.nodeid} className="border-t border-[var(--border-subtle)]"><td className="py-2 font-mono">{w.nodeid}</td><td className="font-mono">{w.nodename}</td><td>{w.nodeport}</td><td>{w.noderole}</td><td>{w.isactive ? "Yes" : "No"}</td><td>{w.shouldhaveshards ? "Yes" : "No"}</td></tr>)}</tbody>
        </table>
      </article>
      <article className={card + " space-y-3 overflow-auto"}>
        <h2 className="font-semibold">Distributed &amp; reference tables</h2>
        <table className="w-full text-left text-sm"><thead><tr><th className="py-2">Table</th><th>Method</th><th>Colocation ID</th><th>Shards</th></tr></thead>
          <tbody>{data.distributed_tables.map(t => <tr key={t.table_name} className="border-t border-[var(--border-subtle)]"><td className="py-2 font-mono">{t.table_name}</td><td>{t.distribution_method === "h" ? "Hash distributed" : t.distribution_method === "n" ? "Reference (replicated)" : t.distribution_method}</td><td>{t.colocationid}</td><td>{t.shard_count}</td></tr>)}</tbody>
        </table>
      </article>
      <article className={card + " space-y-3 overflow-auto"}>
        <h2 className="font-semibold">Shard placement per worker</h2>
        <table className="w-full text-left text-sm"><thead><tr><th className="py-2">Table</th><th>Worker</th><th>Port</th><th>Shards</th></tr></thead>
          <tbody>{data.shard_placements.map((p, i) => <tr key={i} className="border-t border-[var(--border-subtle)]"><td className="py-2 font-mono">{p.table_name}</td><td className="font-mono">{p.nodename}</td><td>{p.nodeport}</td><td>{p.shards}</td></tr>)}</tbody>
        </table>
      </article>
    </> : (
      <article className={card + " space-y-2"}>
        <h2 className="font-semibold">Citus not active on this connection</h2>
        <p className={muted}>The backend is currently connected to a standalone PostgreSQL instance. To enable distributed sharding and worker monitoring, start the Citus cluster using <code>docker-compose.citus.yml</code> and point <code>backend/.env</code> to coordinator port <code>5433</code>.</p>
      </article>
    )}

    <article className={card + " space-y-3 overflow-auto"}>
      <h2 className="font-semibold">Table sizes</h2>
      <table className="w-full text-left text-sm"><thead><tr><th className="py-2">Table</th><th>Total size</th><th>Approx rows</th></tr></thead>
        <tbody>{data.table_sizes.map(t => <tr key={t.table_name} className="border-t border-[var(--border-subtle)]"><td className="py-2 font-mono">{t.table_name}</td><td>{t.total_size}</td><td>{t.approx_rows >= 0 ? t.approx_rows.toLocaleString() : "0"}</td></tr>)}</tbody>
      </table>
    </article>
  </div>;
}

function PlanStep({ node }: { node: Record<string, unknown> }) {
  const children = Array.isArray(node.Plans) ? node.Plans : [];
  return <details open className="admin-plan-step">
    <summary>{String(node["Node Type"])} {node["Relation Name"] ? " / " + String(node["Relation Name"]) : ""}</summary>
    <p className={muted}>{String(node["Actual Rows"] ?? 0)} rows · {String(node["Actual Total Time"] ?? 0)} ms per loop</p>
    {children.map((child, i) => <PlanStep key={i} node={child} />)}
  </details>;
}

function RecordInspector({ row, title, onClose }: { row: Row; title: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => dialog?.close(); }, []);
  return <dialog ref={ref} aria-label={title + " record"} onCancel={onClose}
    onClick={event => { if (event.target === ref.current) onClose(); }} className="admin-drawer">
    <article><header className="flex items-center justify-between gap-3"><h2 className="text-xl font-bold">{title} record</h2>
      <button autoFocus className={control} aria-label="Close details" onClick={onClose}><X size={18} /></button></header>
      <dl>{Object.entries(row).map(([key, value]) => <div key={key}><dt>{key.replaceAll("_", " ")}</dt><dd>{value === null || value === undefined ? "—" : String(value)}</dd></div>)}</dl></article>
  </dialog>;
}

function Schema({ tables, selected, column }: { tables: Table[]; selected: string; column: string }) {
  const [filter, setFilter] = useState("");
  const current = tables.find(t => t.name === selected);
  const visible = tables.filter(t => t.name.includes(filter.trim().toLowerCase()));
  return <div className="grid items-start gap-4 lg:grid-cols-[15rem_1fr]">
    <aside className={card}><label className="grid gap-2 text-sm">Find a table<input type="search" className={control} value={filter} onChange={e => setFilter(e.target.value)} /></label>
      <div className="mt-3 max-h-96 overflow-auto">{visible.map(t => <Link className={"block rounded px-2 py-2 font-mono text-sm " + (t === current ? "bg-indigo-500/20" : "")} key={t.name} href={href("schema", { table: t.name })}>{t.name}</Link>)}{!visible.length && "No matching tables."}</div></aside>
    {current ? <article key={current.name} className={card + " space-y-4 overflow-x-auto"}><h2 className="text-xl font-bold">{current.name}</h2><p className={muted}>{current.size} · {current.columns.length} columns · Row-level security {current.rls ? "enabled" : "disabled"}</p>
      <table className="w-full text-left text-sm"><thead><tr>{["Column", "Type", "Nullable", "Keys"].map(k => <th key={k}>{k}</th>)}</tr></thead><tbody>{current.columns.map(c => <tr key={c.name} className={"border-t border-[var(--border-subtle)] " + (column === c.name ? "bg-indigo-500/20" : "")}><td className="py-2 font-mono">{c.name}</td><td>{c.type}</td><td>{c.nullable ? "Yes" : "No"}</td><td>{c.tags.map(k => ({ p: "PK", u: "Unique", f: "FK" }[k])).join(", ")}</td></tr>)}</tbody></table>
      <h3 className="font-semibold">Foreign key relationships</h3>{current.relationships.map(r => <Link key={r.constraint_name + r.source} className={"block text-sm " + accent} href={href("schema", { table: r.target, column: r.destination })}>{r.source} → {r.target}.{r.destination}</Link>)}{!current.relationships.length && <p className={muted}>No outgoing foreign keys.</p>}
      {(["keys", "indexes"] as const).map(k => <details key={k}><summary className="cursor-pointer capitalize">{k} ({current[k].length})</summary>{current[k].map(v => <pre className="mt-2 whitespace-pre-wrap break-all text-xs" key={v}>{v}</pre>)}</details>)}</article> : <p className={card}>Select an available table.</p>}
  </div>;
}

function Console() {
  const params = useSearchParams();
  const router = useRouter();
  const requested = params.get("section") || "overview";
  const section: Section = Object.hasOwn(labels, requested) ? requested as Section : "overview";
  const page = Math.max(1, Math.min(1000000, Number.parseInt(params.get("page") || "1") || 1));
  const recordParams = { q: params.get("q") || "", status: params.get("status") || "", dataset: params.get("dataset") || "" };
  const path = section === "schema" || section === "overview" || section === "cluster" || section === "jobs"
    ? section
    : section === "plan"
      ? "query-plan"
      : "records/" + section + "?" + new URLSearchParams({ ...recordParams, page: String(page) });
  const cache = useRef(new Map<string, Entry>());
  const [revision, refresh] = useState(0);
  const [state, setState] = useState({ path: "", loading: true, error: "" });
  const [authError, setAuthError] = useState("");
  const [username, setUsername] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const login = () => { cache.current.clear(); router.replace("/admin/login"); };
    window.addEventListener(SESSION_EXPIRED, login);
    request<{ username: string; is_admin: boolean }>("/account/me", undefined, controller.signal).then(a => {
      if (a.is_admin) {
        setAuthError("");
        setUsername(a.username);
      } else {
        login();
      }
    }).catch(e => {
      if (!controller.signal.aborted) {
        setAuthError(e instanceof Error ? e.message : "Could not verify administrator access.");
      }
    });
    return () => { controller.abort(); window.removeEventListener(SESSION_EXPIRED, login); };
  }, [router]);
  useEffect(() => {
    const controller = new AbortController();
    setState({ path, loading: true, error: "" });
    request<Payload>("/admin/" + path, undefined, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      cache.current.set(path, { data, time: Date.now() });
      setState({ path, loading: false, error: "" });
    }).catch(e => { if (!controller.signal.aborted) setState({ path, loading: false, error: e.message }); });
    return () => controller.abort();
  }, [path, revision]);
  const entry = cache.current.get(path), data = entry?.data;
  const loading = state.path !== path || state.loading;
  const error = state.path === path ? state.error : "";
  const [inspection, inspect] = useState<{ path: string; row: Row } | null>(null);
  const tableRows = data?.rows || data?.jobs;
  const columns = Object.keys(tableRows?.[0] || {});
  return <main className="admin-console bg-grid-pattern min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)]">
    <header className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4"><Link href="/admin" className="flex items-center gap-2 font-bold"><span className="admin-mark"><Boxes size={21} /></span>ModelMind Admin</Link><div className="flex items-center gap-3"><ThemeToggle compact /><Account username={username} disabled={false} onSignOut={() => { cache.current.clear(); router.replace("/admin/login"); }} /></div></header>
    <div className="mx-auto grid max-w-screen-2xl gap-5 p-4 md:grid-cols-[12rem_minmax(0,1fr)] md:p-6"><nav aria-label="Administration" className="admin-nav glass-panel flex gap-1 overflow-auto md:flex-col">{(Object.keys(labels) as Section[]).map(k => <Link key={k} href={href(k)} aria-current={section === k ? "page" : undefined} className={"whitespace-nowrap rounded-lg px-3 py-2 text-sm " + (section === k ? "bg-indigo-500/20 font-semibold" : "hover:bg-[var(--bg-tint)]")}>{(() => { const Icon = icons[k]; return <Icon size={17} />; })()}{labels[k]}</Link>)}</nav>
      <section key={section} className="admin-section min-w-0 space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="admin-title font-display">{labels[section]}</h1>{entry && <p className={muted}>Updated {new Date(entry.time).toLocaleTimeString()}</p>}</div><button className={control + " flex items-center gap-2"} disabled={loading} onClick={() => refresh(n => n + 1)}><RefreshCw size={15} className={loading ? "motion-safe:animate-spin" : ""} />{loading ? "Updating…" : "Refresh"}</button></div>
        {authError && <div role="alert" className={card + " flex flex-wrap items-center justify-between gap-3"}><span>Could not verify administrator access: {authError}</span><button className={control} onClick={() => window.location.reload()}>Retry connection</button></div>}
        {error && <p role="alert" className={card}>{entry ? "Showing the last successful update. " : ""}{error}</p>}{!entry && loading && <p role="status" className={card}>Loading {labels[section].toLowerCase()}…</p>}
        {data?.database && <Overview database={data.database} counts={data.counts || {}} citusInstalled={data.citus_installed} />}
        {section === "cluster" && data?.coordinator && <ClusterView data={data as ClusterPayload} />}
        {data?.tables && <Schema tables={data.tables} selected={params.get("table") || "experiments"} column={params.get("column") || ""} />}
        {tableRows && <article className={card + " space-y-4"}>
          {section !== "jobs" && <form key={path} className="flex gap-2" onSubmit={e => { e.preventDefault(); router.push(href(section, { ...recordParams, q: String(new FormData(e.currentTarget).get("search") || "") })); }}><input className={control + " min-w-0 flex-1"} type="search" name="search" aria-label={"Search " + labels[section]} defaultValue={recordParams.q} placeholder={"Search " + labels[section].toLowerCase()} /><button className={control}>Search</button></form>}
          {section !== "jobs" && (recordParams.status || recordParams.dataset || recordParams.q) && <Link className={accent} href={href(section)}>Clear filters</Link>}
          <div className="overflow-auto"><table className="w-full text-left text-sm"><thead><tr>{columns.map(k => <th className="whitespace-nowrap px-2 py-2 capitalize" key={k}>{k.replaceAll("_", " ")}</th>)}<th><span className="sr-only">Details</span></th></tr></thead><tbody>{tableRows.map((row, i) => <tr key={i} className="border-t border-[var(--border-subtle)]">{columns.map(k => <td key={k} className="px-2 py-2">{section === "datasets" && k === "runs" ? <Link className={accent} href={href("experiments", { dataset: String(row.id) })}>{String(row[k])} runs</Link> : row[k] === null || row[k] === undefined ? "—" : String(row[k])}</td>)}<td><button className={control} aria-label={"Inspect record " + (i + 1)} onClick={() => inspect({ path, row })}><ArrowUpRight size={15} /></button></td></tr>)}</tbody></table></div>{!tableRows.length && <p className={muted}>No records found.</p>}
          {section !== "jobs" && <div className="flex items-center gap-3 text-sm">{page > 1 && <Link className={control} href={href(section, { ...recordParams, page: String(page - 1) })}>Previous</Link>}Page {page}{data?.more && <Link className={control} href={href(section, { ...recordParams, page: String(page + 1) })}>Next</Link>}</div>}</article>}
        {data?.plan && <article className={card + " space-y-4"}><h2 className="font-semibold">Latest experiments query</h2><pre className="overflow-auto text-sm">{data.query}</pre><p>Planning {String(data.plan["Planning Time"])} ms · Execution {String(data.plan["Execution Time"])} ms</p>{data.plan.Plan && typeof data.plan.Plan === "object" ? <PlanStep node={data.plan.Plan as Record<string, unknown>} /> : null}<details><summary className="cursor-pointer">Raw execution plan</summary><pre className="overflow-auto text-xs">{JSON.stringify(data.plan, null, 2)}</pre></details><button disabled={loading} className={control} onClick={() => refresh(n => n + 1)}>Run again</button></article>}
        {inspection?.path === path && <RecordInspector row={inspection.row} title={labels[section]} onClose={() => inspect(null)} />}
      </section></div></main>;
}

export default function AdminPage() {
  return <Suspense fallback={<p role="status">Opening administration…</p>}><Console /></Suspense>;
}
