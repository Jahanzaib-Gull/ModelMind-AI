"use client";

import { useState } from "react";

const topics = [
  ["Getting started","Open Studio, choose a sample or upload a labeled CSV, then inspect it and select what you want to predict."],
  ["Dataset requirements","Use a CSV with a header, named columns and one record per row. Keep the target column in training files."],
  ["Supported data types","Review numeric and categorical columns in the dataset profile. Check missing values and duplicate rows before training."],
  ["Target column selection","Pick the value you want to predict and avoid features that reveal the answer."],
  ["Classification and regression","Classification predicts a category. Regression predicts a numeric quantity."],
  ["Evaluation metrics","Higher F1 and accuracy are better. Lower MAE and RMSE are better. Read held-out scores as final evaluation estimates."],
  ["Supported algorithms","Available model families depend on the task. Your run leaderboard lists the configurations actually evaluated."],
  ["Intelligent agent","The agent observes dataset properties and trial results, then searches for configurations that improve utility."],
  ["Optimization settings","Set trial and time budgets. Training cost weight changes how strongly utility favors faster fits."],
  ["Understanding model results","Validation utility selects the winner. Held-out metrics measure the selected configuration on reserved data."],
  ["Hyperparameters and model weights","Hyperparameters are training settings. Learned coefficients or other fitted parameters depend on the model family."],
  ["Making predictions","Open a saved report, choose Make predictions and upload a CSV with the same feature columns."],
  ["Exporting models","Open a completed run and use Export model and results to download the bundle from the API."],
  ["Troubleshooting","If a request fails, check that the backend and its database are running. For failed inspection, check the CSV header and format."],
];

export function Documentation() {
  const [query,setQuery] = useState("");
  const filtered = topics.filter(item=>item.join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  return <div className="docs-layout">
    <aside><label>Search documentation<input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label>
      <ul>{filtered.map(([name])=><li key={name}><a href={"#"+name.toLowerCase().replaceAll(" ","-")}>{name}</a></li>)}</ul>
    </aside>
    <div className="panel">{filtered.length ? filtered.map(([name,description])=><section key={name} id={name.toLowerCase().replaceAll(" ","-")}><h2 className="heading">{name}</h2><p>{description}</p></section>) : <p>No documentation topics match your search.</p>}</div>
  </div>;
}
