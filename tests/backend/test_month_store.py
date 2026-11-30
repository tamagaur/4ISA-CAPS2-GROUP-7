"""Where a month's uploaded files and each run's timing are kept (backend/month_store.py, migration 0082, 2026-11-30). The database store runs the
same SQL on SQLite as on Postgres, so it is tested here on an in-memory SQLite database built from the migration's own column list; the disk store
on a temporary folder. The migration is read as text: its tables, columns and the rollback exclusion must agree with the store."""
from __future__ import annotations

import re
from pathlib import Path

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.pool import StaticPool

from backend import month_store as ms
from scripts import demo_revert

MIGRATION = Path(__file__).resolve().parents[2] / "analytics" / "db" / "migrations" / "0082_month_upload_and_batch_run.sql"
SQLITE_DDL = (
    "CREATE TABLE month_upload (upload_key INTEGER PRIMARY KEY AUTOINCREMENT, month TEXT NOT NULL, kind TEXT NOT NULL, file_name TEXT NOT NULL, "
    "n_bytes INTEGER NOT NULL, sha256 TEXT NOT NULL, content BLOB NOT NULL, uploaded_at TEXT NOT NULL, uploaded_by TEXT, check_json TEXT NOT NULL, "
    "UNIQUE (month, kind, file_name))",
    "CREATE TABLE batch_run (run_id TEXT PRIMARY KEY, kind TEXT NOT NULL, month TEXT, status TEXT NOT NULL, exit_code INTEGER, started_at TEXT, "
    "finished_at TEXT, total_seconds NUMERIC, started_by TEXT, stages_json TEXT NOT NULL, recorded_at TEXT NOT NULL)",
)


def migration_columns(table: str) -> tuple[str, ...]:
    body = re.search(rf"CREATE TABLE IF NOT EXISTS {table} \((.*?)\n\);", MIGRATION.read_text(encoding="utf-8"), re.S).group(1)
    return tuple(m.group(1) for m in re.finditer(r"^\s{4}([a-z_0-9]+)\s+[A-Z]", body, re.M) if m.group(1) != "CONSTRAINT")


def test_the_migration_creates_exactly_the_columns_the_store_reads_and_writes():
    assert migration_columns("month_upload") == ms.UPLOAD_COLUMNS
    assert migration_columns("batch_run") == ms.RUN_COLUMNS


def test_a_month_rollback_leaves_both_tables_alone_and_the_migration_turns_row_level_security_on():
    assert {"public.month_upload", "public.batch_run"} <= demo_revert.EXCLUDED_TABLES
    sql = MIGRATION.read_text(encoding="utf-8")
    assert "ALTER TABLE month_upload ENABLE ROW LEVEL SECURITY" in sql and "ALTER TABLE batch_run ENABLE ROW LEVEL SECURITY" in sql
    assert not [line for line in sql.splitlines() if line.startswith("--") and ";" in line]      # the runner splits statements on semicolons


@pytest.fixture
def db(tmp_path):
    engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
    with engine.begin() as conn:
        for ddl in SQLITE_DDL:
            conn.execute(text(ddl))
    return ms.DbStore(engine, tmp_path / "inputs")


@pytest.fixture
def disk(tmp_path):
    return ms.DiskStore(tmp_path / "uploads", tmp_path / "runs", tmp_path / "inputs")


def held(tmp_path, name, content: bytes) -> Path:
    folder = tmp_path / "held"
    folder.mkdir(exist_ok=True)
    path = folder / name
    path.write_bytes(content)
    return path


@pytest.mark.parametrize("which", ["db", "disk"])
def test_files_are_added_beside_each_other_replaced_by_name_and_removed(which, request, tmp_path):
    store = request.getfixturevalue(which)
    a = store.add("2026-03", "sales", "part_a.csv", held(tmp_path, "part_a.csv", b"aaa"), ms.sha256_of(b"aaa"), {"ok": True, "products": ["1"]}, "x@y")
    store.add("2026-03", "sales", "part_b.csv", held(tmp_path, "part_b.csv", b"bb"), ms.sha256_of(b"bb"), {"ok": True, "products": ["2"]}, "x@y")
    assert [(f["name"], f["bytes"], f["check"]["products"]) for f in store.files("2026-03")] == [("part_a.csv", 3, ["1"]), ("part_b.csv", 2, ["2"])]
    assert store.files("2026-04") == []
    store.add("2026-03", "sales", "part_a.csv", held(tmp_path, "part_a.csv", b"AAAA"), ms.sha256_of(b"AAAA"), {"ok": True, "products": ["1", "3"]}, "z@y")
    files = store.files("2026-03")
    assert [(f["name"], f["bytes"], f["uploaded_by"]) for f in files] == [("part_a.csv", 4, "z@y"), ("part_b.csv", 2, "x@y")]
    paths = store.paths("2026-03", "sales")
    assert [(p.name, p.read_bytes()) for p in paths] == [("part_a.csv", b"AAAA"), ("part_b.csv", b"bb")]
    store.set_check("2026-03", files[1]["id"], {"ok": False, "message": "no longer loads"})
    assert store.files("2026-03")[1]["check"] == {"ok": False, "message": "no longer loads"}
    gone = store.remove("2026-03", files[0]["id"])
    assert gone["name"] == "part_a.csv" and [f["name"] for f in store.files("2026-03")] == ["part_b.csv"]
    assert store.remove("2026-03", "no-such-file") is None and store.remove("2026-03", a["id"] + "9") is None


@pytest.mark.parametrize("which", ["db", "disk"])
def test_runs_are_kept_with_their_stage_table_and_listed_newest_first(which, request):
    store = request.getfixturevalue(which)
    timing = {"rows": [{"key": "forecast", "seconds": 61.2}], "totals": {"total_seconds": 150.5}}
    store.save_run({"run_id": "20261201T010000Z", "kind": "plan", "month": "2026-03", "status": "done", "exit_code": 0,
                    "started_at": "2026-12-01T01:00:00+00:00", "finished_at": "2026-12-01T01:02:30+00:00", "started_by": "a@b",
                    "total_seconds": 150.5, "timing": timing})
    store.save_run({"run_id": "20261201T020000Z", "kind": "rollback", "month": "2026-03", "status": "done", "exit_code": 0,
                    "started_at": "2026-12-01T02:00:00+00:00", "finished_at": "2026-12-01T02:00:31+00:00", "started_by": "a@b",
                    "total_seconds": 31.0, "timing": {"rows": [], "totals": {"total_seconds": 31.0}}})
    runs = store.runs(10)
    assert [r["run_id"] for r in runs] == ["20261201T020000Z", "20261201T010000Z"]
    assert runs[1]["timing"] == timing and runs[1]["total_seconds"] == 150.5 and runs[1]["kind"] == "plan"
    store.save_run({**runs[1], "status": "failed", "timing": timing})        # the same job recorded again replaces its row
    assert [r["status"] for r in store.runs(10)] == ["done", "failed"] and len(store.runs(1)) == 1


def test_the_database_store_is_used_only_when_both_tables_exist(tmp_path):
    engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
    assert ms.DbStore.present(engine) is False
    with engine.begin() as conn:
        conn.execute(text(SQLITE_DDL[0]))
    assert ms.DbStore.present(engine) is False
    with engine.begin() as conn:
        conn.execute(text(SQLITE_DDL[1]))
    assert ms.DbStore.present(engine) is True


def test_a_file_on_disk_from_before_files_were_listed_counts_as_checked_and_says_so(disk, tmp_path):
    folder = tmp_path / "uploads" / "2026-03" / "sales"
    folder.mkdir(parents=True)
    (folder / "old.csv").write_bytes(b"x")
    (entry,) = disk.files("2026-03")
    assert entry["check"]["ok"] is True and entry["check"]["legacy"] is True and entry["sha256"] == ms.sha256_of(b"x")


def test_a_database_that_cannot_be_asked_counts_as_no_tables(monkeypatch):
    monkeypatch.setitem(ms._PRESENT, "value", None)

    def broken():
        raise RuntimeError("no database")
    assert ms.tables_present(broken) is False
