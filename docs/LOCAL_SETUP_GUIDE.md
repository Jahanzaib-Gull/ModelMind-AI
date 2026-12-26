# Local Setup Guide

## Prerequisites

| Requirement | Version | Notes |
|---|---|---|
| Python | 3.12+ | Used for backend |
| Node.js | 22+ | Used for the Next.js frontend |
| PostgreSQL | 14–16 | Local installation |
| Git | Any | |
| Docker Desktop | 4.x | Required for Citus cluster only |

## 1. Clone and open the project

```powershell
# Already cloned:
cd "e:\ModelMind AI"
```

## 2. Backend Setup

### Create virtual environment and install dependencies

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

### Configure environment

```powershell
Copy-Item .env.example .env
# Edit .env with your PostgreSQL credentials:
#   PGHOST=localhost
#   PGPORT=5432
#   PGDATABASE=modelmind
#   PGUSER=postgres
#   PGPASSWORD=your_password
```

### Create the database (if it does not exist)

```powershell
psql -U postgres -c "CREATE DATABASE modelmind;"
```

### Start the backend

```powershell
.\.venv\Scripts\uvicorn.exe app.main:app --reload --host 0.0.0.0 --port 8000
```

The backend applies all database migrations automatically on first start. Check `GET http://localhost:8000/api/health` — it should return `{"status": "ready", "citus": false}`.

## 3. Frontend Setup

```powershell
cd ..\frontend
npm install
npm run dev
```

Frontend runs at `http://localhost:3000`.

## 4. Admin Account

There are no default admin login credentials. Register an account first and choose its password during signup, then promote that account:

```powershell
# Replace 'yourusername' with your registered username:
psql -U postgres -d modelmind -c "INSERT INTO user_roles VALUES ('yourusername', 'admin') ON CONFLICT DO NOTHING;"
```

For the Docker Citus setup, run the same promotion against the coordinator:

```powershell
docker exec modelmind_citus_coordinator psql -U postgres -d modelmind -c "INSERT INTO user_roles(username,role_name) VALUES ('yourusername', 'admin') ON CONFLICT DO NOTHING;"
```

Passwords are stored as hashes and cannot be retrieved from the database. Use the account's normal sign-in method after promotion.

## 5. Verify Everything Works

```powershell
# Health check
Invoke-WebRequest http://localhost:8000/api/health

# Run tests (backend must have .env configured)
cd backend
.\.venv\Scripts\python.exe -m pytest tests/ -v
```

Expected: 15 tests pass (13 pure-unit + 2 integration).

## 6. Sample Datasets

Sample datasets are in the `samples/` directory:
- `classification.csv` — 160 rows, binary classification
- `regression.csv` — 160 rows, house price regression
- `prediction.csv` — prediction-only rows (no target)

They are also served by the frontend at `/samples/classification.csv` etc.

## Environment Variables Reference

| Variable | Default | Description |
|---|---|---|
| `PGHOST` | localhost | PostgreSQL host |
| `PGPORT` | 5432 | PostgreSQL port (use 5433 for Citus) |
| `PGDATABASE` | modelmind | Database name |
| `PGUSER` | postgres | Database user |
| `PGPASSWORD` | (empty) | Database password |
| `WEB_ORIGIN` | http://localhost:3000 | CORS origin(s), comma-separated |
| `PG_USE_POOL` | true | Enable connection pooling |
| `PG_POOL_MIN_SIZE` | 1 | Minimum pool connections |
| `PG_POOL_MAX_SIZE` | 10 | Maximum pool connections |
| `LOG_LEVEL` | INFO | Logging level |
| `ARTIFACTS_DIR` | `backend/artifacts` | Artifact storage root |
| `STORAGE_BACKEND` | local | `local` or `s3` |
| `COOKIE_SECURE` | (empty) | Set to `true` in HTTPS production |
| `BACKGROUND_WORKER_MODE` | embedded | `embedded` runs daemon threads; `standalone` disables backend spawning |
| `GOOGLE_CLIENT_ID` | (optional) | Google OAuth app client ID |
| `GOOGLE_CLIENT_SECRET` | (optional) | Google OAuth app client secret |
| `GOOGLE_REDIRECT_URI` | (optional) | Must match Google Console setting |
