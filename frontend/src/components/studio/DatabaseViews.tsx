"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, request } from "../../lib/api";
import { metricName, metricValue, modelName } from "../../lib/report-labels";

const card = "surface-card space-y-3 rounded-2xl p-5";
const control = "rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm";
const muted = "text-sm text-[var(--text-muted)]";

export function useResource<T>(path: string, refresh = 0, interval = 0) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const result = await request<T>(path, undefined, controller.signal);
        if (!controller.signal.aborted) { setData(result); setError(""); }
      } catch (e) {
        if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Could not load records.");
      } finally {
        if (interval && !controller.signal.aborted) timer = setTimeout(load, interval);
      }
    }
    void load();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [path, refresh, interval]);
  return { data, error };
}

type Run = {
  id: string; created_at: string; dataset_name: string; experiment_name: string | null;
  status: string; version: number | null; trial_count: number; budget: number | null;
  failure_reason: string | null; search_strategy: string; target_column: string;
  winner: string | null; primary_metric: string; test_score: number | null;
};

export function ActivityHistory() {
  const { data, error } = useResource<Run[]>("/experiment-activity", 0, 3000);
  const [query, setQuery] = useState("");
  const [strategy, setStrategy] = useState("");
  const visible = data?.filter(r => (!strategy || r.search_strategy === strategy) &&
    [r.experiment_name, r.dataset_name, r.target_column, r.winner, r.status, r.id].join(" ").toLowerCase().includes(query.toLowerCase()));
  return <section className="space-y-4">
    <div className="flex flex-wrap gap-2">
      <input className={control+" grow"} aria-label="Search history" placeholder="Search by dataset, model, or status" value={query} onChange={e=>setQuery(e.target.value)}/>
      <select className={control} aria-label="Search strategy" value={strategy} onChange={e=>setStrategy(e.target.value)}>
        <option value="">All strategies</option>{["agent","grid","random"].map(s=><option key={s}>{s}</option>)}
      </select>
    </div>
    {error && <p role="alert">{error}</p>}
    {!data && !error && <p role="status">Loading experiments…</p>}
    {visible?.length===0 && <p className={card}>{data?.length ? "No matching experiments." : "No experiments yet."} <Link href="/studio/new" className="underline">Start an experiment</Link></p>}
    <div className="grid gap-4 md:grid-cols-2">{visible?.map(r=><article key={r.id} className={card}>
      <div className="flex items-center justify-between text-xs"><span className="uppercase tracking-wide">{r.search_strategy}</span><strong className={r.status==="failed"?"text-rose-400":"text-indigo-400"}>{r.status}</strong></div>
      <h2 className="text-lg font-bold">{r.experiment_name || r.dataset_name || r.target_column}</h2>
      <p className={muted}>{r.dataset_name} {r.version && "· v"+r.version} · Target {r.target_column}</p>
      <p>{r.trial_count} completed trials{r.budget ? " · budget "+r.budget : ""}</p>
      <p className={muted}>{new Date(r.created_at).toLocaleString()}</p>
      {r.failure_reason && <p className="text-sm text-rose-400">{r.failure_reason}</p>}
      {r.status==="completed" && <><p>{modelName(r.winner ?? "")} · Test {metricName(r.primary_metric)} {metricValue(r.primary_metric,r.test_score)}</p>
        <div className="flex flex-wrap gap-4 text-sm text-indigo-400"><Link href={"/studio/results/"+r.id}>Open results</Link><Link href={"/studio/predictions/"+r.id}>Predict</Link><a href={api+"/experiments/"+r.id+"/export"}>Download ZIP</a></div></>}
    </article>)}</div>
  </section>;
}

type Version = { root:string; name:string; file:string; version:number; rows:number; column_count:number; missing:number|null; duplicates:number|null;
  columns:{name:string; type:string; missing:number; distinct:number}[] };

export function DatasetCatalog({stage}:{stage:(file:File,root:string)=>void}) {
  const [revision, setRevision] = useState(0);
  const {data,error} = useResource<Version[]>("/datasets",revision);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  async function upload(file:File,root:string) {
    setBusy(true); setMessage("");
    try {
      const form = new FormData(); form.set("file",file);
      const result = await request<{version:number}>("/datasets/"+root+"/versions",form);
      stage(file,root); setRevision(n=>n+1);
      setMessage(file.name+" is ready as version "+result.version+". Open the workbench to select a target.");
    } catch(e) { setMessage(e instanceof Error ? e.message : "Upload failed."); }
    finally { setBusy(false); }
  }
  return <section className={card}><h2 className="text-xl font-bold">Saved datasets</h2>
    {error && <p role="alert">{error}</p>}{!data && !error && <p>Loading datasets…</p>}
    {data?.length===0 && <p className={muted}>Train with a CSV to register your first dataset.</p>}
    {message && <p role="status">{message}</p>}
    {[...new Set(data?.map(v=>v.root))].map(root=>{
      const versions = data!.filter(v=>v.root===root);
      return <article className="space-y-2 border-t border-[var(--border-subtle)] pt-4" key={root}>
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{versions[0].name}</h3>
          <label className={control+" cursor-pointer focus-within:ring-2"}>Add new version<input className="sr-only" disabled={busy} type="file" accept=".csv,text/csv" onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)void upload(f,root);}}/></label></div>
        {versions.map(v=><details key={v.version} className="rounded-lg bg-[var(--bg-canvas)] p-3">
          <summary className="cursor-pointer text-sm">Version {v.version} · {v.file} · {v.rows} rows × {v.column_count} columns</summary>
          {v.missing===null ? <p className={muted}>Column profiling was unavailable for this historical version.</p> :
            <><p className="my-3 text-sm">{v.missing} missing cells · {v.duplicates} duplicate rows</p>
              <div className="overflow-auto"><table className="w-full text-left text-sm"><thead><tr>{["Column","Type","Missing","Distinct"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
              {v.columns.map(c=><tr key={c.name}><td>{c.name}</td><td>{c.type}</td><td>{c.missing}</td><td>{c.distinct}</td></tr>)}</tbody></table></div></>}
        </details>)}
      </article>;
    })}
  </section>;
}

