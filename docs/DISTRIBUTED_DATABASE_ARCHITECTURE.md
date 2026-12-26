# Distributed Database Architecture

## Overview

ModelMind AI extends its PostgreSQL backend with the **Citus** extension to demonstrate actual distributed database concepts. The architecture uses one coordinator node and two worker nodes, all running inside Docker containers on the same host network.

## Architecture Diagram

```mermaid
flowchart TD
    App["FastAPI Backend\n(Python 3.12)"]
    Pool["psycopg-pool\nConnection Pool"]

    subgraph Cluster["Citus Distributed Cluster (Docker)"]
        Coord["Coordinator Node\ncitusdata/citus:12.1\nHost port 5433"]

        subgraph Workers["Worker Nodes (internal only)"]
            W1["Worker 1\nworker-1:5432"]
            W2["Worker 2\nworker-2:5432"]
        end

        Coord -- "Shard placement" --> W1
        Coord -- "Shard placement" --> W2
    end

    App --> Pool --> Coord
```

## Node Roles

| Node | Role | Host Access | Responsibility |
|---|---|---|---|
| coordinator | Coordinator | `localhost:5433` | Receives all queries, routes to workers, holds metadata |
| worker-1 | Primary worker | Internal only | Stores assigned data shards |
| worker-2 | Primary worker | Internal only | Stores assigned data shards |

Workers are not directly accessible from the application. All queries flow through the coordinator.

## Table Distribution Strategy

### Local Tables (Coordinator only)
These tables serve authentication and global lookups. They are not distributed because auth requires strong consistency and global uniqueness across all users.

| Table | Reason |
|---|---|
| `users` | Global username uniqueness required |
| `sessions` | Per-request auth lookups, strongly consistent |
| `roles`, `user_roles` | Small RBAC table, auth critical path |
| `schema_migrations` | Infrastructure metadata |

### Reference Tables (Replicated to all nodes)
These are small, read-mostly lookup tables. Citus replicates them to every worker, so distributed queries can join against them locally without cross-shard network hops.

| Table | Reason |
|---|---|
| `algorithm_configurations` | Joined with `trials` for ML results queries |
| `knowledge_rules` | Joined with `agent_decisions` for explainability |

### Distributed Tables (Hash-sharded on `owner_name`)
All tenant data is distributed using `owner_name` as the distribution column. This ensures that all data belonging to one user lands on the same shard, enabling efficient single-tenant queries and colocated joins.

| Table | Distribution Column | Colocated With |
|---|---|---|
| `datasets` | `owner_name` | — (anchor) |
| `dataset_versions` | `owner_name` | `datasets` |
| `dataset_columns` | `owner_name` | `dataset_versions` |
| `dataset_profiles` | `owner_name` | `dataset_versions` |
| `experiments` | `owner_name` | `datasets` |
| `trials` | `owner_name` | `experiments` |
| `agent_runs` | `owner_name` | `experiments` |
| `agent_observations` | `owner_name` | `experiments` |
| `agent_decisions` | `owner_name` | `experiments` |
| `experiment_test_metrics` | `owner_name` | `experiments` |
| `experiment_jobs` | `owner_name` | `experiments` |
| `predictions` | `owner_name` | `experiments` |
| `model_artifacts` | `owner_name` | `experiments` |
| `audit_logs` | `owner_name` | `experiments` |

## Sharding

Citus creates 32 shards per distributed table by default (configurable via `citus.shard_count`). For a 2-worker cluster, each worker receives approximately 16 shards per table. Data is routed using a consistent hash of `owner_name`.

A query like `SELECT * FROM experiments WHERE owner_name = 'alice'` is pushed down to the single shard that owns Alice's data — a single-shard query requiring only one worker round trip.

## Colocation

Tables colocated on the same distribution column share physical shard boundaries. This means a join like:
```sql
SELECT e.id, t.model
FROM experiments e
JOIN trials t ON (t.owner_name, t.experiment_id) = (e.owner_name, e.id)
WHERE e.owner_name = 'alice'
```
...is entirely pushed down to a single worker. No cross-node data movement occurs for single-tenant queries.

## Distributed Constraints

Citus restricts foreign keys and unique constraints to include the distribution column. The Citus-ready schema (`citus/02_citus_distribution.sql`) redesigns all primary keys and foreign keys to include `owner_name`:

```sql
-- Standard PostgreSQL
PRIMARY KEY (id)

-- Citus distributed (must include distribution column)
PRIMARY KEY (owner_name, id)
FOREIGN KEY (owner_name, experiment_id) REFERENCES experiments(owner_name, id)
```

## Query Routing Examples

| Query Type | Routing |
|---|---|
| `WHERE owner_name = 'alice'` | Single-shard pushdown to one worker |
| `JOIN experiments e JOIN trials t ON (t.owner_name, t.experiment_id) = (e.owner_name, e.id)` | Colocated join, one worker |
| `SELECT model, count(*) FROM trials GROUP BY model` | Fan-out to all workers, coordinator aggregates |
| `SELECT * FROM algorithm_configurations` | Local read (reference table) |
| `INSERT INTO experiments WHERE owner_name = 'alice'` | Single-shard write |

## Citus Migration Path

The application supports both single-node PostgreSQL and Citus transparently:

1. **Single-node mode**: The standard migration files create a fully functional single-node schema. Migrations are applied automatically on startup.

2. **Citus mode**: The Citus-specific SQL creates the distributed schema. The application detects Citus, skips local-only migrations, and applies the shared dataset-metadata and job-support migrations so dataset profiles, agent results, and test metrics are created and colocated with their owning experiments. A dedicated worker container connects to the coordinator.

## Fault Tolerance

**What is provided:**
- Two worker nodes distribute load. If one worker is unavailable, queries targeting shards on that worker will fail (error returned to client).
- Reference tables are replicated on all nodes; a worker failure does not break reference table reads.

**What is NOT provided out of the box:**
- Automatic worker failover. Citus EE (Enterprise Edition) supports streaming replication per worker, but Citus CE (Community Edition, used here) does not include automatic promotion.
- Read replicas for workers.

**Practical recovery procedure for worker failure:**
1. Restart the failed container: `docker compose -f docker-compose.citus.yml restart worker-1`
2. If data is lost: restore from a `pg_dump` backup of the worker or from a streaming replica.
3. Run `SELECT rebalance_table_shards()` if shard placement becomes uneven.

This is documented as an outstanding limitation; full HA requires additional infrastructure beyond a single Docker Compose file.

## Admin Dashboard

The `/api/admin/cluster` endpoint returns real cluster state:
- `citus_installed`: whether the Citus extension is active.
- `workers`: list of registered worker nodes from `pg_dist_node`.
- `distributed_tables`: from `pg_dist_partition`.
- `shard_placements`: from `pg_dist_shard` + `pg_dist_placement`.
- `db_stats`: from `pg_stat_database`.

No values are fabricated. If Citus is not installed, the endpoint returns `mode: "single_node"` and empty worker/shard lists.
