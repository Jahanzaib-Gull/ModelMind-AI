# System Architecture

## Component Diagram

```mermaid
flowchart TD
    Browser["Browser / Next.js 15 Frontend\n(React 19 · TypeScript · Tailwind)"]

    subgraph Backend["FastAPI Backend (Python 3.12)"]
        API["HTTP API\nroutes.py · accounts.py · admin.py"]
        Pool["psycopg-pool\nConnection Pool"]
        MLWorker["Embedded or Standalone ML Worker\njobs.py · worker.py · search.py · models.py"]
        Storage["Artifact Storage\nstorage.py\n(local FS / S3 abstraction)"]
    end

    subgraph Database["PostgreSQL / Citus Cluster"]
        Coord["Coordinator Node\n(port 5433)"]
        W1["Worker Node 1"]
        W2["Worker Node 2"]
    end

    FileSystem["Local Filesystem\nartifacts/\n *.joblib  *.zip  *.csv"]

    Browser -- "HTTPS / Cookie session" --> API
    API --> Pool --> Coord
    Coord -- "Shard routing" --> W1
    Coord -- "Shard routing" --> W2
    API --> MLWorker
    MLWorker --> Pool
    MLWorker --> Storage --> FileSystem
```

## Request Flow

### Standard API request

1. Browser sends HTTP request with session cookie.
2. FastAPI validates the session token against the `sessions` table.
3. The route handler opens a connection from the pool (coordinator).
4. `workspace()` sets `modelmind.username` for Row Level Security enforcement.
5. Query executes; Citus routes to the correct shard(s) on workers.
6. Result returned to browser.

### Experiment submission (`POST /api/experiments/jobs`)

1. Browser uploads CSV + options.
2. FastAPI validates, saves CSV to artifact storage.
3. Creates `experiments` and `experiment_jobs` rows atomically.
4. In embedded mode, spawns a daemon thread; in standalone mode, a separate worker polls the queue.
5. Thread claims the job, runs `search.run()`, records each trial.
6. On completion, writes `*.joblib` and updates experiment status.
7. API clients can poll `GET /api/experiments/{id}/status`; the current Studio UI uses the synchronous training endpoint and does not yet poll this status endpoint.

## Separation of Concerns

| Component | Responsibility |
|---|---|
| `routes.py` | HTTP layer, request validation, file I/O |
| `database.py` | Connection pooling, migration runner, workspace helpers |
| `datasets.py` | CSV parsing, feature engineering, profiling |
| `models.py` | Algorithm catalog, scikit-learn pipeline construction |
| `search.py` | AI agent logic, search strategies, evaluation |
| `jobs.py` | Job queue, background execution, cancel/retry |
| `storage.py` | Artifact persistence, path traversal protection |
| `reporting.py` | PDF and ZIP export generation |
| `accounts.py` | Authentication: passwords, sessions, Google OAuth |
| `admin.py` | Cluster monitoring, schema inspection, cleanup |

## Security Architecture

- Passwords hashed with `scrypt(n=16384, r=8, p=1)` with random 128-bit salts.
- Session tokens are 256-bit random values stored as SHA-256 digests.
- Row Level Security enforces workspace isolation at the database level.
- All experiment/dataset queries run with `set_config('modelmind.username', …)`.
- Login and registration rate-limited with a sliding-window limiter.
- Google OAuth uses PKCE (S256 code challenge), state token, and flow cookie.
- Artifact file names are validated against path traversal before all disk operations.
- Admin endpoints require the `admin` role in `user_roles`.
