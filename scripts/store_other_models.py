"""
scripts/store_other_models.py - every candidate model's forecast beside the served one, for one planning cycle (2026-12-03).

    python -m scripts.store_other_models [--cycle YYYY-MM]            # compute and print, read only
    python -m scripts.store_other_models [--cycle YYYY-MM] --write    # also store (forecast_challenger, migration 0076)
    python -m scripts.store_other_models backtest [--cycle YYYY-MM] [--write]   # the card's 12 tested months, every model
    a database other than the throwaway 127.0.0.1:55432 also needs --target-public.

What SKU Forecast's "Show the other models" switch shows. For every product the cycle's Forecast_Result forecasts ('ok'), the
one-step forecast of each model the router can serve, on the SAME history route() reads (months before the cycle, blank
months skipped, from the first sale), the same XGBoost training pool (every product of the cycle's Forecast_Result) and the
product's own calendar factor:
    model_ma3          3-month average (the short-history model, and the fallback)
    model_tsb          TSB (the medium-history model)
    model_xgb_ma3_avg  (XGBoost + 3-month average) / 2 (the long-history model)
Each value is the model's raw one-step forecast floored at 0, times the product's calendar factor. No guard, fallback or
treatment: the served value (served_value, the stored forecast_value) is what the router served after those. A model that
produces no number (XGBoost with no positive recent level, or too small a pool) has no row: the page says why.

NEVER CHANGES WHAT IS SERVED. Reads Forecast_Result and the demand view; writes only forecast_challenger rows of kind 'cycle'
whose challenger starts with 'model_' (the damped-trend challenger of scripts/challenger_forecast.py is another id, untouched).
backtest: the 12 tested months the SKU Forecast "Forecast vs actual" card shows for the cycle (the 12 months ending two months
before it: Mar 2025 - Feb 2026 for 2026-04), on exactly the product-months of the default as-served backtest run
(run_labels as_served_calendar: Tier A the month before each month, XGBoost pooled the same, each product's calendar factor and
treatment context). Each model's raw one-step forecast floored at 0 times the product's calendar factor, stored kind 'backtest';
served_value = that run's stored forecast_pieces; bin = the history band at that month (what the page's minimum-history labels
read). A product the dead-SKU rule zeroes is 0 for every model, as served. REPRODUCE CHECK: route() for every row must equal the
run's stored value within 1e-4 pieces. A generated month is never in the window (it ends before the newest real month).

REPRODUCE CHECK (cycle) before anything is written: route() rerun for the cycle must equal every stored 'ok' forecast_value (2 decimals),
as scripts/challenger_forecast.py cycle does. Labelled generated sales (a loaded month) are read only under the forecast's own
permission (practice_switch.labelled_rows_permitted), as the runner reads them; the values then rest on generated sales and the
page says so (backend/practice_copy labels the answer). No accuracy figure is computed here.
"""
from __future__ import annotations

import argparse
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd
import psycopg2
from psycopg2.extras import execute_values

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO))

import analytics.forecasting.global_model as gm  # noqa: E402
from analytics.forecasting import baseline  # noqa: E402
from analytics.forecasting.calendar import calendar_basis, calendar_factor, for_product  # noqa: E402
from analytics.forecasting.practice_switch import labelled_rows_permitted  # noqa: E402
from analytics.forecasting.router import assert_real_rows, ma3_value, route  # noqa: E402
from scripts.challenger_forecast import STORED_DECIMALS, db_url, is_throwaway, ym  # noqa: E402
from scripts.run_baseline_forecast import build_series, fetch_contexts, fetch_demand  # noqa: E402

MODELS = ("model_ma3", "model_tsb", "model_xgb_ma3_avg")
PREFIX = "model_"


def code_version() -> str:
    head = subprocess.run(["git", "-C", str(REPO), "rev-parse", "--short", "HEAD"], capture_output=True, text=True).stdout.strip()
    dirty = subprocess.run(["git", "-C", str(REPO), "status", "--porcelain", "analytics", "scripts/store_other_models.py"],
                           capture_output=True, text=True).stdout.strip()
    return head + ("+uncommitted" if dirty else "")


def read_inputs(url: str, cycle: str | None):
    conn = psycopg2.connect(url)
    try:
        cur = conn.cursor()
        cur.execute("SET TRANSACTION READ ONLY")
        if cycle is None:
            cur.execute("""SELECT MAX(fr.forecast_date) FROM forecast_result fr
                           JOIN product_dimension pd ON pd.product_key = fr.product_key WHERE pd.principal = 'unilever'""")
            cdate = pd.Timestamp(cur.fetchone()[0])
        else:
            cdate = pd.Timestamp(f"{cycle}-01")
        cur.execute("""SELECT fr.product_key, fr.status, fr.forecast_value, fr.model_params ? 'calendar_factor'
                       FROM forecast_result fr JOIN product_dimension pd ON pd.product_key = fr.product_key
                       WHERE fr.forecast_date = %s AND pd.principal = 'unilever' ORDER BY fr.product_key""", (cdate.date(),))
        fr = pd.DataFrame(cur.fetchall(), columns=["product_key", "status", "forecast_value", "calendar"])
        demand = fetch_demand(cur)
        labelled = labelled_rows_permitted(cur, demand)     # True only where the forecast itself may read labelled rows
        assert_real_rows(demand, allow_placeholder=labelled)
        contexts = fetch_contexts(cur, demand)
        conn.rollback()
    finally:
        conn.close()
    if fr.empty:
        sys.exit(f"no Forecast_Result rows for {cdate:%Y-%m}")
    return cdate, fr, demand, contexts, labelled


def history_for(series: pd.Series, t: pd.Timestamp) -> pd.Series:
    """The history route() reads: months before t, blank months skipped, from the first sale."""
    h = series[series.index < t].dropna()
    return gm.from_first_sale(h) if len(gm.from_first_sale(h)) else h


def compute(url: str, cycle: str | None) -> tuple[pd.Timestamp, pd.DataFrame, dict]:
    cdate, fr, demand, contexts, labelled = read_inputs(url, cycle)
    ok = fr[fr.status == "ok"]
    if ok.calendar.nunique() > 1:
        sys.exit("the cycle's 'ok' rows disagree on whether the calendar factor was applied")
    last = ym(cdate - pd.offsets.MonthBegin(1))
    wanted = set(int(k) for k in fr.product_key)
    series = {int(k): build_series(g, last) for k, g in demand.groupby("product_key") if int(k) in wanted}
    totals = calendar_basis(demand) if len(ok) and bool(ok.calendar.iloc[0]) else None
    fc = gm.GlobalForecaster(series, allow_placeholder=labelled)   # the pool the run used: every product in its Forecast_Result
    rows, gaps = [], []
    for r in ok.itertuples():
        k = int(r.product_key)
        s = series[k]
        ptotals = for_product(totals, k) if totals is not None else None
        served = route(s, cdate, fc, calendar_totals=ptotals, allow_placeholder=labelled, context=contexts.get(k))
        if served["value"] is None:
            sys.exit(f"product {k}: the router has no forecast for a stored 'ok' row")
        gaps.append(abs(round(float(served["value"]), STORED_DECIMALS) - float(r.forecast_value)))
        factor = calendar_factor(ptotals, cdate)[0] if ptotals is not None else 1.0
        hist = history_for(s, cdate)
        ma3 = ma3_value(hist)
        tsb = float(baseline.tsb_forecast(hist, 1)[0])
        xgb, _, xgb_reason = gm_forecast(fc, s, cdate)
        raw = {"model_ma3": ma3, "model_tsb": tsb, "model_xgb_ma3_avg": None if xgb is None else (xgb + ma3) / 2.0}
        for model, value in raw.items():
            if value is None or not np.isfinite(value):
                continue
            rows.append({"product_key": k, "month": ym(cdate), "challenger": model,
                         "served_value": float(r.forecast_value), "challenger_value": max(0.0, float(value)) * float(factor),
                         "served_method": served["method"], "challenger_method": model[len(PREFIX):], "bin": served["bin"],
                         "calendar_factor": float(factor), "challenger_backup_reason": None, "cohort_period": last,
                         "dead_sku": False})
        if xgb is None:
            print(f"  product {k}: no XGBoost forecast ({xgb_reason})")
    worst = max(gaps, default=0.0)
    print(f"[reproduce] route() for {cdate:%Y-%m} vs stored forecast_value on {len(gaps)} 'ok' rows: max gap {worst:.3g}")
    if worst > 10 ** -(STORED_DECIMALS + 2):
        sys.exit("stopping: the rerun does not reproduce Forecast_Result; nothing written")
    df = pd.DataFrame(rows)
    summary = {"cycle": f"{cdate:%Y-%m}", "ok_products": int(len(ok)), "rows": int(len(df)),
               "products_with_rows": int(df.product_key.nunique()) if len(df) else 0,
               "per_model": df.groupby("challenger").size().to_dict() if len(df) else {}, "labelled_sales_read": bool(labelled)}
    print("[models] " + str(summary))
    return cdate, df, summary


def compute_backtest(url: str, cycle: str | None) -> tuple[list[str], pd.DataFrame, dict]:
    from analytics.params import abc_method
    from scripts.backtest_forecast_run import read_tier_a
    from scripts.challenger_forecast import AS_SERVED_CAL_LABEL, TOL_BACKTEST, is_dead
    cdate, fr, demand, contexts, labelled = read_inputs(url, cycle)
    end = cdate - pd.offsets.MonthBegin(2)
    months = list(pd.date_range(end - pd.offsets.MonthBegin(11), end, freq="MS"))
    conn = psycopg2.connect(url)
    try:
        cur = conn.cursor()
        cur.execute("SET TRANSACTION READ ONLY")
        cur.execute("""SELECT v.product_key, v.month, v.forecast_pieces FROM mart.forecast_run_value v
                       JOIN mart.forecast_run r ON r.run_id = v.run_id WHERE r.label = %s AND v.month BETWEEN %s AND %s""",
                    (AS_SERVED_CAL_LABEL, ym(months[0]), ym(months[-1])))   # month is 'YYYY-MM' text in this table
        ref = pd.DataFrame(cur.fetchall(), columns=["product_key", "month", "ref"])
        conn.rollback()
    finally:
        conn.close()
    if ref.empty:
        sys.exit(f"no stored run labelled {AS_SERVED_CAL_LABEL!r} for {ym(months[0])}..{ym(months[-1])}: nothing to compare with")
    latest = demand.calendar_month.max()
    series = {int(k): build_series(g, latest) for k, g in demand.groupby("product_key")}
    totals = calendar_basis(demand)
    tier = read_tier_a(url, abc_method("unilever"))
    rows, gaps = [], []
    for t in months:
        prev = ym(t - pd.offsets.MonthBegin(1))
        want = ref[ref.month == ym(t)]
        pool = sorted(k for k in tier.get(prev, set()) if k in series)
        fc = gm.GlobalForecaster({k: series[k] for k in pool}, allow_placeholder=labelled)
        for r in want.itertuples():
            k = int(r.product_key)
            s_ = series[k]
            ptotals = for_product(totals, k)
            dead = is_dead(s_[s_.index < t], prev)
            served = route(s_, t, fc, calendar_totals=ptotals, allow_placeholder=labelled, context=contexts.get(k))
            served_value = 0.0 if dead else float(served["value"])
            gaps.append(abs(served_value - float(r.ref)))
            factor = calendar_factor(ptotals, t)[0]
            hist = history_for(s_, t)
            ma3 = ma3_value(hist)
            xgb, _, _ = gm_forecast(fc, s_, t)
            raw = {"model_ma3": ma3, "model_tsb": float(baseline.tsb_forecast(hist, 1)[0]),
                   "model_xgb_ma3_avg": None if xgb is None else (xgb + ma3) / 2.0}
            for model, value in raw.items():
                if value is None or not np.isfinite(value):
                    continue
                rows.append({"product_key": k, "month": ym(t), "challenger": model, "served_value": float(r.ref),
                             "challenger_value": 0.0 if dead else max(0.0, float(value)) * float(factor),
                             "served_method": "zero_no_order" if dead else served["method"], "challenger_method": model[len(PREFIX):],
                             "bin": served["bin"], "dead_sku": bool(dead), "calendar_factor": float(factor),
                             "challenger_backup_reason": None, "cohort_period": prev})
        print(f"[backtest] {ym(t)}: {len(want)} product-months", flush=True)
    worst = max(gaps, default=0.0)
    print(f"[reproduce] route() vs the stored run {AS_SERVED_CAL_LABEL!r} on {len(gaps)} rows: max gap {worst:.3g} pieces")
    if not worst <= TOL_BACKTEST:
        sys.exit("stopping: the served side does not reproduce the stored as-served backtest; nothing written")
    df = pd.DataFrame(rows)
    summary = {"months": [ym(months[0]), ym(months[-1])], "reference_rows": int(len(ref)), "rows": int(len(df)),
               "per_model": df.groupby("challenger").size().to_dict() if len(df) else {}}
    print("[models backtest] " + str(summary))
    return [ym(m) for m in months], df, summary


def gm_forecast(fc, series, t):
    try:
        return fc.forecast(series, t)
    except ValueError:
        raise
    except Exception as exc:  # noqa: BLE001 - training / prediction failure: no row for this model
        return None, None, f"xgb_failed: {type(exc).__name__}: {exc}"


def write(url: str, kind: str, first: str, last: str, df: pd.DataFrame) -> None:
    code = code_version()
    conn = psycopg2.connect(url)
    span = (f"{first}-01", f"{last}-01")
    try:
        cur = conn.cursor()
        cur.execute("DELETE FROM forecast_challenger WHERE kind = %s AND challenger LIKE 'model\\_%%' AND month BETWEEN %s AND %s",
                    (kind, *span))
        replaced = cur.rowcount
        execute_values(cur, """INSERT INTO forecast_challenger (product_key, month, kind, challenger, served_value, challenger_value,
                       served_method, challenger_method, bin, dead_sku, calendar_factor, challenger_backup_reason, cohort_period,
                       code_version) VALUES %s""",
                       [(int(r.product_key), f"{r.month}-01", kind, r.challenger, round(float(r.served_value), 4),
                         round(float(r.challenger_value), 4), r.served_method, r.challenger_method, r.bin, bool(r.dead_sku),
                         round(float(r.calendar_factor), 6), None, r.cohort_period, code) for r in df.itertuples()])
        cur.execute("SELECT COUNT(*) FROM forecast_challenger WHERE kind = %s AND challenger LIKE 'model\\_%%' AND month BETWEEN %s AND %s",
                    (kind, *span))
        n = cur.fetchone()[0]
        if n != len(df):
            conn.rollback()
            sys.exit(f"stopping: {n} rows after the insert, expected {len(df)}; rolled back")
        conn.commit()
    finally:
        conn.close()
    print(f"[write] forecast_challenger {kind} {first}..{last}: {len(df)} model rows (replaced {replaced}), code {code}")


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[1])
    ap.add_argument("mode", nargs="?", default="cycle", choices=["cycle", "backtest"])
    ap.add_argument("--cycle", help="YYYY-MM (default: the newest Unilever Forecast_Result month)")
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--target-public", action="store_true", help="allow --write to a database that is not the local throwaway server")
    args = ap.parse_args(argv)
    url = db_url()
    if args.write and not is_throwaway(url) and not args.target_public:
        sys.exit("REFUSED: this is not the local throwaway server; pass --target-public")
    started = time.time()
    if args.mode == "backtest":
        months, df, _ = compute_backtest(url, args.cycle)
        if args.write:
            write(url, "backtest", months[0], months[-1], df)
    else:
        cdate, df, _ = compute(url, args.cycle)
        if args.write:
            write(url, "cycle", ym(cdate), ym(cdate), df)
    print(f"[time] {time.time() - started:.1f} s")
    return 0


if __name__ == "__main__":
    sys.exit(main())
