# ModelMind AI — Complete File Guide

## Purpose

This document explains every project-level source, configuration, migration, test, documentation, sample, and runtime file in ModelMind AI. Dependencies such as `backend/.venv/`, `frontend/node_modules/`, Git metadata, and generated Next.js caches are excluded because they are reproducible environment content rather than project source.

## 1. Root Files

| File | Responsibility |
|---|---|
| `README.md` | Main setup, demo, project-layout, and sign-in instructions. |
| `IMPLEMENTATION_STATUS.md` | Implementation and verification report describing completed features and remaining work. |
| `.gitignore` | Excludes secrets, virtual environments, build output, artifacts, and local presentation files. |
| `.env.citus` | Local Citus credentials and cluster settings; secret/local configuration, not committed. |
| `.env.citus.example` | Safe template for Citus PostgreSQL credentials and port. |
| `docker-compose.citus.yml` | Starts frontend, backend, standalone worker, Citus coordinator, two Citus workers, and cluster initialization. |
| `start-citus.ps1` | Windows helper script that validates Docker, loads `.env.citus`, starts the cluster, and prints verification commands. |
| `samples/classification.csv` | Demo binary-classification dataset. |
| `samples/regression.csv` | Demo house-price-style regression dataset. |
| `samples/prediction.csv` | Prediction-only CSV for testing inference on new rows. |

## 2. Backend

### Application Entry and Configuration

| File | Responsibility |
|---|---|
| `backend/Dockerfile` | Production Python 3.12 container for both FastAPI and the standalone worker. |
| `backend/.dockerignore` | Excludes virtual environments, caches, tests, and local artifacts from Docker build context. |
| `backend/.env` | Local PostgreSQL, OAuth, storage, worker, and CORS configuration. It is secret/local content and must not be committed. |
| `backend/.env.example` | Safe environment-variable template for local PostgreSQL, Google OAuth, object storage, and worker settings. |
| `backend/requirements.txt` | Python dependencies: FastAPI, Uvicorn, pandas, scikit-learn, psycopg, reporting, logging, system metrics, and boto3. |
| `backend/app/main.py` | Creates the FastAPI application, runs startup initialization, configures CORS and request middleware, adds security headers, and registers routers. |
| `backend/app/schemas.py` | Pydantic models for search options and task literals, including bounds for trials, seconds, patience, cost weight, and CV folds. |

### API Routers

| File | Responsibility |
|---|---|
| `backend/app/api/routes.py` | Dataset inspection/recommendation, experiment submission, synchronous and background training, history, status, cancellation, prediction, export, and deletion endpoints. |
| `backend/app/api/accounts.py` | Local registration/login/logout, scrypt password hashing, opaque sessions, profile/password operations, session revocation, Google OAuth PKCE flow, and account identity dependencies. |
| `backend/app/api/admin.py` | Administrator-only overview, Citus cluster status, job monitoring, schema inspection, and artifact/session cleanup endpoints. |

### Database Core

| File | Responsibility |
|---|---|
| `backend/app/core/database.py` | PostgreSQL environment parsing, pooled/direct connections, migration runner, workspace setting, data registration, experiment lifecycle, trial storage, history, and Citus mode detection. |
| `backend/app/core/logging_config.py` | JSON structured logging, request-ID propagation, log formatting, and secret redaction. |
| `backend/app/core/rate_limit.py` | Sliding-window in-process rate limiter used for login and registration protection. |

### Base and Incremental SQL

| File | Responsibility |
|---|---|
| `backend/app/core/schema.sql` | Initial experiments and trials schema used to bootstrap a new database. |
| `backend/app/core/analytics.sql` | Legacy-to-design analytics, users/sessions compatibility, audit tables, experiment ranking view, and materialized model analytics. |
| `backend/app/core/datasets.sql` | Dataset ownership, dataset-to-experiment relationships, test metrics, and dataset-run metric views. |
| `backend/app/core/001_design.sql` | Roles, user roles, dataset versions/profiles, experiment status history, trial metrics, agent tables, decisions, and audit/model metadata enhancements. |
| `backend/app/core/002_activity.sql` | Audit-on-status-change behavior and invoker-security activity/workspace views. |
| `backend/app/core/003_audit_security.sql` | Audit-log partitioning, partitions/default partition, RLS policies, and security-invoker model updates for the single-node schema. |
| `backend/app/core/004_jobs_and_citus_ready.sql` | Background experiment-job queue, pending status support, reference algorithm configurations, knowledge rules, and Citus-ready schema adjustments. |
| `backend/app/core/005_dataset_metadata.sql` | Tenant-scoped dataset-column/profile metadata and Citus distribution, with a backfill for existing single-node data. |
| `backend/app/core/006_citus_job_support.sql` | Tenant-scoped agent, metric, prediction, and artifact support tables used by background optimization jobs in both database modes. |

### ML and Supporting Services

| File | Responsibility |
|---|---|
| `backend/app/services/datasets.py` | CSV size/row/column limits, CSV parsing, missing-target handling, duplicate removal, task inference, feature categorization, and preprocessing inputs. |
| `backend/app/services/models.py` | Classification/regression estimator catalog, hyperparameter configurations, preprocessing pipeline, and fitted estimator construction. |
| `backend/app/services/search.py` | Agent/grid/random search, train/validation/test split, metrics, cross-validation, utility calculation, trial ranking, cancellation, feature importance, and final report generation. |
| `backend/app/services/jobs.py` | PostgreSQL-backed job claiming, execution, trial updates, cancellation, retries, heartbeat recovery, status payloads, and embedded worker spawning. |
| `backend/app/services/storage.py` | Local filesystem storage plus S3/MinIO-compatible object storage for datasets, models, and exports, with path-traversal protection. |
| `backend/app/services/reporting.py` | Report/PDF/ZIP export generation and export package metadata. |

### Backend Executables

| File | Responsibility |
|---|---|
| `backend/worker.py` | Standalone ML worker that initializes the database and repeatedly claims queued jobs. |
| `backend/benchmark_db.py` | Isolated ADBMS benchmark suite for inserts, reads, updates, aggregation, colocated joins, concurrency, shard placement, and query plans. |
| `backend/verify.py` | Live end-to-end integration checker that creates accounts, runs model searches, verifies exports and prediction isolation, and writes benchmark-style output. |
| `backend/predict.py` | Standalone script extracted into model exports; loads the serialized pipeline and writes `predictions.csv`. |
| `backend/train_model.py` | Standalone script extracted into model exports; refits the exported configuration on a compatible labeled CSV. |

### Backend Tests

| File | Responsibility |
|---|---|
| `backend/tests/test_api_and_db.py` | Auth, health, algorithms, background job lifecycle, prediction, export, and deletion integration tests. |
| `backend/tests/test_ml_pipeline.py` | CSV validation, catalog, search strategies, cross-validation, cancellation, and ML behavior tests. |
| `backend/tests/test_storage_and_security.py` | Storage lifecycle, traversal protection, S3 configuration, rate limiting, and secret-redaction tests. |

### Runtime Data

| File or Directory | Responsibility |
|---|---|
| `backend/artifacts/` | Saved trained `.joblib` pipelines and uploaded dataset copies. These are runtime application data, not source code. |
| `backend/artifacts/*.joblib` | Serialized fitted scikit-learn pipelines for completed experiments. |
| `backend/artifacts/datasets/*.csv` | CSV dataset copies retained by storage and experiment registration. |
| `backend/backups/modelmind-before-design-20261206-151519.dump` | PostgreSQL backup preserved as a historical pre-design migration snapshot. |
| `backend/.venv/` | Local Python virtual environment; reproducible dependency environment excluded from Git and this source guide. |

## 3. Citus Cluster

| File | Responsibility |
|---|---|
| `citus/01_register_workers.sql` | Enables Citus, registers `worker-1` and `worker-2`, and sets worker availability. |
| `citus/02_citus_distribution.sql` | Creates/reuses the distributed application schema, reference tables, hash-distributed tables, composite keys, foreign keys, and colocation. |
| `citus/03_verify_cluster.sql` | Reports Citus version, workers, distributed/reference tables, shard placement, replicas, and distributed query plans. |
| `citus/04_distributed_queries_demo.sql` | Demonstrates tenant filtering, distributed joins, reference-table joins, aggregation, and shard routing. |

## 4. Frontend

### Build and Configuration

| File | Responsibility |
|---|---|
| `frontend/package.json` | Frontend scripts and JavaScript dependencies. |
| `frontend/package-lock.json` | Locked dependency graph for reproducible `npm ci` installs. |
| `frontend/tsconfig.json` | TypeScript compiler options and path behavior. |
| `frontend/next.config.mjs` | Development output directory and public-route redirects. |
| `frontend/postcss.config.mjs` | Tailwind/PostCSS processing configuration. |
| `frontend/next-env.d.ts` | Generated Next.js TypeScript declarations. |
| `frontend/.env.example` | Safe template for the frontend API base URL. |
| `frontend/.env.local` | Local frontend environment override; typically local configuration and excluded by Git. |
| `frontend/Dockerfile` | Multi-stage production build and runtime image for Next.js. |
| `frontend/.dockerignore` | Excludes dependencies, build output, and logs from Docker build context. |

### App Router Pages and Layout

| File | Responsibility |
|---|---|
| `frontend/src/app/layout.tsx` | Root layout and global application shell setup. |
| `frontend/src/app/globals.css` | Global Tailwind styles, base CSS, themes, and shared visual behavior. |
| `frontend/src/app/[[...workspace]]/page.tsx` | Catch-all public pages such as home, features, how-it-works, about, docs, FAQ, and redirects to Studio. |
| `frontend/src/app/studio/layout.tsx` | Studio route layout and account-aware shell setup. |
| `frontend/src/app/studio/[[...section]]/page.tsx` | Studio sections for login, dashboard, datasets, history, results, predictions, and account views. |
| `frontend/src/app/admin/page.tsx` | Administrator dashboard route. |
| `frontend/src/app/admin/login/page.tsx` | Administrator sign-in route. |
| `frontend/src/app/admin/console.css` | Admin-console-specific styling. |

### Public Landing Components

| File | Responsibility |
|---|---|
| `frontend/src/components/public/PublicShell.tsx` | Public page header, navigation, footer, and global public layout. |
| `frontend/src/components/public/PublicPages.tsx` | Public home/features/how-it-works/about/docs/FAQ page content. |
| `frontend/src/components/public/HeroSection.tsx` | Primary landing hero content and actions. |
| `frontend/src/components/public/HeroBreaker.tsx` | Visual transition section for the landing page. |
| `frontend/src/components/public/HeroScene3D.tsx` | Interactive Three.js/R3F landing visual. |
| `frontend/src/components/public/HeroSceneFallback.tsx` | Fallback visual for browsers/devices that cannot render the 3D scene. |
| `frontend/src/components/public/ProblemSection.tsx` | Problem statement section. |
| `frontend/src/components/public/SolutionSection.tsx` | Product solution section. |
| `frontend/src/components/public/AgentArchitectureSection.tsx` | Public explanation of the autonomous search agent. |
| `frontend/src/components/public/BentoFeatureGrid.tsx` | Feature grid/visual cards. |
| `frontend/src/components/public/PlaygroundSection.tsx` | Public interactive/demo section. |

### Shared Components

| File | Responsibility |
|---|---|
| `frontend/src/components/SpotlightCard.tsx` | Mouse-follow spotlight card visual primitive. |
| `frontend/src/components/motion-primitives.tsx` | Shared animation and motion primitives. |
| `frontend/src/components/theme.tsx` | Theme state and styling utilities. |
| `frontend/src/components/about.tsx` | About page content component. |
| `frontend/src/components/account.tsx` | Account/profile/password UI. |
| `frontend/src/components/documentation.tsx` | Documentation presentation component. |
| `frontend/src/components/product-demos.tsx` | Product demonstration components. |
| `frontend/src/components/results.tsx` | Common result/export presentation. |
| `frontend/src/components/workspace.tsx` | General workspace layout component. |

### Studio Components

| File | Responsibility |
|---|---|
| `frontend/src/components/studio/StudioShell.tsx` | Main Studio state, authentication, training calls, history loading, navigation, and prediction/result coordination. |
| `frontend/src/components/studio/StudioDashboard.tsx` | Studio dashboard summary and workspace overview. |
| `frontend/src/components/studio/DatasetUploadView.tsx` | CSV upload, target selection, profiling, and dataset recommendation UI. |
| `frontend/src/components/studio/ExperimentWorkspaceView.tsx` | Agent/grid/random configuration controls and training submission UI. |
| `frontend/src/components/studio/ResultsExplorerView.tsx` | Trial rankings, metrics, charts, configuration details, and export actions. |
| `frontend/src/components/studio/PredictionsView.tsx` | Upload prediction rows and display/download prediction results. |
| `frontend/src/components/studio/DatabaseViews.tsx` | Dataset, experiment, result, and database-state presentation. |
| `frontend/src/components/studio/StudioSubViews.tsx` | Secondary Studio sections and account/navigation views. |
| `frontend/src/components/studio/types.ts` | Shared Studio component TypeScript types. |

### Frontend Libraries

| File | Responsibility |
|---|---|
| `frontend/src/lib/api.ts` | API base URL, fetch/XHR requests, session-expiry events, job status, cancel, delete, and typed API helpers. |
| `frontend/src/lib/csv.ts` | Browser-side CSV parsing/formatting utilities. |
| `frontend/src/lib/report-labels.ts` | Human-readable metric/model/report labels. |
| `frontend/src/lib/demo-data.ts` | Static fallback/demo content and public UI examples. |

### Frontend Public Samples

| File | Responsibility |
|---|---|
| `frontend/public/samples/classification.csv` | Browser-served classification demo CSV. |
| `frontend/public/samples/regression.csv` | Browser-served regression demo CSV. |
| `frontend/public/samples/prediction.csv` | Browser-served prediction-only demo CSV. |

## 5. Documentation

| File | Responsibility |
|---|---|
| `docs/PROJECT_OVERVIEW.md` | Technology stack, repository layout, subject coverage, and project purpose. |
| `docs/SYSTEM_ARCHITECTURE.md` | Component diagram, request flow, worker modes, storage, and separation of concerns. |
| `docs/AI_ARCHITECTURE.md` | Agent state space, strategies, stopping conditions, catalog, preprocessing, metrics, and explainability. |
| `docs/DISTRIBUTED_DATABASE_ARCHITECTURE.md` | Citus coordinator/worker architecture, sharding, colocation, reference tables, fault tolerance, and admin metadata. |
| `docs/DATABASE_SCHEMA.md` | Single-node and Citus table relationships, statuses, RLS, views, migrations, and job schema. |
| `docs/DISTRIBUTION_AND_SHARDING.md` | Distribution column, shard placement, distributed joins, benchmark commands, and Citus limitations. |
| `docs/LOCAL_SETUP_GUIDE.md` | Local Python, PostgreSQL, Node.js, environment, testing, and running instructions. |
| `docs/DOCKER_SETUP_GUIDE.md` | Docker/Citus startup, application containers, volume, backup, verification, and troubleshooting. |
| `docs/DATABASE_MIGRATION_GUIDE.md` | Migration order, Citus-safe behavior, single-node-to-Citus approach, and rollback guidance. |
| `docs/FILE_GUIDE.md` | This complete project file inventory and responsibility guide. |

## 6. CI and Automation

| File | Responsibility |
|---|---|
| `.github/workflows/ci.yml` | GitHub Actions workflow that installs PostgreSQL, runs backend pytest, performs frontend npm typecheck, and creates a production Next.js build. |

## 7. Important Runtime and Generated Items

| Item | Status |
|---|---|
| `backend/.venv/` | Local Python environment; generated/installed dependencies. |
| `frontend/node_modules/` | Local npm dependency tree; generated/installed dependencies. |
| `frontend/.next/` | Next.js production build output. |
| `frontend/.next-dev/` | Next.js development cache, if present. |
| `**/__pycache__/` | Python bytecode caches. |
| `**/.pytest_cache/` | Pytest cache. |
| `**/*.pyc` | Compiled Python bytecode. |
| `**/*.tsbuildinfo` | TypeScript incremental build metadata. |
| `.env` / `.env.local` / `.env.citus` | Local secrets/configuration. |

These items should generally remain ignored by Git and be recreated from manifests and environment templates.

## 8. Request and Data Flow Summary

```text
Browser
  -> Next.js route/component
  -> frontend/src/lib/api.ts
  -> FastAPI route
  -> Pydantic/schema validation
  -> dataset/model/service layer
  -> PostgreSQL pool
  -> Citus coordinator, when enabled
  -> Citus workers
  -> job queue/artifacts/database
  -> JSON/report/export response
```
