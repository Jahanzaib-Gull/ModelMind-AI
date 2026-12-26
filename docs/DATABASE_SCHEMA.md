# Database Schema

## Migration History

All migrations are applied automatically on backend startup via `database.py:initialize()`. An advisory lock prevents concurrent migration races.

| File | Purpose |
|---|---|
| `schema.sql` | Base `experiments` and `trials` tables |
| `analytics.sql` | `users`, `sessions`, `datasets`, `model_artifacts`, `audit_logs`, `experiment_test_metrics` |
| `datasets.sql` | `predictions` table |
| `001_design.sql` | RBAC, dataset versioning, experiment status tracking, agent tables |
| `002_activity.sql` | Audit triggers, views, activity logging |
| `003_audit_security.sql` | Audit log partitioning, Row Level Security policies |
| `004_jobs_and_citus_ready.sql` | Background job queue, algorithm_configurations reference table |

## Core Tables

### `users`
```sql
username        text PRIMARY KEY
salt            bytea NOT NULL
hash            bytea NOT NULL           -- scrypt hash
display_name    text
```

### `sessions`
```sql
token           text PRIMARY KEY         -- SHA-256 of raw cookie value
username        text → users
expires         timestamptz NOT NULL
```

### `datasets`
```sql
owner_name      text NOT NULL
id              uuid NOT NULL DEFAULT gen_random_uuid()
original_name   text NOT NULL
content_sha256  text NOT NULL            -- prevents duplicate uploads
byte_count      integer NOT NULL
row_count       integer NOT NULL
column_count    integer NOT NULL
created_at      timestamptz NOT NULL DEFAULT now()
```
Composite unique: `(owner_name, content_sha256)` — same file cannot be uploaded twice.

### `dataset_versions`
Links a logical dataset root to specific file content. Supports re-uploading a dataset with new data while keeping experiment history intact.
```sql
owner_name      text NOT NULL
id              uuid PRIMARY KEY
dataset_id      uuid → datasets(owner_name, id)   -- logical root
content_id      uuid → datasets(owner_name, id)   -- exact content
version_number  integer NOT NULL CHECK > 0
original_filename text NOT NULL
created_at      timestamptz
```

### `experiments`
```sql
owner_name      text NOT NULL
id              uuid NOT NULL
dataset_id      uuid → datasets
dataset_version_id uuid → dataset_versions
report          jsonb NOT NULL           -- full experiment report blob
status          text CHECK IN (pending/queued/running/completed/failed/cancelled)
created_at      timestamptz
started_at      timestamptz
finished_at     timestamptz
failure_reason  text
-- Generated columns (extracted from report jsonb):
target_column   text GENERATED ALWAYS AS (report->>'target') STORED
primary_metric  text GENERATED ALWAYS AS (report->>'metric') STORED
search_strategy text GENERATED ALWAYS AS (report#>>'{options,strategy}') STORED
experiment_name text GENERATED ALWAYS AS (report->>'experiment_name') STORED
```

### `trials`
```sql
owner_name      text NOT NULL
experiment_id   uuid → experiments(owner_name, id)
trial_number    integer NOT NULL
model           text NOT NULL
result          jsonb NOT NULL           -- full trial result
utility_score   double precision GENERATED ALWAYS AS ((result->>'utility')::float8) STORED
fit_seconds     double precision GENERATED ALWAYS AS ((result->>'seconds')::float8) STORED
PRIMARY KEY (owner_name, experiment_id, trial_number)
```

### `experiment_jobs`
Background compute job queue. One row per experiment.
```sql
owner_name      text NOT NULL
experiment_id   uuid PRIMARY KEY → experiments
dataset_storage_key text            -- file path on storage backend
status          text CHECK IN (pending/queued/running/completed/failed/cancelled)
worker_id       text                -- hostname-pid of executing worker
current_trial   integer DEFAULT 0
total_trials    integer DEFAULT 0
current_model   text                -- most recently started model
best_utility    double precision
cancel_requested boolean DEFAULT false
attempts        integer DEFAULT 0
max_attempts    integer DEFAULT 2
error_message   text
heartbeat_at    timestamptz         -- updated after each trial
```

### `model_artifacts`
```sql
owner_name      text NOT NULL
id              uuid PRIMARY KEY
experiment_id   uuid → experiments
filename        text NOT NULL
trial_number    integer
artifact_type   text DEFAULT 'trained_pipeline'
sha256          text
bytes           bigint
UNIQUE (owner_name, experiment_id, filename)
```

### `predictions`
```sql
owner_name      text NOT NULL
id              bigint GENERATED ALWAYS AS IDENTITY
experiment_id   uuid → experiments
artifact_id     uuid → model_artifacts
row_count       integer NOT NULL
created_at      timestamptz
```

### `algorithm_configurations` (reference table)
```sql
code            text PRIMARY KEY
task            text CHECK IN ('classification','regression')
display_name    text
max_training_rows integer         -- NULL = no limit
requires_numeric_only boolean
hyperparameter_space jsonb
notes           text
```

### `audit_logs`

In single-node mode, the standard migrations partition monthly audit logs. The dedicated Citus schema currently uses a non-partitioned distributed `audit_logs` table to avoid partition/distribution incompatibilities:
```sql
id              bigint GENERATED ALWAYS AS IDENTITY
experiment_id   uuid
action          text NOT NULL     -- e.g. 'experiment.created', 'experiment.deleted'
created_at      timestamptz       -- partition key
```
Monthly partitions are created automatically (`audit_logs_YYYY_MM`). A default partition catches any rows outside created partitions.

## Row Level Security

RLS is enforced on all tenant tables. The workspace is set per-request:
```sql
SELECT set_config('modelmind.username', $username, true)
```

Policies:
- `datasets`, `dataset_versions`: `owner_name = current_setting('modelmind.username', true)`
- `experiments`: `owner_name = current_setting('modelmind.username', true)`
- `trials`, `model_artifacts`, `predictions`, etc.: `EXISTS (SELECT 1 FROM experiments e WHERE e.id = experiment_id)`

## Key Views

| View | Purpose |
|---|---|
| `experiment_summary` | Per-experiment summary with trial count |
| `ranked_models` | Trials ranked by utility within each experiment |
| `agent_activity_summary` | Agent decisions with knowledge rules |
| `user_workspace_summary` | Per-user run statistics |
| `model_artifact_inventory` | Artifacts with owner context |
| `dataset_run_metrics` | Dataset → experiment → metric flattened view |

## Status Transitions

```
queued → running → completed
queued → cancelled
running → failed
running → cancelled
pending → queued (background worker flow)
```

The `track_status()` trigger enforces valid transitions. Invalid transitions raise an exception.
