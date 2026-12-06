import { useState } from "react";
import { api, format, type Report } from "../lib/api";

export function Results({ report }: {report:Report}) {
  const best = report.trials[0];
  const [sort, setSort] = useState<"utility"|"seconds"|"trial">("utility");
  const [query, setQuery] = useState("");
  const ranked = report.trials.filter(trial=>trial.model.toLowerCase().includes(query.toLowerCase()))
    .sort((a,b)=>sort==="utility" ? b.utility-a.utility : a[sort]-b[sort]);
  return <section className="panel space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-sm text-teal-800">Recommended model</p><h2 className="text-3xl font-semibold">{best.model}</h2></div>
      <a className="rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-white"
        href={api + "/experiments/" + report.id + "/export"}>Export model and results</a>
    </div>
    <div className="report-links"><a href="#test-metrics">Test metrics</a><a href="#leaderboard">Leaderboard</a><a href="#internals">Model internals</a></div>
    <p className="text-sm text-slate-600">{report.profile.task} · {report.target} · {report.options.strategy} · {report.trials.length} trials · {format(report.elapsed)} s</p>
    <p className="text-sm text-slate-700">The experiment selected {best.model} using validation utility, which balances model performance and fit time according to your settings. The test score below comes from held-out rows.</p>
    <dl className="grid gap-3 sm:grid-cols-3">
      {[
        [report.metric.toUpperCase() + " on test data", format(report.test[report.metric]) || "Unavailable"],
        ["Configurations tried", report.trials.length],
        ["Total run time", report.elapsed.toFixed(2) + " s"],
      ].map(([label,value])=><div key={label} className="rounded-lg border border-slate-200 bg-slate-50 p-4"><dt className="text-sm text-slate-600">{label}</dt><dd className="mt-1 text-2xl font-semibold">{value}</dd></div>)}
    </dl>
    <h3 className="font-semibold">Top model families</h3>
    <div className="grid gap-3 md:grid-cols-3">{report.trials.filter((trial,index,rows) => rows.findIndex(row => row.model === trial.model) === index).slice(0,3).map((trial,index) =>
      <article key={trial.trial} className="rounded-xl border border-teal-200 bg-teal-50 p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-teal-800">Rank {index+1} by family</p>
        <h3 className="mt-1 font-semibold">{trial.model}</h3>
        <p>{report.metric.toUpperCase()} {format(trial.validation[report.metric])}</p>
        <p className="text-sm">Utility {format(trial.utility)}</p>
      </article>)}</div>
    <p className="text-sm">{report.stop_reason} · Performance weight {format(1-report.options.cost_weight)} · Time weight {format(report.options.cost_weight)}
      {report.sampled_rss_mib !== undefined && <> · Sampled RAM {report.sampled_rss_mib.toFixed(1)} MiB · CPU {format(report.process_cpu_seconds)} s</>}</p>
    <details><summary>Default and selected settings</summary><pre className="overflow-auto">{JSON.stringify({defaults:report.defaults, selected:best.parameters},null,2)}</pre></details>
    <h3 id="test-metrics" className="font-semibold">Held-out test metrics</h3>
    <dl className="flex flex-wrap gap-2">{Object.entries(report.test).filter(([,value]) => typeof value === "number")
      .map(([key,value]) => <div key={key} className="rounded-lg bg-slate-100 p-3"><dt>{key}</dt><dd className="font-semibold">{format(value)}</dd></div>)}</dl>
    {Array.isArray(report.test.matrix) && <details><summary>Confusion matrix</summary><div className="overflow-auto"><table><caption>Actual class by predicted class</caption>
      <thead><tr><th>Actual / predicted</th>{(report.test.labels as string[]).map(label => <th key={label}>{label}</th>)}</tr></thead>
      <tbody>{(report.test.matrix as number[][]).map((row,i) => <tr key={i}><th>{(report.test.labels as string[])[i]}</th>{row.map((value,j) => <td key={j} className={i===j ? "bg-teal-100" : ""}>{value}</td>)}</tr>)}</tbody></table></div></details>}
    <h3 id="leaderboard" className="font-semibold">Validation rankings</h3>
    <div className="flex flex-wrap gap-3">
      <label>Search models<input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label>
      <label>Sort by<select value={sort} onChange={e=>setSort(e.target.value as typeof sort)}><option value="utility">Highest utility</option><option value="seconds">Fastest fit</option><option value="trial">Trial order</option></select></label>
    </div>
    {!ranked.length && <p>No model names match your search.</p>}
    <div className="overflow-x-auto"><table className="w-full text-sm">
      <thead><tr><th>Trial</th><th>Model</th><th>{report.metric.toUpperCase()}</th><th>Utility</th><th>Fit time (s)</th><th>Decision</th></tr></thead>
      <tbody>{ranked.map(trial => <tr key={trial.trial}><td>{trial.trial}</td><td>
        <details><summary>{trial.model}</summary><pre>{JSON.stringify(trial.parameters,null,2)}</pre></details>
      </td><td>{format(trial.validation[report.metric])}</td><td>{format(trial.utility)}</td><td>{format(trial.seconds)}</td><td>{trial.reason}</td></tr>)}</tbody>
    </table></div>
    <details id="internals"><summary>Feature importance</summary><ul>{report.feature_importance.map(([name,value]) => <li key={name}><meter aria-label={name} min={0} max={Math.max(.001,...report.feature_importance.map(pair=>Math.abs(pair[1])))} value={Math.abs(value)} className="mr-2 w-32"/> {name} · {format(value)}</li>)}</ul></details>
    {!!Object.keys(report.learned_parameters).length && <details><summary>Learned parameters</summary>
      <pre className="overflow-auto">{JSON.stringify(report.learned_parameters,null,2)}</pre></details>}
  </section>;
}


