# ModelMind AI — Project Overview

## Purpose

ModelMind AI is a full-stack academic project demonstrating two subjects simultaneously:

- **Artificial Intelligence**: An autonomous ML optimization agent that searches algorithm and hyperparameter spaces to identify a high-performing model for any user-uploaded dataset.
- **Advanced Database Management Systems**: A horizontally-distributed PostgreSQL database using the Citus extension, with coordinator–worker architecture, hash sharding, reference-table replication, and distributed query routing.

## Repository Layout

```
ModelMind AI/
├── backend/                  FastAPI Python application
│   ├── app/
│   │   ├── main.py           Application entry point, middleware, lifespan
│   │   ├── schemas.py        Pydantic request models
│   │   ├── api/
│   │   │   ├── routes.py     ML experiment, dataset, prediction endpoints
│   │   │   ├── accounts.py   Auth: register, login, Google OAuth PKCE
│   │   │   └── admin.py      Admin dashboard and cluster monitoring APIs
│   │   ├── core/
│   │   │   ├── database.py   Connection pool, migrations, workspace helpers
│   │   │   ├── logging_config.py  Structured JSON logging with request IDs
│   │   │   ├── rate_limit.py     Sliding-window rate limiter
│   │   │   └── *.sql         Ordered database migration scripts
│   │   └── services/
│   │       ├── datasets.py   CSV parsing, feature prep, dataset profiles
│   │       ├── models.py     scikit-learn algorithm catalog and pipeline builder
│   │       ├── search.py     AI agent, grid, and random search strategies
│   │       ├── jobs.py       Background ML compute job queue
│   │       ├── reporting.py  PDF and ZIP export generation
│   │       └── storage.py    Local filesystem / S3-compatible storage
│   ├── tests/                pytest suite (15 tests, all passing)
│   ├── benchmark_db.py       Repeatable ADBMS benchmarking tool
│   ├── verify.py             Live end-to-end integration checker
│   └── requirements.txt
├── frontend/                 Next.js 15 / React 19 application
│   └── src/
│       ├── app/              Pages: public landing, /studio, /admin
│       ├── components/       All React components
│       └── lib/              API client, CSV utils, label helpers
├── citus/                    Citus cluster SQL scripts
│   ├── 01_register_workers.sql
│   ├── 02_citus_distribution.sql
│   ├── 03_verify_cluster.sql
│   └── 04_distributed_queries_demo.sql
├── docker-compose.citus.yml  One-command Citus cluster
├── backend/Dockerfile        Backend and worker container image
├── frontend/Dockerfile       Production Next.js container image
├── docs/                     This documentation directory
└── samples/                  Sample CSV datasets
```

## Subject Coverage

| Requirement | Implementation |
|---|---|
| AI agent with state-space search | `search.py` — agent, grid, random strategies |
| Algorithm selection | `models.py` — 15 algorithm families |
| Hyperparameter optimization | Bounded configuration grids per family |
| Cross-validation | Optional k-fold CV in `search.py` |
| Background execution | `jobs.py` with PostgreSQL job queue |
| Distributed database | Citus coordinator + 2 worker nodes |
| Hash sharding | owner_name distribution column |
| Reference table replication | algorithm_configurations, knowledge_rules |
| Distributed joins | Colocated by owner_name |
| Fault tolerance docs | DISTRIBUTED_DATABASE_ARCHITECTURE.md |

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 15, React 19, TypeScript, Tailwind CSS 4 |
| Backend | FastAPI, Python 3.12, psycopg3, psycopg-pool |
| ML | scikit-learn 1.5+, pandas, numpy, joblib |
| Database | PostgreSQL 16 / Citus 12.1 |
| Cluster | Docker Compose |
| Auth | Scrypt password hashing, session tokens, Google OAuth PKCE |
| Testing | pytest, FastAPI TestClient |
