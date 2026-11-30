"""
backend.forecast_breakdown - the Dashboard forecast card opened up (2026-11-30, adviser D1/D2/I1).

Read only, from the forecast rows GET /dashboard already sums (the gated rows: status ok, MASE under the plan's gate)
and each row's stored model_params. Nothing is recomputed: the model is the stored `method`, the level before the
calendar factor is the stored `value_before_calendar`, the factor is the stored `calendar_factor`.
"""
from __future__ import annotations

from sqlalchemy.orm import Session

from backend import batch, marts
from backend.data_mode import forecast_source

# The stored method, in the words the page uses (analytics/forecasting/router.py's bins).
METHOD_LABEL = {
    "ma3": "3-month average",
    "tsb": "TSB",
    "xgb_ma3_avg": "XGBoost + 3-month average",
}


def _names_query(mode: str, forecast_date, keys: list[int]) -> tuple[str, dict]:
    fc_src, fc_params = forecast_source(mode)
    return (f"""
        SELECT fr.product_key, pd.sku_code, pd.product_name, fr.model_params->>'method' AS method,
               (fr.model_params->>'months_with_sales')::int AS months_with_sales,
               (fr.model_params->'components'->>'ma3')::float AS part_ma3,
               (fr.model_params->'components'->>'xgb')::float AS part_xgb,
               (fr.model_params->'components'->>'tsb')::float AS part_tsb,
               (fr.model_params->>'value_before_calendar')::float AS value_before_calendar,
               (fr.model_params->>'calendar_factor')::float AS calendar_factor
        FROM {fc_src} fr JOIN Product_Dimension pd ON pd.product_key = fr.product_key
        WHERE fr.forecast_date = :forecast_date AND fr.status = 'ok' AND fr.product_key = ANY(:keys)
    """, {"forecast_date": forecast_date, "keys": keys, **fc_params})


def by_product(db: Session, mode: str, gated_rows: list[dict], top: int = 12) -> dict:
    """GET /dashboard `portfolio_forecast.by_product` (B7): each gated product's forecast for the plan month, its share
    of the card's total, and its stored model; the first `top` by pieces, the rest as one "others" line. The rows and
    the others add up to the card's total exactly (the same rows)."""
    if not gated_rows:
        return {"available": False, "rows": [], "others": None, "total": None}
    keys = sorted({int(r["product_key"]) for r in gated_rows})
    named = {int(r["product_key"]): r for r in batch.rows(db, *_names_query(mode, gated_rows[0]["forecast_date"], keys))}
    total = sum(float(r["forecast_value"] or 0) for r in gated_rows)
    rows = []
    for r in gated_rows:
        n = named.get(int(r["product_key"]), {})
        pieces = float(r["forecast_value"] or 0)
        rows.append({"product_key": int(r["product_key"]), "sku_id": n.get("sku_code"), "product_name": n.get("product_name"),
                     "pieces": round(pieces, 2), "share_pct": round(pieces / total * 100, 1) if total > 0 else None,
                     "method": n.get("method"), "model": METHOD_LABEL.get(n.get("method"), n.get("method"))})
    rows.sort(key=lambda r: -r["pieces"])
    rest = rows[top:]
    # The model mix (2026-11-30, adviser 0:55:54: show the selective modelling): how many products each model serves.
    mix = {}
    for r in rows:
        mix[r["model"] or "Other"] = mix.get(r["model"] or "Other", 0) + 1
    # Worked examples (adviser 0:52:35: the inputs in plain words, shown on one product): each top product's stored parts
    # and its last 12 months of pieces sold before the forecast month (marts.product_sales, read only; real rows only).
    examples = {}
    forecast_date = gated_rows[0]["forecast_date"]
    period = f"{forecast_date.year:04d}-{forecast_date.month:02d}" if hasattr(forecast_date, "year") else str(forecast_date)[:7]
    start, end = marts.month_add(period, -12), marts.month_add(period, -1)
    top_keys = {r["product_key"] for r in rows[:top]}
    history = {}
    for h in marts.product_sales(db, start, end, "unilever", "real"):
        k = int(h["product_key"])
        if k in top_keys and not h.get("estimated"):
            history.setdefault(k, {})[h["period"]] = h.get("pieces")
    months = [marts.month_add(start, i) for i in range(12)]
    for r in rows[:top]:
        n = named.get(r["product_key"], {})
        hist = history.get(r["product_key"], {})
        examples[r["product_key"]] = {
            "months_with_sales": n.get("months_with_sales"),
            "parts": {"ma3": n.get("part_ma3"), "xgb": n.get("part_xgb"), "tsb": n.get("part_tsb")},
            "value_before_calendar": n.get("value_before_calendar"), "calendar_factor": n.get("calendar_factor"),
            "forecast": r["pieces"], "forecast_period": period,
            # A month with no sales row is a real zero for Unilever (the gap rule); a blank quantity stays null.
            "history": [{"period": m, "pieces": hist.get(m, 0.0) if m in hist or not hist else 0.0} for m in months],
        }
    return {"available": True, "total": round(total, 2), "products": len(rows), "rows": rows[:top],
            "model_mix": [{"model": k, "products": v} for k, v in sorted(mix.items(), key=lambda kv: -kv[1])],
            "examples": examples,
            "others": {"products": len(rest), "pieces": round(sum(r["pieces"] for r in rest), 2),
                       "share_pct": round(sum(r["pieces"] for r in rest) / total * 100, 1) if total > 0 and rest else None}
            if rest else None}


def movement(gated_rows: list[dict], last_actual: dict | None) -> dict:
    """GET /dashboard `portfolio_forecast.movement` (B9): from the latest month's sales to the forecast, in stored steps.
    level = the models' values before the calendar factor; calendar = what each product's own factor added; rules =
    what the fading and succession treatments changed after it (forecast - level x factor, per product). The three
    steps add up to the forecast total. A row with no stored factor counts at its value with no calendar step."""
    if not gated_rows:
        return {"available": False}
    level = calendar_effect = rules = 0.0
    for r in gated_rows:
        value = float(r["forecast_value"] or 0)
        before = r.get("value_before_calendar")
        factor = r.get("calendar_factor")
        if before is None or factor is None:
            level += value
            continue
        after_calendar = float(before) * float(factor)
        level += float(before)
        calendar_effect += after_calendar - float(before)
        rules += value - after_calendar
    total = level + calendar_effect + rules
    return {"available": True, "latest_month": last_actual, "level": round(level, 2),
            "calendar": round(calendar_effect, 2), "rules": round(rules, 2), "forecast": round(total, 2)}
