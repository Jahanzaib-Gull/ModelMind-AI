# ModelMind AI — Technical Report

## Workflow

```mermaid
flowchart TD
    A["Upload CSV and select target"] --> B["Recommend task and metric"]
    B --> C["Split into training, validation and test"]
    C --> D["Train candidate and measure validation utility"]
    D --> E{"Budget left?"}
    E -->|Yes| D
    E -->|No| F["Refit winner on training and validation"]
    F --> G["Evaluate test and save experiment"]
```

The API infers classification for categorical or low-cardinality targets, with a manual override. It removes exact duplicates and unlabeled rows, imputes missing values, scales numeric features, and encodes categories through a fitted pipeline.

Agent search samples eligible model families and explores neighboring hyperparameters using the best observed family utility. Grid uses the same bounded candidate pool in its defined order. Random samples from the same pool with a fixed seed. Utility combines normalized validation performance and a fit-time penalty. The time budget is checked between trials. The final holdout is independent of model ranking. Permutation importance is calculated on validation rows before final refit.

Classification supports logistic regression, decision trees, random forests, KNN, gradient boosting, SVM and Gaussian Naive Bayes. Regression supports linear regression, decision trees, random forests, KNN, gradient boosting, SVR and polynomial regression. SVM is skipped on larger datasets and polynomial regression is limited to small numeric feature spaces.

## Persistence and scope

PostgreSQL stores experiments and related trials with a foreign key. A transaction commits them together. Server-generated Joblib files hold fitted models. This build supports a local guest workspace and private account histories. Sessions, ownership checks and PostgreSQL policies protect private experiment access through the API. Hosted deployment would additionally require operational controls and isolated training workers.

## Verification checklist

| Check | Expected result |
| --- | --- |
| API health with PostgreSQL running | ready |
| Inspect and analyze classification CSV | column profile and classification metric |
| Train classification | validation leaderboard, macro metrics and confusion matrix |
| Train regression | RMSE, MAE, MSE and R² |
| Predict with missing feature column | validation error listing the missing feature |
| Compare same budget across strategies | saved reports suitable for benchmarking |
| Reopen history and export | ranking, configuration and model download |
| Run npm.cmd run build | TypeScript check and Next.js production build |

Record measured results from your machine before using them in a report or presentation.

## Completed evaluation

Six runs on two synthetic datasets exercised registration, session access, task detection, training, PostgreSQL persistence, prediction and model/PDF export. DEMO.md describes the test conditions; benchmarks.csv records measured scores and timings. Search is bounded by time and trials, with optional no-improvement stopping after initial family exploration.
