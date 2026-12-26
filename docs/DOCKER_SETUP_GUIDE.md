# Docker Setup Guide — Citus Cluster

## Overview

The `docker-compose.citus.yml` file starts the application stack plus a 3-node Citus cluster:

| Container | Role | Internal address | Host port |
|---|---|---|---|
| `modelmind_citus_coordinator` | Coordinator | `coordinator:5432` | `localhost:5433` |
| `modelmind_citus_worker_1` | Worker 1 | `worker-1:5432` | (internal only) |
| `modelmind_citus_worker_2` | Worker 2 | `worker-2:5432` | (internal only) |
| `modelmind_citus_init` | Init job (runs once) | — | — |
| `modelmind_backend` | FastAPI API | `backend:8000` | `localhost:8000` |
| `modelmind_worker` | Standalone ML worker | — | — |
| `modelmind_frontend` | Next.js production server | `frontend:3000` | `localhost:3000` |

Workers are not exposed on host ports. Only the coordinator is accessible from outside the Docker network.

## Prerequisites

- Docker Desktop installed and running on Windows.
- Port 5433 available on the host (the standard PostgreSQL 5432 is kept for a local dev instance).

## Step 1: Configure credentials

```powershell
cd "e:\ModelMind AI"
Copy-Item .env.citus.example .env.citus
```

Edit `.env.citus`:
```
POSTGRES_USER=postgres
POSTGRES_PASSWORD=choose_a_strong_password_here
POSTGRES_DB=modelmind
CITUS_PORT=5433
```

**Never commit `.env.citus` to source control.**

## Step 2: Start the cluster

```powershell
docker compose -f docker-compose.citus.yml --env-file .env.citus up -d
```

Docker will:
1. Pull `citusdata/citus:12.1` and application base images.
2. Start the coordinator and both workers.
3. Wait for the database health checks.
4. Run the `citus-init` service that registers workers and distributes tables.
5. Start the backend, standalone worker, and production frontend.

Check that initialization completed:
```powershell
docker logs modelmind_citus_init
```

Expected final lines:
```
Citus initialization completed successfully.
```

## Step 3: Point the backend at the coordinator

For host-run local development, edit `backend/.env`:
```
PGHOST=localhost
PGPORT=5433
PGDATABASE=modelmind
PGUSER=postgres
PGPASSWORD=<same as POSTGRES_PASSWORD in .env.citus>
```

Restart the backend:
```powershell
cd backend
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```

The health endpoint should now report `"citus": true`:
```powershell
Invoke-WebRequest http://localhost:8000/api/health | Select-Object -Expand Content
```

## Step 4: Verify the cluster

Connect to the coordinator:
```powershell
psql -h localhost -p 5433 -U postgres -d modelmind
```

```sql
-- Check Citus version
SELECT citus_version();

-- Check registered workers
SELECT nodeid, nodename, nodeport, noderole, isactive FROM pg_dist_node;

-- Check distributed tables
SELECT logicalrelid::text, partmethod,
       (SELECT count(*) FROM pg_dist_shard s WHERE s.logicalrelid = p.logicalrelid) AS shards
FROM pg_dist_partition ORDER BY logicalrelid::text;
```

## Step 5: Run the distributed query demo

```powershell
psql -h localhost -p 5433 -U postgres -d modelmind -f citus/04_distributed_queries_demo.sql
```

## Stopping and Starting

```powershell
# Stop (keeps data volumes)
docker compose -f docker-compose.citus.yml --env-file .env.citus stop

# Start again
docker compose -f docker-compose.citus.yml --env-file .env.citus start

# Stop and remove containers (keeps volumes)
docker compose -f docker-compose.citus.yml --env-file .env.citus down

# Full teardown including volumes (DESTROYS ALL DATA)
docker compose -f docker-compose.citus.yml --env-file .env.citus down -v
```

## Persistent Volumes

Four named Docker volumes store data:

| Volume | Node |
|---|---|
| `modelmind-citus_coordinator_data` | Coordinator |
| `modelmind-citus_worker1_data` | Worker 1 |
| `modelmind-citus_worker2_data` | Worker 2 |
| `modelmind-citus_backend_artifacts` | Backend and worker artifact storage |

Data survives `docker compose down` (without `-v`). It is lost with `-v`.

## Backup Procedures

### Backup coordinator (includes distributed metadata):
```powershell
docker exec modelmind_citus_coordinator pg_dump -U postgres modelmind > backup_coordinator.sql
```

### Backup each worker's shard data:
```powershell
docker exec modelmind_citus_worker_1 pg_dump -U postgres modelmind > backup_worker1.sql
docker exec modelmind_citus_worker_2 pg_dump -U postgres modelmind > backup_worker2.sql
```

For a consistent cluster backup, quiesce writes first or use `pg_basebackup`.

## Troubleshooting

### `citus-init` exits with error
Check logs: `docker logs modelmind_citus_init`

Common causes:
- Workers not healthy yet — wait and re-run init: `docker compose -f docker-compose.citus.yml --env-file .env.citus run --rm citus-init`
- Tables already distributed (safe to ignore `already exists` errors from `IF NOT EXISTS` guards).

### Cannot connect on port 5433
- Verify Docker Desktop is running: `docker ps`
- Check port conflict: `netstat -an | findstr 5433`

### Backend shows `"citus": false` with port 5433
- The coordinator may not have the Citus extension yet. Connect via psql and run `SELECT citus_version()`. If it fails, re-run `citus-init`.

### Worker health check fails repeatedly
- Check container logs: `docker logs modelmind_citus_worker_1`
- Ensure `POSTGRES_PASSWORD` matches in `.env.citus` for all services.
