"""
scripts.run_baseline_forecast - Unilever Category A baseline forecasting
(MA3 / Naive / SBA), report-only by default.

Companion to scripts/run_sarima.py, following the same shape (live DB read,
per-SKU loop, status classification, model_params provenance) but running the
baseline methods from analytics.forecasting.baseline instead of SARIMA. See
that module's docstring for why SARIMA was retired for this data.

This run is REPORT-ONLY unless --write is passed (off by default):
  - always: prints the review tables below, writes
    local/baseline_forecast_per_sku.csv (git-ignored) and reports/BASELINE_FORECAST_RUN.md
  - --write only: additionally upserts Forecast_Result. status='ok' SKUs are
    served by analytics.forecasting.router (short -> MA3, medium -> TSB,
    long -> average of the global XGBoost and MA3; MA3 recorded for every SKU
    as benchmark and fallback). insufficient_data / dead_sku keep their
    existing provisional trailing-average / zero rows. rule_method and
    oracle_method stay report-only diagnostics.

Real data only: reads Unilever_SKU_Demand_Fact_Real (the _Real view
structurally excludes is_demo=true), never the base table. The ABC period is
resolved to the latest classification_period that is not after the latest
real demand month - run_sarima.py's unconditional MAX(classification_period)
resolves to a synthetic-only period on this data.
"""
from __future__ import annotations

import argparse
import gc
import json
import logging
import os
import sys

import numpy as np
import pandas as pd
import psycopg2
from dateutil.relativedelta import relativedelta
from dotenv import load_dotenv

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from scripts.report_target import PRACTICE_MARKER, report_path
from analytics import stage_clock
from scripts.run_guards import stale_abc_refusal
from analytics.forecasting.split import train_holdout_split
from analytics.classification.fsn import no_sale_in_last_months
from analytics.params import (DEAD_SKU_MONTHS, FORECAST_INTERVAL_Z, HOLDOUT_FRACTION, SERVE_FADING, SERVE_SUCCESSION,
                             abc_method)
from analytics.forecasting.baseline import (
    MIN_MONTHS_WITH_SALES,
    MASE_GATE,
    MA_WINDOW,
    SBA_ALPHA,
    SBA_ALPHA_TUNED,
    ABC_TIER_A_CUTOFF,
    RULE_METHOD_MAP,
    TIE_BREAK_ORDER,
    demand_class,
    evaluate_baseline,
    build_forecasters,
    naive_forecast,
    moving_average_forecast,
    sba_forecast,
)
from analytics.forecasting.diagnostic_metrics import mape, mase, naive_scale, rmse, wape
from analytics.forecasting.calendar import calendar_basis, for_product
from analytics.forecasting.global_model import GlobalForecaster, missing_months, with_missing, with_placeholder
from analytics.forecasting.practice_switch import labelled_rows_permitted
from analytics.forecasting.router import LIVE_MODEL, assert_real_rows, ma3_value, rolling_one_step, route

logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")
logger = logging.getLogger(__name__)

METHODS = ("naive", "ma3", "sba")
PRINCIPAL = "unilever"

# First real month (no real data before 2023-01, either principal). The ETL-gap
# check covers every month from here to the latest real demand month - a month
# with zero demand rows across EVERY SKU is an ETL gap, not zero demand. The
# end used to be hard-coded (2026-02) and had to be edited every new month.
FIRST_REAL_MONTH = "2023-01"


def expected_months(latest_demand_month: str) -> list[str]:
    return pd.period_range(FIRST_REAL_MONTH, latest_demand_month, freq="M").astype(str).tolist()


REPORTS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "reports"))
# Per-SKU table (sku codes with error in pieces): client data, so it lives in the
# git-ignored local/ folder (hard rule 9), not reports/.
PER_SKU_CSV = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "local", "baseline_forecast_per_sku.csv"))
RUN_MD = os.path.join(REPORTS_DIR, "BASELINE_FORECAST_RUN.md")

# Full-catalog class x method win counts (fixed evidence, printed so the
# SBA/naive-only rule_method mapping is visibly justified, not asserted).
CLASS_EVIDENCE_ROWS = [
    ("smooth", 263, 50, 68, 112, 25, 8),
    ("erratic", 39, 2, 14, 16, 1, 6),
    ("intermittent", 426, 204, 81, 88, 40, 13),
    ("lumpy", 358, 152, 72, 80, 18, 36),
]


# --------------------------------------------------------------------------- #
# DB access
# --------------------------------------------------------------------------- #
POOLED_PORT = 6543
# Supabase's default search_path on both the pooled and the direct URL (read 2026-09-21).
# The postgres role's own setting spells the first entry "\$user" (pg_db_role_setting, read
# 2026-10-05; current_schemas() = public, extensions), so both spellings are the default.
DEFAULT_SEARCH_PATH_SCHEMAS = frozenset({"$user", r"\$user", "public", "extensions", "pg_catalog", "pg_temp"})


def refuse_pooled_scratch(db_url: str, search_path: str) -> None:
    """Raise if a non-default schema is on the search_path AND the URL is the
    pooled one (port 6543).

    A scratch rehearsal works by putting a scratch schema ahead of public so
    this script's unqualified `Forecast_Result` lands there. That redirect is
    a SESSION setting. The pooler on 6543 hands each transaction to whichever
    backend is free, so the setting is not guaranteed to be in force when the
    write transaction runs - and a write that misses the scratch table goes
    to public. On the direct URL (5432) the session is ours for its lifetime.
    Rehearse on the direct URL; this refuses the unsafe combination outright
    rather than trusting it.
    """
    from urllib.parse import urlparse
    schemas = {s.strip().strip('"') for s in search_path.split(",") if s.strip()}
    extra = sorted(schemas - DEFAULT_SEARCH_PATH_SCHEMAS)
    if extra and urlparse(db_url).port == POOLED_PORT:
        raise RuntimeError(
            f"refusing to start: schema(s) {extra} are on the search_path but the connection is the pooled URL "
            f"(port {POOLED_PORT}), where a session search_path is not guaranteed to hold for the write "
            "transaction - the write could land in public. Use the direct URL (port 5432) for a scratch run."
        )


def connect():
    load_dotenv(override=False)
    db_url = os.environ.get("SUPABASE_DB_URL")
    if not db_url:
        logger.error("SUPABASE_DB_URL not set in .env")
        sys.exit(1)
    conn = psycopg2.connect(db_url)
    conn.autocommit = True
    with conn.cursor() as cur:
        cur.execute("SHOW search_path")
        refuse_pooled_scratch(db_url, cur.fetchone()[0])
    return conn


def resolve_abc_period(cur) -> str:
    """Latest ABC classification_period that is not after the latest real
    demand month, on the Tier A basis (analytics.params.TIER_A_BASIS).
    run_sarima.py's unconditional MAX resolves to a synthetic-only period on
    this data - hence the <= guard."""
    cur.execute(
        """
        SELECT MAX(classification_period)
        FROM ABC_Classification
        WHERE principal = %s
          AND method = %s
          AND classification_period <= (
              SELECT MAX(calendar_month) FROM Unilever_SKU_Demand_Fact_Real
          )
        """,
        (PRINCIPAL, abc_method(PRINCIPAL)),
    )
    row = cur.fetchone()
    if not row or row[0] is None:
        logger.error("No usable ABC classification_period found for Unilever.")
        sys.exit(1)
    return row[0]


def fetch_tier_a(cur, abc_period: str) -> pd.DataFrame:
    cur.execute(
        """
        SELECT abc.product_key, pd.sku_code
        FROM ABC_Classification abc
        JOIN Product_Dimension pd ON pd.product_key = abc.product_key
        WHERE abc.principal = %s
          AND abc.method = %s
          AND abc.classification_period = %s
          AND abc.tier = 'A'
        ORDER BY abc.product_key
        """,
        (PRINCIPAL, abc_method(PRINCIPAL), abc_period),
    )
    return pd.DataFrame(cur.fetchall(), columns=["product_key", "sku_code"])


def fetch_demand(cur) -> pd.DataFrame:
    """is_demo is carried through (DEC-27) so assert_real_rows / build_series can
    see a placeholder row if one ever reaches here; the _Real view excludes them.

    A blank (NULL) quantity_sold stays blank: quantity is NaN and quantity_blank
    is True, never 0 (DEC-31, "unknown is not zero"). net_amount is carried so
    the flag can say whether a sale is on record in pesos. build_series turns a
    blank row into a missing month (global_model.with_missing)."""
    cur.execute(
        """
        SELECT product_key, sku_code, calendar_month, SUM(quantity_sold) AS quantity,
               bool_or(is_demo) AS is_demo, bool_or(quantity_sold IS NULL) AS quantity_blank,
               SUM(net_amount) AS net_amount
        FROM Unilever_SKU_Demand_Fact_Real
        GROUP BY product_key, sku_code, calendar_month
        ORDER BY product_key, calendar_month
        """
    )
    df = pd.DataFrame(cur.fetchall(), columns=["product_key", "sku_code", "calendar_month", "quantity", "is_demo",
                                               "quantity_blank", "net_amount"])
    df["quantity_blank"] = df["quantity_blank"].eq(True)
    df["quantity"] = pd.to_numeric(df["quantity"], errors="coerce").where(~df["quantity_blank"])
    df["net_amount"] = pd.to_numeric(df["net_amount"], errors="coerce")
    return df


def _missing_in_last_months(missing, end_month: str, n: int = DEAD_SKU_MONTHS) -> bool:
    """True if a missing (blank-quantity) month falls in the n calendar months
    ending at end_month ('YYYY-MM') - the dead-SKU window."""
    end = pd.Period(end_month, freq="M")
    return any(end - n < pd.Period(m, freq="M") <= end for m in missing)


def blank_quantity_rows(demand: pd.DataFrame) -> pd.DataFrame:
    """The flagged rows: one per product-month with a blank quantity, and whether
    a peso amount (a sale) is on record for it."""
    if "quantity_blank" not in demand.columns:
        return demand.iloc[:0][["product_key", "sku_code", "calendar_month"]].assign(has_peso_amount=False)
    b = demand[demand["quantity_blank"]]
    return b[["product_key", "sku_code", "calendar_month"]].assign(
        has_peso_amount=b["net_amount"].fillna(0).ne(0).to_numpy())


# --------------------------------------------------------------------------- #
# Series + per-SKU evaluation
# --------------------------------------------------------------------------- #
def build_series(sku_df: pd.DataFrame, end_month: str | None = None) -> pd.Series:
    """Zero-filled monthly series. With `end_month` ('YYYY-MM', the latest real
    demand month) the series runs to it even when the product's last row is
    earlier: the absent trailing months are real zero-sale months (Unilever
    reports no row for a month a product sold nothing), so a product that
    stopped selling is not forecast from its stale last months (freeze
    package 1c; 68212522 was stored 594 against a true 0). Zeros are real demand and SBA's gap
    structure depends on them - the zero-fill stays in the modeling series;
    only the eligibility gate looks at real observations instead (fix #1).
    Only a month with NO row is zero-filled. A month whose row has a blank
    (NULL) quantity is MISSING - NaN, marked on the series (with_missing),
    never 0 - and every model and score skips it.
    Months whose rows are is_demo=true are marked on the series (DEC-27), so
    the router / global model's assert_real_history refuses it, unless
    practice_switch permits them on the practice copy."""
    idx = pd.to_datetime(sku_df["calendar_month"] + "-01")
    s = pd.Series(sku_df["quantity"].to_numpy(dtype=float), index=idx).sort_index()
    blank = s.index[s.isna()]
    s = s.resample("MS").asfreq()
    if end_month is not None and pd.Timestamp(f"{end_month}-01") > s.index[-1]:
        s = s.reindex(pd.date_range(s.index[0], pd.Timestamp(f"{end_month}-01"), freq="MS"))
    s[~s.index.isin(idx)] = 0.0                                  # no row = a zero-sale month
    # A return reverses demand from an EARLIER month; it is not negative demand in this one. A month whose
    # returns exceed its sales (net < 0) enters the demand series as 0, so it cannot drag a moving average
    # below zero (64957373: Dec -4,348 gave MA3 = -460, floored to 0 for a product still selling). Demand
    # input only: revenue is not read from this series and stays net of returns; a blank (NaN) month stays NaN.
    s = s.clip(lower=0.0)
    demo = sku_df["is_demo"].eq(True) if "is_demo" in sku_df.columns else None
    s = with_placeholder(s, idx[demo]) if demo is not None and demo.any() else s
    return with_missing(s, blank) if len(blank) else s


def one_step(method: str, series: pd.Series) -> float:
    """Deployable one-step-ahead point forecast on the FULL series (used only
    by the --write path), over observed months (a missing month is skipped)."""
    series = series.dropna()
    if method == "naive":
        return float(naive_forecast(series, 1)[0])
    if method == "ma3":
        return float(moving_average_forecast(series, 1, MA_WINDOW)[0])
    if method == "sba":
        return float(sba_forecast(series, 1, SBA_ALPHA)[0])
    raise ValueError(method)


def pick_oracle(per_method: dict) -> str:
    """Lowest holdout MASE; ties (and all-undefined) resolve by TIE_BREAK_ORDER
    (naive -> ma3 -> sba). Deterministic - reruns never disagree."""
    scored = [
        (m, per_method[m]["mase"])
        for m in METHODS
        if per_method[m]["mase"] is not None and not (
            isinstance(per_method[m]["mase"], float) and np.isnan(per_method[m]["mase"])
        )
    ]
    if not scored:
        return TIE_BREAK_ORDER[0]
    best = min(v for _, v in scored)
    tied = {m for m, v in scored if v == best}
    for m in TIE_BREAK_ORDER:
        if m in tied:
            return m
    return sorted(tied)[0]


def evaluate_sku(series: pd.Series, gap_months=None) -> dict:
    """Run all 3 methods + both selection methods for one status='ok' SKU.

    The 80/20 split is on calendar months; a missing (blank-quantity) month is
    then dropped from both halves - never fitted on, never scored (0 would
    invent a sale of nothing). A holdout with no observed month scores
    nothing: every metric None, never a fabricated 0 or a 'failed' gate."""
    train, holdout = train_holdout_split(series, holdout_fraction=HOLDOUT_FRACTION)
    train, holdout = train.dropna(), holdout.dropna()
    horizon = len(holdout)
    forecasters = build_forecasters(max(horizon, 1), SBA_ALPHA)

    per_method = {}
    for m in METHODS:
        if horizon == 0:
            per_method[m] = {"mae": None, "mape": None, "rmse": None, "mase": None, "mase_gate_passed": None,
                             "mase_denominator_zero": False, "holdout_all_missing": True}
            continue
        fc = forecasters[m](train)
        metrics = evaluate_baseline(fc, holdout, train)
        if m == "sba":
            metrics["alpha"] = SBA_ALPHA
            metrics["alpha_tuned"] = SBA_ALPHA_TUNED
        if m == "ma3":
            metrics["window"] = MA_WINDOW
        per_method[m] = metrics

    train_class = demand_class(train, gap_months)
    oracle_method = pick_oracle(per_method)
    rule_method = RULE_METHOD_MAP.get(train_class, "naive")

    return {
        "per_method": per_method,
        "train_class": train_class,
        "oracle_method": oracle_method,
        "rule_method": rule_method,
        "train_len": len(train),
        "holdout_len": horizon,
        "flat_training_window": bool(per_method[METHODS[0]]["mase_denominator_zero"]),
        "train_start": train.index.min().strftime("%Y-%m"),
        "train_end": train.index.max().strftime("%Y-%m"),
        "holdout_start": holdout.index.min().strftime("%Y-%m") if horizon else None,
        "holdout_end": holdout.index.max().strftime("%Y-%m") if horizon else None,
    }


# --------------------------------------------------------------------------- #
# Main
# --------------------------------------------------------------------------- #
def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--principal", choices=["unilever", "delmonte"], default="unilever",
                        help="unilever (default): the real forecast. delmonte is accepted only with --source demo "
                             "(Del Monte has no real SKU grain, DEC-03).")
    parser.add_argument("--source", choices=["real", "demo"], default="real",
                        help="real (default): exactly the run this script has always made. demo: the labelled "
                             "demonstration (CLAUDE.md rule 2): reads demo.*, writes demo.* and never "
                             "Forecast_Result, for whichever --principal matches (delmonte: category sales + "
                             "stock + MA3 forecast; unilever: a one-step MA3 forecast only, over real_copy "
                             "sales already in demo.*).")
    parser.add_argument("--calendar-factor", action="store_true", default=False,
                        help="Multiply each served forecast by its product's own calendar factor "
                             "(analytics/forecasting/calendar.py, CALENDAR_GRAIN). OFF by default (opt-in), but every live "
                             "Forecast_Result since 2026-10-19 WAS written with it (company factor x1.0762 until 2026-11-13; "
                             "per product since, 0.7103 to 1.2608 for March 2026); team decision DEC-41; adviser sign-off "
                             "outstanding. Always pass it when writing the live forecast, or the plan moves.")
    parser.add_argument("--allow-stale-abc", action="store_true", default=False,
                        help="Go on when the resolved ABC period is older than the latest real sales month. Without it "
                             "the run refuses (exit 2): it would forecast the wrong Tier A.")
    parser.add_argument("--write", action="store_true", default=False,
                        help="Additionally upsert Forecast_Result for status='ok' SKUs "
                             "(rule_method pick). OFF by default - this run is report-only. With --source demo: "
                             "replace the demonstration run in schema demo.")
    return parser


def resolve_target(principal: str, source: str) -> str:
    """Valid targets: ('unilever', 'real'), ('delmonte', 'demo') and ('unilever', 'demo'). ('delmonte', 'real')
    stops here, before a connection is opened: Del Monte has no real SKU grain. Returns the source."""
    if source == "real" and principal != "unilever":
        raise SystemExit("--principal delmonte needs --source demo: Del Monte has no real SKU grain (DEC-03), so there is "
                         "no real forecast to run.")
    return source


def _run_demo(principal: str, write: bool) -> int:
    """--source demo: build the labelled demonstration forecast (schema demo only). Never touches Forecast_Result.
    delmonte -> scripts.build_dm_demo (category sales + stock + forecast); unilever -> scripts.build_unilever_demo
    (sales + back-cast + a one-step MA3 forecast, migration 0056; not wired into any endpoint — Unilever's real
    forecast is unaffected)."""
    from scripts import build_dm_demo, build_unilever_demo
    builder = build_dm_demo if principal == "delmonte" else build_unilever_demo
    sys.argv = [builder.__name__] + (["--write", "--replace"] if write else [])
    return builder.main()


def main():
    args = build_parser().parse_args()
    if resolve_target(args.principal, args.source) == "demo":
        return _run_demo(args.principal, args.write)

    conn = connect()
    cur = conn.cursor()

    abc_period = resolve_abc_period(cur)
    latest_demand_month = _scalar(cur, "SELECT MAX(calendar_month) FROM Unilever_SKU_Demand_Fact_Real")
    logger.info(f"ABC period resolved: {abc_period}  (latest real demand month: {latest_demand_month})")
    stale = stale_abc_refusal(cur, abc_period)
    if stale:
        if not args.allow_stale_abc:
            logger.error(f"REFUSED: {stale}")
            sys.exit(2)
        logger.warning(f"--allow-stale-abc: {stale}")

    tier_a = fetch_tier_a(cur, abc_period)
    demand = fetch_demand(cur)
    labelled = labelled_rows_permitted(cur, demand)  # True only on the practice copy, from the connection itself
    assert_real_rows(demand, allow_placeholder=labelled)  # report-only runs refuse placeholder rows too, not only --write

    # ---- ETL-gap check (fresh, every run) -------------------------------- #
    months_present = set(demand["calendar_month"].unique())
    print("\n" + "=" * 78)
    print("ETL-GAP CHECK - demand rows present per expected calendar month (any SKU)")
    print("=" * 78)
    etl_gaps = []
    expected = expected_months(latest_demand_month)
    for mth in expected:
        ok = mth in months_present
        if not ok:
            etl_gaps.append(mth)
        print(f"  {mth}  {'PASS' if ok else 'FAIL  <-- ZERO ROWS ACROSS EVERY SKU - ETL GAP, NOT DEMAND'}")
    extra = sorted(months_present - set(expected))
    if extra:
        print(f"  NOTE: demand rows also exist outside the expected window: {extra}")
    if etl_gaps:
        print(f"\n  *** {len(etl_gaps)} ETL GAP MONTH(S): {etl_gaps} - a per-SKU missing month in")
        print("      one of these is a FILE gap, not 'this SKU sold nothing'. ***")
    else:
        print(f"\n  All {len(expected)} expected months have demand rows - a per-SKU missing month")
        print("  reads as 'this SKU had zero sales that month'.")

    # A principal-wide missing month is a file gap, not a zero-sale month: ADI
    # (demand_class) drops these instead of counting them as zeros.
    gap_months = [pd.Timestamp(f"{m}-01") for m in etl_gaps]

    # ---- per-SKU loop --------------------------------------------------- #
    demand_by_key = {k: g for k, g in demand.groupby("product_key")}
    sku_code_by_key = demand.groupby("product_key")["sku_code"].first().to_dict()

    blanks = blank_quantity_rows(demand)
    print(f"\nBLANK QUANTITY: {len(blanks)} real product-month(s) with a blank quantity "
          f"({int(blanks['has_peso_amount'].sum())} with a peso amount) - read as MISSING, never 0; "
          f"{int(blanks['product_key'].isin(tier_a['product_key']).sum())} in this Tier A set.")
    missing_by_key: dict = {}
    records = []
    for _, ta in tier_a.iterrows():
        p_key = ta["product_key"]
        sku_code = ta["sku_code"] or sku_code_by_key.get(p_key) or str(p_key)
        sku_df = demand_by_key.get(p_key)

        if sku_df is None or sku_df.empty:
            records.append(_row_shell(p_key, sku_code, abc_period, months_span=0,
                                      months_with_sales=0, full_class="unclassifiable",
                                      status="insufficient_data"))
            continue

        series = build_series(sku_df, latest_demand_month)
        months_span = int(len(series))
        months_with_sales = int((series > 0).sum())          # a missing month is not counted (NaN > 0 is False)
        missing = missing_months(series)
        missing_by_key[p_key] = missing
        # a missing month is unobserved, like a file gap: ADI drops it instead of counting a zero
        full_class = demand_class(series, gap_months + missing)

        # first/last month with a real positive sale, from the UNtrimmed rows
        sold_months = sorted(
            m for m, q in zip(sku_df["calendar_month"], sku_df["quantity"]) if q > 0
        )
        first_sale_month = sold_months[0] if sold_months else None
        last_sale_month = sold_months[-1] if sold_months else None

        def _with_window(rec):
            rec["first_sale_month"] = first_sale_month
            rec["last_sale_month"] = last_sale_month
            return rec

        if months_with_sales < MIN_MONTHS_WITH_SALES:
            records.append(_with_window(_row_shell(p_key, sku_code, abc_period, months_span,
                                                   months_with_sales, full_class, "insufficient_data")))
            continue

        # Dead: no sale in the last DEAD_SKU_MONTHS CALENDAR months up to the
        # latest demand month (fsn.no_sale_in_last_months, FSN's own rule).
        # Anchored on latest_demand_month, not on the series' own end:
        # build_series stops at the SKU's last row (session 6's fix), and a
        # series that stops early must not have its old tail read as recent.
        # Activity is a POSITIVE SALE (qty > 0), not a row: a window holding only
        # returns and blank-quantity rows has no sale, so the product is dead
        # (2026-10-20: 64373260 had recent rows that were returns and blanks
        # only, was counted alive, and was ordered 47,008 pieces). The window
        # length is unchanged (DEAD_SKU_MONTHS).
        if months_span >= DEAD_SKU_MONTHS and no_sale_in_last_months(
                series.index.strftime("%Y-%m"), series.to_numpy(), latest_demand_month):
            records.append(_with_window(_row_shell(p_key, sku_code, abc_period, months_span,
                                                   months_with_sales, full_class, "dead_sku")))
            continue

        ev = evaluate_sku(series, gap_months)
        rec = _with_window(_row_shell(p_key, sku_code, abc_period, months_span, months_with_sales,
                                      full_class, "ok"))
        rec["train_months"] = ev["train_len"]
        rec["holdout_months"] = ev["holdout_len"]
        rec["train_start"] = ev["train_start"]
        rec["train_end"] = ev["train_end"]
        rec["holdout_start"] = ev["holdout_start"]
        rec["holdout_end"] = ev["holdout_end"]
        rec["demand_class_train"] = ev["train_class"]
        rec["oracle_method"] = ev["oracle_method"]
        rec["rule_method"] = ev["rule_method"]
        rec["flat_training_window"] = ev["flat_training_window"]
        rec["lp_input_method"] = None
        rec["provisional"] = None
        for m in METHODS:
            mm = ev["per_method"][m]
            rec[f"{m}_mase"] = mm["mase"]
            rec[f"{m}_mape"] = mm["mape"]
            rec[f"{m}_mae"] = mm["mae"]
            rec[f"{m}_rmse"] = mm["rmse"]
            rec[f"{m}_mase_gate_passed"] = mm["mase_gate_passed"]
            rec[f"{m}_mase_denominator_zero"] = mm["mase_denominator_zero"]
        rec["_series_mean"] = float(series.mean())
        rec["_per_method"] = ev["per_method"]  # transient, dropped before CSV
        records.append(rec)

    df = pd.DataFrame(records)
    df["missing_quantity_months"] = df["product_key"].map(
        lambda k: ";".join(m.strftime("%Y-%m") for m in missing_by_key.get(k, [])))
    # Nothing below reads these again, and _write_forecast_result fetches and groups the demand afresh: without this the demand table and its
    # 1,807 per-product frames were held twice through the XGBoost refits, the forecast's memory peak (2026-11-29, measured in a 512 MB Linux
    # container: local/infra_capacity_2026-11-29/mem). Only references are dropped; no value changes.
    del demand, demand_by_key, sku_code_by_key, records, blanks
    gc.collect()

    # LP-handoff policy fields for non-forecastable rows (spec only this pass)
    non_ok = df["status"].isin(["insufficient_data", "dead_sku"])
    df.loc[df["status"] == "insufficient_data", "lp_input_method"] = "trailing_avg_provisional"
    df.loc[df["status"] == "dead_sku", "lp_input_method"] = "zero_no_order"
    df.loc[non_ok, "provisional"] = df.loc[non_ok, "status"].map(
        {"insufficient_data": True, "dead_sku": False}
    )

    _print_report(df, abc_period, latest_demand_month)

    # ---- status-transition tracking (7) ------------------------------- #
    _print_transitions(df)

    # ---- sample SKUs (8) --------------------------------------------- #
    print("\n" + "=" * 78)
    print("8. SAMPLE SKUs (full detail)")
    print("=" * 78)
    _print_samples(df[df["status"] == "ok"].copy())

    # ---- pre-acceptance checks --------------------------------------- #
    _pre_acceptance(df, cur, abc_period)

    # ---- write files ------------------------------------------------- #
    _write_csv(df, labelled)
    _write_md(df, abc_period, latest_demand_month, labelled)

    # ---- optional DB write ----------------------------------------- #
    if args.write:
        _write_forecast_result(cur, df, calendar=args.calendar_factor)
        _keep_forecast_history(conn)
    else:
        print("\n(--write not passed: Forecast_Result untouched, this was report-only.)")

    conn.close()


# --------------------------------------------------------------------------- #
# Helpers
# --------------------------------------------------------------------------- #
def _scalar(cur, sql):
    cur.execute(sql)
    return cur.fetchone()[0]


def _row_shell(p_key, sku_code, abc_period, months_span, months_with_sales, full_class, status):
    """A CSV row with every column present; ok-only fields left null."""
    rec = {
        "sku_code": sku_code,
        "product_key": int(p_key),
        "months_span": months_span,
        "months_with_sales": months_with_sales,
        "demand_class_full": full_class,
        "demand_class_train": None,
        "status": status,
        "oracle_method": None,
        "rule_method": None,
        "flat_training_window": None,
        "lp_input_method": None,
        "provisional": None,
        "abc_period_used": abc_period,
        "min_months_threshold": MIN_MONTHS_WITH_SALES,
        "abc_tier_a_cutoff": ABC_TIER_A_CUTOFF,
        # sale-window + train/test-split visibility (columns only, no logic change)
        "first_sale_month": None,
        "last_sale_month": None,
        "train_months": None,
        "holdout_months": None,
        "train_start": None,
        "train_end": None,
        "holdout_start": None,
        "holdout_end": None,
        "_series_mean": None,
        "_per_method": None,
    }
    for m in METHODS:
        for suffix in ("mase", "mape", "mae", "rmse", "mase_gate_passed", "mase_denominator_zero"):
            rec[f"{m}_{suffix}"] = None
    return rec


def _pct(n, d):
    return (100.0 * n / d) if d else float("nan")


def _method_series(df_ok, method, field):
    return pd.to_numeric(df_ok[f"{method}_{field}"], errors="coerce").dropna()


def _print_report(df, abc_period, latest_demand_month):
    df_ok = df[df["status"] == "ok"].copy()
    n_total = len(df)

    print("\n" + "=" * 78)
    print("1. POPULATION CAVEAT")
    print("=" * 78)
    print(
        "  rule_method's class->method mapping was DERIVED from the full 1,807-SKU\n"
        "  catalog (1,096-SKU evaluable subset, all ABC tiers combined) and is\n"
        "  APPLIED here to Unilever Tier A only. Different populations. The larger\n"
        "  sample gives a stabler rule; this is stated, not hidden."
    )

    print("\n" + "=" * 78)
    print("2. AGGREGATE ACCURACY - all 3 methods, status='ok' SKUs, own valid subset")
    print("=" * 78)
    hdr = f"  {'metric':<34}" + "".join(f"{m:>12}" for m in METHODS)
    print(hdr)
    print("  " + "-" * (34 + 12 * len(METHODS)))

    def line(label, fn):
        print(f"  {label:<34}" + "".join(f"{fn(m):>12}" for m in METHODS))

    def fmt(x):
        return "n/a" if x is None or (isinstance(x, float) and np.isnan(x)) else f"{x:.3f}"

    mase = {m: _method_series(df_ok, m, "mase") for m in METHODS}
    mape = {m: _method_series(df_ok, m, "mape") for m in METHODS}
    mae = {m: _method_series(df_ok, m, "mae") for m in METHODS}
    rmse = {m: _method_series(df_ok, m, "rmse") for m in METHODS}

    line("MASE median", lambda m: fmt(mase[m].median()))
    line("MASE mean", lambda m: fmt(mase[m].mean()))
    line(f"MASE<{MASE_GATE} pass count", lambda m: f"{int((mase[m] < MASE_GATE).sum())}/{len(mase[m])}")
    line(f"MASE<{MASE_GATE} pass %", lambda m: fmt(_pct((mase[m] < MASE_GATE).sum(), len(mase[m]))))
    line("MAPE median", lambda m: fmt(mape[m].median()))
    line("MAPE<20% pass count", lambda m: f"{int((mape[m] < 0.20).sum())}/{len(mape[m])}")
    line("MAPE<20% pass %", lambda m: fmt(_pct((mape[m] < 0.20).sum(), len(mape[m]))))
    line("MAE median", lambda m: fmt(mae[m].median()))

    # MAE as % of that SKU's own mean monthly demand (median across SKUs)
    def mae_pct_of_mean(m):
        sub = df_ok[[f"{m}_mae", "_series_mean"]].copy()
        sub[f"{m}_mae"] = pd.to_numeric(sub[f"{m}_mae"], errors="coerce")
        sub["_series_mean"] = pd.to_numeric(sub["_series_mean"], errors="coerce")
        sub = sub[(sub["_series_mean"] > 0)].dropna()
        return (100.0 * sub[f"{m}_mae"] / sub["_series_mean"]).median()

    line("MAE as % of SKU mean (median)", lambda m: fmt(mae_pct_of_mean(m)))
    line("RMSE median", lambda m: fmt(rmse[m].median()))

    def rmse_over_mae(m):
        sub = df_ok[[f"{m}_rmse", f"{m}_mae"]].copy()
        sub = sub.apply(pd.to_numeric, errors="coerce")
        sub = sub[sub[f"{m}_mae"] > 0].dropna()
        return (sub[f"{m}_rmse"] / sub[f"{m}_mae"]).median()

    line("RMSE/MAE ratio (median)", lambda m: fmt(rmse_over_mae(m)))

    wins = df_ok["oracle_method"].value_counts().to_dict()
    line("outright wins (oracle-based)", lambda m: str(int(wins.get(m, 0))))

    print("\n" + "=" * 78)
    print("3. COUNTS")
    print("=" * 78)
    n_ok = int((df["status"] == "ok").sum())
    n_ins = int((df["status"] == "insufficient_data").sum())
    n_dead = int((df["status"] == "dead_sku").sum())
    n_flat = int((df_ok["flat_training_window"] == True).sum())  # noqa: E712
    print(f"  total real Tier A SKUs ....................... {n_total}")
    print(f"  forecastable (status='ok') .................. {n_ok}")
    print(f"  insufficient_data .......................... {n_ins}")
    print(f"  dead_sku .................................. {n_dead}")
    print(f"  MASE-unevaluable (flat training window, ok) . {n_flat}")

    print("\n" + "=" * 78)
    print("4. LP-HANDOFF-AFFECTED COUNT")
    print("=" * 78)
    print(f"  {n_ins + n_dead} Tier A SKUs ({n_ins} insufficient_data + {n_dead} dead_sku) need the")
    print("  LP fallback policy (trailing avg / zero), NOT a model forecast.")
    print("  Numeric fallback + provisional flag = --write-path work, not done this pass.")

    print("\n" + "=" * 78)
    print(f"5. PASS RATES - oracle vs. rule vs. plain-MA3-alone (MASE<{MASE_GATE})")
    print("=" * 78)
    oracle_pass, oracle_n = _selected_pass(df_ok, "oracle_method")
    rule_pass, rule_n = _selected_pass(df_ok, "rule_method")
    ma3 = mase["ma3"]
    ma3_pass, ma3_n = int((ma3 < MASE_GATE).sum()), len(ma3)
    print(f"  oracle-selected  MASE<{MASE_GATE} : {oracle_pass}/{oracle_n}  ({_pct(oracle_pass, oracle_n):.1f}%)   [UPPER BOUND - peeks at holdout]")
    print(f"  rule-selected    MASE<{MASE_GATE} : {rule_pass}/{rule_n}  ({_pct(rule_pass, rule_n):.1f}%)   [deployable]")
    print(f"  plain MA3 alone  MASE<{MASE_GATE} : {ma3_pass}/{ma3_n}  ({_pct(ma3_pass, ma3_n):.1f}%)")
    print(f"  gap rule vs oracle : {_pct(oracle_pass, oracle_n) - _pct(rule_pass, rule_n):+.1f} pp")
    print(f"  gap rule vs MA3    : {_pct(ma3_pass, ma3_n) - _pct(rule_pass, rule_n):+.1f} pp")
    print("  (rule below MA3-alone is the EXPECTED honest result - see class evidence below.)")

    print("\n" + "=" * 78)
    print("6. CLASS EVIDENCE - full-catalog class x method win counts")
    print("=" * 78)
    print(f"  {'class (n)':<22}{'naive':>8}{'ma3':>8}{'sba':>8}{'croston':>10}{'tsb':>8}")
    for name, n, nv, m3, sb, cr, ts in CLASS_EVIDENCE_ROWS:
        print(f"  {name + ' (' + str(n) + ')':<22}{nv:>8}{m3:>8}{sb:>8}{cr:>10}{ts:>8}")
    print("  MA3 is never #1 in any class -> a per-class rule never surfaces it, by")
    print("  construction. No MA3 branch is added without per-class evidence; none exists.")


def _selected_pass(df_ok, col):
    """Count ok SKUs whose `col`-selected method has MASE < MASE_GATE (undefined
    MASE does not count as a pass)."""
    n = 0
    passed = 0
    for _, r in df_ok.iterrows():
        method = r[col]
        if not method:
            continue
        n += 1
        v = r[f"{method}_mase"]
        if v is not None and not (isinstance(v, float) and np.isnan(v)) and v < MASE_GATE:
            passed += 1
    return passed, n


def _print_samples(df_ok):
    if df_ok.empty:
        print("  (no status='ok' SKUs)")
        return
    disagree = df_ok[df_ok["oracle_method"] != df_ok["rule_method"]]
    agree = df_ok[df_ok["oracle_method"] == df_ok["rule_method"]]

    picks = []
    # at least one disagreement, then a class mix (from either agree or
    # disagree so rarer classes still surface)
    picks.extend(disagree.head(3).index.tolist())
    for cls in ("smooth", "erratic", "intermittent", "lumpy", "unclassifiable"):
        cand = agree[agree["demand_class_train"] == cls]
        if cand.empty:
            cand = df_ok[df_ok["demand_class_train"] == cls]
        if not cand.empty:
            picks.append(cand.index[0])
    # short-history example
    short = df_ok.sort_values("months_with_sales").head(2).index.tolist()
    picks.extend(short)
    seen = []
    for i in picks:
        if i not in seen:
            seen.append(i)
    seen = seen[:10]
    if len(seen) < 10:
        for i in df_ok.index:
            if i not in seen:
                seen.append(i)
            if len(seen) == 10:
                break

    for i in seen:
        r = df_ok.loc[i]
        print(f"\n  {r['sku_code']}  span={r['months_span']} sold={r['months_with_sales']} "
              f"class(train)={r['demand_class_train']} status={r['status']}")
        for m in METHODS:
            v = r[f"{m}_mase"]
            gate = r[f"{m}_mase_gate_passed"]
            mark = "  --" if v is None else ("  PASS" if gate else "  fail")
            vs = "undef" if v is None else f"{v:.3f}"
            mape = r[f"{m}_mape"]
            mps = "n/a" if mape is None or (isinstance(mape, float) and np.isnan(mape)) else f"{mape:.3f}"
            print(f"      {m:<6} MASE={vs:<8} MAPE={mps:<8} "
                  f"MAE={r[f'{m}_mae']:.2f}  RMSE={r[f'{m}_rmse']:.2f}{mark}")
        flag = "  <-- oracle != rule" if r["oracle_method"] != r["rule_method"] else ""
        print(f"      -> oracle_method={r['oracle_method']}   rule_method={r['rule_method']}{flag}")


def _print_transitions(df):
    print("\n" + "=" * 78)
    print("7. STATUS-TRANSITION TRACKING (vs. prior run's CSV)")
    print("=" * 78)
    if not os.path.exists(PER_SKU_CSV):
        print("  No prior run found - this is the baseline; transition tracking starts next run.")
        return
    prior = pd.read_csv(PER_SKU_CSV, dtype={"sku_code": str})
    if "status" not in prior.columns or "sku_code" not in prior.columns:
        print("  Prior CSV missing status/sku_code columns - skipping transition tracking.")
        return
    merged = df[["sku_code", "status"]].merge(
        prior[["sku_code", "status"]], on="sku_code", how="inner", suffixes=("_now", "_prior")
    )
    changed = merged[merged["status_now"] != merged["status_prior"]]
    if changed.empty:
        print(f"  {len(merged)} SKUs matched prior run - no status changes.")
        return
    combo = (changed["status_prior"] + " -> " + changed["status_now"]).value_counts()
    for k, v in combo.items():
        tag = "   <-- GRADUATION" if k == "insufficient_data -> ok" else ""
        print(f"  {k:<40} {v}{tag}")
    new_skus = set(df["sku_code"]) - set(prior["sku_code"])
    gone = set(prior["sku_code"]) - set(df["sku_code"])
    if new_skus:
        print(f"  ({len(new_skus)} SKU(s) in this run not in prior)")
    if gone:
        print(f"  ({len(gone)} SKU(s) in prior run not in this one)")


def _pre_acceptance(df, cur, abc_period):
    print("\n" + "=" * 78)
    print("PRE-ACCEPTANCE CHECKS")
    print("=" * 78)

    # 1. NaN/inf outside documented null cases. Documented: every metric on
    #    insufficient_data / dead_sku rows (no forecast run), MASE on a
    #    flat-training-window ok row, MAPE on an all-zero-holdout ok row.
    #    Real problems: a NaN in mae/rmse, or any inf, on a status='ok' row.
    bad = 0
    for _, r in df[df["status"] == "ok"].iterrows():
        for m in METHODS:
            for s in ("mase", "mape", "mae", "rmse"):
                v = pd.to_numeric(pd.Series([r[f"{m}_{s}"]]), errors="coerce").iloc[0]
                if not isinstance(v, float):
                    continue
                if np.isinf(v):
                    bad += 1
                elif np.isnan(v):
                    if s == "mape":
                        continue
                    if s == "mase" and bool(r[f"{m}_mase_denominator_zero"]):
                        continue
                    bad += 1
    print(f"  NaN/inf outside documented null cases (status='ok' rows): {bad}  ({'OK' if bad == 0 else 'INVESTIGATE'})")

    # 2. printed ABC period matches a fresh live query
    fresh = resolve_abc_period(cur)
    match = fresh == abc_period
    print(f"  ABC period fresh re-query: {fresh}  (matches printed {abc_period}: {match})")
    if not match:
        print("  *** ABC PERIOD MISMATCH - do not trust this run. ***")


def _write_csv(df, labelled: bool = False):
    """`labelled` (practice_switch.labelled_rows_permitted): the accuracy columns are computed partly on generated sales,
    and rule 2 forbids presenting those. The file stays what the last real run wrote."""
    if labelled:
        print(f"\nNot writing {PER_SKU_CSV}: this run's accuracy figures are computed on generated sales.")
        return
    out = df.drop(columns=[c for c in ("_per_method", "_series_mean") if c in df.columns])
    os.makedirs(os.path.dirname(PER_SKU_CSV), exist_ok=True)
    out.to_csv(PER_SKU_CSV, index=False)
    print(f"\nWrote {PER_SKU_CSV}  ({len(out)} rows, every real Tier A SKU)")


def _md_opening(labelled: bool) -> list[str]:
    """`labelled`: as in _write_csv. The markdown is still written, so its first line says what it is computed on."""
    return [f"**{PRACTICE_MARKER}.** Every figure below, accuracy included, is computed partly on generated sales (is_demo = true).\n"] if labelled else []


def _write_md(df, abc_period, latest_demand_month, labelled: bool = False):
    df_ok = df[df["status"] == "ok"].copy()
    lines = _md_opening(labelled)
    lines.append("# Baseline Forecast Run - Unilever Category A (MA3 / Naive / SBA)\n")
    lines.append(f"- ABC period used: `{abc_period}`  (latest real demand month: `{latest_demand_month}`)")
    lines.append(f"- Methods: naive, ma3 (window={MA_WINDOW}), sba (alpha={SBA_ALPHA}, tuned={SBA_ALPHA_TUNED})")
    lines.append(f"- Holdout fraction: {HOLDOUT_FRACTION}  ·  MASE gate: {MASE_GATE}  ·  eligibility: months_with_sales >= {MIN_MONTHS_WITH_SALES}")
    lines.append(f"- Report-only run (no `--write`).\n")

    n_total = len(df)
    n_ok = int((df["status"] == "ok").sum())
    n_ins = int((df["status"] == "insufficient_data").sum())
    n_dead = int((df["status"] == "dead_sku").sum())
    lines.append("## Counts\n")
    lines.append(f"| total Tier A | ok | insufficient_data | dead_sku | LP-fallback (ins+dead) |")
    lines.append(f"|---|---|---|---|---|")
    lines.append(f"| {n_total} | {n_ok} | {n_ins} | {n_dead} | {n_ins + n_dead} |\n")

    lines.append("## Aggregate accuracy (status='ok', own valid subset per method)\n")
    lines.append("| metric | naive | ma3 | sba |")
    lines.append("|---|---|---|---|")

    def ms(m, f):
        return _method_series(df_ok, m, f)

    def cell(fn):
        return " | ".join(fn(m) for m in METHODS)

    def f3(x):
        return "n/a" if x is None or (isinstance(x, float) and np.isnan(x)) else f"{x:.3f}"

    mase = {m: ms(m, "mase") for m in METHODS}
    mape = {m: ms(m, "mape") for m in METHODS}
    lines.append(f"| MASE median | {cell(lambda m: f3(mase[m].median()))} |")
    lines.append(f"| MASE mean | {cell(lambda m: f3(mase[m].mean()))} |")
    lines.append(f"| MASE<{MASE_GATE} % | {cell(lambda m: f3(_pct((mase[m] < MASE_GATE).sum(), len(mase[m]))))} |")
    lines.append(f"| MAPE median | {cell(lambda m: f3(mape[m].median()))} |")
    lines.append(f"| MAPE<20% % | {cell(lambda m: f3(_pct((mape[m] < 0.20).sum(), len(mape[m]))))} |")
    lines.append(f"| MAE median | {cell(lambda m: f3(ms(m, 'mae').median()))} |")
    lines.append(f"| RMSE median | {cell(lambda m: f3(ms(m, 'rmse').median()))} |")
    wins = df_ok["oracle_method"].value_counts().to_dict()
    lines.append(f"| outright wins (oracle) | {cell(lambda m: str(int(wins.get(m, 0))))} |\n")

    oracle_pass, oracle_n = _selected_pass(df_ok, "oracle_method")
    rule_pass, rule_n = _selected_pass(df_ok, "rule_method")
    ma3v = mase["ma3"]
    lines.append(f"## Pass rates (MASE<{MASE_GATE})\n")
    lines.append("| selection | pass | rate |")
    lines.append("|---|---|---|")
    lines.append(f"| oracle (upper bound) | {oracle_pass}/{oracle_n} | {_pct(oracle_pass, oracle_n):.1f}% |")
    lines.append(f"| rule (deployable) | {rule_pass}/{rule_n} | {_pct(rule_pass, rule_n):.1f}% |")
    lines.append(f"| plain MA3 alone | {int((ma3v < MASE_GATE).sum())}/{len(ma3v)} | {_pct((ma3v < MASE_GATE).sum(), len(ma3v)):.1f}% |\n")

    lines.append("## rule_method mapping\n")
    lines.append("Derived from the full 1,807-SKU catalog (1,096 evaluable, all tiers), applied to Tier A only.\n")
    lines.append("| class | -> method |")
    lines.append("|---|---|")
    for k, v in RULE_METHOD_MAP.items():
        lines.append(f"| {k} | {v} |")
    lines.append("\n### Full-catalog class x method win counts (evidence)\n")
    lines.append("| class (n) | naive | ma3 | sba | croston | tsb |")
    lines.append("|---|---|---|---|---|---|")
    for name, n, nv, m3, sb, cr, ts in CLASS_EVIDENCE_ROWS:
        lines.append(f"| {name} ({n}) | {nv} | {m3} | {sb} | {cr} | {ts} |")
    lines.append("\nMA3 is never the #1 method in any single class, so a class-conditional rule never selects it.\n")

    run_md = report_path(RUN_MD)  # the tracked file describes live; a local-database run goes to local/
    os.makedirs(os.path.dirname(run_md), exist_ok=True)
    with open(run_md, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines) + "\n")
    print(f"Wrote {run_md}")


# MA3 is the benchmark and the fallback for every SKU, and the served model for
# the short bin. The medium (TSB) and long (XGBoost+MA3 average) challengers TIE
# with MA3 on real Tier A data - half-year block tests 2026-09-21: average no
# wins / four ties / one loss, TSB tied in every testable block. They are served
# because they are trained models, not because they are more accurate. SARIMA
# and classical per-bin routing were tested and are not served. Which model
# serves which bin lives in analytics/forecasting/router.py (LIVE_MODEL).
BENCHMARK_METHOD = "ma3"


def _clean_metric(v, scale=1.0):
    """None / NaN -> None; else float * scale, capped at the live NUMERIC(10,3) ceiling."""
    if v is None or (isinstance(v, float) and np.isnan(v)):
        return None
    return min(float(v) * scale, 999.999)


def _all_method_metrics(r):
    """Every method's holdout metrics, verbatim, for model_params provenance."""
    return {
        m: {
            "mase": _f(r[f"{m}_mase"]), "mape": _f(r[f"{m}_mape"]),
            "mae": _f(r[f"{m}_mae"]), "rmse": _f(r[f"{m}_rmse"]),
            "mase_gate_passed": (None if pd.isna(r[f"{m}_mase_gate_passed"])
                                 else bool(r[f"{m}_mase_gate_passed"])),
            "mase_denominator_zero": bool(r[f"{m}_mase_denominator_zero"]),
        }
        for m in METHODS
    }


def _f(v):
    v = pd.to_numeric(pd.Series([v]), errors="coerce").iloc[0]
    return None if pd.isna(v) else round(float(v), 4)


# ~90% normal-approximation multiplier (not 95%'s 1.96) — a deliberately
# modest claim for a forecast scored on one SKU's 20% holdout (a handful of
# months), not a long rolling-origin residual distribution. Rounder numbers
# read as more certain than this method earns.
CONFIDENCE_Z = FORECAST_INTERVAL_Z  # analytics.params: 1.645, two-sided ~90%


def _confidence_band(forecast_value: float, rmse) -> tuple[float | None, float | None]:
    """forecast_value +/- CONFIDENCE_Z * rmse, using the SKU's OWN real
    holdout RMSE for the model that is SERVED (served_forecasts' rolling
    one-step holdout - not MA3's unless MA3 is what is served). None/None — never a fabricated band — when rmse is
    itself None/NaN, e.g. a 1-point holdout. The lower bound is floored at
    0: real demand can't be negative, and an unclipped band dips below zero
    for a small forecast_value with a wide rmse."""
    rmse = _f(rmse)
    if rmse is None:
        return None, None
    return (
        round(max(0.0, forecast_value - CONFIDENCE_Z * rmse), 2),
        round(forecast_value + CONFIDENCE_Z * rmse, 2),
    )


def fetch_contexts(cur, demand: pd.DataFrame) -> dict:
    """{product_key: treatments.ProductContext} for every Unilever code: its name (promo/bundle) and the first-sale months
    of related codes (succession). Read-only. The first sale is read from the same demand frame the forecast reads."""
    from analytics.forecasting.treatments import build_contexts, first_sales
    cur.execute("""SELECT product_key, product_name, brand, category_path FROM product_dimension
                   WHERE principal = 'unilever'""")
    meta = pd.DataFrame(cur.fetchall(), columns=["product_key", "product_name", "brand", "category_path"])
    latest = demand["calendar_month"].max()
    series = {int(k): build_series(g, latest) for k, g in demand.groupby("product_key")}
    return build_contexts(meta, first_sales(series))


def served_forecasts(df, demand_by_key, planning_month, calendar_totals=None, contexts=None,
                     allow_placeholder=False) -> dict:
    """{product_key: {...}} for every status='ok' SKU: the routed one-step
    forecast for `planning_month`, plus the SERVED model's holdout error.

    Holdout = the same months train_holdout_split gives evaluate_sku, scored
    rolling one-step-ahead (refit at every origin, the global model retrained
    on months strictly before each one) with the model that serves the SKU
    today held fixed. A one-step protocol because a one-step forecast is what
    is served, and the only protocol defined for all three served models -
    the static flat-line split evaluate_sku uses cannot score XGBoost. The
    naive/ma3/sba static metrics in the CSV and in
    model_params.holdout_metrics_all_methods are unchanged.

    `calendar_totals` (--calendar-factor): the served value AND its holdout
    are calendar-adjusted, so the stored error describes what is served.

    `allow_placeholder`: labelled rows pass the guards. Only ever the value of
    practice_switch.labelled_rows_permitted (tests/forecasting/test_practice_switch.py).

    `contexts` ({product_key: treatments.ProductContext}, fetch_contexts): the succession and fading treatments,
    applied by route() to the served value AND to every holdout month, so the stored error (and the plan's MASE < 1
    entry test) describes what is served. None = untreated (the forecast before 2026-11-10).

    No DB access. Metrics come from analytics.forecasting.diagnostic_metrics.
    """
    wanted = {int(k) for k in df["product_key"]}
    last_month = (planning_month - pd.DateOffset(months=1)).strftime("%Y-%m")   # the latest real demand month
    series_by_key = {int(k): build_series(g, last_month) for k, g in demand_by_key.items() if int(k) in wanted}
    forecaster = GlobalForecaster(series_by_key, allow_placeholder=allow_placeholder)   # Tier A training pool, refit per target month
    out = {}
    for _, r in df[df["status"] == "ok"].iterrows():
        p_key = int(r["product_key"])
        series = series_by_key[p_key]
        ctx = None if contexts is None else contexts.get(p_key)
        cal = for_product(calendar_totals, p_key)   # the product's own calendar factor (analytics/forecasting/calendar.py, GRAIN)
        routed = route(series, planning_month, forecaster, calendar_totals=cal, allow_placeholder=allow_placeholder,
                       context=ctx)
        train, holdout = train_holdout_split(series, holdout_fraction=HOLDOUT_FRACTION)
        scored = rolling_one_step(series, list(holdout.index), forecaster, force_bin=routed["bin"],
                                  calendar_totals=cal, allow_placeholder=allow_placeholder, context=ctx)
        a, p = scored["actual"].to_numpy(), scored["value"].to_numpy()     # missing months are not scored
        out[p_key] = {
            **routed,
            "holdout_mape": mape(a, p), "holdout_mase": mase(a, p, naive_scale(train.dropna().to_numpy(dtype=float))),
            "holdout_wape": wape(a, p), "holdout_rmse": rmse(a, p),
            "holdout_ma3_wape": wape(a, scored["ma3"].to_numpy()),
            # additive, read only by scripts/accuracy_as_served.py: the same MASE denominator for the MA3 benchmark
            "holdout_ma3_mase": mase(a, scored["ma3"].to_numpy(), naive_scale(train.dropna().to_numpy(dtype=float))),
            "holdout_backups": int(scored["backup_fired"].sum()), "holdout_months": int(len(scored)),
            "holdout_scored": scored[["actual", "value", "ma3"]].to_numpy(dtype=float),
        }
    return out


def _code_version() -> str | None:
    """The git commit this run came from; '+dirty' when a tracked file under the code the run
    executes differs from it (same rule as scripts/run_lp._code_version)."""
    import subprocess
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    try:
        head = subprocess.run(["git", "rev-parse", "HEAD"], capture_output=True, text=True, timeout=10, cwd=root)
        dirty = subprocess.run(["git", "status", "--porcelain", "--untracked-files=no", "--",
                                "scripts", "analytics", "backend", "config"],
                               capture_output=True, text=True, timeout=10, cwd=root)
    except (OSError, subprocess.SubprocessError):
        return None
    commit = head.stdout.strip() if head.returncode == 0 else ""
    if not commit:
        return None
    return f"{commit}+dirty" if dirty.returncode != 0 or dirty.stdout.strip() else commit


def _keep_forecast_history(conn) -> None:
    """Migration 0041: Forecast_Result holds one run and the next --write overwrites it,
    so the run just committed is kept in mart.forecast_run (stored_run) for the accuracy
    mart to score once its month's sales arrive; then the marts are rebuilt. Skipped,
    with a message, on a scratch search_path or a database without migration 0041.
    A failure here is reported, not raised: Forecast_Result has already committed, and
    `python -m analytics.marts --refresh --capture-forecast` keeps the run afterwards
    (as long as no later --write has overwritten it)."""
    import getpass
    import subprocess

    from analytics.marts import capture_forecast_cursor, refresh_marts_cursor, vacuum_marts

    # Like _code_version: a machine with no git (or one that hangs) must not stop the step after Forecast_Result has committed (2026-11-18).
    try:
        head = subprocess.run(["git", "rev-parse", "HEAD"], capture_output=True, text=True, timeout=10).stdout.strip() or None
    except (OSError, subprocess.SubprocessError):
        head = None
    previous = conn.autocommit
    conn.autocommit = False
    counts = None
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT current_schema()")
            if cur.fetchone()[0] == "public":
                capture_forecast_cursor(cur, head, getpass.getuser())
                counts = refresh_marts_cursor(cur, "run_baseline_forecast --write")
            else:
                print("[marts] forecast history skipped: this run wrote a scratch schema")
        conn.commit()
    except Exception as exc:  # noqa: BLE001 - Forecast_Result is already committed
        conn.rollback()
        print(f"[marts] !!! forecast history / refresh FAILED: {exc!r}\n"
              "[marts] !!! Run now: python -m analytics.marts --refresh --capture-forecast")
        counts = None
    finally:
        conn.autocommit = previous
    if counts is not None:
        vacuum_marts(os.environ["SUPABASE_DB_URL"])


def _flag_retired_own_cycle(cur, planning_date, target_keys, run_meta) -> tuple[int, int]:
    """This cycle's existing Unilever rows whose product is not in the current Tier A set: (removed, flagged).

    Removed (2026-12-02, merged re-codes R1): a row that no decided plan row of this cycle rests on. Such a row is no forecast of
    this cycle any more (an old code whose sales now count under its new code, analytics/recode_pairs.py, or a product that left
    Tier A on a re-run), and every reader counts Forecast_Result rows, so a kept row would be counted as a forecast. Re-running
    brings it back if the product returns. Flagged, never removed: a row an accepted or dismissed plan row of this cycle rests on
    (that decision is a record). Scoped to forecast_date = planning_date and Unilever; earlier cycles are never touched. The LP's
    candidate query joins the current Tier A, so a flagged row cannot reach a plan."""
    unilever_not_target = """forecast_date = %s AND NOT (product_key = ANY(%s))
          AND product_key IN (SELECT product_key FROM product_dimension WHERE principal = 'unilever')"""
    decided = """product_key IN (SELECT product_key FROM lp_recommendation
                                WHERE planning_cycle_date = %s AND status IN ('accepted', 'dismissed'))"""
    cur.execute(f"DELETE FROM forecast_result WHERE {unilever_not_target} AND NOT {decided}",
                (planning_date, target_keys, planning_date))
    removed = cur.rowcount
    cur.execute(f"""
        UPDATE forecast_result
        SET model_params = COALESCE(model_params, '{{}}'::jsonb) || %s::jsonb
        WHERE {unilever_not_target}
    """, (json.dumps({"retired": {"reason": "not in the Tier A set of a later run of this cycle; kept because a decided plan row rests on it",
                                   "at": run_meta["written_at"], "code_version": run_meta["code_version"]}}),
          planning_date, target_keys))
    return removed, cur.rowcount


def _write_forecast_result(cur, df, calendar: bool = False):
    """--write path (atomic): upsert Forecast_Result for every real Tier A SKU.

      status='ok'                -> forecast_value = the router's one-step-ahead
                                    forecast on the SKU's FULL real series
                                    (short MA3 / medium TSB / long XGBoost+MA3
                                    average, MA3 if a guard fires); the SERVED
                                    model's rolling holdout mape/mase in the
                                    columns; confidence_lower/upper =
                                    forecast_value +/- CONFIDENCE_Z * that
                                    model's holdout RMSE (see _confidence_band;
                                    None/None if undefined); MA3's value, the
                                    bin, components, any backup reason, and the
                                    naive/ma3/sba static metrics + oracle/rule
                                    picks in model_params.
      status='insufficient_data' -> forecast_value = trailing average of the real
                                    observed months, provisional=true, mape/mase
                                    NULL, mase_gate_passed null. LP fallback spec.
      status='dead_sku'          -> forecast_value = 0 (no order), provisional=false.

    forecast_date is the single planning month = (MAX real calendar_month) + 1,
    identical for every row, so the upsert key (product_key, forecast_date) is
    predictable and existing same-date rows are overwritten, not duplicated.
    Wrapped in one transaction — all rows commit together or none do.
    """
    upsert = """
        INSERT INTO Forecast_Result
        (product_key, forecast_date, forecast_value, confidence_lower, confidence_upper, mape, mase, status, model_params)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
        ON CONFLICT (product_key, forecast_date) DO UPDATE SET
            forecast_value   = EXCLUDED.forecast_value,
            confidence_lower = EXCLUDED.confidence_lower,
            confidence_upper = EXCLUDED.confidence_upper,
            mape             = EXCLUDED.mape,
            mase             = EXCLUDED.mase,
            status           = EXCLUDED.status,
            model_params     = EXCLUDED.model_params,
            generated_at     = now()
    """
    demand = fetch_demand(cur)
    demand_by_key = {k: g for k, g in demand.groupby("product_key")}
    cur.execute("SELECT MAX(calendar_month) FROM Unilever_SKU_Demand_Fact_Real")
    planning_date = (pd.Timestamp(cur.fetchone()[0] + "-01") + relativedelta(months=1)).date()
    logger.warning(f"--write: upserting {len(df)} Tier A rows to Forecast_Result at forecast_date={planning_date} "
                   f"(served per bin: {LIVE_MODEL}; benchmark/fallback {BENCHMARK_METHOD.upper()}). One transaction.")

    labelled = labelled_rows_permitted(cur, demand)
    assert_real_rows(demand, allow_placeholder=labelled)
    calendar_totals = calendar_basis(demand) if calendar else None
    run_meta = {"code_version": _code_version(), "calendar_factor_on": bool(calendar),
                "written_at": pd.Timestamp.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ")}
    if labelled:
        run_meta["generated_sales_in_history"] = True   # practice copy only: the row itself says what it was built on
    if calendar:
        logger.warning("--calendar-factor: served values and their holdout are calendar-adjusted "
                       "(analytics/forecasting/calendar.py; team decision, DEC-41; not confirmed by SSM or the adviser).")
    contexts = fetch_contexts(cur, demand)   # succession + fading (analytics/forecasting/treatments.py)
    run_meta["treatments"] = {"succession": bool(SERVE_SUCCESSION), "fading": bool(SERVE_FADING)}
    served = served_forecasts(df, demand_by_key, pd.Timestamp(planning_date), calendar_totals, allow_placeholder=labelled,
                              contexts=contexts)

    target_keys = [int(k) for k in df["product_key"]]
    conn = cur.connection
    prev_autocommit = conn.autocommit
    conn.autocommit = False
    counts = {"ok": 0, "insufficient_data": 0, "dead_sku": 0, "skipped_no_demand": 0, "removed_retired": 0, "flagged_retired": 0}
    stage_clock.begin("forecast_write", kind="write")
    written = False
    try:
        # --- a run writes its own cycle only. Rows of an earlier cycle are never touched, even for a
        #     product that has since left Tier A (a published figure may rest on them). A row of THIS
        #     cycle for a product outside the current Tier A set is removed, or flagged when a decided
        #     plan row rests on it (_flag_retired_own_cycle).
        counts["removed_retired"], counts["flagged_retired"] = _flag_retired_own_cycle(cur, planning_date, target_keys, run_meta)

        for _, r in df.iterrows():
            p_key = int(r["product_key"])
            sku_df = demand_by_key.get(p_key)
            if sku_df is None or sku_df.empty:
                counts["skipped_no_demand"] += 1
                continue
            series = build_series(sku_df, (pd.Timestamp(planning_date) - pd.DateOffset(months=1)).strftime("%Y-%m"))
            status = r["status"]
            base_mp = {
                "run": run_meta,       # provenance: the commit, whether the calendar factor was on, when
                "abc_period_used": r["abc_period_used"],
                "abc_method_used": abc_method(PRINCIPAL),
                "min_months_threshold": MIN_MONTHS_WITH_SALES,
                "abc_tier_a_cutoff": ABC_TIER_A_CUTOFF,
                "months_span": int(r["months_span"]),
                "months_with_sales": int(r["months_with_sales"]),
                "demand_class_full": r["demand_class_full"],
                "ma3_value": round(max(0.0, ma3_value(series)), 3),   # benchmark / fallback, every SKU
                # blank-quantity months: missing, never 0 - skipped by every model and score
                "missing_quantity_months": [m.strftime("%Y-%m") for m in missing_months(series)],
            }

            if status == "ok":
                sv = served[p_key]
                f_val = sv["value"]
                mp = {
                    **base_mp,
                    "method": sv["method"],
                    "method_rationale": "served per history-length bin (analytics/forecasting/router.py): short MA3, "
                                        "medium TSB, long XGBoost+MA3 average. The challengers TIE with MA3 on real "
                                        "Tier A data; they are served because they are trained models, not because "
                                        "they are more accurate. MA3 is the benchmark and the fallback.",
                    "bin": sv["bin"],
                    "sales_months": sv["sales_months"],
                    "components": {k: (None if v is None else round(v, 3)) for k, v in sv["components"].items()},
                    "backup_fired": sv["backup_fired"],
                    "backup_reason": sv["backup_reason"],
                    # --calendar-factor only; absent = value not calendar-adjusted
                    **({"calendar_factor": round(sv["calendar_factor"], 4),
                        "calendar_years": sv["calendar_years"],
                        "value_before_calendar": round(sv["value_before_calendar"], 3)}
                       if "calendar_factor" in sv else {}),
                    "training_rows": sv["training_rows"],
                    # succession / fading (analytics/forecasting/treatments.py): None = served value untreated
                    "treatment": sv.get("treatment"),
                    **({"value_before_treatment": round(sv["value_before_treatment"], 3)}
                       if sv.get("treatment") else {}),
                    "wape": _f(sv["holdout_wape"]),
                    "holdout_protocol": "rolling one-step over the 20% holdout months, served model held fixed",
                    "holdout_metrics_served": {
                        "mape": _f(sv["holdout_mape"]), "mase": _f(sv["holdout_mase"]), "wape": _f(sv["holdout_wape"]),
                        "rmse": _f(sv["holdout_rmse"]), "ma3_wape": _f(sv["holdout_ma3_wape"]),
                        "months": sv["holdout_months"], "backups_fired": sv["holdout_backups"],
                    },
                    "oracle_method": r["oracle_method"],
                    "rule_method": r["rule_method"],
                    "demand_class_train": r["demand_class_train"],
                    "train_months": int(r["train_months"]),
                    "holdout_months": int(r["holdout_months"]),
                    "ma_window": MA_WINDOW,
                    "sba_alpha": SBA_ALPHA,
                    "sba_alpha_tuned": SBA_ALPHA_TUNED,
                    "holdout_metrics_all_methods": _all_method_metrics(r),
                    "one_step_all_methods": {
                        "naive": round(one_step("naive", series), 3),
                        "ma3": round(one_step(BENCHMARK_METHOD, series), 3),
                        "sba": round(one_step("sba", series), 3),
                    },
                    "provisional": False,
                    "lp_input_method": f"{sv['method']}_one_step",
                }
                ci_lower, ci_upper = _confidence_band(f_val, sv["holdout_rmse"])
                cur.execute(upsert, (
                    p_key, planning_date, float(f_val), ci_lower, ci_upper,
                    _clean_metric(sv["holdout_mape"], 100.0), _clean_metric(sv["holdout_mase"]),
                    "ok", json.dumps(mp),
                ))
                counts["ok"] += 1

            elif status == "insufficient_data":
                observed = series[series > 0]
                trailing = float(observed.mean()) if len(observed) else 0.0
                mp = {
                    **base_mp,
                    "method": "trailing_average",
                    "provisional": True,
                    "lp_input_method": "trailing_avg_provisional",
                    "mase_gate_passed": None,
                    "observed_months_used": int(len(observed)),
                    "trailing_average": round(trailing, 3),
                    "note": f"< {MIN_MONTHS_WITH_SALES} months of real sales — no holdout, no MASE. "
                            "Recomputed each run as more real months land.",
                }
                cur.execute(upsert, (
                    p_key, planning_date, float(max(0.0, trailing)),
                    None, None, None, None, "insufficient_data", json.dumps(mp),
                ))
                counts["insufficient_data"] += 1

            elif status == "dead_sku":
                mp = {
                    **base_mp,
                    "method": "zero_no_order",
                    "provisional": False,
                    "lp_input_method": "zero_no_order",
                    "mase_gate_passed": None,
                    "note": f"no sale in the last {DEAD_SKU_MONTHS} months — LP orders nothing.",
                }
                cur.execute(upsert, (
                    p_key, planning_date, 0.0, None, None, None, None, "dead_sku", json.dumps(mp),
                ))
                counts["dead_sku"] += 1

        conn.commit()
        written = True
    except Exception:
        conn.rollback()
        logger.error("--write: transaction rolled back, nothing written.")
        raise
    finally:
        conn.autocommit = prev_autocommit
        stage_clock.end("forecast_write", ok=written)

    total = counts["ok"] + counts["insufficient_data"] + counts["dead_sku"]
    print(f"--write: committed {total} rows at {planning_date} — "
          f"ok={counts['ok']}, insufficient_data={counts['insufficient_data']}, "
          f"dead_sku={counts['dead_sku']}, skipped(no demand)={counts['skipped_no_demand']}; "
          f"this-cycle rows outside Tier A: removed={counts['removed_retired']}, flagged retired (a decided plan row rests on "
          f"them)={counts['flagged_retired']}; other cycles untouched.")


if __name__ == "__main__":
    main()
