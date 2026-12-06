# PostgreSQL and workspace access

The app applies the SQL migrations in one PostgreSQL transaction at backend startup. Studio requires sign-in. Legacy guest reports are retained, and legacy experiments can have an empty dataset reference.

| Object | Purpose |
| --- | --- |
| users and sessions | Salted password hashes and expiring hashed session tokens |
| datasets | Owner-scoped CSV metadata and SHA-256 fingerprints |
| experiment_test_metrics | Numeric held-out scores keyed by experiment and metric name |
| dataset_run_metrics | Relational view for comparing repeat runs on the same dataset |
| experiments and trials | Run summary and trial-level validation metrics, configurations and decisions |
| model_artifacts | Trained pipeline filename for each experiment |
| predictions | Prediction timestamp and batch size |
| audit_logs | Experiment creation events written by a trigger |
| ranked_models | Window-function ranking for every experiment |
| family_performance | Materialized aggregate for offline analysis |

```mermaid
erDiagram
  USERS ||--o{ SESSIONS : authenticates
  USERS ||--o{ DATASETS : owns
  USERS o|--o{ EXPERIMENTS : owns
  DATASETS o|--o{ EXPERIMENTS : supplies
  EXPERIMENTS ||--o{ EXPERIMENT_TEST_METRICS : measures
  EXPERIMENTS ||--o{ TRIALS : evaluates
  EXPERIMENTS ||--|| MODEL_ARTIFACTS : exports
  EXPERIMENTS ||--o{ PREDICTIONS : predicts
  EXPERIMENTS ||..o{ AUDIT_LOGS : records
```

Run these administrative queries in pgAdmin Query Tool on modelmind.

```sql
SELECT experiment_id, model, utility
FROM ranked_models WHERE rank = 1;

CALL refresh_model_analytics();
SELECT * FROM family_performance ORDER BY mean_utility DESC;
```

API access checks explicitly compare experiment ownership for history, export and prediction. PostgreSQL also has an owner-based row policy on experiments. Database superusers and table owners normally bypass row policies. Use a separate restricted application role and review all table and view grants before deploying a shared hosted service. The server stores model files under backend/artifacts; back up that folder along with PostgreSQL.


## Dataset integrity and repeat-run analysis

Each completed training run links to a dataset record. A unique key on owner and CSV hash reuses the dataset record for identical bytes uploaded by the same account. Different accounts get their own records. The experiment report retains the filename supplied for that particular run. The dataset catalog stores metadata and a hash, so it cannot reproduce the original CSV by itself.

A composite foreign key on owner and dataset ID prevents an experiment from referencing another account's dataset. Dataset registration, the experiment, trial rows, audit and artifact metadata, and numeric test metrics commit together. The saved JSON report remains available for full output such as the confusion matrix. Existing numeric test scores are backfilled from saved reports. Older runs keep an empty dataset reference because their original CSV hash is unavailable.

After running the same CSV more than once, compare results as a database administrator.

```sql
SELECT original_name, experiment_id, metric_value, created_at
FROM dataset_run_metrics
WHERE dataset_id = '<dataset-uuid>'
  AND metric_name = primary_metric
ORDER BY created_at DESC;

EXPLAIN (ANALYZE, BUFFERS)
SELECT id, created_at
FROM experiments
WHERE owner_name = '<username>' AND dataset_id = '<dataset-uuid>'
ORDER BY created_at DESC;
```

On a small demo database, the planner may choose a sequential scan even when an index exists.
