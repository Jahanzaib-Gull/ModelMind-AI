CREATE TABLE IF NOT EXISTS experiments (
    id uuid PRIMARY KEY,
    created_at timestamptz NOT NULL DEFAULT now(),
    report jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS experiments_created_idx ON experiments (created_at DESC);
CREATE TABLE IF NOT EXISTS trials (
    experiment_id uuid REFERENCES experiments(id) ON DELETE CASCADE,
    trial_number integer NOT NULL,
    model text NOT NULL,
    result jsonb NOT NULL,
    PRIMARY KEY (experiment_id, trial_number)
);
