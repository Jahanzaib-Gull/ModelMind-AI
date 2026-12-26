CREATE UNIQUE INDEX IF NOT EXISTS experiments_owner_id_key
    ON experiments(owner_name, id);

ALTER TABLE trials ADD COLUMN IF NOT EXISTS owner_name text;
ALTER TABLE predictions ADD COLUMN IF NOT EXISTS owner_name text;
ALTER TABLE predictions ADD COLUMN IF NOT EXISTS artifact_id uuid;
ALTER TABLE model_artifacts ADD COLUMN IF NOT EXISTS owner_name text;
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS owner_name text;

DO $$
BEGIN
    IF to_regclass('pg_dist_partition') IS NULL THEN
        UPDATE trials t
        SET owner_name = e.owner_name
        FROM experiments e
        WHERE e.id = t.experiment_id AND t.owner_name IS NULL;

        UPDATE predictions p
        SET owner_name = e.owner_name
        FROM experiments e
        WHERE e.id = p.experiment_id AND p.owner_name IS NULL;

        UPDATE model_artifacts m
        SET owner_name = e.owner_name
        FROM experiments e
        WHERE e.id = m.experiment_id AND m.owner_name IS NULL;

        UPDATE audit_logs a
        SET owner_name = e.owner_name
        FROM experiments e
        WHERE e.id = a.experiment_id AND a.owner_name IS NULL;

    END IF;
END $$;

CREATE OR REPLACE VIEW experiment_summary WITH (security_invoker=true) AS
SELECT e.id, e.owner_name, e.experiment_name, e.target_column, e.primary_metric,
       e.search_strategy, e.status, e.dataset_version_id, e.created_at, e.started_at,
       e.finished_at, e.failure_reason,
       (SELECT count(*) FROM trials t
        WHERE t.owner_name=e.owner_name AND t.experiment_id=e.id) AS trial_count
FROM experiments e;

ALTER TABLE trials ALTER COLUMN owner_name SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS trials_owner_experiment_trial_key
    ON trials(owner_name, experiment_id, trial_number);
CREATE UNIQUE INDEX IF NOT EXISTS model_artifacts_owner_id_key
    ON model_artifacts(owner_name, id);
CREATE UNIQUE INDEX IF NOT EXISTS predictions_owner_id_key
    ON predictions(owner_name, id);

CREATE TABLE IF NOT EXISTS agent_runs (
    owner_name text NOT NULL,
    experiment_id uuid NOT NULL,
    strategy text NOT NULL,
    configuration jsonb NOT NULL,
    stopping_reason text,
    PRIMARY KEY (owner_name, experiment_id)
);

CREATE TABLE IF NOT EXISTS agent_observations (
    owner_name text NOT NULL,
    experiment_id uuid NOT NULL,
    trial_number integer NOT NULL,
    validation jsonb NOT NULL,
    utility double precision NOT NULL,
    PRIMARY KEY (owner_name, experiment_id, trial_number)
);

CREATE TABLE IF NOT EXISTS agent_decisions (
    owner_name text NOT NULL,
    experiment_id uuid NOT NULL,
    trial_number integer NOT NULL,
    rule_code text NOT NULL,
    rule_version integer NOT NULL,
    selected_model text NOT NULL,
    parameters jsonb NOT NULL,
    PRIMARY KEY (owner_name, experiment_id, trial_number)
);

CREATE TABLE IF NOT EXISTS experiment_test_metrics (
    owner_name text NOT NULL,
    experiment_id uuid NOT NULL,
    metric_name text NOT NULL,
    metric_value double precision NOT NULL,
    PRIMARY KEY (owner_name, experiment_id, metric_name)
);

ALTER TABLE agent_runs ADD COLUMN IF NOT EXISTS owner_name text;
ALTER TABLE agent_observations ADD COLUMN IF NOT EXISTS owner_name text;
ALTER TABLE agent_decisions ADD COLUMN IF NOT EXISTS owner_name text;
ALTER TABLE experiment_test_metrics ADD COLUMN IF NOT EXISTS owner_name text;

DO $$
BEGIN
    IF to_regclass('pg_dist_partition') IS NULL THEN
        UPDATE agent_runs a
        SET owner_name = e.owner_name
        FROM experiments e
        WHERE e.id = a.experiment_id AND a.owner_name IS NULL;

        UPDATE agent_observations a
        SET owner_name = e.owner_name
        FROM experiments e
        WHERE e.id = a.experiment_id AND a.owner_name IS NULL;

        UPDATE agent_decisions a
        SET owner_name = e.owner_name
        FROM experiments e
        WHERE e.id = a.experiment_id AND a.owner_name IS NULL;

        UPDATE experiment_test_metrics m
        SET owner_name = e.owner_name
        FROM experiments e
        WHERE e.id = m.experiment_id AND m.owner_name IS NULL;
    END IF;
END $$;

ALTER TABLE agent_runs ALTER COLUMN owner_name SET NOT NULL;
ALTER TABLE agent_observations ALTER COLUMN owner_name SET NOT NULL;
ALTER TABLE agent_decisions ALTER COLUMN owner_name SET NOT NULL;
ALTER TABLE experiment_test_metrics ALTER COLUMN owner_name SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS agent_runs_owner_experiment_key
    ON agent_runs(owner_name, experiment_id);
CREATE UNIQUE INDEX IF NOT EXISTS agent_observations_owner_experiment_trial_key
    ON agent_observations(owner_name, experiment_id, trial_number);
CREATE UNIQUE INDEX IF NOT EXISTS agent_decisions_owner_experiment_trial_key
    ON agent_decisions(owner_name, experiment_id, trial_number);
CREATE UNIQUE INDEX IF NOT EXISTS experiment_test_metrics_owner_key
    ON experiment_test_metrics(owner_name, experiment_id, metric_name);
CREATE UNIQUE INDEX IF NOT EXISTS model_artifacts_owner_experiment_file_key
    ON model_artifacts(owner_name, experiment_id, filename);

DO $$
DECLARE
    relation text;
BEGIN
    IF to_regclass('pg_dist_partition') IS NOT NULL THEN
        IF NOT EXISTS (SELECT 1 FROM pg_dist_partition WHERE logicalrelid = 'agent_runs'::regclass) THEN
            PERFORM create_distributed_table('agent_runs', 'owner_name', colocate_with => 'experiments');
        END IF;
        IF NOT EXISTS (
            SELECT 1 FROM pg_dist_partition WHERE logicalrelid = 'agent_observations'::regclass
        ) THEN
            PERFORM create_distributed_table('agent_observations', 'owner_name', colocate_with => 'experiments');
        END IF;
        IF NOT EXISTS (
            SELECT 1 FROM pg_dist_partition WHERE logicalrelid = 'agent_decisions'::regclass
        ) THEN
            PERFORM create_distributed_table('agent_decisions', 'owner_name', colocate_with => 'experiments');
        END IF;
        IF NOT EXISTS (
            SELECT 1 FROM pg_dist_partition WHERE logicalrelid = 'experiment_test_metrics'::regclass
        ) THEN
            PERFORM create_distributed_table(
                'experiment_test_metrics', 'owner_name', colocate_with => 'experiments'
            );
        END IF;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'agent_runs'::regclass AND conname = 'agent_runs_owner_experiment_fkey'
    ) THEN
        ALTER TABLE agent_runs ADD CONSTRAINT agent_runs_owner_experiment_fkey
            FOREIGN KEY (owner_name, experiment_id) REFERENCES experiments(owner_name, id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'trials'::regclass AND conname = 'trials_owner_experiment_fkey'
    ) THEN
        ALTER TABLE trials ADD CONSTRAINT trials_owner_experiment_fkey
            FOREIGN KEY (owner_name, experiment_id) REFERENCES experiments(owner_name, id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'model_artifacts'::regclass AND conname = 'model_artifacts_owner_experiment_fkey'
    ) THEN
        ALTER TABLE model_artifacts ADD CONSTRAINT model_artifacts_owner_experiment_fkey
            FOREIGN KEY (owner_name, experiment_id) REFERENCES experiments(owner_name, id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'predictions'::regclass AND conname = 'predictions_owner_experiment_fkey'
    ) THEN
        ALTER TABLE predictions ADD CONSTRAINT predictions_owner_experiment_fkey
            FOREIGN KEY (owner_name, experiment_id) REFERENCES experiments(owner_name, id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'predictions'::regclass AND conname = 'predictions_owner_artifact_fkey'
    ) THEN
        ALTER TABLE predictions ADD CONSTRAINT predictions_owner_artifact_fkey
            FOREIGN KEY (owner_name, artifact_id) REFERENCES model_artifacts(owner_name, id);
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'agent_observations'::regclass
          AND conname = 'agent_observations_owner_run_fkey'
    ) THEN
        ALTER TABLE agent_observations ADD CONSTRAINT agent_observations_owner_run_fkey
            FOREIGN KEY (owner_name, experiment_id)
            REFERENCES agent_runs(owner_name, experiment_id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'agent_observations'::regclass
          AND conname = 'agent_observations_owner_trial_fkey'
    ) THEN
        ALTER TABLE agent_observations ADD CONSTRAINT agent_observations_owner_trial_fkey
            FOREIGN KEY (owner_name, experiment_id, trial_number)
            REFERENCES trials(owner_name, experiment_id, trial_number) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'agent_decisions'::regclass
          AND conname = 'agent_decisions_owner_observation_fkey'
    ) THEN
        ALTER TABLE agent_decisions ADD CONSTRAINT agent_decisions_owner_observation_fkey
            FOREIGN KEY (owner_name, experiment_id, trial_number)
            REFERENCES agent_observations(owner_name, experiment_id, trial_number) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'agent_decisions'::regclass AND conname = 'agent_decisions_rule_fkey'
    ) THEN
        ALTER TABLE agent_decisions ADD CONSTRAINT agent_decisions_rule_fkey
            FOREIGN KEY (rule_code, rule_version) REFERENCES knowledge_rules(code, version);
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'experiment_test_metrics'::regclass
          AND conname = 'experiment_test_metrics_owner_experiment_fkey'
    ) THEN
        ALTER TABLE experiment_test_metrics ADD CONSTRAINT experiment_test_metrics_owner_experiment_fkey
            FOREIGN KEY (owner_name, experiment_id) REFERENCES experiments(owner_name, id) ON DELETE CASCADE;
    END IF;

    IF to_regclass('pg_dist_partition') IS NULL THEN
        FOREACH relation IN ARRAY ARRAY[
            'trials', 'predictions', 'model_artifacts', 'audit_logs', 'agent_runs',
            'agent_observations', 'agent_decisions', 'experiment_test_metrics'
        ]
        LOOP
            EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', relation);
            EXECUTE format('DROP POLICY IF EXISTS workspace_rows ON %I', relation);
            EXECUTE format(
                'CREATE POLICY workspace_rows ON %I USING (owner_name = nullif(current_setting(''modelmind.username'', true), '''')) WITH CHECK (owner_name = nullif(current_setting(''modelmind.username'', true), ''''))',
                relation
            );
        END LOOP;
    END IF;
END $$;
