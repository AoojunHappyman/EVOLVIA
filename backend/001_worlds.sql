CREATE TABLE IF NOT EXISTS evolvia_worlds (
    backup_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_hash bytea NOT NULL,
    world_id uuid NOT NULL,
    experiment_id uuid NOT NULL,
    run_id uuid NOT NULL,
    updated timestamptz NOT NULL,
    saved_at timestamptz NOT NULL DEFAULT now(),
    name text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
    tick bigint NOT NULL CHECK (tick >= 0),
    population integer NOT NULL CHECK (population BETWEEN 0 AND 5000),
    payload jsonb NOT NULL,
    UNIQUE(owner_hash, world_id, updated)
);
CREATE INDEX IF NOT EXISTS evolvia_owner_time ON evolvia_worlds(owner_hash, saved_at DESC, backup_id DESC);
