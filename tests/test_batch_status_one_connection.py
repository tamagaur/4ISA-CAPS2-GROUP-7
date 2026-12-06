"""scripts/batch_status.py asks the database for everything on ONE connection (2026-12-06; it opened six, one per run_month._read call, about
1 s each on live). The SQL and the answers are run_month's own: only how its reads reach the database is swapped in the script's process.

The live test reads the database in a transaction-scoped READ ONLY (the script's own) and fails, never skips, when no database is configured."""
from __future__ import annotations

import io
import json
import os
import re
from contextlib import redirect_stdout
from pathlib import Path

import psycopg2
import pytest
from dotenv import load_dotenv

REPO = Path(__file__).resolve().parents[1]
KEYS = {"month", "next_month", "live", "reorder_page_month", "checks", "cycle_state", "latest_sales_month", "synthetic_rows", "generated_rows",
        "plan", "next_plan", "count_lines", "decisions", "preflight", "close_missing", "signoff", "replay"}


def test_the_script_opens_one_connection_and_leaves_run_months_functions_as_they_are():
    source = (REPO / "scripts" / "batch_status.py").read_text(encoding="utf-8")
    assert len(re.findall(r"psycopg2\.connect\(", source)) == 1
    assert "rm._read = lambda fn: fn(shared)" in source
    run_month = (REPO / "scripts" / "run_month.py").read_text(encoding="utf-8")
    assert "def _read(fn):" in run_month        # the function the script swaps still exists under that name
    for name in ("_status", "_facts", "_plan", "_counts"):
        assert re.search(rf"def {name}\(params.*\n(?:.*\n){{0,12}}?.*_read\(", run_month), f"run_month.{name} no longer reaches the database through _read"


def test_every_query_of_a_status_read_goes_over_one_connection(monkeypatch):
    load_dotenv(REPO / ".env")
    assert os.environ.get("SUPABASE_DB_URL"), "SUPABASE_DB_URL is not set: this check needs a database to read (never skipped)"
    from scripts import batch_status, run_month as rm
    monkeypatch.setattr(rm, "_read", rm._read)             # put it back whatever the script does to it
    connections = []
    real_connect = psycopg2.connect

    def counting(*args, **kwargs):
        conn = real_connect(*args, **kwargs)
        connections.append(conn)
        return conn
    monkeypatch.setattr(psycopg2, "connect", counting)
    monkeypatch.setattr("sys.argv", ["batch_status", "--month", "2026-03", "--slice", "unilever:unilever_sku_demand_fact:2026-03"])
    out = io.StringIO()
    with redirect_stdout(out):
        assert batch_status.main() == 0
    answer = json.loads(out.getvalue().strip().splitlines()[-1])
    assert set(answer) == KEYS
    assert len(connections) == 1
    assert connections[0].closed
