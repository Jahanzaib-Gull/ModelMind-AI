import Link from "next/link";

const steps = [
  ["Inspect a dataset", "Upload a labeled CSV or use the sample. Check the row count, duplicate rows, and missing values."],
  ["Choose the target", "Select the column you want to predict. Let ModelMind detect the task, or choose classification for categories and regression for numeric quantities."],
  ["Configure a run", "Choose a scoring metric, search strategy, trial limit, time budget, and training cost weight."],
  ["Review and use the model", "Check held-out performance, compare model families, export the run, or upload feature rows for predictions."],
];

export function About() {
  return <>
    <section className="panel" aria-labelledby="overview-title">
      <h2 className="heading" id="overview-title">What ModelMind AI does</h2>
      <p>ModelMind helps you select a machine learning model for a labeled CSV. It inspects your data, recommends a task and metric, then searches model configurations within your experiment budget.</p>
      <div className="actions"><Link href="/" className="rounded-md bg-teal-800 px-4 py-2 font-semibold text-white">Open experiment studio</Link></div>
    </section>
    <section className="panel" aria-labelledby="guide-title">
      <h2 className="heading" id="guide-title">Quick start</h2>
      <ol className="ml-5 grid list-decimal gap-4">{steps.map(([title,copy])=>
        <li key={title} className="pl-1"><h3 className="font-semibold">{title}</h3><p className="text-slate-600">{copy}</p></li>
      )}</ol>
    </section>
    <div className="intake">
      <section className="panel">
        <h2 className="heading">How to read results</h2>
        <dl className="grid gap-4">
          <div><dt className="font-semibold">Validation utility</dt><dd className="text-slate-600">Ranks configurations using validation performance and fit time. A higher training cost weight favors faster fits.</dd></div>
          <div><dt className="font-semibold">Held-out test score</dt><dd className="text-slate-600">Estimates how the selected model performs on rows reserved for final evaluation.</dd></div>
          <div><dt className="font-semibold">Metric direction</dt><dd className="text-slate-600">Higher F1 and accuracy are better for classification. Lower RMSE is better for regression.</dd></div>
        </dl>
      </section>
      <section className="panel">
        <h2 className="heading">Using the workspace</h2>
        <dl className="grid gap-4">
          <div><dt className="font-semibold">Search strategies</dt><dd className="text-slate-600">Use the ModelMind agent, grid search, or random search. Run all three to compare their results on the same dataset.</dd></div>
          <div><dt className="font-semibold">Run history</dt><dd className="text-slate-600">Reopen saved runs to inspect their settings and performance.</dd></div>
          <div><dt className="font-semibold">Predictions</dt><dd className="text-slate-600">Upload a CSV with the original feature columns and download the predictions.</dd></div>
        </dl>
      </section>
    </div>
    <section className="panel">
      <h2 className="heading">Project team</h2>
      <p className="text-slate-600">ModelMind AI · Autonomous ML Optimization Agent</p>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        <li>Jahanzaib Gull · 2025(s)-CS-63</li><li>Talal Ahmed · 2025(s)-CS-67</li>
        <li>Haleema Zubair · 2025(s)-CS-85</li><li>Bashair Ghaffar · 2025(s)-CS-107</li>
      </ul>
      <p className="mt-4"><strong>Supervisor</strong> · Ms. Nimra Akram</p>
    </section>
  </>;
}
