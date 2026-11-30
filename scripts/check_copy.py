"""scripts/check_copy.py - the local copy of live that scripts/check.sh reads by default (2026-11-30).

    python -m scripts.local_pg start
    python -m scripts.check_copy make [--from PATH]     # restore PATH (default: the newest backups/*.dump, else the newest backups/full_backup_*) into ssm_check
    python -m scripts.check_copy url                    # the copy's connection URL; exits 1 with the reason if the copy is not there
    python -m scripts.check_copy describe               # one line: what the copy was restored from, and when

Routine checks read a database (the pinned figures, the evaluation metrics, the invariants, the manuscript statements). Until 2026-11-30 they read
live, which is egress on every run, and the Stop hook runs one at the end of every session. They now read this copy, ssm_check on the throwaway
server (127.0.0.1:55432, scripts/local_pg.py), and live only with `scripts/check.sh --live`. The copy is only as fresh as the backup it came from:
check.sh names that backup and its time on every run, so a green check against the copy is never read as a check of live today.

A .dump (pg_dump --format=custom of app, demo, mart and public, as taken by the cancelled Singapore move of 2026-11-30) is restored with pg_restore
--no-owner --no-privileges after the Supabase roles and the two extensions exist; a full_backup_* folder (scripts/backup_everything.py) by
scripts/local_pg.restore. Either way the result is refused unless it restored with no error. Never touches live: it reads a file and writes the
throwaway server only.
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO))

from scripts import local_pg  # noqa: E402

DB = "ssm_check"
RECORD = REPO / "local" / "check_copy.json"          # git-ignored: what the copy was restored from
BACKUPS = REPO / "backups"
SCHEMAS = ("app", "demo", "mart", "public")
ROLES_SQL = ("DO $$ DECLARE r text; BEGIN FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role','supabase_admin','authenticator',"
             "'supabase_auth_admin','supabase_storage_admin','dashboard_user','pgbouncer'] LOOP "
             "IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname=r) THEN EXECUTE format('CREATE ROLE %I', r); END IF; END LOOP; END $$;")
EXT_SQL = ("CREATE SCHEMA IF NOT EXISTS extensions; CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions; "
           "CREATE EXTENSION IF NOT EXISTS \"uuid-ossp\" WITH SCHEMA extensions;")


def newest_backup() -> Path:
    dumps = sorted(BACKUPS.glob("*.dump"), key=lambda p: p.stat().st_mtime)
    if dumps:
        return dumps[-1]
    folders = sorted((p for p in BACKUPS.glob("full_backup_*") if p.is_dir()), key=lambda p: p.name)
    if not folders:
        raise SystemExit("no backup to restore: put a .dump or a full_backup_* folder under backups/")
    return folders[-1]


def _counts(url: str) -> dict:
    import psycopg2
    conn = psycopg2.connect(url)
    try:
        cur = conn.cursor()
        cur.execute("SELECT n.nspname, c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace "
                    "WHERE c.relkind IN ('r','p') AND n.nspname = ANY(%s) ORDER BY 1, 2", (list(SCHEMAS),))
        out = {}
        for schema, table in cur.fetchall():
            cur.execute(f'SELECT count(*) FROM "{schema}"."{table}"')
            out[f"{schema}.{table}"] = cur.fetchone()[0]
        return out
    finally:
        conn.close()


def make(source: Path) -> int:
    if not local_pg.is_up():
        raise SystemExit("the throwaway server is not running: python -m scripts.local_pg start")
    t0 = time.monotonic()
    if source.is_dir():
        bad = local_pg.restore(source, db=DB)
        if bad:
            raise SystemExit(f"REFUSED: the restore does not match its manifest: {bad}")
    else:
        local_pg._psql("postgres", f"DROP DATABASE IF EXISTS {DB} WITH (FORCE)")
        local_pg._psql("postgres", f"CREATE DATABASE {DB}")
        local_pg._psql(DB, ROLES_SQL)
        local_pg._psql(DB, EXT_SQL)
        done = subprocess.run([str(local_pg.PGBIN / "pg_restore.exe" if (local_pg.PGBIN / "pg_restore.exe").exists() else "pg_restore"),
                               "-h", "127.0.0.1", "-p", str(local_pg.PORT), "-U", "postgres", "-d", DB, "--no-owner", "--no-privileges", str(source)],
                              capture_output=True, text=True)
        # The one error a restore into a new database always reports is `schema "public" already exists` (CREATE DATABASE makes it); any other refuses.
        errors = [ln for ln in done.stderr.splitlines() if ln.startswith("pg_restore: error:") and 'schema "public" already exists' not in ln]
        if errors or (done.returncode != 0 and 'schema "public" already exists' not in done.stderr):
            for ln in errors[:20]:
                print("  ", ln)
            raise SystemExit(f"REFUSED: pg_restore exited {done.returncode} with {len(errors)} error line(s); the copy is not usable")
    url = local_pg.local_url(db=DB)
    counts = _counts(url)
    record = {"database": f"127.0.0.1:{local_pg.PORT}/{DB}", "source": source.name, "source_taken": datetime.fromtimestamp(source.stat().st_mtime, timezone.utc)
              .isoformat(timespec="seconds"), "restored_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
              "tables": len(counts), "rows": sum(counts.values()), "seconds": round(time.monotonic() - t0, 1)}
    RECORD.parent.mkdir(parents=True, exist_ok=True)
    RECORD.write_text(json.dumps({**record, "row_counts": counts}, indent=2), encoding="utf-8")
    print(f"{DB} restored from {source.name}: {record['tables']} tables, {record['rows']:,} rows in {record['seconds']} s")
    return 0


def url() -> int:
    if not local_pg.is_up():
        print("the throwaway server is not running: python -m scripts.local_pg start", file=sys.stderr)
        return 1
    if not RECORD.is_file():
        print(f"there is no local copy for the checks yet: python -m scripts.check_copy make", file=sys.stderr)
        return 1
    print(local_pg.local_url(db=DB))
    return 0


def describe() -> int:
    if not RECORD.is_file():
        print("no local copy")
        return 1
    r = json.loads(RECORD.read_text(encoding="utf-8"))
    print(f"restored from {r['source']} (taken {r['source_taken']}) at {r['restored_at']}")
    return 0


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("cmd", choices=["make", "url", "describe"])
    ap.add_argument("--from", dest="source")
    args = ap.parse_args(argv)
    if args.cmd == "make":
        return make(Path(args.source) if args.source else newest_backup())
    return url() if args.cmd == "url" else describe()


if __name__ == "__main__":
    sys.exit(main())
