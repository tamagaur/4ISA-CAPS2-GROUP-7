"""backend.forecast_pesos - the forecast beside actual sales in pieces AND pesos (Dec 7 revisions, GET /forecast-pesos).
Read only, stored values only: no forecast runs and nothing is written.

PIECES are GET /dashboard's own: the tested months follow backend/forecast_tested.py (the card's products, the default
as-served backtest run, no sales row = 0 sold, net returns = 0 sold, an all-blank month left out on both sides, generated
months left out) and the plan month is the stored Forecast_Result the order plan reads.

PESOS use the actual peso sales' own basis: SELLING price, VAT-inclusive (net_amount of the same rows). A product-month's
price is that month's own pesos / pieces; a month with no sale, and the plan month, take the product's latest earlier
month that has both above 0. So a past month's actual pesos are the recorded pesos, and forecast minus actual is a
difference in pieces only, never in price. A product with no such month has NO price: it is left out of BOTH peso sides,
counted beside them, and never priced at 0. Unilever only.
"""
from __future__ import annotations

from sqlalchemy.orm import Session

from analytics.params import MASE_GATE
from backend import batch, forecast_tested, marts
from backend.practice_copy import GENERATED_TAG
from backend.routers.dashboard import _gated_rows_query, _latest_forecast_date_query

PRICE_RULE = ("Price per piece = the product's own recorded sales in pesos / pieces sold in that month; when the month has no "
              "sale (and for the plan month), its latest earlier month with both above 0. A product with no such month has no "
              "price: it is left out of both forecast_pesos and actual_pesos and counted in products_without_price.")
NO_PRICE = "no_selling_price"

SALES_SQL = """
    SELECT product_key, left(calendar_month::text, 7) AS month, SUM(quantity_sold) AS q, COUNT(quantity_sold) AS n,
           SUM(net_amount) AS amt
    FROM unilever_sku_demand_fact_real
    WHERE NOT COALESCE(is_demo, false) AND product_key = ANY(:keys) AND left(calendar_month::text, 7) <= :b
    GROUP BY 1, 2
"""
NAMES_SQL = "SELECT product_key, sku_code, product_name FROM product_dimension WHERE product_key = ANY(:keys)"
ONE_PRODUCT_SQL = """
    SELECT product_key, sku_code, product_name FROM product_dimension WHERE principal = 'unilever' AND sku_code = :sku
"""
ONE_FORECAST_SQL = """
    SELECT forecast_value, status, mase FROM forecast_result WHERE product_key = :key AND forecast_date = :forecast_date
"""


def _run_rows(db: Session, label: str, a: str, b: str, keys: list[int]) -> list[dict]:
    return [dict(r) for r in db.execute(forecast_tested.RUN_SQL, {"label": label, "a": a, "b": b, "keys": keys}).mappings().all()]


def _generated_months(db: Session, a: str, b: str) -> set[str]:
    rows = db.execute(forecast_tested.GENERATED_SQL, {"tag": GENERATED_TAG, "a": a, "b": b}).mappings().all()
    return {r["m"] for r in rows}


def _gated_rows(db: Session) -> tuple[object | None, list[dict]]:
    """(the latest forecast date, the Forecast card's rows at it): GET /dashboard's own two queries."""
    row = batch.first(db, *_latest_forecast_date_query(marts.REAL))
    date = row["d"] if row else None
    return date, batch.rows(db, *_gated_rows_query("unilever", marts.REAL, date)) if date is not None else []


def _month(value) -> str:
    return f"{value.year:04d}-{value.month:02d}" if hasattr(value, "year") else str(value)[:7]


def _price(history: dict, month: str, before_only: bool = False) -> tuple[float | None, str | None]:
    """(price per piece, the month it comes from). history: {month: (pieces or None, pesos or None)}."""
    for m in sorted((m for m in history if m < month or (m == month and not before_only)), reverse=True):
        pieces, pesos = history[m]
        if pieces is not None and pesos is not None and pieces > 0 and pesos > 0:
            return pesos / pieces, m
    return None, None


def _round(value: float | None, places: int = 2) -> float | None:
    return None if value is None else round(value, places)


def _tested_month(month: str, pairs: list[tuple[int, float]], history: dict, one: bool) -> dict | None:
    """One tested month over `pairs` (product, forecast pieces); None when every product's month is blank."""
    pieces_f = pieces_a = pesos_f = pesos_a = unpriced_f = 0.0
    scored = priced = unpriced = earlier = 0
    price = price_month = None
    for key, forecast in pairs:
        past = history.get(key, {})
        row = past.get(month)
        if row is not None and row[0] is None:       # blank quantity: out on both sides
            continue
        actual = max(row[0], 0.0) if row else 0.0
        scored += 1
        pieces_f += forecast
        pieces_a += actual
        price, price_month = _price(past, month)
        recorded = max(row[1], 0.0) if row and actual > 0 and row[1] is not None else (None if actual > 0 else 0.0)
        if price is None or recorded is None:
            unpriced += 1
            unpriced_f += forecast
            continue
        priced += 1
        earlier += price_month != month
        pesos_f += forecast * price
        pesos_a += recorded
    if not scored:
        return None
    out = {"month": month, "forecast_pieces": round(pieces_f, 2), "actual_pieces": round(pieces_a, 2),
           "forecast_pesos": round(pesos_f, 2) if priced else None, "actual_pesos": round(pesos_a, 2) if priced else None,
           "products_scored": scored, "products_without_price": unpriced,
           "forecast_pieces_without_price": round(unpriced_f, 2), "products_priced_from_an_earlier_month": earlier}
    if one:
        out.update({"price_per_piece": _round(price, 4), "price_month": price_month})
    return out


def _priced_forecast(key: int, forecast: float, history: dict, plan_month: str) -> dict:
    price, price_month = _price(history.get(key, {}), plan_month, before_only=True)
    return {"forecast_pieces": round(forecast, 2), "price_per_piece": _round(price, 4), "price_month": price_month,
            "forecast_pesos": _round(None if price is None else forecast * price),
            "reason": None if price is not None else NO_PRICE}


def forecast_pesos(db: Session, periods: list[str], sku: str | None = None) -> dict | None:
    """`periods`: the Forecast card's months. With `sku`, that product alone (None for an unknown code); without it, the
    card's products summed, plus each one's plan-month forecast."""
    date, gated = _gated_rows(db)
    product = one_row = None
    if sku is not None:
        found = batch.rows(db, ONE_PRODUCT_SQL, {"sku": sku})
        if not found:
            return None
        product = found[0]
        keys = [int(product["product_key"])]
        rows = batch.rows(db, ONE_FORECAST_SQL, {"key": keys[0], "forecast_date": date}) if date is not None else []
        one_row = rows[0] if rows else None
    else:
        keys = sorted({int(r["product_key"]) for r in gated})

    a, b = periods[0], periods[-1]
    label = marts.default_backtest_label(db)
    generated = _generated_months(db, a, b)
    run = _run_rows(db, label, a, b, keys) if keys else []
    sales = batch.rows(db, SALES_SQL, {"keys": keys, "b": max(b, _month(date)) if date is not None else b}) if keys else []
    history: dict[int, dict] = {}
    for r in sales:
        history.setdefault(int(r["product_key"]), {})[r["month"]] = (
            float(r["q"]) if r["n"] else None, None if r["amt"] is None else float(r["amt"]))

    by_month: dict[str, list[tuple[int, float]]] = {}
    for r in run:
        by_month.setdefault(r["month"], []).append((int(r["product_key"]), float(r["forecast_pieces"])))
    months, untested = [], []
    for m in periods:
        if m in generated:
            continue
        block = _tested_month(m, by_month.get(m, []), history, sku is not None)
        if block is None:
            untested.append(m)
        else:
            months.append(block)

    plan = None
    if sku is not None and one_row is not None and one_row["forecast_value"] is not None:
        mase = None if one_row["mase"] is None else float(one_row["mase"])
        plan = {"month": _month(date), **_priced_forecast(keys[0], float(one_row["forecast_value"]), history, _month(date)),
                "status": one_row["status"],
                "passes_plan_check": one_row["status"] == "ok" and mase is not None and mase < MASE_GATE}
    elif sku is None and gated:
        names = {int(r["product_key"]): r for r in batch.rows(db, NAMES_SQL, {"keys": keys})}
        listed = []
        for r in gated:
            key = int(r["product_key"])
            name = names.get(key, {})
            listed.append({"sku_id": name.get("sku_code"), "product_name": name.get("product_name"),
                           **_priced_forecast(key, float(r["forecast_value"] or 0), history, _month(date))})
        listed.sort(key=lambda r: (r["forecast_pesos"] is None, -(r["forecast_pesos"] or 0), -r["forecast_pieces"]))
        priced = [r for r in listed if r["forecast_pesos"] is not None]
        plan = {"month": _month(date),
                "forecast_pieces": round(sum(float(r["forecast_value"] or 0) for r in gated), 2),
                "forecast_pesos": round(sum(r["forecast_pesos"] for r in priced), 2) if priced else None,
                "products": len(listed), "products_without_price": len(listed) - len(priced),
                "forecast_pieces_without_price": round(sum(r["forecast_pieces"] for r in listed if r["forecast_pesos"] is None), 2),
                "by_product": listed}

    available = bool(months) or plan is not None
    return {
        "available": available,
        "reason": None if available else ("No stored forecast for this product." if sku else "No stored forecast."),
        "principal": "unilever",
        "product": {"sku_id": product["sku_code"], "product_name": product["product_name"]} if product else None,
        "window": {"start_period": a, "end_period": b, "label": marts.range_label(a, b)},
        "price_basis": {"label": marts.PESOS_BASIS_LABEL["vat_inclusive"], "price": "selling", "rule": PRICE_RULE},
        "run_label": label,
        "months": months,
        "untested_months": untested if available else [],
        "left_out_generated": sorted(generated),
        "plan_month": plan,
    }
