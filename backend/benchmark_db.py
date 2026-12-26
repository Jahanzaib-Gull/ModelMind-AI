"""Repeatable ADBMS benchmark suite for standalone PostgreSQL and Citus clusters.

Runs strictly inside an isolated `modelmind_bench` schema so existing application
tables and user records are never modified.

Usage (from backend/):
    .\.venv\Scripts\python.exe benchmark_db.py --sizes 10000 50000 --out ..\benchmark_db_results.json
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import csv
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import time
from uuid import uuid4

import psutil
import psycopg
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent / '.env')

SCHEMA = 'modelmind_bench'
TENANTS = [f'tenant_{i:02d}' for i in range(20)]
MODELS = ['RandomForestClassifier', 'GradientBoostingClassifier', 'LogisticRegression', 'SVC', 'KNeighborsClassifier']


def connect():
    return psycopg.connect(connect_timeout=10, autocommit=True)


def is_citus(conn) -> bool:
    return bool(conn.execute("SELECT EXISTS(SELECT 1 FROM pg_extension WHERE extname='citus')").fetchone()[0])


def setup_schema(conn, citus: bool):
    conn.execute(f'DROP SCHEMA IF EXISTS {SCHEMA} CASCADE')
    conn.execute(f'CREATE SCHEMA {SCHEMA}')
    conn.execute(f"""
        CREATE TABLE {SCHEMA}.experiments (
            owner_name text NOT NULL,
            id uuid NOT NULL,
            status text NOT NULL,
            metric_value double precision NOT NULL,
            created_at timestamptz NOT NULL DEFAULT now(),
            PRIMARY KEY (owner_name, id)
        )
    """)
    conn.execute(f"""
        CREATE TABLE {SCHEMA}.trials (
            owner_name text NOT NULL,
            experiment_id uuid NOT NULL,
            trial_number integer NOT NULL,
            model text NOT NULL,
            utility double precision NOT NULL,
            PRIMARY KEY (owner_name, experiment_id, trial_number)
        )
    """)
    conn.execute(f'CREATE INDEX ON {SCHEMA}.experiments (owner_name, status)')
    conn.execute(f'CREATE INDEX ON {SCHEMA}.trials (owner_name, model)')
    if citus:
        conn.execute(f"SELECT create_distributed_table('{SCHEMA}.experiments', 'owner_name')")
        conn.execute(f"SELECT create_distributed_table('{SCHEMA}.trials', 'owner_name', colocate_with => '{SCHEMA}.experiments')")


def timed(fn):
    proc = psutil.Process()
    rss_before = proc.memory_info().rss
    cpu_before = time.process_time()
    t0 = time.perf_counter()
    result = fn()
    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    cpu_ms = (time.process_time() - cpu_before) * 1000.0
    rss_mb = max(rss_before, proc.memory_info().rss) / (1024 * 1024)
    return result, round(elapsed_ms, 2), round(cpu_ms, 2), round(rss_mb, 2)


def run_benchmark(size: int, concurrency: int) -> dict:
    with connect() as conn:
        citus = is_citus(conn)
        setup_schema(conn, citus)
        workers = 0
        if citus:
            workers = conn.execute(
                "SELECT count(*) FROM pg_dist_node WHERE noderole='primary' AND shouldhaveshards"
            ).fetchone()[0]

        exp_rows = [
            (TENANTS[i % len(TENANTS)], str(uuid4()), 'completed' if i % 5 else 'running', (i % 100) / 100.0)
            for i in range(size)
        ]

        # 1. Batch INSERT
        def do_insert():
            with conn.cursor() as cur:
                with cur.copy(f'COPY {SCHEMA}.experiments (owner_name, id, status, metric_value) FROM STDIN') as cp:
                    for row in exp_rows:
                        cp.write_row(row)
                trial_rows = [
                    (row[0], row[1], 1, MODELS[idx % len(MODELS)], 0.5 + (idx % 50) / 100.0)
                    for idx, row in enumerate(exp_rows)
                ]
                with cur.copy(f'COPY {SCHEMA}.trials (owner_name, experiment_id, trial_number, model, utility) FROM STDIN') as cp:
                    for row in trial_rows:
                        cp.write_row(row)

        _, ins_ms, ins_cpu, ins_rss = timed(do_insert)

        # 2. SELECT (single-tenant point/range)
        _, sel_ms, sel_cpu, sel_rss = timed(
            lambda: conn.execute(
                f"SELECT count(*), avg(metric_value) FROM {SCHEMA}.experiments WHERE owner_name = %s",
                (TENANTS[0],),
            ).fetchone()
        )

        # 3. UPDATE
        _, upd_ms, upd_cpu, upd_rss = timed(
            lambda: conn.execute(
                f"UPDATE {SCHEMA}.experiments SET metric_value = metric_value + 0.01 WHERE owner_name = %s",
                (TENANTS[1],),
            )
        )

        # 4. Aggregation across all tenants
        _, agg_ms, agg_cpu, agg_rss = timed(
            lambda: conn.execute(
                f"SELECT model, count(*), avg(utility) FROM {SCHEMA}.trials GROUP BY model ORDER BY avg(utility) DESC"
            ).fetchall()
        )

        # 5. Distributed/colocated JOIN + EXPLAIN plan
        join_sql = (
            f"SELECT e.owner_name, t.model, count(*), avg(t.utility) "
            f"FROM {SCHEMA}.experiments e JOIN {SCHEMA}.trials t "
            f"ON (t.owner_name, t.experiment_id) = (e.owner_name, e.id) "
            f"GROUP BY e.owner_name, t.model ORDER BY avg(t.utility) DESC LIMIT 20"
        )
        plan, join_ms, join_cpu, join_rss = timed(
            lambda: conn.execute('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ' + join_sql).fetchone()[0][0]
        )

        # 6. Concurrent SELECT requests
        def worker_query(idx: int):
            with connect() as c:
                c.execute(
                    f"SELECT count(*), max(metric_value) FROM {SCHEMA}.experiments WHERE owner_name = %s",
                    (TENANTS[idx % len(TENANTS)],),
                ).fetchone()

        def do_concurrent():
            total_ops = concurrency * 4
            with ThreadPoolExecutor(max_workers=concurrency) as pool:
                list(pool.map(worker_query, range(total_ops)))
            return total_ops

        total_ops, conc_ms, conc_cpu, conc_rss = timed(do_concurrent)
        throughput = round(total_ops / max(conc_ms / 1000.0, 1e-6), 2)

        shard_summary = []
        if citus:
            shard_summary = [
                {'table': r[0], 'node': r[1], 'shards': r[2]}
                for r in conn.execute(
                    f"""
                    SELECT s.logicalrelid::text, n.nodename, count(*)
                    FROM pg_dist_shard s
                    JOIN pg_dist_placement p ON p.shardid = s.shardid
                    JOIN pg_dist_node n ON n.groupid = p.groupid
                    WHERE s.logicalrelid::text LIKE '{SCHEMA}.%%'
                    GROUP BY 1, 2 ORDER BY 1, 2
                    """
                )
            ]

        conn.execute(f'DROP SCHEMA IF EXISTS {SCHEMA} CASCADE')

        return {
            'timestamp': datetime.now(timezone.utc).isoformat(),
            'mode': 'citus_distributed' if citus else 'single_postgres',
            'workers': workers,
            'rows_per_table': size,
            'concurrency': concurrency,
            'insert_ms': ins_ms,
            'insert_rows_per_sec': round((size * 2) / max(ins_ms / 1000.0, 1e-6), 2),
            'select_ms': sel_ms,
            'update_ms': upd_ms,
            'aggregate_ms': agg_ms,
            'join_ms': join_ms,
            'concurrent_ops': total_ops,
            'concurrent_ms': conc_ms,
            'concurrent_ops_per_sec': throughput,
            'cpu_ms_join': join_cpu,
            'rss_mb_peak': max(ins_rss, sel_rss, upd_rss, agg_rss, join_rss, conc_rss),
            'join_execution_time_ms': plan.get('Execution Time'),
            'join_plan_node': plan.get('Plan', {}).get('Node Type'),
            'shard_summary': shard_summary,
        }


def main():
    parser = argparse.ArgumentParser(description='ModelMind AI ADBMS benchmark runner.')
    parser.add_argument('--sizes', nargs='+', type=int, default=[10000])
    parser.add_argument('--concurrency', type=int, default=8)
    parser.add_argument('--out', default='benchmark_db_results.json')
    parser.add_argument('--csv', default='benchmark_db_results.csv')
    args = parser.parse_args()

    results = []
    for size in args.sizes:
        print(f'Running benchmark for size={size:,}, concurrency={args.concurrency}...')
        entry = run_benchmark(size, args.concurrency)
        results.append(entry)
        print(
            f"  mode={entry['mode']} insert={entry['insert_ms']}ms ({entry['insert_rows_per_sec']} rows/s) "
            f"select={entry['select_ms']}ms update={entry['update_ms']}ms agg={entry['aggregate_ms']}ms "
            f"join={entry['join_ms']}ms conc={entry['concurrent_ops_per_sec']} ops/s"
        )

    Path(args.out).write_text(json.dumps(results, indent=2), encoding='utf-8')
    if results:
        keys = [k for k in results[0].keys() if k != 'shard_summary']
        with Path(args.csv).open('w', newline='', encoding='utf-8') as f:
            writer = csv.DictWriter(f, fieldnames=keys)
            writer.writeheader()
            for r in results:
                writer.writerow({k: r[k] for k in keys})
    print(f'Saved results to {args.out} and {args.csv}')


if __name__ == '__main__':
    main()
