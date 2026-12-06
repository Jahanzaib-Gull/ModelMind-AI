-- Move audit events atomically into monthly UTC partitions; preserve their IDs.
ALTER TABLE audit_logs RENAME TO audit_logs_before_partitioning;
CREATE TABLE audit_logs (
 id bigint GENERATED ALWAYS AS IDENTITY, experiment_id uuid, action text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(created_at,id)
) PARTITION BY RANGE(created_at);
CREATE PROCEDURE create_audit_partition(month_start date) LANGUAGE plpgsql AS $$
DECLARE first_day date := date_trunc('month',month_start)::date;
BEGIN
 EXECUTE format('CREATE TABLE IF NOT EXISTS %I PARTITION OF audit_logs FOR VALUES FROM (%L) TO (%L)',
   'audit_logs_' || to_char(first_day,'YYYY_MM'), first_day::text || ' 00:00 UTC',
   (first_day + interval '1 month')::date::text || ' 00:00 UTC');
END $$;
DO $$
DECLARE month_date date;
BEGIN
 FOR month_date IN SELECT generate_series(
   date_trunc('month',least(now(),(SELECT min(created_at) FROM audit_logs_before_partitioning)) AT TIME ZONE 'UTC'),
   date_trunc('month',greatest(now(),(SELECT max(created_at) FROM audit_logs_before_partitioning)) AT TIME ZONE 'UTC')+interval '1 month',
   interval '1 month')::date
 LOOP CALL create_audit_partition(month_date); END LOOP;
END $$;
CREATE TABLE audit_logs_default PARTITION OF audit_logs DEFAULT;
INSERT INTO audit_logs OVERRIDING SYSTEM VALUE SELECT id,experiment_id,action,created_at FROM audit_logs_before_partitioning;
SELECT setval(pg_get_serial_sequence('audit_logs','id'),coalesce(max(id),1),count(*)>0) FROM audit_logs;
DO $$ BEGIN
 IF EXISTS(SELECT * FROM audit_logs_before_partitioning EXCEPT ALL SELECT * FROM audit_logs) THEN
  RAISE EXCEPTION 'Audit migration verification failed';
 END IF;
END $$;
DROP TABLE audit_logs_before_partitioning;
CREATE INDEX audit_experiment_time_idx ON audit_logs(experiment_id,created_at DESC);

-- Invoker privileges and transaction-local workspace apply to dependent rows.
ALTER VIEW ranked_models SET(security_invoker=true);
DO $$
DECLARE relation text;
BEGIN
 FOREACH relation IN ARRAY ARRAY['trials','trial_metrics','experiment_test_metrics','agent_runs',
   'agent_decisions','agent_observations','experiment_status_history','predictions','model_artifacts','audit_logs']
 LOOP
   EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',relation);
   EXECUTE format('CREATE POLICY workspace_rows ON %I USING (EXISTS (SELECT 1 FROM experiments e WHERE e.id=%I.experiment_id))',relation,relation);
 END LOOP;
 FOREACH relation IN ARRAY ARRAY['datasets','dataset_versions']
 LOOP
   EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',relation);
   EXECUTE format('CREATE POLICY owned_dataset ON %I USING(owner_name=nullif(current_setting(''modelmind.username'',true),''''))',relation);
 END LOOP;
 FOREACH relation IN ARRAY ARRAY['dataset_columns','dataset_profiles']
 LOOP
   EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',relation);
   EXECUTE format('CREATE POLICY owned_version ON %I USING(EXISTS(SELECT 1 FROM dataset_versions v WHERE v.id=version_id))',relation);
 END LOOP;
END $$;
