export interface HeroStage {
  id: string;
  stepLabel: string;
  title: string;
  summary: string;
  datasetStats: { label: string; value: string }[];
  agentLogs: { time: string; phase: string; message: string }[];
  leaderboard: { model: string; metric: number; fitSeconds: number; utility: number; active?: boolean }[];
  curve: { trial: string; utility: number }[];
  recommended: {
    model: string;
    metricLabel: string;
    metricValue: string;
    utility: string;
    fitTime: string;
    rationale: string;
  };
}

export const HERO_DEMO_STAGES: HeroStage[] = [
  {
    id: "upload",
    stepLabel: "01 · Dataset uploaded",
    title: "classification.csv ingested",
    summary: "Validated 160 records and 4 columns with tabular schema detection.",
    datasetStats: [
      { label: "Rows", value: "160" },
      { label: "Features", value: "3 + target" },
      { label: "Duplicates", value: "0" },
      { label: "Status", value: "Validated" },
    ],
    agentLogs: [
      { time: "00.12s", phase: "OBSERVE", message: "Ingested CSV stream (3.3 KB, UTF-8)" },
      { time: "00.18s", phase: "OBSERVE", message: "Detected columns: age, income, region, approved" },
    ],
    leaderboard: [
      { model: "LogisticRegression", metric: 0, fitSeconds: 0, utility: 0 },
      { model: "DecisionTree", metric: 0, fitSeconds: 0, utility: 0 },
      { model: "RandomForest", metric: 0, fitSeconds: 0, utility: 0 },
    ],
    curve: [{ trial: "T0", utility: 0.12 }],
    recommended: {
      model: "Pending search",
      metricLabel: "Target",
      metricValue: "approved",
      utility: "—",
      fitTime: "—",
      rationale: "Waiting for schema profiling and baseline priors.",
    },
  },
  {
    id: "analysis",
    stepLabel: "02 · Analysis completed",
    title: "Profile & task recommended",
    summary: "Binary target detected with mild skew; F1 selected with stratified 70/15/15 splits.",
    datasetStats: [
      { label: "Numeric", value: "age, income" },
      { label: "Categorical", value: "region (3)" },
      { label: "Task", value: "Classification" },
      { label: "Metric", value: "Macro F1" },
    ],
    agentLogs: [
      { time: "00.24s", phase: "OBSERVE", message: "Profiled 2 numeric, 1 categorical feature (0 missing)" },
      { time: "00.31s", phase: "REASON", message: "Binary target 'approved' → Stratified splits [112 / 24 / 24]" },
    ],
    leaderboard: [
      { model: "LogisticRegression", metric: 0, fitSeconds: 0, utility: 0 },
      { model: "DecisionTree", metric: 0, fitSeconds: 0, utility: 0 },
      { model: "RandomForest", metric: 0, fitSeconds: 0, utility: 0 },
    ],
    curve: [
      { trial: "T0", utility: 0.15 },
      { trial: "Prep", utility: 0.28 },
    ],
    recommended: {
      model: "Pipeline Ready",
      metricLabel: "Primary",
      metricValue: "F1",
      utility: "Baseline",
      fitTime: "0.31s",
      rationale: "ColumnTransformer configured: Median + StandardScaler | OneHotEncoder.",
    },
  },
  {
    id: "reasoning",
    stepLabel: "03 · Agent reasoning",
    title: "Knowledge priors & search queue",
    summary: "Rule engine prioritizes tree ensembles and regularized linear baselines.",
    datasetStats: [
      { label: "Families", value: "6 eligible" },
      { label: "Budget", value: "12 trials / 60s" },
      { label: "Cost Weight", value: "0.15" },
      { label: "Strategy", value: "Heuristic" },
    ],
    agentLogs: [
      { time: "00.38s", phase: "REASON", message: "Selected opening family probe order across 6 classifiers" },
      { time: "00.44s", phase: "SEARCH", message: "Queued LogisticRegression(C=1.0) baseline trial" },
    ],
    leaderboard: [
      { model: "LogisticRegression", metric: 0.691, fitSeconds: 0.03, utility: 0.583, active: true },
      { model: "DecisionTree", metric: 0, fitSeconds: 0, utility: 0 },
      { model: "RandomForest", metric: 0, fitSeconds: 0, utility: 0 },
    ],
    curve: [
      { trial: "T0", utility: 0.18 },
      { trial: "T1", utility: 0.583 },
    ],
    recommended: {
      model: "LogisticRegression",
      metricLabel: "Val F1",
      metricValue: "0.691",
      utility: "0.583",
      fitTime: "0.03s",
      rationale: "Fast linear baseline established; probing non-linear boundaries next.",
    },
  },
  {
    id: "training",
    stepLabel: "04 · Model training",
    title: "Evaluating candidate families",
    summary: "DecisionTree & GradientBoosting pipelines fitted inside scikit-learn CV splits.",
    datasetStats: [
      { label: "Trial", value: "5 / 12" },
      { label: "Active", value: "GradientBoosting" },
      { label: "Best so far", value: "0.734 F1" },
      { label: "RSS Mem", value: "118.4 MiB" },
    ],
    agentLogs: [
      { time: "00.72s", phase: "ACT", message: "Fitted DecisionTree(max_depth=5) → F1 0.734 (0.04s)" },
      { time: "01.18s", phase: "EVALUATE", message: "Fitted RandomForest(n_estimators=50) → F1 0.768 (0.14s)" },
    ],
    leaderboard: [
      { model: "RandomForest", metric: 0.768, fitSeconds: 0.14, utility: 0.634, active: true },
      { model: "DecisionTree", metric: 0.734, fitSeconds: 0.04, utility: 0.618 },
      { model: "LogisticRegression", metric: 0.691, fitSeconds: 0.03, utility: 0.583 },
    ],
    curve: [
      { trial: "T1", utility: 0.583 },
      { trial: "T2", utility: 0.618 },
      { trial: "T3", utility: 0.634 },
      { trial: "T4", utility: 0.629 },
    ],
    recommended: {
      model: "RandomForest",
      metricLabel: "Val F1",
      metricValue: "0.768",
      utility: "0.634",
      fitTime: "0.14s",
      rationale: "Non-linear ensemble captures age × income threshold interaction.",
    },
  },
  {
    id: "optimization",
    stepLabel: "05 · Optimization",
    title: "Local neighborhood refinement",
    summary: "Heuristic engine inspects distance-1 neighbors around peak utility family.",
    datasetStats: [
      { label: "Trial", value: "10 / 12" },
      { label: "Best Fam", value: "RandomForest" },
      { label: "Peak Utility", value: "0.684" },
      { label: "Speed Penalty", value: "-0.022" },
    ],
    agentLogs: [
      { time: "01.95s", phase: "ADAPT", message: "Hill-climbing RandomForest: n_estimators 50 → 100, depth 10" },
      { time: "02.41s", phase: "EVALUATE", message: "Utility improved +0.050 → 0.684 (Val F1 0.824)" },
    ],
    leaderboard: [
      { model: "RandomForest", metric: 0.824, fitSeconds: 0.17, utility: 0.684, active: true },
      { model: "GradientBoosting", metric: 0.801, fitSeconds: 0.21, utility: 0.655 },
      { model: "DecisionTree", metric: 0.746, fitSeconds: 0.04, utility: 0.628 },
    ],
    curve: [
      { trial: "T1", utility: 0.583 },
      { trial: "T3", utility: 0.634 },
      { trial: "T6", utility: 0.655 },
      { trial: "T8", utility: 0.671 },
      { trial: "T10", utility: 0.684 },
    ],
    recommended: {
      model: "RandomForest",
      metricLabel: "Val F1",
      metricValue: "0.824",
      utility: "0.684",
      fitTime: "0.17s",
      rationale: "Distance-1 depth tuning raised validation F1 while keeping fit < 0.2s.",
    },
  },
  {
    id: "selected",
    stepLabel: "06 · Best model selected",
    title: "Refitted & bundle ready",
    summary: "Winner refitted on train+val split, scored on held-out test rows, bundle exported.",
    datasetStats: [
      { label: "Test F1", value: "0.833" },
      { label: "Accuracy", value: "0.875" },
      { label: "Trials Run", value: "12 / 12" },
      { label: "Export", value: "Ready (.zip)" },
    ],
    agentLogs: [
      { time: "02.84s", phase: "EVALUATE", message: "Held-out test evaluation complete: F1 0.833, ROC AUC 0.912" },
      { time: "02.98s", phase: "ADAPT", message: "Serialized joblib pipeline, PDF report & predict.py" },
    ],
    leaderboard: [
      { model: "RandomForest", metric: 0.824, fitSeconds: 0.17, utility: 0.684, active: true },
      { model: "GradientBoosting", metric: 0.801, fitSeconds: 0.21, utility: 0.655 },
      { model: "DecisionTree", metric: 0.746, fitSeconds: 0.04, utility: 0.628 },
    ],
    curve: [
      { trial: "T1", utility: 0.583 },
      { trial: "T3", utility: 0.634 },
      { trial: "T6", utility: 0.655 },
      { trial: "T8", utility: 0.671 },
      { trial: "T10", utility: 0.684 },
      { trial: "T12", utility: 0.684 },
    ],
    recommended: {
      model: "RandomForestClassifier",
      metricLabel: "Test F1",
      metricValue: "0.833",
      utility: "0.684",
      fitTime: "2.98s total",
      rationale: "Balanced top validation utility, fast inference, and reproducible export.",
    },
  },
];

export const PROBLEM_STAGES = [
  {
    step: "01",
    title: "Confusing datasets",
    description:
      "Raw CSV exports mix numeric ranges, sparse text categories, unexpected nulls, and duplicate rows with no clear signal on target feasibility.",
    chaosLevel: 1,
    errorTag: "ERR_SCHEMA_DRIFT",
    metrics: { scripts: 1, failures: 0, wastedHours: "1.5h" },
  },
  {
    step: "02",
    title: "Manual data cleaning",
    description:
      "Teams hand-code brittle imputers, scalers, and one-hot encoders separately from training scripts—inviting data leakage across validation folds.",
    chaosLevel: 2,
    errorTag: "WARN_FIT_TRANSFORM_LEAK",
    metrics: { scripts: 3, failures: 1, wastedHours: "4.0h" },
  },
  {
    step: "03",
    title: "Difficult algorithm selection",
    description:
      "Choosing between linear models, SVMs, trees, or boosted ensembles relies on guesswork rather than dataset dimensionality and class balance.",
    chaosLevel: 3,
    errorTag: "UNBOUNDED_HYPOTHESIS",
    metrics: { scripts: 6, failures: 2, wastedHours: "7.5h" },
  },
  {
    step: "04",
    title: "Repeated model training",
    description:
      "Notebooks balloon into copy-pasted training cells. Comparing three model families across metrics forces dozens of manual reruns.",
    chaosLevel: 4,
    errorTag: "LOOP_STAGNATION",
    metrics: { scripts: 11, failures: 4, wastedHours: "12.0h" },
  },
  {
    step: "05",
    title: "Expensive hyperparameter tuning",
    description:
      "Blind grid search wastes compute on low-utility branches while ignoring fit-time budgets and resource constraints.",
    chaosLevel: 5,
    errorTag: "BUDGET_EXHAUSTED",
    metrics: { scripts: 16, failures: 7, wastedHours: "19.5h" },
  },
  {
    step: "06",
    title: "Complicated evaluation",
    description:
      "Accuracy misleads on imbalanced targets; teams struggle to weigh precision, recall, F1, RMSE, and fit latency consistently.",
    chaosLevel: 6,
    errorTag: "METRIC_MISMATCH",
    metrics: { scripts: 21, failures: 9, wastedHours: "24.0h" },
  },
  {
    step: "07",
    title: "Poor reproducibility",
    description:
      "The winning notebook model misses preprocessor state, package versions, and decision provenance—breaking when shipped to production.",
    chaosLevel: 7,
    errorTag: "ARTIFACT_UNTRACKED",
    metrics: { scripts: 28, failures: 12, wastedHours: "31.0h" },
  },
];

export interface AgentNodeDetail {
  id: string;
  label: string;
  phase: "Observe" | "Reason" | "Search" | "Act" | "Evaluate" | "Adapt";
  shortTag: string;
  position: { x: number; y: number };
  description: string;
  decisionRole: string;
  exampleInput: string;
  exampleOutput: string;
}

export const AGENT_ARCHITECTURE_NODES: AgentNodeDetail[] = [
  {
    id: "dataset-env",
    label: "Dataset environment",
    phase: "Observe",
    shortTag: "ENV",
    position: { x: 40, y: 180 },
    description: "External labeled tabular CSV source entering the agent boundary with schema, rows, and potential anomalies.",
    decisionRole: "Supplies raw observations (features, target column, row counts, class balance) before splitting.",
    exampleInput: "classification.csv (160 rows × 4 cols)",
    exampleOutput: "DataFrame[age, income, region, approved]",
  },
  {
    id: "software-sensors",
    label: "Software sensors",
    phase: "Observe",
    shortTag: "SENS",
    position: { x: 260, y: 80 },
    description: "Programmatic inspection probes scanning column dtypes, missingness, duplicate rows, and cardinality.",
    decisionRole: "Translates raw files into structured percepts without human intervention.",
    exampleInput: "Raw DataFrame + target='approved'",
    exampleOutput: "{missing: 0, duplicates: 0, numeric: 2, cat: 1}",
  },
  {
    id: "dataset-profiling",
    label: "Dataset profiling",
    phase: "Observe",
    shortTag: "PROF",
    position: { x: 260, y: 280 },
    description: "Task inference and stratification stage computing class skew, target type, and split partitions.",
    decisionRole: "Determines classification vs regression and isolates 70/15/15 train/val/test partitions.",
    exampleInput: "unique(approved)=2, counts={no:80, yes:80}",
    exampleOutput: "{task: 'classification', imbalanced: false, splits: [112,24,24]}",
  },
  {
    id: "knowledge-base",
    label: "Knowledge base",
    phase: "Reason",
    shortTag: "KB",
    position: { x: 500, y: 40 },
    description: "Curated ML domain priors encoding model family compatibility, scaling requirements, and hyperparameter grids.",
    decisionRole: "Constrains candidate models based on row count (e.g., SVC gating >3500 rows) and column types.",
    exampleInput: "rows=112, task='classification'",
    exampleOutput: "6 families: Logistic, Tree, RF, KNN, GBDT, SVC, GNB",
  },
  {
    id: "rule-reasoning",
    label: "Rule-based reasoning",
    phase: "Reason",
    shortTag: "RULE",
    position: { x: 500, y: 180 },
    description: "Deterministic inference rules matching dataset characteristics to metric choices and initial search priorities.",
    decisionRole: "Selects Macro F1 when imbalanced, prioritizes tree ensembles on skewed/large sets, and sets preprocessing pipelines.",
    exampleInput: "imbalanced=false, task='classification'",
    exampleOutput: "metric='accuracy', openingOrder=[0,1,2,3,4,5,6]",
  },
  {
    id: "internal-state",
    label: "Internal state",
    phase: "Reason",
    shortTag: "MEM",
    position: { x: 500, y: 320 },
    description: "Working episodic memory tracking evaluated configurations, best utility per model family, stale trial count, and budget.",
    decisionRole: "Prevents duplicate evaluations and grounds local hill-climbing in prior trial outcomes.",
    exampleInput: "trial #4 completed (RF utility=0.634)",
    exampleOutput: "bestByFamily['RF']=0.634, stale=0, elapsed=1.18s",
  },
  {
    id: "heuristic-search",
    label: "Heuristic search engine",
    phase: "Search",
    shortTag: "SRCH",
    position: { x: 750, y: 110 },
    description: "Informed exploration engine balancing family breadth first, then distance-1 hyperparameter neighbors around leaders.",
    decisionRole: "Ranks remaining candidates by (distance==1, familyBestUtility, -distance) to converge faster than grid/random.",
    exampleInput: "pool(28 configs), bestByFamily",
    exampleOutput: "Next candidate: RandomForest(n_estimators=100, max_depth=10)",
  },
  {
    id: "utility-function",
    label: "Utility function",
    phase: "Evaluate",
    shortTag: "UTIL",
    position: { x: 750, y: 270 },
    description: "Multi-objective scalar evaluator combining normalized validation score with training time penalty.",
    decisionRole: "Computes U = (1 - w) * Perf - w * t / (1 + t) so fast models can outrank slow marginal gains.",
    exampleInput: "F1=0.824, seconds=0.17, cost_weight=0.15",
    exampleOutput: "utility = 0.85*(0.824) - 0.15*(0.17/1.17) = 0.6786",
  },
  {
    id: "action-selection",
    label: "Action selection",
    phase: "Act",
    shortTag: "ACT",
    position: { x: 990, y: 110 },
    description: "Policy gate checking trial budget, wall-clock seconds, and early-stop patience before dispatching next fit.",
    decisionRole: "Decides whether to dispatch the next candidate pipeline or halt search and trigger final refit.",
    exampleInput: "trials=9/12, elapsed=1.8s/60s, stale=1",
    exampleOutput: "DISPATCH trial #10 -> Software actuators",
  },
  {
    id: "software-actuators",
    label: "Software actuators",
    phase: "Act",
    shortTag: "EXEC",
    position: { x: 990, y: 270 },
    description: "Pipeline builder and serializer assembling ColumnTransformer + scikit-learn estimator + joblib artifact output.",
    decisionRole: "Executes zero-leakage preprocessing pipelines and writes reproducible deployment exports.",
    exampleInput: "Estimator=RandomForest, params={n_estimators:100}",
    exampleOutput: "Pipeline(ColumnTransformer -> RandomForestClassifier)",
  },
  {
    id: "ml-training",
    label: "ML training engine",
    phase: "Act",
    shortTag: "FIT",
    position: { x: 1220, y: 110 },
    description: "Scikit-learn model fitting kernel executing fit(X_train, y_train) and final refit(X_train+val) for the winner.",
    decisionRole: "Learns statistical parameters directly from split tabular features with wall-clock timing.",
    exampleInput: "Pipeline + X_train(112 rows)",
    exampleOutput: "Fitted model (0.171s), RSS=118.4 MiB",
  },
  {
    id: "performance-eval",
    label: "Performance evaluation",
    phase: "Evaluate",
    shortTag: "EVAL",
    position: { x: 1220, y: 270 },
    description: "Validation & held-out test scorer computing classification metrics, confusion matrices, regression errors, and permutation importance.",
    decisionRole: "Produces objective unseen validation metrics fed into the utility calculator.",
    exampleInput: "Fitted model + X_val(24 rows)",
    exampleOutput: "{accuracy:0.875, f1:0.824, roc_auc:0.912}",
  },
  {
    id: "feedback-mech",
    label: "Feedback mechanism",
    phase: "Adapt",
    shortTag: "FDBK",
    position: { x: 750, y: 410 },
    description: "Closed-loop adaptation signal updating internal state, family champions, and stagnation counters after every trial.",
    decisionRole: "Closes the agent loop so subsequent search steps pivot toward higher-utility neighborhoods.",
    exampleInput: "Trial #10 utility=0.6786 (+0.044 vs prev best)",
    exampleOutput: "Update best_utility -> reset patience -> adapt search",
  },
];

export const AGENT_ARCHITECTURE_EDGES: { id: string; source: string; target: string; label?: string }[] = [
  { id: "e1", source: "dataset-env", target: "software-sensors", label: "CSV stream" },
  { id: "e2", source: "dataset-env", target: "dataset-profiling", label: "Target signal" },
  { id: "e3", source: "software-sensors", target: "rule-reasoning" },
  { id: "e4", source: "dataset-profiling", target: "rule-reasoning" },
  { id: "e5", source: "knowledge-base", target: "rule-reasoning" },
  { id: "e6", source: "rule-reasoning", target: "internal-state" },
  { id: "e7", source: "rule-reasoning", target: "heuristic-search" },
  { id: "e8", source: "internal-state", target: "heuristic-search", label: "Priors" },
  { id: "e9", source: "heuristic-search", target: "action-selection" },
  { id: "e10", source: "action-selection", target: "software-actuators" },
  { id: "e11", source: "software-actuators", target: "ml-training", label: "Pipeline" },
  { id: "e12", source: "ml-training", target: "performance-eval", label: "Fitted estimator" },
  { id: "e13", source: "performance-eval", target: "utility-function", label: "Val scores & time" },
  { id: "e14", source: "utility-function", target: "feedback-mech", label: "Utility score" },
  { id: "e15", source: "feedback-mech", target: "internal-state", label: "Update memory" },
  { id: "e16", source: "feedback-mech", target: "heuristic-search", label: "Pivot search" },
];

export interface PlaygroundCandidate {
  model: string;
  family: string;
  primaryMetric: number; // higher is better for classification, or RMSE for regression
  secondaryMetric: number; // accuracy for classification, R2 for regression
  fitSeconds: number;
  resourceCost: number; // 0..1 normalized memory/compute footprint
  params: string;
  strength: string;
}

export const PLAYGROUND_CLASSIFICATION: PlaygroundCandidate[] = [
  {
    model: "RandomForestClassifier",
    family: "Ensemble",
    primaryMetric: 0.892,
    secondaryMetric: 0.905,
    fitSeconds: 4.8,
    resourceCost: 0.68,
    params: "n_estimators=100, max_depth=10",
    strength: "Top F1 accuracy across non-linear interactions with moderate fit latency.",
  },
  {
    model: "GradientBoostingClassifier",
    family: "Boosting",
    primaryMetric: 0.908,
    secondaryMetric: 0.918,
    fitSeconds: 8.6,
    resourceCost: 0.88,
    params: "n_estimators=100, max_depth=3",
    strength: "Highest raw predictive F1, at the cost of slower sequential boosting & higher CPU.",
  },
  {
    model: "DecisionTreeClassifier",
    family: "Tree",
    primaryMetric: 0.815,
    secondaryMetric: 0.84,
    fitSeconds: 0.7,
    resourceCost: 0.18,
    params: "max_depth=5, min_samples_leaf=3",
    strength: "Ultra-fast fit & tiny memory footprint with direct human-readable splits.",
  },
  {
    model: "LogisticRegression",
    family: "Linear",
    primaryMetric: 0.788,
    secondaryMetric: 0.825,
    fitSeconds: 0.35,
    resourceCost: 0.1,
    params: "C=1.0, max_iter=700",
    strength: "Sub-second deterministic baseline ideal when speed & resource efficiency dominate.",
  },
  {
    model: "SVC (RBF)",
    family: "Kernel",
    primaryMetric: 0.864,
    secondaryMetric: 0.879,
    fitSeconds: 3.1,
    resourceCost: 0.54,
    params: "C=1.0, probability=True",
    strength: "Strong smooth decision margin on medium tabular datasets.",
  },
];

export const PLAYGROUND_REGRESSION: PlaygroundCandidate[] = [
  {
    model: "GradientBoostingRegressor",
    family: "Boosting",
    primaryMetric: 4120, // RMSE
    secondaryMetric: 0.946, // R2
    fitSeconds: 7.4,
    resourceCost: 0.86,
    params: "n_estimators=100, max_depth=3",
    strength: "Lowest held-out RMSE with high compute intensity.",
  },
  {
    model: "RandomForestRegressor",
    family: "Ensemble",
    primaryMetric: 4480,
    secondaryMetric: 0.931,
    fitSeconds: 4.1,
    resourceCost: 0.65,
    params: "n_estimators=100, max_depth=10",
    strength: "Balanced non-linear variance reduction and mid-range training cost.",
  },
  {
    model: "PolynomialRegression (d=2)",
    family: "Basis",
    primaryMetric: 5250,
    secondaryMetric: 0.892,
    fitSeconds: 0.45,
    resourceCost: 0.16,
    params: "degree=2, include_bias=False",
    strength: "Captures smooth quadratic trends with sub-second closed-form solve.",
  },
  {
    model: "DecisionTreeRegressor",
    family: "Tree",
    primaryMetric: 5890,
    secondaryMetric: 0.864,
    fitSeconds: 0.6,
    resourceCost: 0.19,
    params: "max_depth=5, min_samples_leaf=3",
    strength: "Very fast piecewise step approximation with low RAM overhead.",
  },
  {
    model: "LinearRegression",
    family: "Linear",
    primaryMetric: 6740,
    secondaryMetric: 0.818,
    fitSeconds: 0.2,
    resourceCost: 0.08,
    params: "default OLS",
    strength: "Minimal resource baseline when latency and simplicity outweigh non-linear error.",
  },
];
