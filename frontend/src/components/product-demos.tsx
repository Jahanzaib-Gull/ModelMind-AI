"use client";

import { useEffect, useState } from "react";

const stages = [
  ["Upload data","classification.csv","The CSV contains one row per observation and a labeled target column."],
  ["Select target","approved","The target is the value the model will learn to predict."],
  ["Analyze dataset","Classification · F1","Class imbalance makes F1 a useful candidate because it balances precision and recall."],
  ["Optimize models","Search within budget","The agent evaluates baseline models and uses performance feedback to choose which settings to try."],
  ["Review results","Compare validation scores","The winner is ranked by validation utility and evaluated on held-out rows."],
  ["Export or predict","Reusable model pipeline","Download the experiment bundle or upload new feature rows for batch predictions."],
];

const phaseRows = [
  [["Rows", "160"], ["Features", "3"], ["Target candidates", "4"]],
  [["Prediction target", "approved"], ["Example labels", "yes / no"]],
  [["Detected task", "Classification"], ["Primary metric", "F1"], ["Preprocessing", "Encode categorical features"]],
  [["Logistic regression", "Evaluated"], ["Decision tree", "Evaluated"], ["Random forest", "Evaluating"]],
  [["Random forest", "0.78 F1"], ["Decision tree", "0.73 F1"], ["Logistic regression", "0.69 F1"]],
  [["Model", "Trained pipeline"], ["Report", "Metrics and configurations"], ["Predictions", "Batch CSV"]],
];

export function Walkthrough({compact=false}: {compact?:boolean}) {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      if (step === stages.length - 1) setPlaying(false);
      else setStep(step + 1);
    }, 1500);
    return () => clearTimeout(timer);
  }, [playing,step]);
  return <div className={"product-preview"+(compact?" hero-preview":"")}>
    <div className="preview-bar"><strong>Studio walkthrough</strong><span>Sample experiment</span></div>
    <div className="preview-body">
      <progress aria-label="Walkthrough stage" max={stages.length} value={step+1}/>
      <div className="preview-stage" aria-live={playing?"off":"polite"}>
        <p className="preview-step">{stages[step][0]}</p>
        <h3>{stages[step][1]}</h3>
        <dl className="preview-data">{phaseRows[step].map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
        <p>{stages[step][2]}</p>
      </div>
      <div className="stage-buttons" aria-label="Walkthrough stages">{stages.map(([name],i)=>
        <button key={name} className="secondary" aria-pressed={step===i} aria-label={name} onClick={()=>{setPlaying(false);setStep(i);}}>{compact?i+1:name}</button>)}</div>
      <button className="secondary" onClick={()=>{if(!playing && step===stages.length-1)setStep(0);setPlaying(!playing);}}>{playing?"Pause demo":"Play demo"}</button>
    </div>
  </div>;
}

const loops = {
  traditional: ["Inspect raw data","Prepare features manually","Choose algorithms","Repeat training","Compare reports"],
  modelmind: ["Observe dataset and metrics","Reason about suitable candidates","Search promising configurations","Train and evaluate","Adapt using utility feedback"],
};

export function Workflow() {
  const [mode,setMode] = useState<keyof typeof loops>("modelmind");
  return <div className="panel">
    <div className="stage-buttons">{(["traditional","modelmind"] as const).map(key=><button className="secondary" key={key} aria-pressed={mode===key} onClick={()=>setMode(key)}>{key==="traditional"?"Traditional workflow":"ModelMind agent"}</button>)}</div>
    <ol className="workflow-list">{loops[mode].map(step=><li key={step}>{step}</li>)}</ol>
    <p>The agent decides what to try next. Machine learning algorithms learn patterns from the training data.</p>
  </div>;
}

const examples = [
  {model:"Logistic regression", accuracy:.86, f1:.69, precision:.72, recall:.66, seconds:1.2},
  {model:"Random forest", accuracy:.90, f1:.78, precision:.80, recall:.76, seconds:8.6},
  {model:"Decision tree", accuracy:.87, f1:.73, precision:.70, recall:.76, seconds:2.4},
];

export function ComparisonDemo() {
  const [weight,setWeight] = useState(20);
  const ranked = examples.map(row=>({...row,utility:(1-weight/100)*row.f1+weight/100*(1-row.seconds/10)})).sort((a,b)=>b.utility-a.utility);
  return <div className="panel">
    <p className="hint">Illustrative data. This demo ranks by weighted F1 and speed.</p>
    <label>Training-time priority · {weight}%<input type="range" min="0" max="100" value={weight} onChange={e=>setWeight(Number(e.target.value))}/></label>
    <div className="overflow-auto"><table className="w-full"><thead><tr>{["Rank","Model","Accuracy","F1","Precision","Recall","Fit time","Utility"].map(name=><th key={name}>{name}</th>)}</tr></thead>
    <tbody>{ranked.map((row,i)=><tr key={row.model}><td>{i+1}</td><th scope="row">{row.model}</th><td>{row.accuracy}</td><td>{row.f1}</td><td>{row.precision}</td><td>{row.recall}</td><td>{row.seconds} s</td><td>{row.utility.toFixed(3)}</td></tr>)}</tbody></table></div>
  </div>;
}


