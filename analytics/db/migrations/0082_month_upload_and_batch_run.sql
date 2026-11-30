-- 0082_month_upload_and_batch_run.sql - the Data Management page's uploaded files and each run's stage timing, kept in the database. 2026-11-30.
--
-- month_upload   one row per uploaded file of a month: its name, size, sha256, the bytes themselves, who uploaded it and when, and its last
--                check (JSON text: ok, message, period, rows, products). A file with the same month, kind and name replaces the row
--                (backend/month_store.DbStore.add). Run analytics reads the bytes back to a folder and loads them.
-- batch_run      one row per load or rollback the page started: its job id, month, how it ended, start and end, total seconds, who started
--                it, and the stage table (JSON text, backend/batch_timing.py). The page lists the newest runs for comparison.
-- Why in the database: until this migration the files waited on the API server's own disk, which Render empties on every restart and
-- redeploy, and a run's timing lived only in the server's memory.
--
-- A month's rollback leaves both tables alone (scripts/demo_revert.EXCLUDED_TABLES names them): the files were uploaded by a person and
-- a run's timing is a record of what happened. They hold per-product sales, which live in the database, never in git (hard rule 9).
-- JSON is kept as text and timestamps are written by the API as ISO text, so the same statements run on the SQLite the tests use.
--
-- Additive only. Expected on apply: 2 tables created, 0 rows written, no existing row changed. Until it is applied the API keeps the files
-- and the timing on the server's disk and says so (storage: server_disk).
-- Row-level security on, no policy, as 0081 does for every table: the backend connects as the owner and is unaffected.
--
-- Rollback: DROP TABLE IF EXISTS month_upload. DROP TABLE IF EXISTS batch_run.
--           DELETE FROM schema_migrations WHERE filename = '0082_month_upload_and_batch_run.sql'.
-- (No semicolons in comments: scripts/run_canonical_load splits statements on them.)

CREATE TABLE IF NOT EXISTS month_upload (
    upload_key    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    month         TEXT NOT NULL CHECK (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
    kind          TEXT NOT NULL CHECK (kind IN ('sales')),
    file_name     TEXT NOT NULL CHECK (length(btrim(file_name)) > 0),
    n_bytes       INTEGER NOT NULL CHECK (n_bytes >= 0),
    sha256        TEXT NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
    content       BYTEA NOT NULL,
    uploaded_at   TIMESTAMPTZ NOT NULL,
    uploaded_by   TEXT,
    check_json    TEXT NOT NULL,
    CONSTRAINT ux_month_upload_name UNIQUE (month, kind, file_name)
);

CREATE TABLE IF NOT EXISTS batch_run (
    run_id         TEXT PRIMARY KEY,
    kind           TEXT NOT NULL,
    month          TEXT,
    status         TEXT NOT NULL,
    exit_code      INTEGER,
    started_at     TIMESTAMPTZ,
    finished_at    TIMESTAMPTZ,
    total_seconds  NUMERIC(12,3),
    started_by     TEXT,
    stages_json    TEXT NOT NULL,
    recorded_at    TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_batch_run_started ON batch_run (started_at DESC);

ALTER TABLE month_upload ENABLE ROW LEVEL SECURITY;
ALTER TABLE batch_run ENABLE ROW LEVEL SECURITY;

DO $revoke_0082$
DECLARE r text;
BEGIN
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
            EXECUTE format('REVOKE ALL ON TABLE month_upload, batch_run FROM %I', r);
        END IF;
    END LOOP;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
        EXECUTE 'REVOKE SELECT, INSERT, UPDATE, DELETE ON TABLE month_upload, batch_run FROM service_role';
    END IF;
END
$revoke_0082$;

COMMENT ON TABLE month_upload IS
    'Files uploaded on the Data Management page, waiting for Run analytics (backend/month_store.py). Replaced by a same-name upload or removed by hand. Left alone by a month rollback.';
COMMENT ON TABLE batch_run IS
    'One row per month load or rollback started from the Data Management page, with its stage timing (backend/batch_timing.py). Left alone by a month rollback.';
