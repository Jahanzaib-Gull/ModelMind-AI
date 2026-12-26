-- Step 4: ADBMS Distributed Query Processing Demonstration.
-- Demonstrates coordinator routing, INSERT, UPDATE, SELECT, colocated JOIN,
-- aggregation, and query execution plans on a Citus cluster.
-- Uses a dedicated demo user ('adbms_demo_user') that can be cleaned up at the end.

BEGIN;

INSERT INTO users (username, salt, hash, display_name)
VALUES ('adbms_demo_user', '\x00000000000000000000000000000000', '\x00', 'ADBMS Demo')
ON CONFLICT (username) DO NOTHING;

-- Distributed INSERT (routed to the shard owning 'adbms_demo_user').
INSERT INTO datasets (owner_name, id, original_name, content_sha256, byte_count, row_count, column_count)
VALUES (
    'adbms_demo_user',
    '11111111-1111-1111-1111-111111111111',
    'demo_classification.csv',
    repeat('a', 64),
    1024,
    160,
    6
) ON CONFLICT (owner_name, id) DO NOTHING;

INSERT INTO experiments (owner_name, id, dataset_id, report, status)
VALUES (
    'adbms_demo_user',
    '22222222-2222-2222-2222-222222222222',
    '11111111-1111-1111-1111-111111111111',
    '{"target":"approved","metric":"accuracy","options":{"strategy":"agent"},"experiment_name":"Citus Demo Run"}'::jsonb,
    'running'
) ON CONFLICT (owner_name, id) DO NOTHING;

INSERT INTO trials (owner_name, experiment_id, trial_number, model, result)
VALUES
    ('adbms_demo_user', '22222222-2222-2222-2222-222222222222', 1, 'RandomForestClassifier', '{"utility":0.89,"seconds":0.42}'::jsonb),
    ('adbms_demo_user', '22222222-2222-2222-2222-222222222222', 2, 'GradientBoostingClassifier', '{"utility":0.92,"seconds":0.65}'::jsonb)
ON CONFLICT (owner_name, experiment_id, trial_number) DO NOTHING;

-- Distributed UPDATE (routed to a single shard).
UPDATE experiments
SET status = 'completed', finished_at = now()
WHERE owner_name = 'adbms_demo_user'
  AND id = '22222222-2222-2222-2222-222222222222';

-- Distributed SELECT (single-shard pushdown).
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, status, target_column, primary_metric
FROM experiments
WHERE owner_name = 'adbms_demo_user';

-- Colocated JOIN + Reference Table JOIN + Aggregation.
EXPLAIN (ANALYZE, BUFFERS)
SELECT e.experiment_name, t.model, a.display_name, count(*) AS runs, avg(t.utility_score) AS avg_utility
FROM experiments e
JOIN trials t ON (t.owner_name, t.experiment_id) = (e.owner_name, e.id)
JOIN algorithm_configurations a ON a.code = t.model
WHERE e.owner_name = 'adbms_demo_user'
GROUP BY e.experiment_name, t.model, a.display_name
ORDER BY avg_utility DESC;

-- Roll back demo data so the cluster stays clean.
ROLLBACK;
