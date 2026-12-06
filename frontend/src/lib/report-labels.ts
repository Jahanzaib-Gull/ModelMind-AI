import type { Report } from "./api";

export function experimentTitle(report: Report) {
  if (report.experiment_name) return report.experiment_name;
  const dataset = report.dataset_name?.replace(/\.csv$/i, "").replace(/[_-]+/g, " ").trim();
  return dataset?.replace(/\b\w/g, letter => letter.toUpperCase()) || `Experiment · Target: ${report.target}`;
}

const modelNames: Record<string,string> = {
  SVC: "Support Vector Classifier",
  SVR: "Support Vector Regressor",
  GaussianNB: "Gaussian Naive Bayes",
  KNeighborsClassifier: "K-Nearest Neighbors Classifier",
  KNeighborsRegressor: "K-Nearest Neighbors Regressor",
};

export function modelName(model?: string) {
  if (!model) return "Unavailable";
  return modelNames[model] ?? model.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/ Classifier$| Regressor$/, "");
}

export function metricName(metric: string) {
  if (metric === "roc_auc") return "ROC AUC";
  if (["rmse","mae","mse","r2","f1"].includes(metric)) return metric.toUpperCase();
  return metric.charAt(0).toUpperCase() + metric.slice(1).replaceAll("_"," ");
}

export function metricValue(metric: string, value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "Unavailable";
  if (["accuracy","f1","precision","recall","roc_auc","balanced_accuracy"].includes(metric)) {
    return new Intl.NumberFormat("en", {style:"percent", maximumFractionDigits:1}).format(value);
  }
  return new Intl.NumberFormat("en", {maximumFractionDigits:3}).format(value);
}

export function runDate(report: Report) {
  if (!report.created_at) return "";
  const date = new Date(report.created_at);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("en", {dateStyle:"medium",timeStyle:"short"}).format(date);
}
