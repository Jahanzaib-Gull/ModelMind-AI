# Database Migration Guide

## Migration System

ModelMind AI uses a custom migration runner in `database.py:initialize()`. Migrations are SQL files stored in `backend/app/core/`. Each file is applied exactly once, tracked in the `schema_migrations` table with a PostgreSQL advisory lock to prevent concurrent migration races.

## Applied Migrations (in order)

| File | Key Changes |
|---|---|
| `schema.sql` | Base `experiments` and `trials` tables |
| `analytics.sql` | `users`, `sessions`, `datasets`, `model_artifacts`, `audit_logs`, `experiment_test_metrics` |
| `datasets.sql` | `predictions` table |
| `001_design.sql` | RBAC tables, dataset versioning, status tracking, agent tables, generated columns |
| `002_activity.sql` | Audit triggers, views |
| `003_audit_security.sql` | Audit log partitioning (time-based), Row Level Security |
| `004_jobs_and_citus_ready.sql` | Background job queue, algorithm_configurations, pending status |

## Safe Migration Rules

**Before any migration:**
1. Take a full backup:
   ```powershell
   pg_dump -U postgres modelmind > backup_before_migration_$(Get-Date -Format yyyyMMdd-HHmmss).dump
   ```
   (A timestamped backup already exists in `backend/backups/`.)

2. Test on a copy:
   ```powershell
   psql -U postgres -c "CREATE DATABASE modelmind_test TEMPLATE modelmind;"
   # Apply migrations against modelmind_test
   ```

3. Verify row counts before and after:
   ```sql
   SELECT schemaname, relname, n_live_tup
   FROM pg_stat_user_tables ORDER BY relname;
   ```

## Adding a New Migration

1. Create `backend/app/core/005_new_feature.sql` with idempotent DDL (`IF NOT EXISTS`, `ON CONFLICT DO NOTHING`).
2. Add the filename to the `MIGRATIONS` list in `database.py`.
3. Test on a development database.
4. The migration applies automatically on the next backend startup.

**Example idempotent migration:**
```sql
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS extra_metadata jsonb;
CREATE INDEX IF NOT EXISTS experiments_extra_idx ON experiments USING gin(extra_metadata);
```

## Migration to Citus Distributed Schema

The standard migrations create a single-node schema. The Citus cluster uses a **parallel schema** in `citus/02_citus_distribution.sql` that is applied separately via the `citus-init` Docker service.

### Why a separate schema for Citus?

Citus has incompatible constraints with standard PostgreSQL:
- Primary keys and unique constraints must include the distribution column.
- Some triggers and RLS policies behave differently on distributed tables.
- The audit log partitioning from `003_audit_security.sql` conflicts with Citus shard management.

### Migration path: single-node → Citus cluster

This migration should only be performed on a **new Citus cluster**, not on an existing production database with live data, unless you plan carefully.

**Option A: Fresh Citus cluster with migrated data**

1. Back up the single-node database:
   ```powershell
   pg_dump -U postgres modelmind --data-only > data_export.sql
   ```

2. Start the Citus cluster (see DOCKER_SETUP_GUIDE.md).

3. The `citus-init` service creates the distributed schema automatically.

4. Transform and load the data export, mapping `id`-only primary keys to `(owner_name, id)` composite keys. This requires a custom transformation script because the schema structure differs.

5. Verify row counts match between source and destination.

**Option B: Run the application stack against Citus**

The provided Docker Compose deployment starts the frontend, backend, standalone worker, coordinator, and workers. In Citus mode, `citus/02_citus_distribution.sql` owns the distributed application schema. Local-only migrations are skipped by the application startup logic to avoid unsupported distributed triggers and partition operations.

## Rollback Procedures

Migrations that only add tables or columns can be rolled back:
```sql
-- Roll back 004_jobs_and_citus_ready.sql (example)
DROP TABLE IF EXISTS experiment_jobs;
DROP TABLE IF EXISTS algorithm_configurations;
DELETE FROM schema_migrations WHERE version = '004_jobs_and_citus_ready.sql';
-- Restore status CHECK constraint to previous definition if needed.
```

Migrations that modify existing tables (like `003_audit_security.sql` which converts `audit_logs` to partitioned) are harder to reverse. Always back up before applying.

**The migration in `003_audit_security.sql` performs a data-preserving conversion of `audit_logs` to a partitioned table with a built-in verification step** (`EXCEPT ALL` diff check) that raises an exception if any rows are missing.

## Existing Data Safety

The existing database contains 6 completed experiments with associated trials, datasets, and artifacts. All migrations use `IF NOT EXISTS` guards or explicit backfill queries to preserve existing rows. No migration drops or truncates tables with user data.

The backup at `backend/backups/modelmind-before-design-20261206-151519.dump` preserves the state before the design migration.
