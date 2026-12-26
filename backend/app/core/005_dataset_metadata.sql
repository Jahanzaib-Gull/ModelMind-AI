CREATE UNIQUE INDEX IF NOT EXISTS dataset_versions_owner_id_key
    ON dataset_versions(owner_name, id);

CREATE TABLE IF NOT EXISTS dataset_columns (
    owner_name text NOT NULL,
    version_id uuid NOT NULL,
    position integer NOT NULL CHECK (position >= 1),
    name text NOT NULL,
    data_type text NOT NULL,
    missing_count integer NOT NULL CHECK (missing_count >= 0),
    distinct_count integer NOT NULL CHECK (distinct_count >= 0),
    PRIMARY KEY (owner_name, version_id, position),
    UNIQUE (owner_name, version_id, name)
);

CREATE TABLE IF NOT EXISTS dataset_profiles (
    owner_name text NOT NULL,
    version_id uuid NOT NULL,
    duplicate_rows integer NOT NULL CHECK (duplicate_rows >= 0),
    missing_cells bigint NOT NULL CHECK (missing_cells >= 0),
    profiled_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (owner_name, version_id)
);

ALTER TABLE dataset_columns ADD COLUMN IF NOT EXISTS owner_name text;
ALTER TABLE dataset_profiles ADD COLUMN IF NOT EXISTS owner_name text;

DO $$
BEGIN
    IF to_regclass('pg_dist_partition') IS NULL THEN
        UPDATE dataset_columns c
        SET owner_name = v.owner_name
        FROM dataset_versions v
        WHERE v.id = c.version_id AND c.owner_name IS NULL;

        UPDATE dataset_profiles p
        SET owner_name = v.owner_name
        FROM dataset_versions v
        WHERE v.id = p.version_id AND p.owner_name IS NULL;
    END IF;
END $$;

ALTER TABLE dataset_columns ALTER COLUMN owner_name SET NOT NULL;
ALTER TABLE dataset_profiles ALTER COLUMN owner_name SET NOT NULL;

CREATE INDEX IF NOT EXISTS dataset_columns_owner_version_idx
    ON dataset_columns(owner_name, version_id);
CREATE INDEX IF NOT EXISTS dataset_profiles_owner_version_idx
    ON dataset_profiles(owner_name, version_id);

DO $$
BEGIN
    IF to_regclass('pg_dist_partition') IS NOT NULL THEN
        IF NOT EXISTS (SELECT 1 FROM pg_dist_partition WHERE logicalrelid = 'dataset_columns'::regclass) THEN
            PERFORM create_distributed_table('dataset_columns', 'owner_name', colocate_with => 'dataset_versions');
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_dist_partition WHERE logicalrelid = 'dataset_profiles'::regclass) THEN
            PERFORM create_distributed_table('dataset_profiles', 'owner_name', colocate_with => 'dataset_versions');
        END IF;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'dataset_columns'::regclass AND conname = 'dataset_columns_owner_version_fkey'
    ) THEN
        ALTER TABLE dataset_columns ADD CONSTRAINT dataset_columns_owner_version_fkey
            FOREIGN KEY (owner_name, version_id) REFERENCES dataset_versions(owner_name, id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'dataset_profiles'::regclass AND conname = 'dataset_profiles_owner_version_fkey'
    ) THEN
        ALTER TABLE dataset_profiles ADD CONSTRAINT dataset_profiles_owner_version_fkey
            FOREIGN KEY (owner_name, version_id) REFERENCES dataset_versions(owner_name, id) ON DELETE CASCADE;
    END IF;

    IF to_regclass('pg_dist_partition') IS NULL THEN
        ALTER TABLE dataset_columns ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS owned_version ON dataset_columns;
        CREATE POLICY owned_version ON dataset_columns
            USING (owner_name = nullif(current_setting('modelmind.username', true), ''))
            WITH CHECK (owner_name = nullif(current_setting('modelmind.username', true), ''));

        ALTER TABLE dataset_profiles ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS owned_version ON dataset_profiles;
        CREATE POLICY owned_version ON dataset_profiles
            USING (owner_name = nullif(current_setting('modelmind.username', true), ''))
            WITH CHECK (owner_name = nullif(current_setting('modelmind.username', true), ''));
    END IF;
END $$;
