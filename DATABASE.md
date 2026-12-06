# PostgreSQL and workspace access

The app applies the SQL migrations in one PostgreSQL transaction at backend startup. Studio requires sign-in. Legacy guest reports are retained, and legacy experiments can have an empty dataset reference.

| Object | Purpose |
| --- | --- |
| users and sessions | Salted password hashes and expiring hashed session tokens |
| datasets | Owner-scoped CSV metadata and SHA-256 fingerprints |
| experiment_test_metrics | Numeric held-out scores keyed by experiment and metric name |
| dataset_run_metrics | Relational view for comparing repeat runs on the same dataset |
| experiments and trials | Run summary and trial-level validation metrics, configurations and decisions |
| model_artifacts | Pipeline and export files, their sizes and the winning trial reference |
| predictions | Prediction timestamp and batch size |
| audit_logs | Creation and status events partitioned by UTC month |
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
  EXPERIMENTS ||--o{ MODEL_ARTIFACTS : exports
  DATASETS ||--o{ DATASET_VERSIONS : versions
  DATASET_VERSIONS o|--o{ EXPERIMENTS : supplies
  DATASET_VERSIONS ||--o{ DATASET_COLUMNS : describes
  DATASET_VERSIONS ||--o| DATASET_PROFILES : profiles
  TRIALS ||--o{ TRIAL_METRICS : measures
  EXPERIMENTS ||--o{ EXPERIMENT_STATUS_HISTORY : transitions
  EXPERIMENTS ||--o| AGENT_RUNS : executes
  AGENT_RUNS ||--o{ AGENT_OBSERVATIONS : observes
  AGENT_OBSERVATIONS ||--o| AGENT_DECISIONS : explains
  KNOWLEDGE_RULES ||--o{ AGENT_DECISIONS : governs
  USERS ||--o{ USER_ROLES : receives
  ROLES ||--o{ USER_ROLES : grants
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

A composite foreign key on owner and dataset ID prevents an experiment from referencing another account's dataset. Dataset registration and experiment creation commit together. Each finished trial and its observations commit independently. Final report, artifact metadata, terminal status and held-out metrics commit in one transaction. The saved JSON report remains available for full output such as the confusion matrix. Existing numeric test scores are backfilled from saved reports. Older runs keep an empty dataset reference because their original CSV hash is unavailable.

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

## Versions, activity and recovery

A training request can include an existing owned dataset ID in the optional multipart field `dataset_id`. New bytes create the next version under that dataset. Omitting the field starts or reuses a dataset by owner and exact file hash. A row lock serializes numbering within a dataset. Each version links its logical root to a deduplicated content record. Profiling stores column order, type, distinct and missing counts, and total duplicate rows. The original CSV stays with the uploader.

The owner-scoped `GET /api/experiment-activity` endpoint includes queued, running, failed and completed runs. The existing history endpoint returns completed reports for Studio. A PostgreSQL session lock identifies the active worker. Startup marks abandoned work as failed when it can acquire that lock. Training still runs in the request worker. Each agent trial records its measured validation metrics, selected parameters and versioned rule. Grid and random searches retain their trials separately. Historical data is backfilled only from saved reports. Historical completion timestamps, old file checksums and unobserved transitions remain unknown.

Versioned migrations run once under a transaction-level advisory lock. The migration account needs DDL privileges. For restricted SQL access grant access only to required parent tables and invoker views. Direct grants on partition children and the cross-workspace materialized aggregate are reserved for administrators. Application roles in `user_roles` are separate from PostgreSQL login roles. Account creation grants only the user role.

Audit events route by UTC month. The default partition accepts events beyond scheduled partitions. Call `create_audit_partition` before each new month. If that range already has rows in the default partition, move them within a maintenance transaction before attaching the new partition.

For recovery, stop API writes, restore the custom-format backup into a **new empty database** with `pg_restore --exit-on-error --single-transaction -d modelmind_recovery <backup.dump>`, and pair it with the matching artifact directory. Compare experiment and audit counts before switching connections. To run the pre-upgrade release, use the pre-upgrade code with the restored database. Starting the upgraded backend will apply migrations again.

Database demonstration queries:

```sql
SELECT status, count(*) FROM experiment_summary GROUP BY status;
SELECT experiment_id, previous_status, new_status, changed_at
FROM experiment_status_history ORDER BY id DESC LIMIT 12;
SELECT reason, count(*) FROM agent_activity_summary GROUP BY reason;
SELECT dataset_id,version_number,primary_metric,metric_value FROM dataset_run_metrics
WHERE metric_name=primary_metric ORDER BY created_at DESC;
SELECT tableoid::regclass AS audit_partition,count(*) FROM audit_logs GROUP BY tableoid;
```

## Interactive administration

Open `/admin` with an administrator account. Section, schema table, highlighted column,
record search, experiment status, dataset filter and page number live in the URL.
For example, `/admin?section=schema&table=experiments` opens the experiment schema.
Use the dataset Runs link to inspect experiments for that dataset.

The dashboard reads from four administrator-authorized API routes.

| Route under /api/admin | Source and behavior |
| --- | --- |
| /overview | Exact all-time counts from users, datasets, experiments, trials and model_artifacts. The table count includes ordinary and partitioned tables in the current schema, excluding partition children. Database size is measured with pg_database_size. Status totals group experiment records by their stored status. |
| /records/{kind} | Allowlisted user, dataset, experiment, trial, artifact and audit metadata. Searches and experiment filters execute on the server. Each page contains up to 25 records. Dataset version and run counts are derived from dataset_versions and experiments. |
| /schema | Column types, nullability, key membership, indexes, security flags and ordered foreign-key column pairs from PostgreSQL catalogs. Follow a foreign-key link to highlight its referenced column. |
| /query-plan | Runs EXPLAIN ANALYZE with JSON output for the predefined latest-experiments SELECT. Times describe this invocation. |

Data is fetched when a section opens. Returning to a visited view displays its cached
result during revalidation. Refresh updates the current view. The original
`/api/admin/database` endpoint remains available for earlier clients.
