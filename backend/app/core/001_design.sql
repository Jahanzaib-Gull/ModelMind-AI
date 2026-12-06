-- Immutable migration. Legacy ownership and full reports remain intact.
CREATE TABLE roles (name text PRIMARY KEY);
INSERT INTO roles VALUES ('user'), ('admin');
CREATE TABLE user_roles (
 username text REFERENCES users ON DELETE CASCADE, role_name text REFERENCES roles,
 PRIMARY KEY(username,role_name)
);
CREATE FUNCTION assign_default_role() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN INSERT INTO user_roles VALUES(NEW.username,'user'); RETURN NEW; END $$;
CREATE TRIGGER user_registered AFTER INSERT ON users FOR EACH ROW EXECUTE FUNCTION assign_default_role();
INSERT INTO user_roles SELECT username,'user' FROM users;
CREATE INDEX sessions_expiry ON sessions(expires);
CREATE PROCEDURE cleanup_expired_sessions() LANGUAGE sql AS $$ DELETE FROM sessions WHERE expires<=now() $$;

-- datasets holds owner-scoped content fingerprints. Each version links a logical root
-- and its exact content through two ownership-checked foreign keys.
CREATE TABLE dataset_versions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_name text NOT NULL,
 dataset_id uuid NOT NULL, content_id uuid NOT NULL, version_number integer NOT NULL CHECK(version_number>0),
 original_filename text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(owner_name,dataset_id) REFERENCES datasets(owner_name,id),
 FOREIGN KEY(owner_name,content_id) REFERENCES datasets(owner_name,id),
 UNIQUE(dataset_id,version_number), UNIQUE(dataset_id,content_id), UNIQUE(dataset_id,id)
);
INSERT INTO dataset_versions(owner_name,dataset_id,content_id,version_number,original_filename,created_at)
 SELECT owner_name,id,id,1,original_name,created_at FROM datasets;
CREATE TABLE dataset_columns (
 version_id uuid REFERENCES dataset_versions, position integer CHECK(position>=1),
 name text NOT NULL, data_type text NOT NULL, missing_count integer NOT NULL CHECK(missing_count>=0),
 distinct_count integer NOT NULL CHECK(distinct_count>=0), PRIMARY KEY(version_id,position), UNIQUE(version_id,name)
);
CREATE TABLE dataset_profiles (
 version_id uuid PRIMARY KEY REFERENCES dataset_versions, duplicate_rows integer NOT NULL CHECK(duplicate_rows>=0),
 missing_cells bigint NOT NULL CHECK(missing_cells>=0), profiled_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE experiments ADD COLUMN dataset_version_id uuid,
 ADD FOREIGN KEY(dataset_id,dataset_version_id) REFERENCES dataset_versions(dataset_id,id),
 ADD CHECK(dataset_version_id IS NULL OR dataset_id IS NOT NULL),
 ADD COLUMN status text NOT NULL DEFAULT 'completed' CHECK(status IN ('queued','running','completed','failed','cancelled')),
 ADD COLUMN started_at timestamptz, ADD COLUMN finished_at timestamptz, ADD COLUMN failure_reason text,
 ADD COLUMN target_column text GENERATED ALWAYS AS (report->>'target') STORED,
 ADD COLUMN primary_metric text GENERATED ALWAYS AS (report->>'metric') STORED,
 ADD COLUMN search_strategy text GENERATED ALWAYS AS (report#>>'{options,strategy}') STORED,
 ADD COLUMN experiment_name text GENERATED ALWAYS AS (report->>'experiment_name') STORED;
UPDATE experiments e SET dataset_version_id=v.id FROM dataset_versions v WHERE v.dataset_id=e.dataset_id;
CREATE TABLE experiment_status_history(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, experiment_id uuid NOT NULL REFERENCES experiments ON DELETE CASCADE,
 previous_status text, new_status text NOT NULL, changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX status_history_run ON experiment_status_history(experiment_id,id);
CREATE FUNCTION track_status() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
   IF NEW.status=OLD.status THEN RETURN NEW; END IF;
   IF NOT ((OLD.status='queued' AND NEW.status IN ('running','failed','cancelled')) OR
           (OLD.status='running' AND NEW.status IN ('completed','failed','cancelled'))) THEN
     RAISE EXCEPTION 'Invalid experiment transition % to %',OLD.status,NEW.status;
   END IF;
 END IF;
 INSERT INTO experiment_status_history(experiment_id,previous_status,new_status)
 VALUES(NEW.id,CASE WHEN TG_OP='UPDATE' THEN OLD.status END,NEW.status);
 RETURN NEW;
END $$;
CREATE TRIGGER status_event AFTER INSERT OR UPDATE OF status ON experiments FOR EACH ROW EXECUTE FUNCTION track_status();

ALTER TABLE trials ADD COLUMN utility_score double precision GENERATED ALWAYS AS ((result->>'utility')::float8) STORED,
 ADD COLUMN fit_seconds double precision GENERATED ALWAYS AS ((result->>'seconds')::float8) STORED CHECK(fit_seconds>=0);
CREATE TABLE trial_metrics (
 experiment_id uuid, trial_number integer, metric_name text, evaluation_split text CHECK(evaluation_split IN ('validation','training','cross_validation')),
 metric_value double precision NOT NULL, PRIMARY KEY(experiment_id,trial_number,metric_name,evaluation_split),
 FOREIGN KEY(experiment_id,trial_number) REFERENCES trials ON DELETE CASCADE
);
CREATE FUNCTION extract_trial_metrics() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO trial_metrics SELECT NEW.experiment_id,NEW.trial_number,key,'validation',(value #>> '{}')::float8
 FROM jsonb_each(NEW.result->'validation') WHERE jsonb_typeof(value)='number' AND key<>'prediction_seconds';
 RETURN NEW;
END $$;
CREATE TRIGGER trial_evaluated AFTER INSERT ON trials FOR EACH ROW EXECUTE FUNCTION extract_trial_metrics();
INSERT INTO trial_metrics SELECT experiment_id,trial_number,key,'validation',(value #>> '{}')::float8
 FROM trials CROSS JOIN LATERAL jsonb_each(result->'validation') WHERE jsonb_typeof(value)='number' AND key<>'prediction_seconds';

CREATE TABLE agent_runs(
 experiment_id uuid PRIMARY KEY REFERENCES experiments ON DELETE CASCADE, strategy text NOT NULL,
 configuration jsonb NOT NULL, stopping_reason text
);
CREATE TABLE knowledge_rules(code text, version integer, description text NOT NULL, PRIMARY KEY(code,version));
INSERT INTO knowledge_rules VALUES ('sample_family',1,'Sample an eligible model family'),
 ('explore_neighbor',1,'Explore a nearby configuration and retain improvements in validation utility');
CREATE TABLE agent_observations(
 experiment_id uuid REFERENCES agent_runs ON DELETE CASCADE, trial_number integer, validation jsonb NOT NULL,
 utility double precision NOT NULL, PRIMARY KEY(experiment_id,trial_number),
 FOREIGN KEY(experiment_id,trial_number) REFERENCES trials ON DELETE CASCADE
);
CREATE TABLE agent_decisions(
 experiment_id uuid, trial_number integer, rule_code text NOT NULL, rule_version integer NOT NULL,
 selected_model text NOT NULL, parameters jsonb NOT NULL, PRIMARY KEY(experiment_id,trial_number),
 FOREIGN KEY(experiment_id,trial_number) REFERENCES agent_observations ON DELETE CASCADE,
 FOREIGN KEY(rule_code,rule_version) REFERENCES knowledge_rules
);
INSERT INTO agent_runs SELECT id,search_strategy,report->'options',report->>'stop_reason'
 FROM experiments WHERE search_strategy='agent';
INSERT INTO agent_observations SELECT t.experiment_id,trial_number,result->'validation',utility_score
 FROM trials t JOIN agent_runs USING(experiment_id);
INSERT INTO agent_decisions SELECT t.experiment_id,trial_number,k.code,k.version,model,result->'parameters'
 FROM trials t JOIN agent_runs USING(experiment_id) JOIN knowledge_rules k ON k.description=t.result->>'reason';

-- Registration now follows a successful file write, never experiment initialization.
CREATE OR REPLACE FUNCTION audit_experiment() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN INSERT INTO audit_logs(experiment_id,action) VALUES(NEW.id,'experiment.created'); RETURN NEW; END $$;
ALTER TABLE model_artifacts DROP CONSTRAINT model_artifacts_pkey,
 ADD COLUMN id uuid DEFAULT gen_random_uuid() PRIMARY KEY, ADD COLUMN trial_number integer,
 ADD COLUMN artifact_type text NOT NULL DEFAULT 'trained_pipeline', ADD COLUMN sha256 text CHECK(sha256 ~ '^[0-9a-f]{64}$'),
 ADD COLUMN bytes bigint CHECK(bytes>=0), ADD UNIQUE(experiment_id,filename),
 ADD FOREIGN KEY(experiment_id,trial_number) REFERENCES trials;
CREATE INDEX trials_rank_idx ON trials(experiment_id,utility_score DESC,trial_number);
CREATE OR REPLACE VIEW ranked_models AS SELECT experiment_id,trial_number,model,utility_score AS utility,
 row_number() OVER(PARTITION BY experiment_id ORDER BY utility_score DESC,trial_number) AS rank FROM trials;
CREATE VIEW experiment_summary WITH(security_invoker=true) AS
 SELECT e.id,e.owner_name,e.experiment_name,e.target_column,e.primary_metric,e.search_strategy,e.status,e.dataset_version_id,
 e.created_at,e.started_at,e.finished_at,e.failure_reason,(SELECT count(*) FROM trials t WHERE t.experiment_id=e.id) AS trial_count
 FROM experiments e;
