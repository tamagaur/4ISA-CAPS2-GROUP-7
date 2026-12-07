"""backend.stock_days - the Call to Action's days (Dec 7 revisions, GET /stock-days). Read only.

The products and their figures are the reorder plan's own (GET /recommendations: the plan's opening stock count, its
safety stock, the cycle month's forecast), so nothing here disagrees with the Reorder page.

  could_run_out  stock above 0 and below safety stock. days_left = stock / (the month's forecast / its days), rounded
                 down; null with a reason when there is no forecast or it is 0.
  out_of_stock   0 on hand (a product missing from a count that was taken reads 0, as the plan reads it). Stock counts
                 are monthly, so there is NO stock-out date and NO number of days: the answer names the last count that
                 had stock above zero.

Accepted orders not yet received are not added to the stock. Unilever only.
"""
from __future__ import annotations

import calendar
import math

from sqlalchemy.orm import Session

from backend import batch, marts
from backend.lp_cycle import current_cycle
from backend.routers.dashboard import _cycle_abc_periods, _reorder_preview_query
from backend.routers.recommendations import _present, _to_item, not_planned
from backend.stock_units import opening_period

LAST_COUNT_WITH_STOCK_SQL = """
    SELECT pd.sku_code, MAX(i.period) AS period
    FROM mart.inventory_mart_real i JOIN product_dimension pd ON pd.product_key = i.product_key
    WHERE i.principal = 'unilever' AND pd.sku_code = ANY(:skus) AND i.period <= :period
      AND (COALESCE(i.pieces, 0) > 0 OR COALESCE(i.cases, 0) > 0)
    GROUP BY pd.sku_code
"""
COUNT_DATES_SQL = """
    SELECT period, count_date FROM mart.inventory_count WHERE principal = 'unilever' AND data_kind = 'real'
"""
REASONS = {
    "zero_forecast": "The month's forecast is 0 pieces, so the stock would never run down: no number of days.",
    "no_forecast": "No forecast is stored for this product and month.",
    "out_of_stock": "Already at 0: stock counts are monthly, so no stock-out date or number of days exists.",
    "no_count_with_stock": "No stock count on record shows this product above zero.",
}
BASIS = {
    "days_left": "stock on hand / (the plan month's forecast / days in that month), rounded down",
    "out_of_stock_since": "the last stock count that had the product above zero",
    "could_run_out": "stock above 0 and below safety stock",
    "out_of_stock": "0 on hand in the plan's opening count (missing from it reads 0)",
}


def days_left(stock: float, forecast: float | None, days: int) -> tuple[int | None, str | None]:
    if forecast is None:
        return None, "no_forecast"
    if forecast <= 0:
        return None, "zero_forecast"
    return math.floor(stock * days / forecast + 1e-9), None      # the epsilon: 6.999999999 is 7 whole days


def build(cycle, items: list, outside: list, last_counts: dict[str, str], count_dates: dict) -> dict:
    """items: the plan's rows; outside: Class A products with no plan row; last_counts: {sku: last count month with
    stock}; count_dates: {count month: the day it was taken}."""
    days = calendar.monthrange(cycle.year, cycle.month)[1]
    period = opening_period(cycle)
    out: dict[str, dict] = {}
    not_checked: list[str] = []
    for in_plan, row in [*((True, i) for i in items), *((False, i) for i in outside)]:
        stock = 0.0 if row.stock_not_in_count else row.current_stock
        if stock is None:
            not_checked.append(row.sku_id)
            continue
        stock = float(stock)
        safety = float(row.ss_i) if in_plan else None
        forecast = row.forecast_units if in_plan else None
        if stock <= 0:
            status = "out_of_stock"
        elif safety is not None and stock < safety:
            status = "could_run_out"
        else:
            continue
        left, why = days_left(stock, forecast, days) if status == "could_run_out" else (None, "out_of_stock")
        since = since_reason = None
        if status == "out_of_stock":
            month = last_counts.get(row.sku_id)
            if month is None:
                since_reason = "no_count_with_stock"
            else:
                day = count_dates.get(month)
                year, number = int(month[:4]), int(month[5:7])
                since = {"month": month, "count_date": str(day) if day else None,
                         "label": f"out of stock since the {calendar.month_name[number]} {year} count"}
        out[row.sku_id] = {
            "sku_id": row.sku_id, "product_name": row.product_name, "status": status, "in_plan": in_plan,
            "stock_pieces": round(stock, 2), "not_in_count": bool(row.stock_not_in_count),
            "safety_stock": None if safety is None else round(safety, 2),
            "forecast_pieces": None if forecast is None else round(float(forecast), 2),
            "days_left": left, "days_left_reason": why,
            "out_of_stock_since": since, "out_of_stock_since_reason": since_reason,
            # The Dashboard's "Could run out" tile counts every plan row below safety stock, the out-of-stock included.
            "in_could_run_out_tile": safety is not None and stock < safety,
        }
    day = count_dates.get(period)
    return {
        "available": True, "principal": "unilever", "planning_cycle_date": cycle.isoformat(), "days_in_month": days,
        "stock_count": {"period": period, "label": marts.month_label(period), "count_date": str(day) if day else None},
        "counts": {"could_run_out": sum(1 for r in out.values() if r["status"] == "could_run_out"),
                   "out_of_stock": sum(1 for r in out.values() if r["status"] == "out_of_stock"),
                   "not_checked": len(not_checked)},
        "not_checked": not_checked, "basis": BASIS, "reasons": REASONS, "items": out,
    }


def stock_days(db: Session) -> dict:
    cycle = current_cycle(db, "unilever")
    if cycle is None:
        return {"available": False, "principal": "unilever", "reason": "No order plan is stored."}
    period = opening_period(cycle)
    present = _present(db)
    items = [_to_item(r) for r in batch.rows(db, *_reorder_preview_query(
        "unilever", marts.REAL, cycle, period, _cycle_abc_periods(db, "unilever", cycle), present))]
    outside = not_planned(db, cycle, "unilever", review_flag_present=present["review_flag"])
    out_now = [i.sku_id for i in [*items, *outside] if i.stock_not_in_count or i.current_stock == 0]
    last = ({r["sku_code"]: r["period"] for r in batch.rows(db, LAST_COUNT_WITH_STOCK_SQL, {"skus": out_now, "period": period})}
            if out_now else {})
    dates = {r["period"]: r["count_date"] for r in batch.rows(db, COUNT_DATES_SQL)}
    return build(cycle, items, outside, last, dates)
