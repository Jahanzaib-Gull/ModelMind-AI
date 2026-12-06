-- Legacy experiments retain their report and can have no registered dataset.
CREATE TABLE IF NOT EXISTS datasets (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_name text NOT NULL REFERENCES users(username),
    original_name text NOT NULL,
    content_sha256 text NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
    byte_count integer NOT NULL CHECK (byte_count > 0),
    row_count integer NOT NULL CHECK (row_count > 0),
    column_count integer NOT NULL CHECK (column_count > 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT datasets_owner_content_key UNIQUE (owner_name, content_sha256),
    CONSTRAINT datasets_owner_id_key UNIQUE (owner_name, id)
);

ALTER TABLE experiments ADD COLUMN IF NOT EXISTS dataset_id uuid;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conrelid = 'experiments'::regclass
        AND conname = 'experiments_dataset_owner_fk'
    ) THEN
        ALTER TABLE experiments ADD CONSTRAINT experiments_dataset_owner_fk
        FOREIGN KEY (owner_name, dataset_id) REFERENCES datasets (owner_name, id);
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conrelid = 'experiments'::regclass
        AND conname = 'experiments_dataset_requires_owner'
    ) THEN
        ALTER TABLE experiments ADD CONSTRAINT experiments_dataset_requires_owner
        CHECK (dataset_id IS NULL OR owner_name IS NOT NULL);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS experiments_dataset_owner_idx
    ON experiments (owner_name, dataset_id, created_at DESC)
    WHERE dataset_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS predictions_experiment_time_idx
    ON predictions (experiment_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_experiment_time_idx
    ON audit_logs (experiment_id, created_at DESC);

CREATE TABLE IF NOT EXISTS experiment_test_metrics (
    experiment_id uuid NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
    metric_name text NOT NULL,
    metric_value double precision NOT NULL,
    PRIMARY KEY (experiment_id, metric_name)
);

INSERT INTO experiment_test_metrics (experiment_id, metric_name, metric_value)
SELECT e.id, metric.key, (metric.value #>> '{}')::double precision
FROM experiments e
CROSS JOIN LATERAL jsonb_each(
    CASE WHEN jsonb_typeof(e.report->'test') = 'object' THEN e.report->'test' ELSE '{}'::jsonb END
) metric
WHERE jsonb_typeof(metric.value) = 'number'
ON CONFLICT DO NOTHING;

CREATE OR REPLACE VIEW dataset_run_metrics AS
SELECT d.id AS dataset_id, d.owner_name, d.original_name, e.id AS experiment_id,
       e.created_at, e.report->>'target' AS target, e.report->>'metric' AS primary_metric,
       m.metric_name, m.metric_value
FROM datasets d
JOIN experiments e ON e.owner_name = d.owner_name AND e.dataset_id = d.id
JOIN experiment_test_metrics m ON m.experiment_id = e.id;
