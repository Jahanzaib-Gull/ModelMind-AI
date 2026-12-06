CREATE TABLE IF NOT EXISTS users (username text PRIMARY KEY, salt bytea NOT NULL, hash bytea NOT NULL);
ALTER TABLE users ADD COLUMN IF NOT EXISTS display_name text;
CREATE TABLE IF NOT EXISTS sessions (token text PRIMARY KEY, username text REFERENCES users ON DELETE CASCADE, expires timestamptz NOT NULL);
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS owner_name text REFERENCES users;
CREATE INDEX IF NOT EXISTS experiments_owner_time ON experiments(owner_name,created_at DESC);
ALTER TABLE experiments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS experiment_workspace ON experiments;
CREATE POLICY experiment_workspace ON experiments USING
 (owner_name IS NOT DISTINCT FROM nullif(current_setting('modelmind.username',true),''))
 WITH CHECK (owner_name IS NOT DISTINCT FROM nullif(current_setting('modelmind.username',true),''));
CREATE TABLE IF NOT EXISTS model_artifacts (
 experiment_id uuid PRIMARY KEY REFERENCES experiments(id) ON DELETE CASCADE, filename text NOT NULL
);
CREATE TABLE IF NOT EXISTS predictions (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, experiment_id uuid REFERENCES experiments(id),
 row_count integer NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS audit_logs (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, experiment_id uuid, action text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE OR REPLACE FUNCTION audit_experiment() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO audit_logs(experiment_id, action) VALUES (NEW.id, 'experiment.created');
 INSERT INTO model_artifacts VALUES (NEW.id, NEW.id::text || '.joblib');
 RETURN NEW;
END; $$;
CREATE OR REPLACE TRIGGER record_experiment AFTER INSERT ON experiments
FOR EACH ROW EXECUTE FUNCTION audit_experiment();
INSERT INTO model_artifacts SELECT id, id::text || '.joblib' FROM experiments ON CONFLICT DO NOTHING;
CREATE OR REPLACE VIEW ranked_models AS SELECT experiment_id, trial_number, model,
 (result->>'utility')::float8 AS utility,
 row_number() OVER (PARTITION BY experiment_id ORDER BY (result->>'utility')::float8 DESC, trial_number) AS rank
 FROM trials;
CREATE MATERIALIZED VIEW IF NOT EXISTS family_performance AS SELECT model, count(*) AS trials,
 avg(utility) AS mean_utility FROM ranked_models GROUP BY model;
CREATE OR REPLACE PROCEDURE refresh_model_analytics() LANGUAGE sql AS $$
 REFRESH MATERIALIZED VIEW family_performance;
$$;


