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

    python -m scripts.apply_recode_merge --local ssm_recode_merge     a database on THIS machine's throwaway server only
                                                                      (127.0.0.1:55432); refuses ssm_check, which check.sh reads
Live (--target-public) is added only after a rehearsal (Phase 3 of the 2026-12-02 brief); until then this refuses it.
Writes local/recode_merge_<date>/steps_<db>.json: each step's exit code, seconds and last lines.
Exit codes: 0 every step exited 0; 1 a step failed; 2 refused before anything ran.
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


def steps(url: str) -> list[tuple[str, list[str]]]:
    """The chain. The backtest steps are left out when every run label of the current pair set is already stored: a pair set
    that was applied before (e.g. the file taken back to no pairs: runs 20-23) already has its runs, and accuracy_as_served
    never replaces a run. Some but not all stored is refused (main)."""
    out = []
    if migration_pending(url):
        out.append(("migration", ["-m", "scripts.run_canonical_load", "--schema", "public", "--target-public", "--schema-only"]))
    out += [
        ("sync", ["-m", "scripts.recode_pairs_sync", "--write"]),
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


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--local", metavar="DB", required=True, help="a database on 127.0.0.1:55432")
    args = ap.parse_args(argv)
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
