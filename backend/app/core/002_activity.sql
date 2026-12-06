-- Keep new prediction batches tied to the exact serialized pipeline.
ALTER TABLE model_artifacts ADD UNIQUE(experiment_id,id);
ALTER TABLE predictions ADD COLUMN artifact_id uuid,
 ADD FOREIGN KEY(experiment_id,artifact_id) REFERENCES model_artifacts(experiment_id,id);
CREATE FUNCTION calculate_model_utility(performance float8, seconds float8, cost_weight float8)
RETURNS float8 LANGUAGE plpgsql IMMUTABLE STRICT AS $$
BEGIN
 IF seconds<0 OR performance<0 OR cost_weight NOT BETWEEN 0 AND 1 THEN
   RAISE EXCEPTION 'Invalid utility inputs';
 END IF;
 RETURN (1-cost_weight)*performance-cost_weight*seconds/(1+seconds);
END $$;

-- The creation event already exists. Capture subsequent activity separately.
CREATE FUNCTION audit_run_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO audit_logs(experiment_id,action) VALUES(NEW.id,'experiment.'||NEW.status);
 RETURN NEW;
END $$;
CREATE TRIGGER audit_status AFTER UPDATE OF status ON experiments FOR EACH ROW
 WHEN (OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION audit_run_change();

CREATE VIEW agent_activity_summary WITH(security_invoker=true) AS
 SELECT e.owner_name,e.id AS experiment_id,a.stopping_reason,d.trial_number,d.selected_model,
 k.description AS reason,o.utility,o.validation
 FROM experiments e JOIN agent_runs a ON a.experiment_id=e.id
 JOIN agent_decisions d USING(experiment_id) JOIN agent_observations o USING(experiment_id,trial_number)
 JOIN knowledge_rules k ON (k.code,k.version)=(d.rule_code,d.rule_version);
CREATE VIEW user_workspace_summary WITH(security_invoker=true) AS
 SELECT owner_name,count(*) AS runs,count(*) FILTER(WHERE status='completed') AS completed,
 count(*) FILTER(WHERE status='failed') AS failed,count(DISTINCT dataset_id) AS datasets
 FROM experiments GROUP BY owner_name;
CREATE VIEW model_artifact_inventory WITH(security_invoker=true) AS
 SELECT e.owner_name,m.* FROM experiments e JOIN model_artifacts m ON e.id=m.experiment_id;
CREATE OR REPLACE VIEW dataset_run_metrics WITH(security_invoker=true) AS
 SELECT d.id AS dataset_id,d.owner_name,d.original_name,e.id AS experiment_id,e.created_at,
 e.target_column AS target,e.primary_metric,m.metric_name,m.metric_value,
 e.dataset_version_id,v.version_number
 FROM datasets d JOIN experiments e ON (e.owner_name,e.dataset_id)=(d.owner_name,d.id)
 JOIN experiment_test_metrics m ON m.experiment_id=e.id
 LEFT JOIN dataset_versions v ON v.id=e.dataset_version_id;
