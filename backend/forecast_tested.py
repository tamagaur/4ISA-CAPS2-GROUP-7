"""
backend.forecast_tested - GET /dashboard `portfolio_forecast.tested` (2026-12-03, Audrey's ask, option A): the Forecast card's
forecast against what sold, over the card's own months that were tested. Read only, stored values only, no migration.

Per month of the card's window (portfolio_forecast.actual_window), over the card's CURRENT products (its gated rows) that have a
row in the default as-served backtest run that month (backend/marts.default_backtest_label: the error card's default run):
  forecast_pieces  the sum of that run's stored forecasts (mart.forecast_run_value.forecast_pieces)
  actual_pieces    the sum of the same products' pieces sold (Unilever_SKU_Demand_Fact_Real, real rows only: no row = 0 sold,
                   net returns = 0 sold, a month whose rows are all blank leaves that product out of that month on both sides)
  products_scored, products_in_card, net_miss_pieces (forecast minus actual), direction ('above' / 'below' / 'equal').
Generated months (labelled rows, backend/practice_copy.GENERATED_TAG) are left out of the tested months and named in
`left_out_generated`. A month of the window with no backtest row is listed in `untested_months`, never drawn as a zero.
No percentage is served: a miss % would need its product set beside it and must not sit beside the pinned figures.
"""
from __future__ import annotations

from sqlalchemy import text
from sqlalchemy.orm import Session

from backend import marts
from backend.practice_copy import GENERATED_TAG

RUN_SQL = text("""SELECT v.product_key, v.month, v.forecast_pieces FROM mart.forecast_run_value v
                  JOIN mart.forecast_run r ON r.run_id = v.run_id
                  WHERE r.label = :label AND v.month BETWEEN :a AND :b AND v.product_key = ANY(:keys)
                    AND v.forecast_pieces IS NOT NULL""")
SOLD_SQL = text("""SELECT product_key, left(calendar_month::text, 7) AS month, SUM(quantity_sold) AS q, COUNT(quantity_sold) AS n
                   FROM unilever_sku_demand_fact_real WHERE NOT COALESCE(is_demo, false) AND product_key = ANY(:keys)
                     AND left(calendar_month::text, 7) BETWEEN :a AND :b GROUP BY 1, 2""")
GENERATED_SQL = text("""SELECT DISTINCT left(calendar_month::text, 7) AS m FROM unilever_sku_demand_fact
                        WHERE is_demo AND _src_file = :tag AND left(calendar_month::text, 7) BETWEEN :a AND :b""")


def tested(db: Session, product_keys: list[int], periods: list[str]) -> dict | None:
    """The block, or None with no products or no window (the card then draws no tested months)."""
    if not product_keys or not periods:
        return None
    a, b = periods[0], periods[-1]
    label = marts.default_backtest_label(db)
    generated = sorted({r["m"] for r in db.execute(GENERATED_SQL, {"tag": GENERATED_TAG, "a": a, "b": b}).mappings().all()})
    run = [dict(r) for r in db.execute(RUN_SQL, {"label": label, "a": a, "b": b, "keys": product_keys}).mappings().all()]
    sold: dict[tuple[int, str], float | None] = {}
    for r in db.execute(SOLD_SQL, {"keys": product_keys, "a": a, "b": b}).mappings().all():
        sold[(int(r["product_key"]), r["month"])] = max(float(r["q"]), 0.0) if r["n"] else None
    by_month: dict[str, list[tuple[int, float]]] = {}
    for r in run:
        by_month.setdefault(r["month"], []).append((int(r["product_key"]), float(r["forecast_pieces"])))
    months, untested = [], []
    for m in periods:
        if m in generated:
            continue
        pairs = [(k, f, sold.get((k, m), 0.0)) for k, f in by_month.get(m, [])]
        pairs = [(k, f, s) for k, f, s in pairs if s is not None]     # an all-blank month: out on both sides
        if not pairs:
            untested.append(m)
            continue
        fc, ac = sum(f for _, f, _ in pairs), sum(s for _, _, s in pairs)
        miss = fc - ac
        months.append({"month": m, "forecast_pieces": round(fc, 2), "actual_pieces": round(ac, 2),
                       "products_scored": len(pairs), "products_in_card": len(product_keys),
                       "net_miss_pieces": round(miss, 2), "direction": "above" if miss > 0 else "below" if miss < 0 else "equal"})
    if not months:
        return {"available": False, "months": [], "run_label": label, "untested_months": untested, "left_out_generated": generated,
                "reason": "None of the card's months has a stored past forecast for its products."}
    lo, hi = min(x["products_scored"] for x in months), max(x["products_scored"] for x in months)
    n = len(product_keys)
    share = f"all {n}" if lo == n else (f"{lo}" if lo == hi else f"{lo} to {hi}") + f" of the {n}"
    return {
        "available": True, "months": months, "run_label": label,
        "calendar_adjusted": label.endswith(marts.CALENDAR_ADJUSTED_SUFFIX),
        "products_in_card": len(product_keys), "untested_months": untested, "left_out_generated": generated,
        "covered": (f"The card's {n} current products that had a past forecast in the stored backtest each month ({share} a month); "
                    f"each forecast was made from the months before it."),
    }
