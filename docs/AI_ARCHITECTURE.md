# AI Architecture — Autonomous ML Optimization Agent

## Overview

ModelMind AI implements an autonomous search agent that explores a bounded state space of machine learning algorithms and hyperparameter configurations to identify a high-performing model for a user's dataset. The agent operates without human intervention during a run and uses prior evaluation results to guide subsequent decisions.

## AI Workflow

```mermaid
flowchart TD
    Upload["User uploads labeled CSV\nand selects target column"]
    Inspect["Dataset Analysis\n• Type inference\n• Missing value detection\n• Duplicate detection\n• Feature categorization"]
    Identify["Problem Identification\n• Classification vs Regression\n• Class balance check\n• Metric selection"]
    Preprocess["Feature Preprocessing\n• Median imputation (numeric)\n• Constant imputation (categorical)\n• StandardScaler\n• OneHotEncoder (max 25 categories)"]
    Split["Data Splitting\n• 70% train\n• 15% validation\n• 15% held-out test"]
    Agent["AI Search Agent\n• State: pool of (family, config) pairs\n• Opening: sample each family first\n• Exploitation: pick neighbor of best family\n• Utility = performance − cost_weight × fit_time"]
    Train["Train candidate\non x_train"]
    Eval["Evaluate on x_val\nRecord utility score"]
    Record["Record trial result\nUpdate agent state"]
    Budget{"Budget\nexhausted?"}
    Refit["Refit best model\non train + val"]
    Test["Evaluate on held-out test set\nCompute final metrics"]
    Explain["Explainability\n• Feature importance (permutation)\n• Learned parameters\n• Search trace with reasons"]
    Export["Save experiment\nand .joblib artifact"]

    Upload --> Inspect --> Identify --> Preprocess --> Split
    Split --> Agent --> Train --> Eval --> Record --> Budget
    Budget -- No --> Agent
    Budget -- Yes --> Refit --> Test --> Explain --> Export
```

## State-Space Search

The search space is a finite set of `(family_index, config_index)` pairs derived from the algorithm catalog in `models.py`. For each family (e.g., Random Forest), several hyperparameter configurations are enumerated.

### Agent Strategy

The agent maintains:
- `pool`: remaining unvisited `(family, config)` pairs.
- `best_by_family`: best-scoring configuration observed per family.
- `stale`: count of trials without global utility improvement.

**Opening phase**: The agent opens with one configuration from each eligible family. For imbalanced datasets or training sets of at least 3,500 rows, the opening order begins with Decision Tree, Random Forest, and Linear/Logistic Regression, followed by the remaining families.

**Exploitation phase**: For each subsequent trial, the agent selects the candidate with the highest priority, defined by:
1. Whether the proposed config differs from the family's best by exactly one hyperparameter (neighbor exploration).
2. The current best utility for that family.
3. Negated Hamming distance to the best config (prefers small changes).

This implements a local search heuristic: exploit the most promising family while preferring minimal parameter changes. It is similar in spirit to a hill-climbing algorithm guided by previous observations.

**Stopping conditions**:
- Trial budget reached (`trials` parameter, max 40).
- Time budget reached (`seconds` parameter, max 300).
- No utility improvement for `patience` consecutive trials (optional).

### Grid Strategy

Visits all `(family, config)` pairs in their predefined order. No learning from prior results.

### Random Strategy

Visits `(family, config)` pairs in random order (seed 42 for reproducibility).

**Key distinction from GridSearchCV / RandomizedSearchCV**: The agent uses prior evaluation results to decide which configuration to try next. Grid and random are provided for comparison. The agent is not a renamed wrapper around scikit-learn search utilities.

## Algorithm Catalog

Defined in `models.py` and stored in the `algorithm_configurations` reference table:

### Classification
| Algorithm | Hyperparameter Space |
|---|---|
| Logistic Regression | C ∈ {0.1, 1, 10}, class_weight |
| Decision Tree | max_depth ∈ {5, 10, None}, min_samples_leaf ∈ {1, 3} |
| Random Forest | n_estimators ∈ {50, 100, 200}, max_depth ∈ {5, 10, 20} |
| K-Nearest Neighbors | n_neighbors ∈ {5, 9, 15}, weights |
| Gradient Boosting | n_estimators ∈ {50, 100}, max_depth ∈ {2, 3} |
| SVM (SVC) | C ∈ {0.1, 1, 10} — only for ≤3,500 training rows |
| Gaussian Naive Bayes | var_smoothing ∈ {1e-9, 1e-8, 1e-7} |

### Regression
| Algorithm | Hyperparameter Space |
|---|---|
| Linear Regression | (none — baseline) |
| Ridge | alpha ∈ {0.1, 1.0, 10.0, 100.0} |
| Decision Tree | max_depth, min_samples_leaf |
| Random Forest | n_estimators, max_depth |
| K-Nearest Neighbors | n_neighbors, weights |
| Gradient Boosting | n_estimators, max_depth |
| SVR | C ∈ {0.1, 1, 10} — only for ≤3,500 rows |
| Polynomial Regression | degree ∈ {2, 3} — only for ≤10 numeric features |

## Feature Preprocessing Pipeline

Built via `datasets.py` and `models.py`:

```
Input CSV
  → remove rows with missing target
  → remove duplicates
  → split target from features
  → ColumnTransformer:
      numeric columns → SimpleImputer(median) → StandardScaler
      categorical cols → SimpleImputer(constant='(missing)') → OneHotEncoder(max_categories=25)
  → estimator (from catalog)
```

The fitted pipeline is serialized to `{experiment_id}.joblib` and can be reloaded independently.

## Evaluation Metrics

### Classification
- Accuracy, Precision (macro), Recall (macro), F1 (macro), ROC-AUC
- Confusion matrix
- For imbalanced datasets, F1 is the primary optimization target.

### Regression
- RMSE, MAE, MSE, R²

### Utility Score
```
utility = (1 - cost_weight) × performance − cost_weight × fit_seconds / (1 + fit_seconds)
```
Where `performance` = metric value (normalized for regression tasks). Default `cost_weight = 0.15`.

## Cross-Validation

Optional: when `cv_folds ≥ 2`, the agent computes `cross_val_score` on `x_train` using `StratifiedKFold` (classification) or `KFold` (regression). The CV mean is used in place of the single validation split score for utility calculation if available.

## Explainability

Each completed experiment stores:
- Full ranked trial list with model, parameters, validation scores, utility, fit time, and selection reason.
- Permutation feature importances (computed on validation set).
- Learned linear parameters (coef_, intercept_) where applicable.
- Stop reason (exhausted budget / time / patience).
- Agent decisions table linking each trial to the knowledge rule that guided selection.
- `algorithm_configurations` reference table explains each algorithm's purpose and constraints.

## Background Execution

The backend supports both an embedded daemon worker and a separate `worker.py` process. The queue (`experiment_jobs`) records progress incrementally, and each trial callback updates `current_trial`, `current_model`, and `best_utility`. The cancel flag is checked cooperatively before each trial. Set `BACKGROUND_WORKER_MODE=embedded` for the daemon mode or `standalone` for a separate worker; the Docker Compose deployment starts a dedicated worker container.

The API exposes background submission, status polling, and cancellation endpoints. The current Studio UI still submits training through the synchronous `/api/experiments` endpoint; the `/api/experiments/jobs` background flow is available for API clients and the standalone worker.
