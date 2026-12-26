-- Step 3: Citus Cluster Verification & Distributed Query Demonstration.

-- 1. Citus version & registered nodes.
SELECT citus_version();

SELECT nodeid, nodename, nodeport, noderole, isactive, shouldhaveshards
FROM pg_dist_node
ORDER BY nodeid;

-- 2. Distributed and reference tables.
SELECT logicalrelid::text AS table_name,
       CASE partmethod
           WHEN 'h' THEN 'hash_distributed'
           WHEN 'n' THEN 'reference_replicated'
           ELSE partmethod::text
       END AS distribution_type,
       colocationid,
       (SELECT count(*) FROM pg_dist_shard s WHERE s.logicalrelid = p.logicalrelid) AS shard_count
FROM pg_dist_partition p
ORDER BY table_name;

-- 3. Shard placement distribution across worker nodes.
SELECT s.logicalrelid::text AS table_name,
       n.nodename,
       n.nodeport,
       count(*) AS shard_count
FROM pg_dist_shard s
JOIN pg_dist_placement pl ON pl.shardid = s.shardid
JOIN pg_dist_node n ON n.groupid = pl.groupid
GROUP BY table_name, n.nodename, n.nodeport
ORDER BY table_name, n.nodename;

-- 4. Reference table replication verification.
SELECT s.logicalrelid::text AS ref_table, n.nodename, count(*) AS replicas
FROM pg_dist_shard s
JOIN pg_dist_placement pl ON pl.shardid = s.shardid
JOIN pg_dist_node n ON n.groupid = pl.groupid
JOIN pg_dist_partition p ON p.logicalrelid = s.logicalrelid
WHERE p.partmethod = 'n'
GROUP BY ref_table, n.nodename
ORDER BY ref_table, n.nodename;

-- 5. Distributed query plan example (colocated join + aggregation).
EXPLAIN
SELECT e.owner_name, t.model, count(*) AS trial_count, avg(t.utility_score) AS mean_utility
FROM experiments e
JOIN trials t ON (t.owner_name, t.experiment_id) = (e.owner_name, e.id)
JOIN algorithm_configurations a ON a.code = t.model
GROUP BY e.owner_name, t.model
ORDER BY mean_utility DESC
LIMIT 10;
