"""Merged re-codes (Yuan's decision R1, 2026-12-02): one file of pairs, applied in the `_Real` views by migration 0083, undone by
removing a pair.

Two layers:
  - the file and the lookups, no database (analytics/recode_pairs.py, backend/recode_candidates.py, the run labels);
  - the SQL itself: migration 0083's table, trigger and two views, run on a TINY throwaway database this test creates on this
    machine's local Postgres (127.0.0.1:55432, scripts/local_pg.PORT) and drops afterwards. Never another server: the database is
    built from nothing (a few rows), so no copy of live is needed and live is never touched. If the local server is not running the
    test FAILS (skipped is not passed): start it with `python -m scripts.local_pg start`.
What it proves: a merged pair's old code disappears from both views and its months join the new code (overlapping months added,
a blank beside a value counts as nothing, both blank stays blank); a MEDIUM candidate that is not in the file stays two products;
deleting the pair gives back exactly the rows of before; the month load's widened view (analytics/demo_session) still widens and
keeps labelled rows apart from real ones; the trigger refuses a chain and a non-Unilever product; the sync's diff adds and removes.
"""
from __future__ import annotations

import csv
import uuid
from pathlib import Path

import psycopg2
import pytest

from analytics import demo_session as ds
from analytics import recode_pairs
from backend import recode_candidates
from scripts import recode_pairs_sync
from scripts.run_canonical_load import MIGRATIONS_DIR, _strip_sql_file

LOCAL = "postgresql://postgres@127.0.0.1:55432/{db}"
MIGRATION = MIGRATIONS_DIR / "0083_product_recode_merge.sql"
DEMAND_COLS = "demand_key, product_key, sku_code, calendar_month, region, quantity_sold, net_amount, _src_file, _src_sheet, is_demo, gsv"


# -- the file and the lookups ---------------------------------------------------------------------------------------------------

def test_the_file_holds_exactly_the_38_high_candidates_and_no_medium():
    pairs = set(recode_pairs.code_pairs())
    high = {(c[0], c[2]) for c in recode_candidates.CANDIDATES if c[5] == "HIGH"}
    medium = {(c[0], c[2]) for c in recode_candidates.CANDIDATES if c[5] == "MEDIUM"}
    assert pairs == high and len(pairs) == 38
    assert not pairs & medium and len(medium) == 63


def test_the_file_refuses_a_repeated_code_a_chain_and_a_bad_header(tmp_path):
    def write(rows, header=recode_pairs.COLUMNS):
        p = tmp_path / f"{uuid.uuid4().hex}.csv"
        with open(p, "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            w.writerow(header)
            for o, n in rows:
                w.writerow([o, n, "old", "new", "2025-01", "test", "2026-12-02"])
        return p
    assert len(recode_pairs.read_pairs(write([("1", "2"), ("3", "4")]))) == 2
    for bad in ([("1", "2"), ("1", "3")], [("1", "2"), ("3", "2")], [("1", "2"), ("2", "3")], [("1", "1")], [("1x", "2")]):
        with pytest.raises(recode_pairs.RecodePairsError):
            recode_pairs.read_pairs(write(bad))
    with pytest.raises(recode_pairs.RecodePairsError):
        recode_pairs.read_pairs(write([("1", "2")], header=("old", "new")))


def test_merged_pairs_say_merged_and_medium_pairs_stay_flagged():
    high = next(c for c in recode_candidates.CANDIDATES if c[5] == "HIGH")
    medium = next(c for c in recode_candidates.CANDIDATES if c[5] == "MEDIUM")
    assert recode_candidates.as_old_code(high[0]) is None and recode_candidates.as_new_code(high[2]) is None
    assert recode_candidates.merged_pair(high[2])["role"] == "new" and recode_candidates.merged_pair(high[0])["role"] == "old"
    assert recode_candidates.as_old_code(medium[0])["status"] == "unconfirmed"
    assert recode_candidates.merged_pair(medium[0]) is None and recode_candidates.merged_pair(medium[2]) is None


def test_the_changes_card_says_merged_from_and_keeps_medium_as_possible():
    from backend.routers.dashboard_range import _recode_flag
    high = next(c for c in recode_candidates.CANDIDATES if c[5] == "HIGH")
    medium = next(c for c in recode_candidates.CANDIDATES if c[5] == "MEDIUM")
    flag = _recode_flag(high[2])
    assert flag["merged"] is True and flag["text"] == f"merged from {high[0]}"
    assert _recode_flag(medium[0])["text"] == f"possible code change to {medium[2]}" and "merged" not in _recode_flag(medium[0])


def test_run_labels_name_the_pair_set_before_the_calendar_ending():
    from backend import marts
    from scripts.accuracy_as_served import AS_SERVED_RUNS
    suffix = recode_pairs.label_suffix()
    assert suffix == f", re-codes merged (38 pairs, {recode_pairs.fingerprint()})"
    assert recode_pairs.label_suffix(()) == ""
    assert recode_pairs.fingerprint(tuple(reversed(recode_pairs.code_pairs()))) == recode_pairs.fingerprint()
    assert marts.DEFAULT_BACKTEST_LABEL == AS_SERVED_RUNS["as_served_calendar"][0]
    assert marts.DEFAULT_BACKTEST_LABEL.endswith(suffix + marts.CALENDAR_ADJUSTED_SUFFIX)
    assert marts.unadjusted_twin_labels(marts.DEFAULT_BACKTEST_LABEL)[0] == AS_SERVED_RUNS["as_served"][0]


# -- the SQL, on a tiny throwaway database --------------------------------------------------------------------------------------

BASE_SQL = """
CREATE TABLE product_dimension (product_key bigint PRIMARY KEY, sku_code text, principal text, grain text, product_name text);
CREATE TABLE unilever_sku_demand_fact (demand_key bigint PRIMARY KEY, product_key bigint, sku_code text, calendar_month text,
    region text, quantity_sold numeric(14,2), net_amount numeric(14,2), _src_file text, _src_sheet text, is_demo boolean,
    gsv numeric(14,2), fill_source text);
CREATE TABLE inventory_fact (inventory_key bigint PRIMARY KEY, product_key bigint, sku_code text, snapshot_date date, principal text,
    region text, quantity_on_hand numeric(14,2), _src_file text, _src_sheet text, is_demo boolean, _period text,
    quantity_pieces numeric(14,2), valuation numeric(14,2), cost numeric(14,2), unit_cost_per_case numeric, blocked_qty_cases numeric,
    blocked_qty_pieces numeric, stock_status text, days_offset integer, demand_period text, valuation_source text, fill_source text,
    po_qty_cases numeric, po_qty_pieces numeric);
CREATE VIEW unilever_sku_demand_fact_real AS SELECT demand_key, product_key, sku_code, calendar_month, region, quantity_sold,
    net_amount, _src_file, _src_sheet, is_demo, gsv FROM unilever_sku_demand_fact WHERE is_demo = false;
CREATE VIEW inventory_fact_real AS SELECT * FROM inventory_fact WHERE is_demo = false;
INSERT INTO product_dimension VALUES (1, 'OLD1', 'unilever', 'sku', 'old'), (2, 'NEW1', 'unilever', 'sku', 'new'),
    (3, 'MEDOLD', 'unilever', 'sku', 'medium old'), (4, 'MEDNEW', 'unilever', 'sku', 'medium new'),
    (5, 'OTHER', 'unilever', 'sku', 'other'), (9, 'DMCAT', 'delmonte', 'category', 'del monte');
-- OLD1 sells 2023-01 alone, both sell 2023-02 (NEW1's quantity blank), 2023-03 both blank, NEW1 alone 2023-04;
-- a labelled row of OLD1 in 2023-04 and an untagged labelled row of NEW1 in 2023-05 stay out of the real view.
INSERT INTO unilever_sku_demand_fact VALUES
    (10, 1, 'OLD1', '2023-01', 'LU', 100, 1000, 'f1', 's', false, 1100, NULL),
    (11, 1, 'OLD1', '2023-02', 'LU', 40, 400, 'f1', 's', false, 440, NULL),
    (20, 2, 'NEW1', '2023-02', 'LU', NULL, 50, 'f2', 's', false, 55, NULL),
    (12, 1, 'OLD1', '2023-03', 'LU', NULL, NULL, 'f1', 's', false, NULL, NULL),
    (21, 2, 'NEW1', '2023-03', 'LU', NULL, NULL, 'f2', 's', false, NULL, NULL),
    (22, 2, 'NEW1', '2023-04', 'LU', 70, 700, 'f2', 's', false, 770, NULL),
    (13, 1, 'OLD1', '2023-04', 'LU', 5, 50, 'qa_synthetic_march', 's', true, 55, NULL),
    (23, 2, 'NEW1', '2023-05', 'LU', 9, 90, 'other_tag', 's', true, 99, 'synthetic_v2'),
    (30, 3, 'MEDOLD', '2023-01', 'LU', 7, 70, 'f3', 's', false, 77, NULL),
    (40, 4, 'MEDNEW', '2023-02', 'LU', 8, 80, 'f4', 's', false, 88, NULL),
    (50, 5, 'OTHER', '2023-01', 'LU', 1, 10, 'f5', 's', false, 11, NULL);
INSERT INTO inventory_fact (inventory_key, product_key, sku_code, snapshot_date, principal, region, quantity_on_hand, is_demo, _period,
    quantity_pieces, valuation, unit_cost_per_case, stock_status) VALUES
    (100, 1, 'OLD1', '2023-02-01', 'unilever', 'IS', 3, false, '2023-01', 2, 300, 100, 'Inactive'),
    (200, 2, 'NEW1', '2023-02-01', 'unilever', 'IS', 5, false, '2023-01', 1, 500, 110, 'Active'),
    (101, 1, 'OLD1', '2023-03-01', 'unilever', 'IS', 4, false, '2023-02', 0, 400, 100, 'Active'),
    (900, 9, 'DMCAT', '2023-02-01', 'delmonte', NULL, 6, false, '2023-01', 0, 600, 100, 'Active');
"""


@pytest.fixture(scope="module")
def tiny_db():
    name = f"ssm_test_recode_{uuid.uuid4().hex[:10]}"
    try:
        admin = psycopg2.connect(LOCAL.format(db="postgres"), connect_timeout=5)
    except psycopg2.OperationalError as exc:
        pytest.fail(f"the local Postgres on 127.0.0.1:55432 is not running ({exc}); start it: python -m scripts.local_pg start")
    admin.autocommit = True
    admin.cursor().execute(f'CREATE DATABASE "{name}"')
    conn = psycopg2.connect(LOCAL.format(db=name))
    try:
        cur = conn.cursor()
        cur.execute("SELECT inet_server_port(), current_database()")
        assert cur.fetchone() == (55432, name)
        cur.execute(BASE_SQL)
        head = MIGRATION.read_text(encoding="utf-8").split("\nCREATE OR REPLACE FUNCTION mart.refresh(")[0]
        cur.execute(_strip_sql_file(head))
        conn.commit()
        yield conn
    finally:
        conn.close()
        admin.cursor().execute(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)')
        admin.close()


def rows(cur, sql):
    cur.execute(sql)
    return cur.fetchall()


def base_real(cur):
    return sorted(rows(cur, f"SELECT {DEMAND_COLS} FROM unilever_sku_demand_fact WHERE is_demo = false"))


def view(cur):
    return sorted(rows(cur, f"SELECT {DEMAND_COLS} FROM unilever_sku_demand_fact_real"))


def test_with_no_pair_both_views_are_the_rows_of_before(tiny_db):
    cur = tiny_db.cursor()
    assert view(cur) == base_real(cur)
    assert sorted(rows(cur, "SELECT * FROM inventory_fact_real")) == sorted(rows(cur, "SELECT * FROM inventory_fact WHERE is_demo = false"))


def test_merge_then_unmerge_and_a_medium_pair_stays_two_products(tiny_db):
    cur = tiny_db.cursor()
    before_demand, before_stock = view(cur), sorted(rows(cur, "SELECT * FROM inventory_fact_real"))
    cur.execute("INSERT INTO product_recode (old_product_key, new_product_key, old_sku_code, new_sku_code, pairs_file) "
                "VALUES (1, 2, 'OLD1', 'NEW1', 'test')")
    merged = {r[3]: r for r in rows(cur, f"SELECT {DEMAND_COLS} FROM unilever_sku_demand_fact_real WHERE product_key IN (1, 2)")}
    assert not rows(cur, "SELECT 1 FROM unilever_sku_demand_fact_real WHERE product_key = 1 OR sku_code = 'OLD1'")
    assert sorted(merged) == ["2023-01", "2023-02", "2023-03", "2023-04"]
    assert {r[1] for r in merged.values()} == {2} and {r[2] for r in merged.values()} == {"NEW1"}
    assert merged["2023-01"][5] == 100 and merged["2023-01"][0] == 10           # the old code's month, re-pointed
    assert merged["2023-02"][5] == 40 and merged["2023-02"][6] == 450           # blank beside a value counts as nothing; pesos added
    assert merged["2023-02"][0] == 20 and merged["2023-02"][7] == "f2"          # the new code's own row supplies the other columns
    assert merged["2023-03"][5] is None and merged["2023-03"][6] is None        # both blank stays blank
    assert merged["2023-04"][5] == 70                                           # the labelled row of the old code stayed out
    assert sorted(r[3] for r in rows(cur, f"SELECT {DEMAND_COLS} FROM unilever_sku_demand_fact_real WHERE product_key IN (3, 4)")) \
        == ["2023-01", "2023-02"]                                               # the MEDIUM pair, not in the table: two products
    assert {r[1] for r in rows(cur, f"SELECT {DEMAND_COLS} FROM unilever_sku_demand_fact_real WHERE product_key IN (3, 4)")} == {3, 4}
    stock = {r[0]: r for r in rows(cur, "SELECT snapshot_date::text, product_key, sku_code, quantity_on_hand, quantity_pieces, valuation, "
                                        "unit_cost_per_case, stock_status, inventory_key FROM inventory_fact_real WHERE principal = 'unilever'")}
    assert stock["2023-02-01"][1:8] == (2, "NEW1", 8, 3, 800, 110, "Active") and stock["2023-02-01"][8] == 200
    assert stock["2023-03-01"][1:4] == (2, "NEW1", 4)
    assert rows(cur, "SELECT product_key, quantity_on_hand FROM inventory_fact_real WHERE principal = 'delmonte'") == [(9, 6)]
    cur.execute("DELETE FROM product_recode WHERE old_product_key = 1")         # un-merge
    assert view(cur) == before_demand
    assert sorted(rows(cur, "SELECT * FROM inventory_fact_real")) == before_stock
    tiny_db.rollback()


def test_the_month_load_window_still_widens_the_view_and_keeps_labelled_rows_apart(tiny_db):
    cur = tiny_db.cursor()
    cur.execute("INSERT INTO product_recode (old_product_key, new_product_key, old_sku_code, new_sku_code, pairs_file) "
                "VALUES (1, 2, 'OLD1', 'NEW1', 'test')")
    cur.execute("SELECT pg_get_viewdef('public.unilever_sku_demand_fact_real'::regclass, true)")
    original = cur.fetchone()[0].strip().rstrip(";")
    assert original.count(ds.REAL_ONLY) == 1, "the top-level clause the window widens must stay exactly once"
    cur.execute(ds.admitting_view_sql(original))
    got = rows(cur, "SELECT calendar_month, is_demo, quantity_sold FROM unilever_sku_demand_fact_real "
                    "WHERE product_key = 2 ORDER BY calendar_month, is_demo")
    assert ("2023-04", True, 5) in got and ("2023-04", False, 70) in got       # tagged row admitted, not added into the real one
    assert not any(m == "2023-05" for m, _, _ in got)                          # another tag stays out
    cur.execute(ds.restoring_view_sql(original))
    assert not rows(cur, "SELECT 1 FROM unilever_sku_demand_fact_real WHERE is_demo")
    tiny_db.rollback()


def test_the_trigger_refuses_a_chain_and_a_product_that_is_not_a_unilever_sku(tiny_db):
    cur = tiny_db.cursor()
    cur.execute("INSERT INTO product_recode (old_product_key, new_product_key, old_sku_code, new_sku_code, pairs_file) "
                "VALUES (1, 2, 'OLD1', 'NEW1', 'test')")
    for old, new in ((2, 5), (5, 1), (9, 5), (5, 9)):
        cur.execute("SAVEPOINT s")
        with pytest.raises(psycopg2.Error):
            cur.execute("INSERT INTO product_recode (old_product_key, new_product_key, old_sku_code, new_sku_code, pairs_file) "
                        "VALUES (%s, %s, 'x', 'y', 'test')", (old, new))
        cur.execute("ROLLBACK TO SAVEPOINT s")
    tiny_db.rollback()


def test_the_sync_adds_and_removes_to_equal_the_file(tiny_db):
    cur = tiny_db.cursor()
    plan = recode_pairs_sync.diff(cur, (("OLD1", "NEW1"),))
    assert plan["add"] == [(1, 2, "OLD1", "NEW1")] and plan["remove"] == [] and not plan["problems"]
    recode_pairs_sync.apply(cur, plan, "test@1")
    assert recode_pairs_sync.diff(cur, (("OLD1", "NEW1"),))["add"] == []
    plan = recode_pairs_sync.diff(cur, ())                                       # the pair deleted from the file
    assert plan["remove"] == [(1, 2, "OLD1", "NEW1")]
    recode_pairs_sync.apply(cur, plan, "test@0")
    assert rows(cur, "SELECT count(*) FROM product_recode") == [(0,)]
    assert recode_pairs_sync.diff(cur, (("OLD1", "NOPE"),))["problems"]         # an unknown code is refused, not guessed
    assert recode_pairs_sync.diff(cur, (("OLD1", "DMCAT"),))["problems"]        # so is a Del Monte category
    tiny_db.rollback()


def test_the_sync_refuses_a_remote_database_without_target_public():
    assert recode_pairs_sync.target_ok("postgresql://u@db.example.supabase.co:5432/postgres", False)
    assert recode_pairs_sync.target_ok("postgresql://u@db.example.supabase.co:5432/postgres", True) is None
    assert recode_pairs_sync.target_ok("postgresql://postgres@127.0.0.1:55432/ssm_check", False) is None
