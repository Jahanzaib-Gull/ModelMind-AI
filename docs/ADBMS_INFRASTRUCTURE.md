# ADBMS Infrastructure: ModelMind AI

## 1. Purpose and scope

This document describes the database-management infrastructure of ModelMind AI for an Advanced Database Management Systems (ADBMS) project. It covers the relational data model, the PostgreSQL/Citus topology, sharding and colocation, database request paths, security boundaries, operations, failure modes, and demonstrations that can be used to explain distributed query processing.

The repository contains two database deployment modes:

1. **Single-node PostgreSQL** — the standard application migrations, suitable for local development and managed PostgreSQL providers.
2. **Citus distributed PostgreSQL** — a Citus coordinator and two worker nodes, configured by `docker-compose.citus.yml` and the SQL files under `citus/`.

These modes are alternatives for a given application deployment. Installing Citus in a separate cluster does not make an application using another PostgreSQL database distributed; the backend must connect to the Citus coordinator.

## 2. Deployment status snapshot

The following reflects deployment evidence shared during setup on December 27, 2026; it is not a claim that the Citus cluster is currently deployed:

| Component | Observed deployment | Database implications |
|---|---|---|
| Frontend | Vercel | Next.js web application |
| API | Render | FastAPI service; its startup logs showed successful database initialization |
| Database | Supabase Session Pooler | Health response was `{"status":"ready","citus":false}` |
| Citus coordinator and workers | Not observed in the live deployment | The live application was using single-node PostgreSQL, not Citus |

The repository's Citus Docker Compose stack is a separate, available deployment path. To make the live application distributed, deploy the Citus cluster and point the backend and ML worker at its coordinator. The coordinator must be reachable from those services; worker nodes should remain private.

## 3. System topology

### 3.1 Citus-capable application topology

```mermaid
flowchart LR
    Browser["Browser"]
    Frontend["Next.js frontend"]
    API["FastAPI API"]
    JobWorker["Standalone ML job worker"]
    Pool["psycopg connection pool"]

    subgraph Citus["PostgreSQL + Citus"]
        Coord["Coordinator\nmetadata + query router"]
        Worker1["Worker 1\nshards"]
        Worker2["Worker 2\nshards"]
        Coord --> Worker1
        Coord --> Worker2
    end

    ObjectStorage["Artifact storage\nlocal volume or S3-compatible"]

    Browser --> Frontend
    Frontend -->|"HTTPS / same-origin API proxy"| API
    API --> Pool
    JobWorker --> Pool
    Pool --> Coord
    API --> ObjectStorage
    JobWorker --> ObjectStorage
```

### 3.2 Component responsibilities

| Component | Responsibility |
|---|---|
| Next.js frontend | Public pages, Studio, admin console, API client |
| FastAPI API | Authentication, dataset endpoints, experiments, predictions, admin/cluster inspection |
| Embedded or standalone ML worker | Executes queued experiments and writes trials, status, and model outputs |
| PostgreSQL connection pool | Reuses API/worker database connections through psycopg |
| Citus coordinator | PostgreSQL endpoint for the application; stores distribution metadata and plans/routes distributed queries |
| Citus workers | Store and execute operations against assigned shard placements |
| Artifact storage | Stores uploaded datasets and model/export files; local storage or S3-compatible storage is supported |

The ML compute worker is an application process, not a Citus database worker. Citus workers store database shards; they do not train scikit-learn models.

## 4. Physical and logical distribution

The Compose configuration creates one coordinator and two Citus worker containers on one Docker bridge network:

| Service | Internal address | Host exposure in Compose | Role |
|---|---|---|---|
| `coordinator` | `coordinator:5432` | `127.0.0.1:5433` | Citus coordinator |
| `worker-1` | `worker-1:5432` | None | Database shard worker |
| `worker-2` | `worker-2:5432` | None | Database shard worker |
| `backend` | `backend:8000` | `127.0.0.1:8000` | FastAPI |
| `worker` | Internal container | None | Standalone ML job worker |
| `frontend` | `frontend:3000` | `127.0.0.1:3000` | Next.js production server |
| `citus-init` | One-shot container | None | Registers nodes, installs schema, verifies cluster |

The three PostgreSQL containers are separate database processes, but Compose runs them on the same Docker host. This demonstrates Citus coordination, shards, placement, and distributed query plans; it is **not** multi-region hosting, independent physical hosts, or high availability. A host failure stops the entire demo cluster.

## 5. Data model

### 5.1 Core entity relationships

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : owns
    USERS ||--o{ USER_ROLES : assigned
    USERS ||--o{ DATASETS : owns
    DATASETS ||--o{ DATASET_VERSIONS : versions
    DATASET_VERSIONS ||--o{ DATASET_COLUMNS : describes
    DATASET_VERSIONS ||--o| DATASET_PROFILES : profiles
    DATASETS ||--o{ EXPERIMENTS : used_by
    EXPERIMENTS ||--o{ TRIALS : evaluates
    EXPERIMENTS ||--o| EXPERIMENT_JOBS : schedules
    EXPERIMENTS ||--o{ AGENT_RUNS : records
    EXPERIMENTS ||--o{ MODEL_ARTIFACTS : produces
    EXPERIMENTS ||--o{ PREDICTIONS : tracks
    TRIALS ||--o{ AGENT_OBSERVATIONS : observes
    AGENT_RUNS ||--o{ AGENT_OBSERVATIONS : contains
    AGENT_OBSERVATIONS ||--o{ AGENT_DECISIONS : informs
    KNOWLEDGE_RULES ||--o{ AGENT_DECISIONS : explains
```

The diagram shows declared ownership/foreign-key relationships, not every logical lookup: `trials.model` matches `algorithm_configurations.code` by convention, but the Citus schema does not declare that as a foreign key. Citus `audit_logs.experiment_id` is also an audit identifier rather than a declared foreign key.

### 5.2 Table responsibilities

| Table/group | Purpose |
|---|---|
| `users`, `sessions`, `roles`, `user_roles` | Local authentication, hashed session tokens, and role-based admin access |
| `datasets` | Per-owner dataset identity, filename, content hash, and CSV dimensions |
| `dataset_versions` | Logical dataset history, immutable content references, and version number |
| `dataset_columns`, `dataset_profiles` | Per-version column statistics, missing-value counts, duplicate counts, and profile time |
| `experiments` | Experiment report, ownership, dataset reference, lifecycle status, timestamps, failure reason |
| `trials`, `trial_metrics` | Candidate model results and extracted utility, timing, and evaluation metrics; `trial_metrics` is in the standard PostgreSQL schema, while Citus uses `experiment_test_metrics` for held-out metrics |
| `agent_runs`, `agent_observations`, `agent_decisions` | Search strategy, observed metrics, selected model/parameters, and explainability |
| `experiment_jobs` | Persistent queue state, progress, attempts, worker heartbeat, and cancellation request |
| `experiment_test_metrics` | Held-out test metrics, separate from tuning/validation metrics |
| `model_artifacts`, `predictions` | Artifact metadata/checksums and prediction run metadata |
| `audit_logs`, `experiment_status_history` | Audit events and allowed experiment status transitions |
| `algorithm_configurations`, `knowledge_rules` | Small model catalog/rule data used for joins and explanation |
| `schema_migrations` | Applied application migration names and timestamps |

CSV contents and model binaries are stored through the artifact storage abstraction rather than as database BLOBs. Dataset metadata, experiment results, queue state, ownership, and artifact checksums are stored in PostgreSQL.

## 6. Citus table placement strategy

The schema deliberately divides tables into three classes.

### 6.1 Local tables: coordinator only

Authentication and global uniqueness remain local:

- `users`
- `sessions`
- `roles`
- `user_roles`
- `schema_migrations`

Local user and session lookups avoid distributing authentication identities and session-token uniqueness across shards.

### 6.2 Reference tables: replicated lookup data

Small, read-mostly tables are replicated to workers:

- `algorithm_configurations`
- `knowledge_rules`

This lets a worker execute joins with these lookups without fetching a copy from the coordinator for every distributed query.

### 6.3 Hash-distributed tenant tables

Application data is hash-sharded on `owner_name` and colocated with the `datasets` anchor:

- `datasets`
- `dataset_versions`
- `dataset_columns`
- `dataset_profiles`
- `experiments`
- `trials`
- `agent_runs`
- `agent_observations`
- `agent_decisions`
- `experiment_test_metrics`
- `experiment_jobs`
- `predictions`
- `model_artifacts`
- `audit_logs`

The project configuration expects 32 shards per distributed table and registers two workers. Citus assigns shard placements across the workers. The exact live shard count and placements should be read from `pg_dist_partition`, `pg_dist_shard`, and `pg_dist_placement`, not inferred from a diagram.

### 6.4 Why `owner_name` is the distribution key

1. Most application reads and writes are scoped to one authenticated owner.
2. A predicate on `owner_name` lets Citus route tenant work to the shard containing that owner's rows.
3. Related tables use the same distribution key and colocation group, so owner-scoped joins can run on one worker.
4. More owners can hash across shard ranges, helping distribute tenant data and workload.

Because Citus must enforce uniqueness and foreign keys within a distributed shard, distributed primary keys, unique indexes, and inter-table foreign keys include `owner_name`. A global unique constraint on a non-distribution key is generally not available for these distributed tables; globally unique authentication identifiers stay in local tables.

## 7. Query processing and ADBMS concepts

### 7.1 Single-tenant lookup

```sql
SELECT id, status, report
FROM experiments
WHERE owner_name = 'alice'
ORDER BY created_at DESC;
```

The coordinator hashes `alice`, identifies the owning shard, sends the query to its worker, and returns the result. This avoids scanning every worker when the distribution key is present.

### 7.2 Colocated join

```sql
SELECT e.id, t.model, t.utility_score
FROM experiments AS e
JOIN trials AS t
  ON (t.owner_name, t.experiment_id) = (e.owner_name, e.id)
WHERE e.owner_name = 'alice';
```

Both tables are colocated by `owner_name`; Citus can send the join to the worker holding that owner's matching shards rather than moving all trial rows to the coordinator.

### 7.3 Reference-table join

Joining trial model codes to `algorithm_configurations` uses a replicated reference table. Each worker can resolve the model label locally while processing its shard.

### 7.4 Global aggregation

```sql
SELECT model, count(*), avg(utility_score)
FROM trials
GROUP BY model;
```

Without a restrictive owner key, Citus may fan work out across multiple shards/workers, combine partial aggregates, and return a final result from the coordinator. This costs more network and coordinator work than a single-shard query.

### 7.5 Demonstration and verification

`citus/04_distributed_queries_demo.sql` uses a transaction and rolls it back. It demonstrates distributed `INSERT`, `UPDATE`, single-shard `SELECT`, a colocated join, a reference-table join, aggregation, and `EXPLAIN (ANALYZE, BUFFERS)`.

For a live inspection:

```sql
SELECT citus_version();

SELECT nodeid, nodename, nodeport, noderole, isactive, shouldhaveshards
FROM pg_dist_node
ORDER BY nodeid;

SELECT logicalrelid::text AS table_name,
       partmethod,
       colocationid,
       (SELECT count(*) FROM pg_dist_shard s
        WHERE s.logicalrelid = p.logicalrelid) AS shard_count
FROM pg_dist_partition AS p
ORDER BY table_name;
```

Use the admin console's Cluster/Citus view or `/api/admin/cluster` to inspect the connected database. It reads live Citus metadata and reports `single_node` when the API is connected to ordinary PostgreSQL.

## 8. Application-to-database request paths

### 8.1 Authentication and tenant isolation

1. The API validates the opaque session cookie by looking up its SHA-256 digest in `sessions`.
2. Password authentication stores a salted scrypt digest; the raw password is not stored.
3. A route obtains the authenticated username and uses `database.workspace(conn, username)` to set the transaction-local `modelmind.username` value.
4. Tenant queries include the owner key, and SQL RLS policies are defined for tenant tables in the application schema.
5. The coordinator routes distributed statements according to their distribution key.

**Deployment security check:** PostgreSQL superusers and roles with `BYPASSRLS` bypass row-level security. Compose defaults to a `postgres` database role. Before treating RLS as a production isolation boundary, use a dedicated least-privilege application role without `BYPASSRLS` and test policies using that exact role. Keep database administration credentials out of the public API runtime where practical.

### 8.2 Experiment job lifecycle

```text
CSV upload
  -> validate/profile CSV
  -> store source dataset in artifact storage
  -> write dataset/version + experiment + job rows transactionally
  -> ML worker claims queued job
  -> search models and record trials/progress
  -> persist fitted model artifact
  -> update experiment/job status and reports
  -> browser reads report, predictions, or export
```

The standalone worker is independent of the Citus database workers. `BACKGROUND_WORKER_MODE=standalone` disables backend-spawned ML execution when the separate worker container is used. The API and ML worker share the artifact volume in the Compose setup.

### 8.3 Connection pooling

The backend uses psycopg and optionally `psycopg_pool`. `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, and `PGPASSWORD` select the database endpoint. In the Compose Citus network, backend and ML worker connect to `coordinator:5432`; host-run local tools use the loopback-published coordinator port, normally `localhost:5433`.

Pool size should be bounded against the coordinator's `max_connections` and the total number of API/worker processes. Increasing web instances without reconsidering pool limits can exhaust the database connection budget.

## 9. Migration and initialization model

### 9.1 Standard PostgreSQL

At API startup, `database.initialize()` acquires an advisory transaction lock, creates `schema_migrations`, and applies unapplied SQL migrations in order. The current migration list includes base schema, analytics, datasets, design, activity, audit/security, job support, dataset metadata, and Citus job support. Applied files are recorded by migration filename.

### 9.2 Citus

The Compose `citus-init` one-shot service runs, in order:

1. `citus/01_register_workers.sql` — enables Citus, sets coordinator host, registers `worker-1` and `worker-2`.
2. `citus/02_citus_distribution.sql` — creates local, reference, and distributed application schema and distributes tenant tables.
3. `citus/03_verify_cluster.sql` — checks nodes, tables, placements, and a distributed query plan.

Afterward, backend initialization detects the Citus extension, records/skips local-only migrations owned by the Citus SQL schema, and applies the shared dataset-metadata/job-support migrations intended to work in Citus mode.

Run the Citus initializer before starting application services against a new cluster. Do not point a production database at a destructive/manual schema reset merely to rerun migrations.

## 10. Deployment and network boundaries

### 10.1 Local Docker Compose setup

From the repository root in PowerShell:

```powershell
Copy-Item .env.citus.example .env.citus
# Edit .env.citus locally and replace the example database password.
Copy-Item backend/.env.example backend/.env
docker compose -f docker-compose.citus.yml --env-file .env.citus up -d coordinator worker-1 worker-2
docker compose -f docker-compose.citus.yml --env-file .env.citus run --rm citus-init
docker compose -f docker-compose.citus.yml --env-file .env.citus up -d --build backend worker frontend
docker compose -f docker-compose.citus.yml --env-file .env.citus ps
```

Environment files contain secrets and must remain untracked. The root `.gitignore` excludes `.env` and `.env.*` files except example templates.

### 10.2 Public portfolio deployment with Citus

For an internet-accessible app while keeping database services private:

- Keep the frontend on Vercel if desired.
- Place the API, standalone ML worker, coordinator, and database workers on a host/network where the API and workers can reach the coordinator privately.
- Expose only an HTTPS API entry point through a reverse proxy or a same-origin frontend proxy.
- Do not publish PostgreSQL ports `5432`/`5433` to the public internet.
- Keep Citus worker ports and worker services internal.
- Store database passwords in the hosting provider's secret/environment settings, not in Git or client-side `NEXT_PUBLIC_*` variables.
- Use TLS for external API/database connections and restrict inbound SSH to known administrator IPs.
- Ensure the external API hostname, frontend origin, cookie settings, and CORS allowlist agree.

The current Compose file binds frontend, API, and coordinator host ports to `127.0.0.1`. This is safe for local host access but requires a reverse proxy or adjusted deployment networking to receive public web traffic. Do not change loopback bindings to `0.0.0.0` for database ports.

**Compose hardening before public production use:** the Citus containers set `POSTGRES_HOST_AUTH_METHOD=trust` for the internal cluster network. This is not a production-ready authentication policy. Use a private network, strong database authentication/TLS where appropriate, firewall rules, least-privilege application credentials, and review the Citus image/configuration before exposing any database endpoint.

## 11. Persistence, backup, and recovery

### 11.1 Persistent volumes

Compose defines separate named volumes for:

- Coordinator database data
- Worker 1 shard data
- Worker 2 shard data
- Shared backend/worker artifacts

`docker compose down` retains named volumes. `docker compose down -v` deletes them and destroys the persisted cluster and artifacts; do not run it unless intentionally rebuilding from scratch.

### 11.2 Backups

The coordinator dump contains application/catalog metadata, but a Citus backup must also preserve worker shard data. The repository guide provides per-node `pg_dump` examples. For a consistent backup:

1. Pause or quiesce writes/jobs.
2. Back up the coordinator database and each worker's shard database.
3. Back up artifacts separately (or ensure S3 versioning/backups are configured).
4. Record Citus version, image tags, migration state, and Compose configuration without secrets.
5. Periodically restore into a test cluster and run the health, table-distribution, and application smoke checks.

Never assume a database-only backup contains uploaded CSVs and model binaries.

### 11.3 Failure modes and recovery

| Failure | Expected impact | Recovery |
|---|---|---|
| API process unavailable | Web API requests fail; database data remains | Restart/replace API process and check logs |
| ML worker unavailable | Queued/running work may stall until worker recovery/stale-job logic runs | Restart worker; inspect job status/heartbeat |
| Citus worker unavailable | Queries touching shards placed on that worker can fail | Restore worker/container and verify shard placements |
| Coordinator unavailable | Application cannot route queries or connect | Restore coordinator from persistent volume/backup |
| Docker host/VM unavailable | All colocated containers become unavailable | Restore host, volumes, and external backups |
| Artifact volume lost | Model/CSV files may be missing even if DB rows remain | Restore volume or S3 objects and verify checksums |

Citus Community Edition in this setup does not provide automatic worker failover. Multiple containers on one host are not host-level redundancy.

## 12. Monitoring and verification

Useful signals:

- `/api/health`: API/database readiness and whether Citus is detected.
- `/api/admin/overview`: database version/size, application counts, pool state.
- `/api/admin/cluster`: coordinator, workers, Citus version, distributed tables, shard placements, database counters, and table sizes.
- `/api/admin/jobs`: queue status, worker ID, progress, attempts, and heartbeat.
- Docker health status and logs for coordinator, workers, init job, backend, and ML worker.
- PostgreSQL `pg_stat_database`, connection-pool metrics, disk capacity, and volume backup age.

Interpretation:

| Health/cluster result | Meaning |
|---|---|
| `status=ready`, `citus=false` | API can reach ordinary PostgreSQL; no distributed Citus cluster is active for this app |
| `status=ready`, `citus=true` | API can reach PostgreSQL with Citus extension enabled; inspect admin cluster output to verify registered workers and distributed tables |
| Citus enabled, zero/ inactive workers | Extension exists, but distributed operation is not ready; inspect node registration and worker health |
| Distributed table has no expected placements | Initialization/schema distribution is incomplete or placement needs repair |

## 13. Performance considerations

- Include `owner_name` in tenant-scoped filters and join conditions so the coordinator can route work to fewer shards.
- Keep related tenant tables colocated; avoid joins between tables with unrelated distribution keys.
- Avoid unnecessary global aggregations on high-cardinality tables; they fan out to multiple shards.
- Keep reference tables small and read-mostly.
- Choose shard count and worker count based on expected tenant volume, hardware, and operational overhead; 32 shards is a project demo default, not a universal production setting.
- Measure representative single-node and Citus workloads with `backend/benchmark_db.py`; compare the same data size/query patterns and include network/host topology in the report.
- Local Compose workers have near-zero network latency and share host resources. Their benchmark does not predict multi-host production performance.
- Database sharding distributes database work; it does not distribute CPU-heavy model training. Scale ML workers independently and monitor memory/CPU during model search.

## 14. ADBMS presentation / lab sequence

1. Explain the relational model and why tenant data is partitioned by `owner_name`.
2. Show local auth tables, reference tables, and hash-distributed tenant tables.
3. Query `pg_dist_node` to identify the coordinator and workers.
4. Query `pg_dist_partition`, `pg_dist_shard`, and `pg_dist_placement` to inspect distribution and placements.
5. Run the rollback-safe `citus/04_distributed_queries_demo.sql`.
6. Compare `EXPLAIN (ANALYZE, BUFFERS)` for a single-owner query, colocated join, and global aggregation.
7. Explain composite keys/foreign keys and why the distribution column is included.
8. Show the admin Cluster view and distinguish actual Citus metadata from single-node mode.
9. Discuss trade-offs: routing/colocation benefits versus shard constraints, coordinator dependence, operational cost, and lack of automatic failover.
10. State explicitly whether the presentation is using the local Compose cluster or the live cloud database.

## 15. Source map

| Concern | Repository source |
|---|---|
| Compose services, private bridge, ports, volumes | `docker-compose.citus.yml` |
| Worker registration | `citus/01_register_workers.sql` |
| Citus schema and distribution calls | `citus/02_citus_distribution.sql` |
| Cluster/node/shard verification | `citus/03_verify_cluster.sql` |
| Rollback-safe distributed query demo | `citus/04_distributed_queries_demo.sql` |
| Connection pool and migration runner | `backend/app/core/database.py` |
| Standard PostgreSQL schema/migrations | `backend/app/core/*.sql` |
| Admin cluster introspection | `backend/app/api/admin.py` |
| API, database, and ML worker flow | `docs/SYSTEM_ARCHITECTURE.md` |
| Table definitions and constraints | `docs/DATABASE_SCHEMA.md` |
| Sharding rationale and examples | `docs/DISTRIBUTION_AND_SHARDING.md` |
| Storage abstraction | `backend/app/services/storage.py` |
| Compose operations and backups | `docs/DOCKER_SETUP_GUIDE.md` |

