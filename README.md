# ModelMind AI

ModelMind AI trains and compares machine learning models on labeled CSV files. The frontend uses Next.js App Router, React, TypeScript and Tailwind CSS. The backend uses FastAPI and scikit-learn, with routers, validation schemas, service modules and a PostgreSQL data layer.

## Windows setup without Docker

Install Python 3.12, Node.js 22 and PostgreSQL. In pgAdmin, connect to the installed server as postgres and create a database named modelmind. Keep the PostgreSQL service running. The backend creates its tables on startup.

From the project root in PowerShell:

```powershell
cd backend
Copy-Item .env.example .env
notepad .env
```

Update PGPASSWORD with your PostgreSQL password and adjust PGUSER or PGPORT if needed. For passwords with spaces or #, wrap the value in quotes in .env.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Open a second PowerShell terminal in the project root:

```powershell
cd frontend
Copy-Item .env.example .env.local
npm.cmd install
npm.cmd run dev
```

Open http://localhost:3000 and http://localhost:8000/docs. The API health check is at http://localhost:8000/api/health. If PostgreSQL refuses the connection, verify that the Windows service is running and that the port and credentials match your .env. If Next.js chooses a different port, set WEB_ORIGIN to that exact URL and restart the API.

## Deploy frontend and backend without a custom domain

The frontend can run on Vercel while the FastAPI backend runs on Render, using the Vercel app URL for both browser and API requests. In Vercel, set `NEXT_PUBLIC_API_URL=/api` and `MODELMIND_API_ORIGIN` to the Render service origin (for example, `https://modelmind-api.onrender.com`). The Next.js rewrite proxies `/api/*` requests to FastAPI so session cookies remain same-site without a custom domain.

In Render, set `WEB_ORIGIN` to the exact Vercel app origin (for example, `https://model-mind-ai-swart.vercel.app`) and `COOKIE_SECURE=true`. Redeploy both services after changing these settings. Keep database credentials in Render's environment settings, never in GitHub.

## Demo

1. Upload samples/classification.csv, inspect it and select approved as target.
2. Click Analyze target, review the recommended metric, then click Confirm and train.
3. Compare the validation rankings and held-out test metrics. Open a trial to see its configuration.
4. Upload samples/prediction.csv under Predict on new rows. Download predictions or export the trained pipeline.
5. Repeat using samples/regression.csv and target price. Compare Agent, Grid and Random with the same options.

The export contains a fitted pipeline, JSON report, CSV ranking and Python prediction code. Extract it, install its requirements and run python predict.py new_data.csv. Load model artifacts only from trusted sources.

## Project layout

| Directory | Responsibility |
| --- | --- |
| frontend/src/app | Pages, layout and Tailwind CSS |
| frontend/src/components | Result presentation |
| frontend/src/lib | API client and frontend types |
| backend/app/api | Routes |
| backend/app/services | Dataset processing, estimator catalog and search |
| backend/app/core | PostgreSQL configuration and schema |
| backend/app/schemas.py | API input validation |
| samples | Classification, regression and prediction demos |

See [docs/PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md) for the implementation overview and [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) for verification status.
For an ADBMS-focused deep dive into the database topology, Citus sharding, query routing, security, and operations, see [docs/ADBMS_INFRASTRUCTURE.md](docs/ADBMS_INFRASTRUCTURE.md).

## Upgrade an existing installation

Stop both running project terminals with Ctrl+C. From the project root run:

```powershell
cd backend
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --port 8000
```

In a second terminal open frontend and run npm.cmd run dev. For a clean frontend installation run npm.cmd ci first. Keep the existing backend/.env and PostgreSQL database. The updated API installs the new schema at startup.

See [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) for the ERD and roles, [docs/DISTRIBUTION_AND_SHARDING.md](docs/DISTRIBUTION_AND_SHARDING.md) for Citus details, and [docs/LOCAL_SETUP_GUIDE.md](docs/LOCAL_SETUP_GUIDE.md) for setup instructions.

### Studio sign-in

The public site is open. Studio and its dataset and experiment APIs require an account.
Create a local account on the Studio sign-in screen. Saved runs are scoped to the signed-in owner.
Historical guest runs are retained in PostgreSQL without being assigned to an account.

For Google sign-in, create a Google OAuth **Web application** client. Add the exact backend redirect URI, normally
`http://localhost:8000/api/account/google/callback`, to **Authorized redirect URIs**.
Put `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI` in `backend/.env` and restart the backend.
Use the same hostname for the frontend and backend locally so the browser can send session cookies.
If the Google consent screen is in testing mode, add the demo accounts as test users.
