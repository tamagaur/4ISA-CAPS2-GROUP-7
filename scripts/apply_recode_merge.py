"""scripts/apply_recode_merge.py - put the merged re-codes (Yuan's decision R1, 2026-12-02) into the results, as ONE command.

What it runs, in order (each a child process; it stops at the first failure):
  1. migration     python -m scripts.run_canonical_load --schema public --target-public --schema-only   (only while 0083 is pending)
  2. sync          python -m scripts.recode_pairs_sync --write        public.product_recode = analytics/recode_pairs_confirmed.csv
  3. ABC           python -m analytics.classification.orchestrate_abc --period <every stored period> --method <m> --principal unilever
                   --schema public, for m = t12m_new (the plan's basis), single, t3m: every Unilever method with stored rows
                   (a period's rows = that run's output: an old code drops out). Del Monte's ABC is not run.
  3b. segments    python -m analytics.segmentation.orchestrate_segment for each stored Unilever (cohort, method) run (sku_traits /
                   sku_segment, the /segment panel's traits), so a merged old code leaves them too
  4. forecast      python -m scripts.run_baseline_forecast --calendar-factor --write
  5. review flags  python -m scripts.compute_review_flags --calendar-factor --write
  6. backtests     python -m scripts.accuracy_as_served --write-run --target-public      (NEW runs, labelled with the pair set)
  7. tier runs     python -m scripts.accuracy_as_served --write-tier-runs --target-public
  8. re-plan       python -m scripts.run_lp --retire-stale-pending --replan
  9. marts         python -m analytics.marts --refresh
The code paths and settings are lp_run 10's (scripts/apply_calendar_grain.py STEPS) with the ABC rebuild in front, because the
as-served backtests read Tier A the month before each month. Un-merging is the same command after deleting a row from the file;
re-applying a pair set whose runs are already stored (e.g. the file back to no pairs: runs 20-23) skips steps 6-7.

The month load (scripts/run_month.py) runs the same scripts with the same settings for its ABC, forecast and plan
(orchestrate_abc, run_baseline_forecast --calendar-factor --write, run_lp --retire-stale-pending); the chain adds --replan
because it re-plans the cycle already planned (2026-03), as lp_run 10's apply did.

    python -m scripts.apply_recode_merge --local ssm_recode_merge     a database on THIS machine's throwaway server only
                                                                      (127.0.0.1:55432); refuses ssm_check, which check.sh reads
    python -m scripts.apply_recode_merge --rehearse --backup backups/full_backup_<stamp>
        (Phase 3a, 2026-12-03; scripts/apply_calendar_grain.py's pattern.) Restores the backup into ssm_recode_rehearsal on
        127.0.0.1:55432, checks every public and mart table equals live's (one READ ONLY transaction on live), checks the
        preflight, runs the chain there, measures, and writes docs/RECODE_MERGE_REHEARSAL.json (the start tables, the expected
        result, the forecast rows the chain deletes by product code, the hash of the files that do the work). Never writes to live.
    python -m scripts.apply_recode_merge --check
        Read-only preflight against whatever SUPABASE_DB_URL names. Exit 0 when the live run would start.
    python -m scripts.apply_recode_merge --target-public
        Live (Phase 3b, after the deploy). Refuses, writing nothing, unless the tree is clean, the files hash to the attestation,
        the preflight passes and every public and mart table equals the rehearsal's start. Then: a full backup
        (scripts.backup_everything, must end RESULT: PASS), a rollback point in the database (schema demo_revert_recode_r1: the
        tables the rehearsal changed, copied; every other table fingerprinted; the views and functions 0083 replaces), the chain,
        and a comparison of every measured result with the rehearsal's. Stops at the first failure.
    python -m scripts.apply_recode_merge --rollback --target-public
        Puts the database back to that rollback point in one transaction (rows, views, functions, the ledger), rolled back unless
        every table and object equals the point; then proves every public and mart table equals the rehearsal's start.
    python -m scripts.apply_recode_merge --drop-rollback-point --target-public
        After the live result is verified.
Writes local/recode_merge_<date>/steps_<db>.json (--local) or local/recode_merge_<date>/live_<stamp>.json (--target-public).
Exit codes: 0 every step exited 0 (and, live, the result equals the rehearsal's); 1 a step failed or the result differs;
2 refused before anything ran.
"""
from __future__ import annotations

import argparse
import datetime
import json
import os
import subprocess
import sys
import time
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO))

import psycopg2  # noqa: E402

LOCAL_SERVER = ("127.0.0.1", 55432)
REFUSED_LOCAL = ("ssm_check",)        # check.sh's copy of live: never a target
MIGRATION = "0083_product_recode_merge.sql"


ABC_METHODS = ("t12m_new", "single", "t3m")   # every Unilever method with stored rows (the plan's basis first)


def periods(url: str, method: str) -> list[str]:
    conn = psycopg2.connect(url)
    try:
        cur = conn.cursor()
        cur.execute("SET TRANSACTION READ ONLY")
        cur.execute("""SELECT DISTINCT classification_period FROM abc_classification
                       WHERE principal = 'unilever' AND method = %s ORDER BY 1""", (method,))
        return [r[0] for r in cur.fetchall()]
    finally:
        conn.rollback()
        conn.close()


def migration_pending(url: str) -> bool:
    conn = psycopg2.connect(url)
    try:
        cur = conn.cursor()
        cur.execute("SET TRANSACTION READ ONLY")
        cur.execute("SELECT count(*) FROM schema_migrations WHERE filename = %s", (MIGRATION,))
        return cur.fetchone()[0] == 0
    finally:
        conn.rollback()
        conn.close()


def stored_runs(url: str) -> tuple[int, int]:
    """(how many of the as-served run labels for the CURRENT pair set are stored, how many labels there are)."""
    from scripts.accuracy_as_served import AS_SERVED_RUNS
    labels = [label for label, _ in AS_SERVED_RUNS.values()]
    conn = psycopg2.connect(url)
    try:
        cur = conn.cursor()
        cur.execute("SET TRANSACTION READ ONLY")
        cur.execute("SELECT count(DISTINCT label) FROM mart.forecast_run WHERE label = ANY(%s)", (labels,))
        return int(cur.fetchone()[0]), len(labels)
    finally:
        conn.rollback()
        conn.close()


def segment_runs(url: str) -> list[tuple[str, str]]:
    """(cohort_period, abc_method) of every stored Unilever segmentation run (sku_traits), rebuilt on the merged history."""
    conn = psycopg2.connect(url)
    try:
        cur = conn.cursor()
        cur.execute("SET TRANSACTION READ ONLY")
        cur.execute("""SELECT DISTINCT t.cohort_period, t.abc_method FROM sku_traits t
                       JOIN product_dimension p ON p.product_key = t.product_key AND p.principal = 'unilever' ORDER BY 1, 2""")
        return [(a, b) for a, b in cur.fetchall()]
    finally:
        conn.rollback()
        conn.close()


def steps(url: str, live: bool = False) -> list[tuple[str, list[str]]]:
    """The chain. The backtest steps are left out when every run label of the current pair set is already stored: a pair set
    that was applied before (e.g. the file taken back to no pairs: runs 20-23) already has its runs, and accuracy_as_served
    never replaces a run. Some but not all stored is refused (main)."""
    out = []
    if migration_pending(url):
        out.append(("migration", ["-m", "scripts.run_canonical_load", "--schema", "public", "--target-public", "--schema-only"]))
    out += [
        ("sync", ["-m", "scripts.recode_pairs_sync", "--write", *(["--target-public"] if live else [])]),
        *[(f"abc {m}", ["-m", "analytics.classification.orchestrate_abc", "--period", *periods(url, m), "--schema", "public",
                        "--method", m, "--principal", "unilever"]) for m in ABC_METHODS if periods(url, m)],
        *[(f"segments {c} {m}", ["-m", "analytics.segmentation.orchestrate_segment", "--principal", "unilever", "--cohort-period", c,
                                  "--abc-method", m, "--schema", "public"]) for c, m in segment_runs(url)],
        ("forecast", ["-m", "scripts.run_baseline_forecast", "--calendar-factor", "--write"]),
        ("review flags", ["-m", "scripts.compute_review_flags", "--calendar-factor", "--write"]),
    ]
    have, total = stored_runs(url)
    if have == 0:
        out += [("backtests", ["-m", "scripts.accuracy_as_served", "--write-run", "--target-public"]),
                ("tier runs", ["-m", "scripts.accuracy_as_served", "--write-tier-runs", "--target-public"])]
    else:
        print(f"backtests: all {total} run labels of this pair set are already stored; not re-written")
    out += [
        ("re-plan", ["-m", "scripts.run_lp", "--retire-stale-pending", "--replan"]),
        ("marts", ["-m", "analytics.marts", "--refresh"]),
    ]
    return out


def run(url: str, log_path: Path) -> int:
    env = {**os.environ, "PYTHONUTF8": "1", "PYTHONUNBUFFERED": "1",
           "SUPABASE_DB_URL": url, "SUPABASE_DIRECT_URL": url, "DATABASE_URL": url}
    log = []
    rc = 0
    for name, args in steps(url):
        print(f"\n=== {name}: python {' '.join(args[:6])}{' ...' if len(args) > 6 else ''}", flush=True)
        t0 = time.time()
        p = subprocess.run([sys.executable, *args], cwd=REPO, env=env, capture_output=True, text=True, encoding="utf-8", errors="replace")
        secs = round(time.time() - t0, 1)
        out = (p.stdout or "") + (p.stderr or "")
        tail = "\n".join(out.splitlines()[-30:])
        print(tail)
        print(f"=== {name}: exit {p.returncode}, {secs} s", flush=True)
        log.append({"step": name, "exit": p.returncode, "seconds": secs, "tail": tail})
        bad = p.returncode != 0 or "refresh FAILED" in out
        if bad:
            rc = 1
            break
    log_path.write_text(json.dumps({"url_db": url.rsplit("/", 1)[-1], "at": datetime.datetime.now().isoformat(timespec="seconds"),
                                    "steps": log}, indent=1), encoding="utf-8")
    print(f"\nsteps log: {log_path}")
    return rc


# ---- rehearsal and live (Phase 3, 2026-12-03): scripts/apply_calendar_grain.py's pattern ----------------------------------

ATTESTATION = REPO / "docs" / "RECODE_MERGE_REHEARSAL.json"
COPY_DB = "ssm_recode_rehearsal"
LAST_APPLIED = "0082_month_upload_and_batch_run.sql"
PENDING = (MIGRATION,)
START_PLAN = {"run_key": 10, "cycle": "2026-03-01", "rows": 115, "pieces": 330212}   # live since 2026-11-13 (lp_run 10)
# A restore writes function bodies and default privileges differently (scripts/apply_calendar_grain.py), so these two are not
# compared copy against live; the views' use of product_recode is measured instead (merged_views).
NOT_COMPARED = ("definitions_md5", "privileges_md5")
FILES = (
    "scripts/apply_recode_merge.py", "scripts/apply_final_bundle.py", "scripts/recode_pairs_sync.py", "scripts/run_canonical_load.py",
    "analytics/recode_pairs.py", "analytics/recode_pairs_confirmed.csv", "analytics/run_labels.py", "analytics/params.py",
    "analytics/db/migrations/0083_product_recode_merge.sql", "analytics/classification/orchestrate_abc.py",
    "analytics/classification/abc.py", "analytics/segmentation/orchestrate_segment.py", "scripts/run_baseline_forecast.py",
    "analytics/forecasting/router.py", "analytics/forecasting/global_model.py", "analytics/forecasting/calendar.py",
    "analytics/forecasting/treatments.py", "analytics/forecasting/baseline.py", "scripts/compute_review_flags.py",
    "analytics/forecasting/review_flag.py", "scripts/accuracy_as_served.py", "scripts/backtest_forecast_run.py", "scripts/run_lp.py",
    "analytics/marts.py",
)


def files_hash() -> str:
    import hashlib
    h = hashlib.sha256()
    for f in FILES:
        h.update(f.encode() + b"\0" + (REPO / f).read_bytes().replace(b"\r\n", b"\n") + b"\0")
    return h.hexdigest()


def measure(cur) -> dict:
    """Everything the merge changes, without timestamps or generated keys, so the rehearsal and live compare exactly."""
    from scripts import apply_final_bundle as fb
    from scripts.accuracy_as_served import AS_SERVED_RUNS
    r = fb.measure(cur)
    cur.execute("SELECT to_regclass('public.product_recode') IS NOT NULL")
    r["product_recode_rows"] = None
    if cur.fetchone()[0]:
        cur.execute("SELECT count(*) FROM product_recode")
        r["product_recode_rows"] = int(cur.fetchone()[0])
    cur.execute("SELECT pg_get_viewdef('unilever_sku_demand_fact_real'::regclass), pg_get_viewdef('inventory_fact_real'::regclass)")
    r["merged_views"] = ["product_recode" in d for d in cur.fetchone()]
    cur.execute("""SELECT pd.sku_code FROM forecast_result f JOIN product_dimension pd ON pd.product_key = f.product_key
                   WHERE f.forecast_date = DATE '2026-03-01' ORDER BY 1""")
    r["forecast_2026_03_codes"] = [c for (c,) in cur.fetchall()]
    cur.execute("""SELECT count(*) FILTER (WHERE status = 'ok'), round(sum(forecast_value) FILTER (WHERE status = 'ok'), 2),
                          count(*) FILTER (WHERE status = 'ok' AND mase < 1)
                   FROM forecast_result WHERE forecast_date = DATE '2026-03-01'""")
    ok, total, mase_pass = cur.fetchone()
    r["forecast_2026_03"] = {"rows": len(r["forecast_2026_03_codes"]), "ok": int(ok), "total": float(total or 0),
                             "mase_below_1": int(mase_pass),
                             "rows_md5": fb._md5(cur, """SELECT product_key, status, round(forecast_value, 4), round(mase, 4)
                                                         FROM forecast_result WHERE forecast_date = DATE '2026-03-01'""")}
    cur.execute("""SELECT count(*) FROM abc_classification
                   WHERE principal = 'unilever' AND method = 't12m_new' AND classification_period = '2026-02' AND tier = 'A'""")
    r["tier_a_2026_02"] = int(cur.fetchone()[0])
    r["abc_unilever_md5"] = fb._md5(cur, """SELECT product_key, classification_period, method, tier, round(revenue_share, 8)
                                            FROM abc_classification WHERE principal = 'unilever'""")
    labels = [label for label, _ in AS_SERVED_RUNS.values()]
    cur.execute("""SELECT r.label, count(v.*), round(sum(v.forecast_pieces), 2) FROM mart.forecast_run r
                   LEFT JOIN mart.forecast_run_value v ON v.run_id = r.run_id WHERE r.label = ANY(%s) GROUP BY 1 ORDER BY 1""", (labels,))
    r["merged_runs"] = [[a, int(b), float(c or 0)] for a, b, c in cur.fetchall()]
    cur.execute("SELECT count(*), count(*) FILTER (WHERE needs_review) FROM review_flag WHERE planning_cycle_date = DATE '2026-03-01'")
    n, flagged = cur.fetchone()
    r["review_flags_2026_03"] = {"rows": int(n), "flagged": int(flagged)}
    return r


def preflight(cur) -> list[str]:
    """Reasons the merge cannot start on this database; empty = it can."""
    from scripts.accuracy_as_served import AS_SERVED_RUNS
    bad = []
    cur.execute("SELECT filename FROM schema_migrations")
    applied = {f for (f,) in cur.fetchall()}
    on_disk = sorted(p.name for p in (REPO / "analytics" / "db" / "migrations").glob("[0-9][0-9][0-9][0-9]_*.sql"))
    pending = tuple(f for f in on_disk if f not in applied)
    if max(applied) != LAST_APPLIED or pending != PENDING:
        bad.append(f"ledger ends at {max(applied)} with {list(pending)} pending; expected {LAST_APPLIED} with {list(PENDING)}")
    cur.execute("""SELECT r.run_key, to_char(r.planning_cycle_date, 'YYYY-MM-DD'),
                          (SELECT count(*) FROM lp_recommendation l WHERE l.lp_run_key = r.run_key),
                          (SELECT round(sum(q_i))::bigint FROM lp_recommendation l WHERE l.lp_run_key = r.run_key)
                   FROM lp_run r ORDER BY r.run_key DESC LIMIT 1""")
    run_key, cycle, rows, pieces = cur.fetchone()
    got = {"run_key": int(run_key), "cycle": cycle, "rows": int(rows), "pieces": int(pieces or 0)}
    if got != START_PLAN:
        bad.append(f"newest plan is {got}, expected {START_PLAN}")
    cur.execute("SELECT count(*) FROM lp_recommendation WHERE lp_run_key = %s AND status <> 'pending'", (run_key,))
    if cur.fetchone()[0]:
        bad.append("rows of the current plan have been decided")
    cur.execute("SELECT to_regclass('public.product_recode') IS NOT NULL")
    if cur.fetchone()[0]:
        bad.append("public.product_recode already exists (the merge has been applied, or partly)")
    cur.execute("SELECT count(*) FROM mart.forecast_run WHERE label = ANY(%s)", ([label for label, _ in AS_SERVED_RUNS.values()],))
    if cur.fetchone()[0]:
        bad.append("a backtest run of this pair set is already stored")
    return bad


def deleted_codes(start: dict, result: dict) -> list[str]:
    """The March 2026 forecast rows the chain removed (Kelvin's decision, 2026-12-02: this month's derived rows of products
    leaving Tier A), by product code."""
    return sorted(set(start["forecast_2026_03_codes"]) - set(result["forecast_2026_03_codes"]))


def run_chain(url: str | None, read_url: str, live: bool, log: list) -> None:
    from scripts import apply_final_bundle as fb
    env = fb.child_env(url)
    for name, args in steps(read_url, live=live):
        t0 = time.time()
        fb.run_step(name, args, env, log)
        log[-1]["seconds"] = round(time.time() - t0, 1)


def rehearse(backup: Path) -> int:
    from urllib.parse import urlparse

    from analytics.config import long_read_db_url
    from scripts import apply_final_bundle as fb
    from scripts import local_pg
    if not local_pg.is_up():
        local_pg.start()
    url = local_pg.local_url(db=COPY_DB)
    host = urlparse(url)
    if host.hostname not in ("127.0.0.1", "localhost") or host.port != local_pg.PORT:
        raise SystemExit(f"refusing: the rehearsal copy must be on 127.0.0.1:{local_pg.PORT}, got {host.hostname}:{host.port}")
    fb.say(f"restoring {backup} into {COPY_DB} ...")
    mism = local_pg.restore(backup, db=COPY_DB)
    if mism:
        fb.say(f"REFUSED: the restore does not match the backup manifest: {mism}")
        return 2
    live_tables = fb.read_only(long_read_db_url(), fb.table_fingerprints)
    copy_tables = fb.read_only(url, fb.table_fingerprints)
    differ = fb.changed(live_tables, copy_tables)
    inputs_differ = [t for t in differ if t.split(".")[0] in ("public", "mart")]
    fb.say(f"copy vs live, before: {len(differ)} table(s) differ {differ}; public/mart: {inputs_differ}")
    if inputs_differ:
        fb.say("REFUSED: the copy is not live (a public or mart table differs); take a fresh backup")
        return 2
    bad = fb.read_only(url, preflight)
    if bad:
        fb.say("REFUSED (preflight on the copy): " + "; ".join(bad))
        return 2
    start = fb.read_only(url, measure)
    log: list = []
    try:
        run_chain(url, url, False, log)
    except fb.StepFailed as exc:
        fb.say(f"\nREHEARSAL FAILED: {exc}")
        return 1
    after_tables = fb.read_only(url, fb.table_fingerprints)
    result = fb.read_only(url, measure)
    moved = fb.changed(copy_tables, after_tables)
    deleted = deleted_codes(start, result)
    fb.say(f"\nchanged tables ({len(moved)}): {moved}")
    fb.say(f"March 2026 forecast rows deleted ({len(deleted)}), by product code: {deleted}")
    rec = {
        "written": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "backup": backup.name, "copy": f"127.0.0.1:{local_pg.PORT}/{COPY_DB}",
        "files_sha256": files_hash(), "files": list(FILES),
        "copy_equals_live_before": {"tables_compared": len(live_tables), "differ": differ, "public_mart_differ": inputs_differ},
        "start_tables": {t: v for t, v in copy_tables.items() if t.split(".")[0] in ("public", "mart")},
        "start": start, "expected": result, "changed_tables": moved, "forecast_rows_deleted_codes": deleted,
        "steps": [{"step": s["step"], "exit": s["exit"], "seconds": s.get("seconds")} for s in log],
    }
    ATTESTATION.write_text(json.dumps(rec, indent=1, default=str) + "\n", encoding="utf-8")
    fb.say(f"\nwrote {ATTESTATION.relative_to(REPO)} (files sha256 {rec['files_sha256'][:16]}...)")
    return 0


def apply_live(target_public: bool, check_only: bool) -> int:
    from analytics.config import long_read_db_url
    from scripts import apply_final_bundle as fb
    if not ATTESTATION.is_file():
        fb.say(f"REFUSED: no rehearsal attestation at {ATTESTATION.relative_to(REPO)}")
        return 2
    att = json.loads(ATTESTATION.read_text(encoding="utf-8"))
    url = long_read_db_url()
    bad = fb.git_state()
    if att.get("files_sha256") != files_hash():
        bad.append("the files that do the work changed since the rehearsal (files_sha256 differs): re-rehearse")
    bad += fb.read_only(url, preflight)
    fb.say("fingerprinting every public and mart table (READ ONLY) ...")
    now_tables = fb.read_only(url, fb.table_fingerprints)
    drift = sorted(t for t in set(att["start_tables"]) | {t for t in now_tables if t.split(".")[0] in ("public", "mart")}
                   if att["start_tables"].get(t) != now_tables.get(t))
    if drift:
        bad.append(f"{len(drift)} public/mart table(s) differ from the rehearsal's start, so the result could differ: {drift}")
    if bad:
        fb.say("REFUSED, nothing written:\n  - " + "\n  - ".join(bad))
        return 2
    fb.say("preflight passed: the database is the rehearsal's start, the files are the rehearsed files.")
    if check_only:
        return 0
    if not target_public:
        fb.say("REFUSED: writing to public needs --target-public")
        return 2
    before = fb.read_only(url, measure)
    log: list = []
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    out_dir = REPO / "local" / f"recode_merge_{datetime.date.today():%Y-%m-%d}"
    out_dir.mkdir(parents=True, exist_ok=True)
    point = None
    try:
        fb.run_step("backup", ["-m", "scripts.backup_everything"], fb.child_env(None), log)
        fb.say("\n=== rollback point (in the database) ...")
        point = take_rollback_point(url, att["changed_tables"])
        fb.say(f"rollback point {point['schema']}: {len(point['copied'])} tables copied, {point['fingerprinted']} fingerprinted")
        run_chain(None, url, True, log)
    except fb.StepFailed as exc:
        undo = ("python -m scripts.apply_recode_merge --rollback --target-public" if point else
                "nothing to undo: the chain had not started (no rollback point)")
        fb.say(f"\nSTOPPED: {exc}. Steps completed: {[s['step'] for s in log if s['exit'] == 0] or 'none'}. Do not re-run. "
               f"Roll back: {undo}; the backup (step 1) is the full state before. Bring this output.")
        (out_dir / f"live_{stamp}.json").write_text(json.dumps({"stopped": str(exc), "log": log, "rollback_point": point}, indent=1, default=str),
                                                    encoding="utf-8")
        return 1
    result = fb.read_only(url, measure)
    moved = fb.changed(now_tables, fb.read_only(url, fb.table_fingerprints))
    diffs = {k: {"got": result.get(k), "expected": att["expected"].get(k)} for k in att["expected"]
             if k not in NOT_COMPARED and result.get(k) != att["expected"].get(k)}
    unexpected = sorted(set(moved) - set(att["changed_tables"]))
    deleted = deleted_codes(before, result)
    (out_dir / f"live_{stamp}.json").write_text(json.dumps({"before": before, "result": result, "diffs": diffs, "changed_tables": moved,
                                                             "unexpected_tables": unexpected, "forecast_rows_deleted_codes": deleted,
                                                             "rollback_point": point, "log": log}, indent=1, default=str), encoding="utf-8")
    fb.say(f"changed tables: {moved}")
    fb.say(f"March 2026 forecast rows deleted ({len(deleted)}), by product code: {deleted}")
    if diffs or unexpected or deleted != att["forecast_rows_deleted_codes"]:
        fb.say(f"\nRESULT DIFFERS from the rehearsal: {json.dumps(diffs, default=str)}; tables not changed in the rehearsal: "
               f"{unexpected}; deleted codes equal: {deleted == att['forecast_rows_deleted_codes']}. Roll back first: "
               "python -m scripts.apply_recode_merge --rollback --target-public; then report.")
        return 1
    fb.say(f"\nRESULT: identical to the rehearsal. The rollback point {point['schema']} is kept until the result is verified "
           "(--rollback --target-public undoes the merge; --drop-rollback-point --target-public removes the point).")
    return 0


# ---- the rollback point (2026-12-03, Phase 3 of Yuan's R1) -----------------------------------------------------------------
# Taken by --target-public after its backup and before the chain; used by --rollback if live does not equal the rehearsal. The
# month load's own machinery (scripts/demo_revert: rows copied in the database, put back in one transaction that refuses unless
# every table fingerprints as before), plus what 0083 changes that is not a row: the views and functions it replaces, the table it
# adds. Schema demo_revert_recode_r1 (never a month checkpoint: those are demo_revert_m<yyyymm>).
SNAP_TAG = "recode_r1"
REPLACED_VIEWS = ("public.unilever_sku_demand_fact_real", "public.inventory_fact_real")
REPLACED_FUNCTIONS = ("mart.refresh", "mart.refresh_error_decomposition", "public.product_recode_check")
NEW_TABLE = "public.product_recode"
# Views and functions without their ACLs (re-granting can reorder an ACL; the privileges are compared sorted, FINGERPRINT_SQL).
DEFINITIONS_SQL = """
SELECT md5(coalesce(string_agg(x, E'\\n' ORDER BY x), '')), count(*) FROM (
    SELECT 'v:' || n.nspname || '.' || c.relname || ':' || pg_get_viewdef(c.oid, true) AS x
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relkind IN ('v', 'm') AND n.nspname = ANY(%(s)s)
    UNION ALL
    SELECT 'f:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || '):' || pg_get_functiondef(p.oid)
           || ':' || coalesce(obj_description(p.oid, 'pg_proc'), '')
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE p.prokind IN ('f', 'p') AND n.nspname = ANY(%(s)s)
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')) t
"""


def object_fingerprints(cur) -> dict:
    import hashlib

    from scripts import apply_final_bundle as fb
    from scripts.rehearse_0075 import FINGERPRINT_SQL
    cur.execute(DEFINITIONS_SQL, {"s": list(fb.SCHEMAS)})
    d, n = cur.fetchone()
    cur.execute(FINGERPRINT_SQL, {"s": list(fb.SCHEMAS)})
    p = hashlib.md5("\n".join("|".join(x) for x in cur.fetchall()).encode()).hexdigest()
    cur.execute("SELECT to_regclass(%s) IS NOT NULL", (NEW_TABLE,))
    return {"definitions": d, "definitions_n": int(n), "privileges": p, "new_table_present": bool(cur.fetchone()[0])}


def _functions(cur) -> list[tuple]:
    cur.execute("""SELECT p.oid::regprocedure::text, pg_get_functiondef(p.oid), coalesce(p.proacl, acldefault('f'::"char", p.proowner))::text,
                          coalesce(obj_description(p.oid, 'pg_proc'), '')
                   FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                   WHERE n.nspname || '.' || p.proname = ANY(%s) ORDER BY 1""", (list(REPLACED_FUNCTIONS),))
    return cur.fetchall()


def take_rollback_point(url: str, changed_tables: list[str]) -> dict:
    """One transaction: copies the tables the rehearsal changed, fingerprints every other table, saves the replaced views and functions
    (definition, ACL, comment) and the object fingerprints. Exists whole or not at all."""
    from scripts import demo_revert as dr
    conn = psycopg2.connect(url)
    try:
        cur = conn.cursor()
        tables = {f"{s}.{t}" for s, t in dr.base_tables(cur)}
        copy = {t for t in changed_tables if t in tables}
        manifest = dr.take_snapshot(conn, SNAP_TAG, uncopied=tables - copy, commit=False)
        sch = dr.snap_schema(SNAP_TAG)
        cur.execute(f'CREATE TABLE "{sch}"._recode_objects (kind text, signature text PRIMARY KEY, ddl text NOT NULL, acl text, note text)')
        for v in REPLACED_VIEWS:
            cur.execute("SELECT pg_get_viewdef(%s::regclass, true)", (v,))
            cur.execute(f'INSERT INTO "{sch}"._recode_objects VALUES (%s, %s, %s, NULL, NULL)', ("view", v, cur.fetchone()[0].strip().rstrip(";")))
        for sig, ddl, acl, note in _functions(cur):
            cur.execute(f'INSERT INTO "{sch}"._recode_objects VALUES (%s, %s, %s, %s, %s)', ("function", sig, ddl, acl, note))
        fp = object_fingerprints(cur)
        cur.execute(f'CREATE TABLE "{sch}"._recode_fingerprints (name text PRIMARY KEY, value text NOT NULL)')
        cur.executemany(f'INSERT INTO "{sch}"._recode_fingerprints VALUES (%s, %s)', [(k, json.dumps(v)) for k, v in fp.items()])
        conn.commit()
        return {"schema": sch, "copied": sorted(copy), "fingerprinted": len(manifest), "objects": fp}
    finally:
        conn.close()


def _acl_items(acl: str) -> list[tuple[str, str]]:
    out = []
    for it in [x for x in acl.strip("{}").split(",") if x]:
        grantee, rest = it.split("=", 1)
        out.append((grantee.strip('"'), rest.split("/")[0]))
    return out


def _restore_objects(cur, sch: str, saved_fp: dict) -> list[str]:
    """Inside the revert's transaction, after the rows are back: the views, then the table 0083 added, then the functions (extra
    overloads dropped, saved ones re-created with their ACL and comment). Returns what still differs; any entry rolls everything back."""
    from psycopg2 import sql
    cur.execute(f'SELECT kind, signature, ddl, acl, note FROM "{sch}"._recode_objects ORDER BY kind DESC, signature')
    saved = cur.fetchall()
    for kind, sig, ddl, _acl, _note in saved:
        if kind == "view":
            cur.execute(f"CREATE OR REPLACE VIEW {sig} AS {ddl}")
    cur.execute(f"DROP TABLE IF EXISTS {NEW_TABLE}")
    keep = {sig for kind, sig, *_ in saved if kind == "function"}
    for sig, *_ in _functions(cur):
        if sig not in keep:
            cur.execute(f"DROP FUNCTION {sig}")
    for kind, sig, ddl, acl, note in saved:
        if kind != "function":
            continue
        cur.execute(ddl)
        # A function just created has a NULL ACL, which means the default (owner and PUBLIC may execute): read the effective one.
        cur.execute("""SELECT coalesce(proacl, acldefault('f'::"char", proowner))::text, pg_get_userbyid(proowner)
                       FROM pg_proc WHERE oid = %s::regprocedure""", (sig,))
        now, owner = cur.fetchone()
        if sorted(_acl_items(now)) != sorted(_acl_items(acl)):
            for grantee, _ in _acl_items(now):
                if grantee != owner:
                    cur.execute(sql.SQL("REVOKE ALL ON FUNCTION {} FROM {}").format(sql.SQL(sig), sql.Identifier(grantee) if grantee else sql.SQL("PUBLIC")))
            for grantee, privs in _acl_items(acl):
                if grantee != owner and "X" in privs:
                    cur.execute(sql.SQL("GRANT EXECUTE ON FUNCTION {} TO {}{}").format(
                        sql.SQL(sig), sql.Identifier(grantee) if grantee else sql.SQL("PUBLIC"),
                        sql.SQL(" WITH GRANT OPTION" if "X*" in privs else "")))
        cur.execute(sql.SQL("COMMENT ON FUNCTION {} IS {}").format(sql.SQL(sig), sql.Literal(note or None)))
    now_fp = object_fingerprints(cur)
    return [f"{k}: {now_fp.get(k)!r}, before the merge {v!r}" for k, v in saved_fp.items() if now_fp.get(k) != v]


def rollback_live(target_public: bool) -> int:
    """Puts live back to the rollback point taken before the chain: every row, the views and functions, the ledger. Then proves every
    public and mart table equals the rehearsal's start and the preflight passes again (the merge could run again)."""
    from analytics.config import long_read_db_url
    from scripts import apply_final_bundle as fb
    from scripts import demo_revert as dr
    if not target_public:
        fb.say("REFUSED: a rollback writes to the database; it needs --target-public")
        return 2
    att = json.loads(ATTESTATION.read_text(encoding="utf-8")) if ATTESTATION.is_file() else None
    url = long_read_db_url()
    sch = dr.snap_schema(SNAP_TAG)
    conn = psycopg2.connect(url)
    try:
        cur = conn.cursor()
        cur.execute("SELECT 1 FROM pg_namespace WHERE nspname = %s", (sch,))
        if not cur.fetchone():
            fb.say(f"REFUSED: there is no rollback point ({sch}); restore the backup the live run took instead")
            return 2
        cur.execute(f'SELECT name, value FROM "{sch}"._recode_fingerprints')
        saved_fp = {k: json.loads(v) for k, v in cur.fetchall()}
        conn.rollback()
        fb.say(f"rolling back to {sch}: rows, views, functions; one transaction, rolled back unless everything equals the point ...")
        touched = dr.revert(conn, SNAP_TAG, after_tables=lambda c: _restore_objects(c, sch, saved_fp))
    finally:
        conn.close()
    for line in touched:
        fb.say("  " + line)
    bad = fb.read_only(url, preflight)
    if att:
        now_tables = fb.read_only(url, fb.table_fingerprints)
        drift = sorted(t for t in set(att["start_tables"]) | {t for t in now_tables if t.split(".")[0] in ("public", "mart")}
                       if att["start_tables"].get(t) != now_tables.get(t))
        if drift:
            bad.append(f"{len(drift)} public/mart table(s) differ from the rehearsal's start: {drift}")
    if bad:
        fb.say("ROLLED BACK, BUT NOT PROVEN:\n  - " + "\n  - ".join(bad) + f"\nThe rollback point {sch} is kept. Bring this output.")
        return 1
    fb.say(f"\nROLLED BACK AND PROVEN: every public and mart table equals the rehearsal's start, the preflight passes, views and "
           f"functions as before. The rollback point {sch} is kept; drop it with --drop-rollback-point --target-public.")
    return 0


def drop_rollback_point(target_public: bool) -> int:
    from analytics.config import long_read_db_url
    from scripts import apply_final_bundle as fb
    from scripts import demo_revert as dr
    if not target_public:
        fb.say("REFUSED: dropping the rollback point writes to the database; it needs --target-public")
        return 2
    conn = psycopg2.connect(long_read_db_url())
    try:
        cur = conn.cursor()
        cur.execute(f'DROP SCHEMA IF EXISTS "{dr.snap_schema(SNAP_TAG)}" CASCADE')
        conn.commit()
    finally:
        conn.close()
    fb.say(f"dropped {dr.snap_schema(SNAP_TAG)}")
    return 0


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    g = ap.add_mutually_exclusive_group()
    g.add_argument("--local", metavar="DB", help="a database on 127.0.0.1:55432")
    g.add_argument("--rehearse", action="store_true", help=f"restore --backup into {COPY_DB} (127.0.0.1:55432) and run the chain there")
    g.add_argument("--check", action="store_true", help="read-only preflight against the database SUPABASE_DB_URL names")
    g.add_argument("--rollback", action="store_true", help="with --target-public: put the database back to the rollback point")
    g.add_argument("--drop-rollback-point", action="store_true", help="with --target-public: remove the rollback point")
    ap.add_argument("--target-public", action="store_true",
                    help="alone: apply to the database SUPABASE_DB_URL names (live); with --rollback / --drop-rollback-point: allow that write")
    ap.add_argument("--backup", type=Path, help="with --rehearse: the backups/full_backup_<stamp> folder to restore")
    args = ap.parse_args(argv)
    if args.rollback or args.drop_rollback_point:
        return (rollback_live if args.rollback else drop_rollback_point)(args.target_public)
    if args.target_public and (args.local or args.rehearse or args.check):
        ap.error("--target-public goes alone (the live run) or with --rollback / --drop-rollback-point")
    if not (args.target_public or args.local or args.rehearse or args.check):
        ap.error("one of --local, --rehearse, --check, --target-public, --rollback, --drop-rollback-point is required")
    if args.rehearse:
        if not args.backup:
            ap.error("--rehearse needs --backup")
        return rehearse(args.backup)
    if args.check or args.target_public:
        return apply_live(args.target_public, args.check)
    if args.local in REFUSED_LOCAL or not args.local.startswith("ssm_"):
        print(f"refusing: {args.local!r} (use a scratch ssm_* database, never {REFUSED_LOCAL})")
        return 2
    url = f"postgresql://postgres@{LOCAL_SERVER[0]}:{LOCAL_SERVER[1]}/{args.local}"
    conn = psycopg2.connect(url)
    try:
        cur = conn.cursor()
        cur.execute("SELECT current_database(), host(inet_server_addr()), inet_server_port()")
        got = cur.fetchone()
    finally:
        conn.close()
    if got != (args.local, *LOCAL_SERVER):
        print(f"refusing: the server says {got}")
        return 2
    have, total = stored_runs(url)
    if 0 < have < total:
        print(f"refusing: {have} of the {total} run labels of this pair set are stored (a half-written earlier run); look first")
        return 2
    out = REPO / "local" / f"recode_merge_{datetime.date.today():%Y-%m-%d}"
    out.mkdir(parents=True, exist_ok=True)
    return run(url, out / f"steps_{args.local}.json")


if __name__ == "__main__":
    sys.exit(main())
