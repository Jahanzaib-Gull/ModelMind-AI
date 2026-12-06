from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query

from app.core import database
from .accounts import is_admin, require_user

router = APIRouter(prefix="/api/admin")


def connection(owner=Depends(require_user)):
    with database.connect() as conn:
        if not is_admin(conn, owner):
            raise HTTPException(403, "An administrator account is required.")
        yield conn


def rows(conn, sql, args=()):
    result = conn.execute(sql, args)
    names = [field.name for field in result.description]
    return [dict(zip(names, row)) for row in result]


@router.get("/overview")
def overview(conn=Depends(connection), owner=Depends(require_user)):
    summary = rows(conn, """
        SELECT current_database() AS name, current_setting('server_version') AS version,
          pg_size_pretty(pg_database_size(current_database())) AS size,
          (SELECT count(*) FROM pg_class WHERE relnamespace=current_schema()::regnamespace
            AND relkind IN ('r','p') AND NOT relispartition) AS tables,
          (SELECT count(*) FROM users) AS users, (SELECT count(*) FROM trials) AS trials,
          (SELECT count(*) FROM model_artifacts) AS artifacts,
          (SELECT count(*) FROM datasets) AS datasets, (SELECT count(*) FROM experiments) AS experiments
    """)[0]
    return {"database": summary, "admin": owner, "counts": dict(conn.execute(
        "SELECT status, count(*) FROM experiments GROUP BY status ORDER BY status"))}


@router.get("/schema")
def schema(conn=Depends(connection)):
    tables = rows(conn, """
        SELECT t.oid, t.relname AS name, pg_size_pretty(pg_total_relation_size(t.oid)) AS size,
          t.relrowsecurity AS rls,
          ARRAY(SELECT pg_get_indexdef(indexrelid) FROM pg_index WHERE indrelid=t.oid) AS indexes,
          ARRAY(SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid=t.oid
                AND contype IN ('p','u','f') ORDER BY conname) AS keys
        FROM pg_class t WHERE t.relnamespace=current_schema()::regnamespace
          AND t.relkind IN ('r','p') AND NOT t.relispartition ORDER BY t.relname
    """)
    by_oid = {t.pop("oid"): t for t in tables}
    for table in tables:
        table.update(columns=[], relationships=[])
    for col in rows(conn, """
        SELECT attrelid AS oid, attname AS name, format_type(atttypid,atttypmod) AS type,
          NOT attnotnull AS nullable,
          ARRAY(SELECT DISTINCT contype::text FROM pg_constraint
            WHERE conrelid=attrelid AND attnum=ANY(conkey) AND contype IN ('p','f','u')) AS tags
        FROM pg_attribute WHERE attrelid=ANY(%s::oid[]) AND attnum>0 AND NOT attisdropped ORDER BY attnum
    """, (list(by_oid),)):
        by_oid[col.pop("oid")]["columns"].append(col)
    for rel in rows(conn, """
        SELECT k.conrelid AS oid,k.conname AS constraint_name,a.attname AS source,
          t.relname AS target,b.attname AS destination
        FROM pg_constraint k JOIN pg_class t ON t.oid=k.confrelid
        CROSS JOIN LATERAL unnest(k.conkey,k.confkey) WITH ORDINALITY AS pair(src,dst,pos)
        JOIN pg_attribute a ON a.attrelid=k.conrelid AND a.attnum=pair.src
        JOIN pg_attribute b ON b.attrelid=k.confrelid AND b.attnum=pair.dst
        WHERE k.contype='f' AND k.conrelid=ANY(%s::oid[]) AND k.confrelid=ANY(%s::oid[])
        ORDER BY k.conname,pair.pos
    """, (list(by_oid),list(by_oid))):
        by_oid[rel.pop("oid")]["relationships"].append(rel)
    return {"tables": tables}


# Explicit projections keep raw uploads, credentials and model payloads out of admin lists.
LISTS = {
    "users": ("SELECT username FROM users", "username"),
    "trials": ("SELECT experiment_id, trial_number, model FROM trials", "experiment_id, trial_number"),
    "artifacts": ("SELECT experiment_id, filename, bytes FROM model_artifacts", "experiment_id, filename"),
    "datasets": ("""SELECT d.id,d.original_name AS dataset,d.owner_name AS owner,d.row_count AS rows,
        count(DISTINCT v.id) AS versions,count(e.id) AS runs FROM datasets d
        LEFT JOIN dataset_versions v ON v.dataset_id=d.id LEFT JOIN experiments e ON e.dataset_version_id=v.id
        GROUP BY d.id""", "runs DESC, id"),
    "experiments": ("""SELECT id,experiment_name AS experiment,owner_name AS owner,dataset_id,
        status,created_at,failure_reason FROM experiments""", "created_at DESC, id"),
    "audit": ("""SELECT l.id,l.created_at,l.action,l.experiment_id,
        coalesce(e.experiment_name,e.report->>'dataset_name') AS experiment FROM audit_logs l
        LEFT JOIN experiments e ON e.id=l.experiment_id""", "created_at DESC, id DESC"),
}


@router.get("/records/{kind}")
def records(kind: Literal["users","trials","artifacts","datasets","experiments","audit"],
            q: str = Query("", max_length=160), status: str = "", dataset: str = "",
            page: int = Query(1, ge=1, le=1000000), conn=Depends(connection)):
    projection, order = LISTS[kind]
    where, args = [], []
    if q:
        where.append("strpos(lower(to_jsonb(r)::text),lower(%s))>0")
        args.append(q)
    if kind == "experiments" and status:
        where.append("status=%s")
        args.append(status)
    if kind == "experiments" and dataset:
        where.append("dataset_id::text=%s")
        args.append(dataset)
    condition = " WHERE " + " AND ".join(where) if where else ""
    result = rows(conn, f"SELECT * FROM ({projection}) r{condition} ORDER BY {order} LIMIT 26 OFFSET %s",
                  (*args, (page-1)*25))
    return {"rows": result[:25], "more": len(result)>25}


@router.get("/query-plan")
def query_plan(conn=Depends(connection)):
    sql = "SELECT id,status,created_at FROM experiments ORDER BY created_at DESC LIMIT 20"
    plan = conn.execute("EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) " + sql).fetchone()[0][0]
    return {"query": sql, "plan": plan}

