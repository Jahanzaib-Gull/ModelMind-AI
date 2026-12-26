-- Step 2: ModelMind AI Citus Distributed & Reference Schema.
-- Distribution strategy:
--   - Local tables (coordinator only): users, sessions, roles, user_roles
--     (auth lookups & global uniqueness remain simple and strongly consistent).
--   - Reference tables (replicated on every node): algorithm_configurations, knowledge_rules
--     (small read-mostly lookup tables available locally on every worker for joins).
--   - Distributed tables (hash-sharded on owner_name, colocated together):
--     datasets, dataset_versions, experiments, trials, experiment_jobs,
--     predictions, model_artifacts, audit_logs.
--
-- Note on Citus constraints:
--   Every PRIMARY KEY, UNIQUE constraint, and FOREIGN KEY between distributed tables
--   includes the distribution column (owner_name) so joins and FKs stay colocated on
--   the same shard/worker without cross-worker transactions.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------- LOCAL AUTH / RBAC TABLES (Coordinator) ----------
CREATE TABLE IF NOT EXISTS users (
    username text PRIMARY KEY,
    salt bytea NOT NULL,
    hash bytea NOT NULL,
    display_name text
);

CREATE TABLE IF NOT EXISTS sessions (
    token text PRIMARY KEY,
    username text REFERENCES users(username) ON DELETE CASCADE,
    expires timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);

CREATE TABLE IF NOT EXISTS roles (name text PRIMARY KEY);
INSERT INTO roles VALUES ('user'), ('admin') ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS user_roles (
    username text REFERENCES users(username) ON DELETE CASCADE,
    role_name text REFERENCES roles(name),
    PRIMARY KEY (username, role_name)
);

-- ---------- REFERENCE TABLES (Replicated to ALL workers) ----------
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
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS knowledge_rules (
    code text,
    version integer,
    description text NOT NULL,
    PRIMARY KEY (code, version)
);
INSERT INTO knowledge_rules VALUES
    ('sample_family', 1, 'Sample an eligible model family'),
    ('explore_neighbor', 1, 'Explore a nearby configuration and retain improvements in validation utility')
ON CONFLICT DO NOTHING;

-- Promote reference tables if not already distributed/replicated.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_dist_partition WHERE logicalrelid = 'algorithm_configurations'::regclass) THEN
        PERFORM create_reference_table('algorithm_configurations');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_dist_partition WHERE logicalrelid = 'knowledge_rules'::regclass) THEN
        PERFORM create_reference_table('knowledge_rules');
    END IF;
END $$;

-- ---------- DISTRIBUTED TABLES (Hash-sharded & colocated on owner_name) ----------
CREATE TABLE IF NOT EXISTS datasets (
    owner_name text NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    original_name text NOT NULL,
    content_sha256 text NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
    byte_count integer NOT NULL CHECK (byte_count > 0),
    row_count integer NOT NULL CHECK (row_count > 0),
    column_count integer NOT NULL CHECK (column_count > 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (owner_name, id),
    UNIQUE (owner_name, content_sha256)
);

CREATE TABLE IF NOT EXISTS dataset_versions (
    owner_name text NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    dataset_id uuid NOT NULL,
    content_id uuid NOT NULL,
    version_number integer NOT NULL CHECK (version_number > 0),
    original_filename text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (owner_name, id),
    UNIQUE (owner_name, dataset_id, version_number),
    UNIQUE (owner_name, dataset_id, content_id),
    FOREIGN KEY (owner_name, dataset_id) REFERENCES datasets(owner_name, id) ON DELETE CASCADE,
    FOREIGN KEY (owner_name, content_id) REFERENCES datasets(owner_name, id)
);

CREATE TABLE IF NOT EXISTS dataset_columns (
    owner_name text NOT NULL,
    version_id uuid NOT NULL,
    position integer NOT NULL CHECK (position >= 1),
    name text NOT NULL,
    data_type text NOT NULL,
    missing_count integer NOT NULL CHECK (missing_count >= 0),
    distinct_count integer NOT NULL CHECK (distinct_count >= 0),
    PRIMARY KEY (owner_name, version_id, position),
    UNIQUE (owner_name, version_id, name),
    FOREIGN KEY (owner_name, version_id) REFERENCES dataset_versions(owner_name, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS dataset_profiles (
    owner_name text NOT NULL,
    version_id uuid NOT NULL,
    duplicate_rows integer NOT NULL CHECK (duplicate_rows >= 0),
    missing_cells bigint NOT NULL CHECK (missing_cells >= 0),
    profiled_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (owner_name, version_id),
    FOREIGN KEY (owner_name, version_id) REFERENCES dataset_versions(owner_name, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS experiments (
    owner_name text NOT NULL,
    id uuid NOT NULL,
    dataset_id uuid,
    dataset_version_id uuid,
    report jsonb NOT NULL,
    status text NOT NULL DEFAULT 'completed'
        CHECK (status IN ('pending','queued','running','completed','failed','cancelled')),
    created_at timestamptz NOT NULL DEFAULT now(),
    started_at timestamptz,
    finished_at timestamptz,
    failure_reason text,
    target_column text GENERATED ALWAYS AS (report->>'target') STORED,
    primary_metric text GENERATED ALWAYS AS (report->>'metric') STORED,
    search_strategy text GENERATED ALWAYS AS (report#>>'{options,strategy}') STORED,
    experiment_name text GENERATED ALWAYS AS (report->>'experiment_name') STORED,
    PRIMARY KEY (owner_name, id),
    FOREIGN KEY (owner_name, dataset_id) REFERENCES datasets(owner_name, id)
);
CREATE INDEX IF NOT EXISTS experiments_owner_created_idx ON experiments(owner_name, created_at DESC);

CREATE TABLE IF NOT EXISTS trials (
    owner_name text NOT NULL,
    experiment_id uuid NOT NULL,
    trial_number integer NOT NULL,
    model text NOT NULL,
    result jsonb NOT NULL,
    utility_score double precision GENERATED ALWAYS AS ((result->>'utility')::float8) STORED,
    fit_seconds double precision GENERATED ALWAYS AS ((result->>'seconds')::float8) STORED,
    PRIMARY KEY (owner_name, experiment_id, trial_number),
    FOREIGN KEY (owner_name, experiment_id) REFERENCES experiments(owner_name, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS trials_rank_idx ON trials(owner_name, experiment_id, utility_score DESC, trial_number);

CREATE TABLE IF NOT EXISTS agent_runs (
    owner_name text NOT NULL,
    experiment_id uuid NOT NULL,
    strategy text NOT NULL,
    configuration jsonb NOT NULL,
    stopping_reason text,
    PRIMARY KEY (owner_name, experiment_id),
    FOREIGN KEY (owner_name, experiment_id) REFERENCES experiments(owner_name, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS agent_observations (
    owner_name text NOT NULL,
    experiment_id uuid NOT NULL,
    trial_number integer NOT NULL,
    validation jsonb NOT NULL,
    utility double precision NOT NULL,
    PRIMARY KEY (owner_name, experiment_id, trial_number),
    FOREIGN KEY (owner_name, experiment_id) REFERENCES agent_runs(owner_name, experiment_id) ON DELETE CASCADE,
    FOREIGN KEY (owner_name, experiment_id, trial_number)
        REFERENCES trials(owner_name, experiment_id, trial_number) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS agent_decisions (
    owner_name text NOT NULL,
    experiment_id uuid NOT NULL,
    trial_number integer NOT NULL,
    rule_code text NOT NULL,
    rule_version integer NOT NULL,
    selected_model text NOT NULL,
    parameters jsonb NOT NULL,
    PRIMARY KEY (owner_name, experiment_id, trial_number),
    FOREIGN KEY (owner_name, experiment_id, trial_number)
        REFERENCES agent_observations(owner_name, experiment_id, trial_number) ON DELETE CASCADE,
    FOREIGN KEY (rule_code, rule_version) REFERENCES knowledge_rules(code, version)
);

CREATE TABLE IF NOT EXISTS experiment_test_metrics (
    owner_name text NOT NULL,
    experiment_id uuid NOT NULL,
    metric_name text NOT NULL,
    metric_value double precision NOT NULL,
    PRIMARY KEY (owner_name, experiment_id, metric_name),
    FOREIGN KEY (owner_name, experiment_id) REFERENCES experiments(owner_name, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS experiment_jobs (
    owner_name text NOT NULL,
    experiment_id uuid NOT NULL,
    dataset_storage_key text NOT NULL,
    dataset_name text NOT NULL,
    dataset_id uuid,
    target_column text NOT NULL,
    options jsonb NOT NULL,
    status text NOT NULL DEFAULT 'queued'
        CHECK (status IN ('pending','queued','running','completed','failed','cancelled')),
    worker_id text,
    current_trial integer NOT NULL DEFAULT 0,
    total_trials integer NOT NULL DEFAULT 0,
    current_model text,
    best_utility double precision,
    cancel_requested boolean NOT NULL DEFAULT false,
    attempts integer NOT NULL DEFAULT 0,
    max_attempts integer NOT NULL DEFAULT 2,
    error_message text,
    created_at timestamptz NOT NULL DEFAULT now(),
    started_at timestamptz,
    heartbeat_at timestamptz,
    finished_at timestamptz,
    PRIMARY KEY (owner_name, experiment_id),
    FOREIGN KEY (owner_name, experiment_id) REFERENCES experiments(owner_name, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS predictions (
    owner_name text NOT NULL,
    id bigint GENERATED ALWAYS AS IDENTITY,
    experiment_id uuid NOT NULL,
    artifact_id uuid,
    row_count integer NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (owner_name, id),
    FOREIGN KEY (owner_name, experiment_id) REFERENCES experiments(owner_name, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS model_artifacts (
    owner_name text NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    experiment_id uuid NOT NULL,
    filename text NOT NULL,
    trial_number integer,
    artifact_type text NOT NULL DEFAULT 'trained_pipeline',
    sha256 text CHECK (sha256 ~ '^[0-9a-f]{64}$'),
    bytes bigint CHECK (bytes >= 0),
    PRIMARY KEY (owner_name, id),
    UNIQUE (owner_name, experiment_id, filename),
    FOREIGN KEY (owner_name, experiment_id) REFERENCES experiments(owner_name, id) ON DELETE CASCADE
);
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'predictions'::regclass AND conname = 'predictions_owner_artifact_fkey'
    ) THEN
        ALTER TABLE predictions ADD CONSTRAINT predictions_owner_artifact_fkey
            FOREIGN KEY (owner_name, artifact_id) REFERENCES model_artifacts(owner_name, id);
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS audit_logs (
    owner_name text NOT NULL,
    id bigint GENERATED ALWAYS AS IDENTITY,
    experiment_id uuid,
    action text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (owner_name, id)
);
CREATE INDEX IF NOT EXISTS audit_owner_time_idx ON audit_logs(owner_name, created_at DESC);

-- Distribute all tenant tables colocated on owner_name.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_dist_partition WHERE logicalrelid = 'datasets'::regclass) THEN
        PERFORM create_distributed_table('datasets', 'owner_name');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_dist_partition WHERE logicalrelid = 'dataset_versions'::regclass) THEN
        PERFORM create_distributed_table('dataset_versions', 'owner_name', colocate_with => 'datasets');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_dist_partition WHERE logicalrelid = 'dataset_columns'::regclass) THEN
        PERFORM create_distributed_table('dataset_columns', 'owner_name', colocate_with => 'dataset_versions');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_dist_partition WHERE logicalrelid = 'dataset_profiles'::regclass) THEN
        PERFORM create_distributed_table('dataset_profiles', 'owner_name', colocate_with => 'dataset_versions');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_dist_partition WHERE logicalrelid = 'experiments'::regclass) THEN
        PERFORM create_distributed_table('experiments', 'owner_name', colocate_with => 'datasets');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_dist_partition WHERE logicalrelid = 'trials'::regclass) THEN
        PERFORM create_distributed_table('trials', 'owner_name', colocate_with => 'experiments');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_dist_partition WHERE logicalrelid = 'agent_runs'::regclass) THEN
        PERFORM create_distributed_table('agent_runs', 'owner_name', colocate_with => 'experiments');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_dist_partition WHERE logicalrelid = 'agent_observations'::regclass) THEN
        PERFORM create_distributed_table('agent_observations', 'owner_name', colocate_with => 'experiments');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_dist_partition WHERE logicalrelid = 'agent_decisions'::regclass) THEN
        PERFORM create_distributed_table('agent_decisions', 'owner_name', colocate_with => 'experiments');
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_dist_partition WHERE logicalrelid = 'experiment_test_metrics'::regclass
    ) THEN
        PERFORM create_distributed_table('experiment_test_metrics', 'owner_name', colocate_with => 'experiments');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_dist_partition WHERE logicalrelid = 'experiment_jobs'::regclass) THEN
        PERFORM create_distributed_table('experiment_jobs', 'owner_name', colocate_with => 'experiments');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_dist_partition WHERE logicalrelid = 'predictions'::regclass) THEN
        PERFORM create_distributed_table('predictions', 'owner_name', colocate_with => 'experiments');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_dist_partition WHERE logicalrelid = 'model_artifacts'::regclass) THEN
        PERFORM create_distributed_table('model_artifacts', 'owner_name', colocate_with => 'experiments');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_dist_partition WHERE logicalrelid = 'audit_logs'::regclass) THEN
        PERFORM create_distributed_table('audit_logs', 'owner_name', colocate_with => 'experiments');
    END IF;
END $$;
