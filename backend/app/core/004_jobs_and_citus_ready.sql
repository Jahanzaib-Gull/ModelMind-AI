-- Non-destructive migration: background compute job queue, 'pending' status,
-- and reference algorithm catalog for AI explainability and Citus reference replication.

-- 1. Allow 'pending' status in experiments while keeping all existing rows intact.
DO $$
DECLARE
    constraint_name text;
BEGIN
    SELECT c.conname INTO constraint_name
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    WHERE t.relname = 'experiments'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%status%'
      AND pg_get_constraintdef(c.oid) ILIKE '%queued%'
      AND pg_get_constraintdef(c.oid) NOT ILIKE '%pending%';
    IF constraint_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE experiments DROP CONSTRAINT %I', constraint_name);
        ALTER TABLE experiments ADD CONSTRAINT experiments_status_check
            CHECK (status IN ('pending','queued','running','completed','failed','cancelled'));
    END IF;
END $$;

-- Allow valid transitions from pending -> queued/cancelled/failed as well.
CREATE OR REPLACE FUNCTION track_status() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
   IF NEW.status=OLD.status THEN RETURN NEW; END IF;
   IF NOT ((OLD.status='pending' AND NEW.status IN ('queued','running','failed','cancelled')) OR
           (OLD.status='queued' AND NEW.status IN ('running','failed','cancelled')) OR
           (OLD.status='running' AND NEW.status IN ('completed','failed','cancelled'))) THEN
     RAISE EXCEPTION 'Invalid experiment transition % to %',OLD.status,NEW.status;
   END IF;
 END IF;
 INSERT INTO experiment_status_history(experiment_id,previous_status,new_status)
 VALUES(NEW.id,CASE WHEN TG_OP='UPDATE' THEN OLD.status END,NEW.status);
 RETURN NEW;
END $$;

-- 2. Persistent background ML compute job queue (independent of Citus DB workers).
CREATE TABLE IF NOT EXISTS experiment_jobs (
    experiment_id uuid PRIMARY KEY REFERENCES experiments(id) ON DELETE CASCADE,
    owner_name text NOT NULL REFERENCES users(username),
    dataset_storage_key text NOT NULL,
    dataset_name text NOT NULL,
    dataset_id uuid,
    target_column text NOT NULL,
    options jsonb NOT NULL,
    status text NOT NULL DEFAULT 'queued'
        CHECK (status IN ('pending','queued','running','completed','failed','cancelled')),
    worker_id text,
    current_trial integer NOT NULL DEFAULT 0 CHECK (current_trial >= 0),
    total_trials integer NOT NULL DEFAULT 0 CHECK (total_trials >= 0),
    current_model text,
    best_utility double precision,
    cancel_requested boolean NOT NULL DEFAULT false,
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    max_attempts integer NOT NULL DEFAULT 2 CHECK (max_attempts >= 1),
    error_message text,
    created_at timestamptz NOT NULL DEFAULT now(),
    started_at timestamptz,
    heartbeat_at timestamptz,
    finished_at timestamptz
);

CREATE INDEX IF NOT EXISTS experiment_jobs_queue_idx
    ON experiment_jobs(status, created_at ASC)
    WHERE status IN ('pending','queued','running');

ALTER TABLE experiment_jobs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS workspace_jobs ON experiment_jobs;
CREATE POLICY workspace_jobs ON experiment_jobs
    USING (owner_name = nullif(current_setting('modelmind.username', true), ''));

-- 3. Reference table of supported ML algorithm families (replicated in Citus).
CREATE TABLE IF NOT EXISTS algorithm_configurations (
    code text PRIMARY KEY,
    task text NOT NULL CHECK (task IN ('classification','regression')),
    display_name text NOT NULL,
    max_training_rows integer,
    requires_numeric_only boolean NOT NULL DEFAULT false,
    hyperparameter_space jsonb NOT NULL,
    notes text NOT NULL DEFAULT ''
);

INSERT INTO algorithm_configurations (code, task, display_name, max_training_rows, requires_numeric_only, hyperparameter_space, notes)
VALUES
    ('LogisticRegression', 'classification', 'Logistic Regression', NULL, false, '{"C":[0.1,1,10],"class_weight":[null,"balanced"],"max_iter":[700]}'::jsonb, 'Linear baseline with L2 regularization'),
    ('DecisionTreeClassifier', 'classification', 'Decision Tree', NULL, false, '{"max_depth":[5,10,null],"min_samples_leaf":[1,3]}'::jsonb, 'Interpretable tree classifier'),
    ('RandomForestClassifier', 'classification', 'Random Forest', NULL, false, '{"n_estimators":[50,100,200],"max_depth":[5,10,20]}'::jsonb, 'Bagged tree ensemble'),
    ('KNeighborsClassifier', 'classification', 'K-Nearest Neighbors', NULL, false, '{"n_neighbors":[5,9,15],"weights":["uniform","distance"]}'::jsonb, 'Distance-based non-parametric classifier'),
    ('GradientBoostingClassifier', 'classification', 'Gradient Boosting', NULL, false, '{"n_estimators":[50,100],"max_depth":[2,3]}'::jsonb, 'Sequential boosted tree ensemble'),
    ('SVC', 'classification', 'Support Vector Machine', 3500, false, '{"C":[0.1,1,10],"probability":[true]}'::jsonb, 'Kernel SVM capped at 3500 training rows'),
    ('GaussianNB', 'classification', 'Gaussian Naive Bayes', NULL, false, '{"var_smoothing":[1e-9,1e-8,1e-7]}'::jsonb, 'Fast probabilistic baseline'),
    ('LinearRegression', 'regression', 'Linear Regression', NULL, false, '{}'::jsonb, 'Ordinary least squares baseline'),
    ('Ridge', 'regression', 'Ridge Regression', NULL, false, '{"alpha":[0.1,1.0,10.0,100.0]}'::jsonb, 'L2-regularized linear regression'),
    ('DecisionTreeRegressor', 'regression', 'Decision Tree Regressor', NULL, false, '{"max_depth":[5,10,null],"min_samples_leaf":[1,3]}'::jsonb, 'Interpretable tree regressor'),
    ('RandomForestRegressor', 'regression', 'Random Forest Regressor', NULL, false, '{"n_estimators":[50,100,200],"max_depth":[5,10,20]}'::jsonb, 'Bagged tree ensemble regressor'),
    ('KNeighborsRegressor', 'regression', 'K-Nearest Neighbors Regressor', NULL, false, '{"n_neighbors":[5,9,15],"weights":["uniform","distance"]}'::jsonb, 'Distance-based regressor'),
    ('GradientBoostingRegressor', 'regression', 'Gradient Boosting Regressor', NULL, false, '{"n_estimators":[50,100],"max_depth":[2,3]}'::jsonb, 'Sequential boosted tree regressor'),
    ('SVR', 'regression', 'Support Vector Regressor', 3500, false, '{"C":[0.1,1,10]}'::jsonb, 'Kernel SVR capped at 3500 training rows'),
    ('PolynomialRegression', 'regression', 'Polynomial Regression', NULL, true, '{"degree":[2,3]}'::jsonb, 'Used only for <=10 numeric-only features')
ON CONFLICT (code) DO UPDATE SET
    display_name = EXCLUDED.display_name,
    max_training_rows = EXCLUDED.max_training_rows,
    requires_numeric_only = EXCLUDED.requires_numeric_only,
    hyperparameter_space = EXCLUDED.hyperparameter_space,
    notes = EXCLUDED.notes;
