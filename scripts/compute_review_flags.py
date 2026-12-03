"""
scripts/compute_review_flags.py — "review before ordering" flags for one
planning cycle, stored in review_flag (migration 0042).

For every Unilever product with a Forecast_Result row for the cycle (the
Tier A cohort that forecast run used), applies analytics/forecasting/
review_flag.py: the collapse rule and the 3+ month over-forecast run, each
reading only months before the cycle. GET /recommendations reads the stored
rows; PATCH refuses to accept a flagged row unless the person confirms the
review.

The over-forecast run scores the model that serves the product today
(Forecast_Result.model_params.bin, force_bin) one step ahead on each earlier
month, over the same training pool the forecast run used: every product in
the cycle's Forecast_Result, series built by run_baseline_forecast.
build_series from Unilever_SKU_Demand_Fact_Real. Before anything is written,
route() is re-run for the cycle month itself and must reproduce every stored
'ok' forecast_value; a mismatch means the pool or the series differ from the
run being flagged, and the script stops.

    python -m scripts.compute_review_flags                 # report only, read-only
    python -m scripts.compute_review_flags --write         # also replace the cycle's rows
    python -m scripts.compute_review_flags --cycle 2026-03 # default: latest forecast_date
    python -m scripts.compute_review_flags --calendar-factor --write
    python -m scripts.compute_review_flags --calendar-factor --write --no-mart-refresh
        # what scripts/run_month.py runs after the plan (2026-12-03): it refreshes the marts itself next.
        # required when the forecast run was made with run_baseline_forecast --calendar-factor: the
        # reproduce check and the over-forecast run then score the calendar-adjusted values, as served.
        # Rerun it after every forecast rerun: planning_stale (migration 0061) is true while any flag
        # row's forecast_generated_at differs from the live forecast's generated_at.

Reads in BEGIN; SET TRANSACTION READ ONLY; ... ROLLBACK. --write replaces
the cycle's rows (DELETE + INSERT) in one transaction and checks the row
count before committing. Never touches Forecast_Result or LP_Recommendation.
"""
from __future__ import annotations

import argparse
import json
import os
import sys

import pandas as pd
import psycopg2
import psycopg2.extras
from dotenv import load_dotenv

from analytics.forecasting.calendar import calendar_basis, for_product
from analytics.forecasting.practice_switch import labelled_rows_permitted
from analytics.forecasting.global_model import GlobalForecaster
from analytics.forecasting.review_flag import review_flag
from analytics.forecasting.router import assert_real_rows, route
from scripts.run_baseline_forecast import build_series, fetch_contexts, fetch_demand

PRINCIPAL = "unilever"
# route() re-run for the cycle must match the stored forecast once rounded the
# way the column stores it: Forecast_Result.forecast_value is NUMERIC(14,2)
# (analytics/db/schema.sql). XGBoost trains single-threaded
# (analytics.params.XGB_NTHREAD), so a faithful rerun rounds to the same cents.
STORED_DECIMALS = 2


def connect():
    """SUPABASE_DB_URL only, as run_lp and run_baseline_forecast connect, and no fallback. Until 2026-11-10 this tried
    DATABASE_URL and SUPABASE_DIRECT_URL first and fell through on a failed connection: .env holds SUPABASE_DIRECT_URL
    (live), so a shell that pointed SUPABASE_DB_URL at a local copy still read live (it stopped at its reproduce check
    on 2026-11-10, nothing written). A URL that fails now stops the run instead of trying another database."""
    load_dotenv(override=False)
    url = os.environ.get("SUPABASE_DB_URL")
    if not url:
        sys.exit("SUPABASE_DB_URL is not set (in the environment or .env)")
    return psycopg2.connect(url)


def read_inputs(conn, cycle: str | None):
    """(cycle date, forecast rows, demand, contexts, labelled) in one read-only transaction. labelled: whether the
    labelled generated rows in `demand` may be read, by the forecast's own test (practice_switch.labelled_rows_permitted,
    from the connection: the practice copy, or a loaded month's window in force). The flags then rest on generated
    sales exactly as the forecast they check does."""
    with conn.cursor() as cur:
        cur.execute("SET TRANSACTION READ ONLY")
        if cycle is None:
            cur.execute("""
                SELECT MAX(fr.forecast_date) FROM forecast_result fr
                JOIN product_dimension pd ON pd.product_key = fr.product_key WHERE pd.principal = %s
            """, (PRINCIPAL,))
            cycle_date = cur.fetchone()[0]
        else:
            cycle_date = pd.Timestamp(f"{cycle}-01").date()
        cur.execute("""
            SELECT fr.product_key, pd.sku_code, pd.product_name, fr.status, fr.forecast_value,
                   fr.model_params->>'bin' AS served_bin, fr.generated_at
            FROM forecast_result fr
            JOIN product_dimension pd ON pd.product_key = fr.product_key
            WHERE fr.forecast_date = %s AND pd.principal = %s
              -- a row kept only because a decided plan row rests on it is out of the cycle's Tier A set: the forecast runner
              -- trained without it (run_baseline_forecast._flag_retired_own_cycle), so the reproduce check leaves it out too
              AND NOT COALESCE(fr.model_params ? 'retired', false)
            ORDER BY fr.product_key
        """, (cycle_date, PRINCIPAL))
        fr = pd.DataFrame(cur.fetchall(), columns=["product_key", "sku_code", "product_name", "status",
                                                   "forecast_value", "served_bin", "generated_at"])
        demand = fetch_demand(cur)
        contexts = fetch_contexts(cur, demand)   # the served succession / fading treatments (router.route)
        labelled = labelled_rows_permitted(cur, demand)
    conn.rollback()
    return cycle_date, fr, demand, contexts, labelled


def compute(cycle_date, fr: pd.DataFrame, demand: pd.DataFrame, calendar: bool = False, contexts: dict | None = None,
            labelled: bool = False) -> pd.DataFrame:
    assert_real_rows(demand, allow_placeholder=labelled)
    cycle = pd.Timestamp(cycle_date)
    wanted = set(int(k) for k in fr.product_key)
    last_month = (cycle - pd.DateOffset(months=1)).strftime("%Y-%m")   # the latest real demand month
    series = {int(k): build_series(g, last_month) for k, g in demand.groupby("product_key") if int(k) in wanted}
    calendar_totals = calendar_basis(demand) if calendar else None
    forecaster = GlobalForecaster(series, allow_placeholder=labelled)

    gaps = []
    for r in fr[fr.status == "ok"].itertuples():
        got = route(series[int(r.product_key)], cycle, forecaster, calendar_totals=for_product(calendar_totals, int(r.product_key)),
                    allow_placeholder=labelled,
                    context=None if contexts is None else contexts.get(int(r.product_key)))["value"]
        gaps.append(abs(round(float(got), STORED_DECIMALS) - float(r.forecast_value)))
    worst = max(gaps, default=0.0)
    print(f"reproduce check: route() for {cycle:%Y-%m}, rounded to {STORED_DECIMALS} decimals, vs stored "
          f"forecast_value on {len(gaps)} 'ok' rows: max gap {worst:.3g} pieces")
    if worst > 10 ** -(STORED_DECIMALS + 2):
        sys.exit(f"stopping: the rerun does not reproduce Forecast_Result (max gap {worst}); "
                 "the pool or the series differ from the run being flagged")

    rows = []
    for r in fr.itertuples():
        k = int(r.product_key)
        s = series.get(k)
        served_bin = r.served_bin if r.status == "ok" else None
        f = review_flag(s, cycle, served_bin, forecaster, for_product(calendar_totals, k),
                        None if contexts is None else contexts.get(k), allow_placeholder=labelled) if s is not None else {
            "needs_review": None, "reasons": [], "collapse": None, "collapse_ratio": None, "over_run_months": None}
        rows.append({"product_key": k, "sku_code": r.sku_code, "product_name": r.product_name,
                     "served_bin": served_bin, "forecast_generated_at": r.generated_at, **f})
    return pd.DataFrame(rows)


def write(conn, cycle_date, flags: pd.DataFrame, refresh_mart: bool = True) -> None:
    expected = len(flags)
    with conn.cursor() as cur:
        cur.execute("DELETE FROM review_flag WHERE planning_cycle_date = %s AND principal = %s",
                    (cycle_date, PRINCIPAL))
        replaced = cur.rowcount
        psycopg2.extras.execute_values(cur, """
            INSERT INTO review_flag (product_key, planning_cycle_date, principal, needs_review, reasons,
                                     collapse, collapse_ratio, over_run_months, served_bin, forecast_generated_at)
            VALUES %s
        """, [(int(r.product_key), cycle_date, PRINCIPAL, r.needs_review, list(r.reasons), r.collapse,
               None if r.collapse_ratio is None or pd.isna(r.collapse_ratio) else round(float(r.collapse_ratio), 4),
               None if r.over_run_months is None or pd.isna(r.over_run_months) else int(r.over_run_months),
               r.served_bin, r.forecast_generated_at) for r in flags.itertuples()])
        cur.execute("SELECT COUNT(*) FROM review_flag WHERE planning_cycle_date = %s AND principal = %s",
                    (cycle_date, PRINCIPAL))
        got = cur.fetchone()[0]
        if got != expected:
            conn.rollback()
            sys.exit(f"rolled back: expected {expected} rows for {cycle_date}, the table holds {got}")
    conn.commit()
    print(f"wrote {expected} review_flag rows for {cycle_date} (replaced {replaced})")
    # Migration 0046: the Reorder page reads each row's flag from the planning mart.
    if not refresh_mart:
        print("planning mart not refreshed here (--no-mart-refresh): the caller refreshes the marts next")
        return
    from analytics.marts import refresh_planning_conn
    refresh_planning_conn(conn, "compute_review_flags --write")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--cycle", help="YYYY-MM; default: the latest Unilever forecast_date")
    ap.add_argument("--calendar-factor", action="store_true",
                    help="the forecast being flagged was made with --calendar-factor: apply it when re-running route()")
    ap.add_argument("--write", action="store_true", help="replace the cycle's review_flag rows")
    ap.add_argument("--no-mart-refresh", action="store_true",
                    help="with --write: leave the planning mart to the caller (scripts/run_month.py refreshes every mart next)")
    args = ap.parse_args()

    conn = connect()
    cycle_date, fr, demand, contexts, labelled = read_inputs(conn, args.cycle)
    if fr.empty:
        sys.exit(f"no Forecast_Result rows for {cycle_date}")
    flags = compute(cycle_date, fr, demand, args.calendar_factor, contexts, labelled)

    flagged = flags[flags.needs_review.eq(True)]
    summary = {
        "cycle": str(cycle_date), "products": len(flags),
        "needs_review": int(len(flagged)),
        "by_collapse": int(flags.collapse.eq(True).sum()),
        "by_over_run": int(flagged.reasons.map(lambda x: "over_forecast_run" in x).sum()),
        "not_assessed": int(flags.needs_review.isna().sum()),
        "collapse_not_assessable": int(flags.collapse.isna().sum()),
        "over_run_not_assessable": int(flags.over_run_months.isna().sum()),
    }
    print(json.dumps(summary, indent=2))
    show = flagged[["product_name", "sku_code", "served_bin", "reasons", "collapse_ratio", "over_run_months"]]
    print(show.to_string(index=False) if len(show) else "(none flagged)")
    if args.write:
        write(conn, cycle_date, flags, refresh_mart=not args.no_mart_refresh)
    conn.close()


if __name__ == "__main__":
    main()
