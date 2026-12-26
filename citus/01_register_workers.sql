-- Step 1: Enable Citus extension and register worker nodes idempotently.
-- Run against the coordinator node.

CREATE EXTENSION IF NOT EXISTS citus;

-- Mark coordinator hostname for internal cluster routing.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_dist_node WHERE nodename = 'coordinator' AND noderole = 'primary') THEN
        PERFORM citus_set_coordinator_host('coordinator', 5432);
    END IF;
END $$;

-- Register worker-1 and worker-2 (idempotent).
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_dist_node WHERE nodename = 'worker-1' AND nodeport = 5432) THEN
        PERFORM citus_add_node('worker-1', 5432);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_dist_node WHERE nodename = 'worker-2' AND nodeport = 5432) THEN
        PERFORM citus_add_node('worker-2', 5432);
    END IF;
END $$;

-- Confirm active nodes.
SELECT nodeid, nodename, nodeport, noderole, isactive, shouldhaveshards
FROM pg_dist_node
ORDER BY nodeid;
