# Distribution and Sharding Guide

## Concept: Horizontal Fragmentation

Horizontal fragmentation (sharding) splits a table's rows across multiple physical nodes. Each row belongs to exactly one shard. The distribution column determines which shard a row belongs to.

ModelMind AI uses **hash distribution** on `owner_name`. Every row where `owner_name = 'alice'` hashes to the same shard value and lands on the same worker node.

## Why `owner_name`?

1. **Multi-tenancy**: Each user's data is fully self-contained. A query filtered by `owner_name` requires visiting only one worker.
2. **Join colocation**: Experiments, trials, jobs, datasets, and artifacts all belong to one owner. Colocating them enables distributed joins without network shuffles.
3. **Even distribution**: With many users, hashing distributes rows roughly evenly across shards.
4. **No hot spots for typical workloads**: ML experiment submission is bursty per user but spread across the user base.

## Shard Count

Default: **32 shards per distributed table**. With 2 workers, each worker holds approximately 16 shards per table.

To change before distribution:
```sql
ALTER SYSTEM SET citus.shard_count = 64;
SELECT pg_reload_conf();
```

## Setting Up the Cluster

### Step 1: Start Docker containers
```bash
cp .env.citus.example .env.citus
# Edit .env.citus and set a strong POSTGRES_PASSWORD
docker compose -f docker-compose.citus.yml --env-file .env.citus up -d
```

### Step 2: Register workers and distribute tables
```bash
docker compose -f docker-compose.citus.yml --env-file .env.citus run --rm citus-init
```

The `citus-init` service runs three scripts:
1. `01_register_workers.sql` — enables Citus, registers worker-1 and worker-2.
2. `02_citus_distribution.sql` — creates the distributed schema (local, reference, and distributed tables).
3. `03_verify_cluster.sql` — verifies worker registration and shard placement.

### Step 3: Point the backend at the coordinator
```bash
# In backend/.env:
PGHOST=localhost
PGPORT=5433     # coordinator port
PGDATABASE=modelmind
PGUSER=postgres
PGPASSWORD=<password from .env.citus>
```

## Verifying Shard Distribution

Connect to the coordinator:
```bash
psql -h localhost -p 5433 -U postgres -d modelmind
```

Check registered workers:
```sql
SELECT nodeid, nodename, nodeport, noderole, isactive, shouldhaveshards
FROM pg_dist_node ORDER BY nodeid;
```

Check distributed tables:
```sql
SELECT logicalrelid::text AS table_name,
       CASE partmethod WHEN 'h' THEN 'hash' WHEN 'n' THEN 'reference' END AS type,
       (SELECT count(*) FROM pg_dist_shard s WHERE s.logicalrelid = p.logicalrelid) AS shards
FROM pg_dist_partition p ORDER BY table_name;
```

Expected output for 32 shards / 2 workers:
```
 table_name              | type      | shards
 ----------------------- | --------- | ------
 algorithm_configurations| reference | 1
 audit_logs              | hash      | 32
 dataset_versions        | hash      | 32
 datasets                | hash      | 32
 experiment_jobs         | hash      | 32
 experiments             | hash      | 32
 knowledge_rules         | reference | 1
 model_artifacts         | hash      | 32
 predictions             | hash      | 32
 trials                  | hash      | 32
```

Check shard placement across workers:
```sql
SELECT s.logicalrelid::text AS table_name,
       pl.nodename, pl.nodeport, count(*) AS shards
FROM pg_dist_shard s
JOIN pg_dist_placement pl ON pl.shardid = s.shardid
GROUP BY table_name, pl.nodename, pl.nodeport
ORDER BY table_name, pl.nodename;
```

## Colocation Groups

All distributed tenant tables share one colocation group (anchored to `datasets`). This means:
- Shard 7 of `experiments` and shard 7 of `trials` are on the same worker.
- A join across these tables where `owner_name` is known is a single-shard operation.

```sql
SELECT colocationid, count(*) AS tables
FROM pg_dist_partition
WHERE partmethod = 'h'
GROUP BY colocationid;
-- Should return 1 group with 8 tables
```

## Running the Demo Queries

The demo script inserts test data and runs `EXPLAIN (ANALYZE)` to show actual distributed execution:

```bash
psql -h localhost -p 5433 -U postgres -d modelmind \
  -f citus/04_distributed_queries_demo.sql
```

The script runs inside a transaction and rolls back at the end so no demo data is persisted.

Look for `Custom Scan (Citus Adaptive)` in the EXPLAIN output — this confirms queries are routing through Citus to workers rather than executing locally.

## Running the Benchmark

```bash
# Against single PostgreSQL (port 5432):
cd backend
.\.venv\Scripts\python.exe benchmark_db.py --sizes 10000 50000 100000 --out ..\benchmark_single_pg.json

# Against Citus cluster (port 5433):
# Set PGPORT=5433 in .env or pass via environment:
$env:PGPORT="5433"; $env:PGPASSWORD="yourpassword"
.\.venv\Scripts\python.exe benchmark_db.py --sizes 10000 50000 100000 --out ..\benchmark_citus.json
```

The benchmark uses a dedicated `modelmind_bench` schema and cleans up after each run.

## Limitations and Trade-offs

| Limitation | Explanation |
|---|---|
| Cross-shard JOINs require redistributing data | Joins across tables with different distribution columns incur network cost |
| Unique constraints must include distribution column | Citus cannot enforce global uniqueness across shards cheaply |
| Foreign keys must include distribution column | Referenced and referencing tables must be colocated |
| `audit_logs` partitioning + distribution | The standard schema uses time-based partitioning; the Citus schema uses a simplified non-partitioned `audit_logs` to avoid partition-shard interaction complexity |
| No automatic failover in Community Edition | Manual restart or restore required if a worker goes down |
| Local Docker networking | Latency between coordinator and workers is ~0ms; real multi-host deployment would show different benchmark characteristics |
