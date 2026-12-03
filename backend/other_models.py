"""
backend.other_models - SKU Forecast's "Show the other models" (2026-12-03, Yuan's spec).

Real stored values only: the rows scripts/store_other_models.py wrote to forecast_challenger (challenger 'model_*'):
  kind 'backtest'  each model's one-step forecast for the card's 12 tested months (the months "Forecast vs actual" shows),
                   on the product-months of the default as-served backtest run; served_value = that run's stored forecast.
  kind 'cycle'     each model's forecast for the newest forecast month.
Actual sales: the demand view, as the as-served backtest reads them (a month with no row = 0, net returns = 0 sold, a blank
quantity = not scored); labelled generated rows (is_demo) are never read here, so a generated month is never scored.
Computed here, from those values only: each model's MAPE (mean of |forecast - sold| / sold; not defined for a product with a
tested month that sold nothing), WAPE (sum of |forecast - sold| / sum sold) and MASE (its mean absolute miss / the mean absolute
month-to-month change of the product's own sales before the tested months, from the first sale). The same for the forecast
served and for "repeat last month". The page's past-sales chart, its tiles and the tested-months card read these (2026-12-04).

The model in use is labelled by history length (router.LIVE_MODEL by analytics.segmentation.bins.length_v2): 3-11 months with
sales the 3-month average, 12-23 TSB, 24+ XGBoost + 3-month average. A model's minimum history follows the same thresholds
(3-month average 3, TSB 12, XGBoost + 3-month average 24): a line with months below it says so, a model that could not run in a
month says "not enough history to run". Never a silently missing line.
"""
from __future__ import annotations

import time

from sqlalchemy import text
from sqlalchemy.orm import Session

from analytics.segmentation.bins import LENGTH_V1_INSUFFICIENT, LENGTH_V1_LONG, LENGTH_V2_SEASONAL

MODELS = (  # (stored challenger id, method the router names it, label, minimum months of sales, bins below that minimum)
    ("model_ma3", "ma3", "MA3 (3-month average)", LENGTH_V1_INSUFFICIENT, ()),
    ("model_tsb", "tsb", "TSB", LENGTH_V1_LONG, ("short",)),
    ("model_xgb_ma3_avg", "xgb_ma3_avg", "XGBoost+MA3", LENGTH_V2_SEASONAL, ("short", "medium")),
)
RULE = {"short": "ma3", "medium": "tsb", "long": "xgb_ma3_avg"}   # analytics.forecasting.router.LIVE_MODEL
LABEL = {m: lab for _, m, lab, _, _ in MODELS}
SHORT = {"ma3": "MA3", "tsb": "TSB", "xgb_ma3_avg": "XGBoost+MA3"}   # the head-to-head line's names
DEFAULT_LABEL = "Model used for this product's history length (MA3 / TSB / XGBoost+MA3)"
BAND = {"short": f"{LENGTH_V1_INSUFFICIENT} to {LENGTH_V1_LONG - 1} months of sales",
        "medium": f"{LENGTH_V1_LONG} to {LENGTH_V2_SEASONAL - 1} months of sales", "long": f"{LENGTH_V2_SEASONAL} or more months of sales"}

BACKTEST_SQL = text("""SELECT product_key, challenger, to_char(month, 'YYYY-MM') AS month, challenger_value, served_value, bin
                       FROM forecast_challenger WHERE kind = 'backtest' AND challenger LIKE 'model\\_%'
                       AND (CAST(:k AS BIGINT) IS NULL OR product_key = :k) ORDER BY product_key, month""")
CYCLE_SQL = text("""SELECT product_key, challenger, challenger_value, served_value, served_method, bin
                    FROM forecast_challenger WHERE kind = 'cycle' AND challenger LIKE 'model\\_%' AND month = :m
                    AND (CAST(:k AS BIGINT) IS NULL OR product_key = :k)""")
ACTUALS_SQL = text("""SELECT product_key, left(calendar_month::text, 7) AS month, SUM(quantity_sold) AS q, COUNT(quantity_sold) AS n
                      FROM unilever_sku_demand_fact_real WHERE NOT COALESCE(is_demo, false) AND product_key = ANY(:keys)
                      GROUP BY 1, 2""")


def _actuals(db: Session, keys: list[int]) -> dict[int, dict[str, float | None]]:
    """{product: {month: pieces sold}}; a month whose rows are all blank is None (not scored)."""
    out: dict[int, dict[str, float | None]] = {}
    if not keys:
        return out
    for r in db.execute(ACTUALS_SQL, {"keys": keys}).mappings().all():
        out.setdefault(int(r["product_key"]), {})[r["month"]] = float(r["q"]) if r["n"] else None
    return out


def _sold(series: dict[str, float | None], month: str) -> float | None:
    """As the as-served backtest reads a month: no row = 0, blank = None, net returns = 0 sold."""
    if month not in series:
        return 0.0
    v = series[month]
    return None if v is None else max(v, 0.0)


def _mase_scale(series: dict[str, float | None], before: str) -> float | None:
    """Mean |y_t - y_(t-1)| over the product's consecutive months before `before`, from its first sale; months with no row are 0."""
    months = sorted(m for m, v in series.items() if m < before and v is not None and v > 0)
    if not months:
        return None
    y, m = [], months[0]
    while m < before:
        y.append(_sold(series, m))
        yy, mm = int(m[:4]), int(m[5:7]) + 1
        m = f"{yy + (mm > 12)}-{(mm - 1) % 12 + 1:02d}"
    diffs = [abs(b - a) for a, b in zip(y, y[1:]) if a is not None and b is not None]
    scale = sum(diffs) / len(diffs) if diffs else None
    return scale if scale and scale > 0 else None


def _zero_months(tested: list[str], series: dict) -> list[str]:
    """The tested months that sold nothing: a miss as a share of zero sales is not defined (MAPE)."""
    return [m for m in tested if _sold(series, m) == 0]


def _mape_reason(zero: list[str]) -> str | None:
    if not zero:
        return None
    named = ", ".join(_month_text(m) for m in zero[:3]) + (f" and {len(zero) - 3} more" if len(zero) > 3 else "")
    return f"MAPE is not defined: nothing sold in {named}, and a miss cannot be taken as a share of no sales."


def _scores(points: list[tuple[str, float]], series: dict, scale: float | None, zero: list[str] | None = None) -> dict:
    scored = [(f, _sold(series, m)) for m, f in points if _sold(series, m) is not None]
    sold = sum(a for _, a in scored)
    miss = sum(abs(f - a) for f, a in scored)
    zero = [m for m, _ in points if _sold(series, m) == 0] if zero is None else zero
    mape = sum(abs(f - a) / a for f, a in scored) / len(scored) if scored and not zero and all(a > 0 for _, a in scored) else None
    return {"mape": None if mape is None else round(mape, 6), "mape_reason": _mape_reason(zero),
            "wape": round(miss / sold, 6) if sold > 0 else None,
            "mase": round((miss / len(scored)) / scale, 6) if scored and scale else None, "months_scored": len(scored)}


def _previous(month: str) -> str:
    y, m = int(month[:4]), int(month[5:7]) - 1
    return f"{y - (m == 0)}-{(m or 12):02d}"


def _repeat_last_month(tested: list[str], series: dict) -> list[tuple[str, float]]:
    """"Repeat last month": the month before's sales as the forecast, from the product's first sale on."""
    first = min((m for m, v in series.items() if v is not None and v > 0), default=None)
    out = [(m, _sold(series, _previous(m))) for m in tested if first is not None and _previous(m) >= first]
    return [(m, v) for m, v in out if v is not None]


def served_label(chosen: str | None, bins: set) -> str:
    """The name of the served line, with the model of the product's history band."""
    if chosen == "ma3":
        return "Forecast served (the 3-month average)"
    if chosen == "xgb_ma3_avg" and "medium" in bins:        # TSB served some of the tested months too: say so
        return "Forecast served (XGBoost+MA3; TSB or the 3-month average when history was shorter)"
    if chosen in SHORT:
        return f"Forecast served ({SHORT[chosen]}, or the 3-month average when history was too short)"
    return "Forecast served"


def _min_history_note(bins_below: tuple, need: int, rows: list[dict], tested: list[str]) -> str | None:
    """`tested`: the months this product was forecast in the run (any model's row); a month outside them is not a gap."""
    have = {r["month"] for r in rows}
    missing = [m for m in tested if m not in have]
    below = [r["month"] for r in rows if r["bin"] in bins_below]
    notes = []
    if missing:
        notes.append("not enough history to run" + ("" if len(missing) == len(tested) else f" in {len(missing)} of {len(tested)} months"))
    if below:
        notes.append(f"below this model's minimum history (needs {need} months)"
                     + ("" if len(below) == len(rows) else f" in {len(below)} of {len(rows)} months"))
    return "; ".join(notes) or None


def _product_lines(rows: list[dict], series: dict, window: list[str]) -> dict:
    scale = _mase_scale(series, window[0]) if window else None
    tested = sorted({r["month"] for r in rows})
    zero = _zero_months(tested, series)
    served_pts = sorted({(r["month"], float(r["served_value"])) for r in rows})
    # last_month dates every score object before the cycle month, so a scored window that ends before a generated month keeps
    # its figures (backend/practice_copy._stands); the tested months are real months only (generated rows are never read here).
    dated = {"first_month": window[0], "last_month": window[-1]} if window else {}
    lines = []
    for cid, method, label, need, bins_below in MODELS:
        mine = [r for r in rows if r["challenger"] == cid]
        pts = [(r["month"], float(r["challenger_value"])) for r in mine]
        lines.append({"model": method, "label": label, "points": [{"month": m, "value": v} for m, v in pts],
                      **_scores(pts, series, scale, zero), **dated, "needs_months": need,
                      "note": _min_history_note(bins_below, need, mine, tested)})
    naive_pts = _repeat_last_month(tested, series)
    return {"served": {"label": DEFAULT_LABEL, "points": [{"month": m, "value": v} for m, v in served_pts],
                       **_scores(served_pts, series, scale, zero), **dated},
            "naive": {"points": [{"month": m, "value": v} for m, v in naive_pts], **_scores(naive_pts, series, scale, zero), **dated},
            "actuals": [{"month": m, "value": _sold(series, m)} for m in tested],
            "lines": lines, "mase_scale": scale, "tested_months": len(tested), "window_months": len(window),
            "tested_note": (None if len(tested) == len(window) else
                            f"This product was forecast in {len(tested)} of the {len(window)} tested months; the others are not scored.")}


_OVERALL: dict = {}


def overall(db: Session, month: str) -> dict:
    """Head to head on MAPE (2026-12-04): for each other model, over the cycle's forecast products with stored backtests whose
    model by history length (the cycle's band) is not that model, in how many that model by history length had the
    lower MAPE over the tested months. Each model's own stored line; a product counts only where both have a MAPE, and a
    product with a tested month that sold nothing has none (counted in left_out_zero). Kept for 10 minutes per month."""
    hit = _OVERALL.get(month)
    if hit and time.time() - hit[0] < 600:
        return hit[1]
    cyc = db.execute(CYCLE_SQL, {"m": f"{month}-01", "k": None}).mappings().all()
    band = {int(r["product_key"]): r["bin"] for r in cyc}
    bt = [dict(r) for r in db.execute(BACKTEST_SQL, {"k": None}).mappings().all()]
    window = sorted({r["month"] for r in bt})
    keys = sorted(band)
    acts = _actuals(db, keys)
    tally = {m: {"wins": 0, "of": 0, "ties": 0} for _, m, _, _, _ in MODELS}
    compared = left_out_zero = 0
    for k in keys:
        rows = [r for r in bt if int(r["product_key"]) == k]
        if not rows:
            continue
        if _zero_months(sorted({r["month"] for r in rows}), acts.get(k, {})):
            left_out_zero += 1
            continue
        per = {ln["model"]: ln for ln in _product_lines(rows, acts.get(k, {}), window)["lines"]}
        chosen = per.get(RULE.get(band[k]))
        if chosen is None or chosen["mape"] is None:
            continue
        compared += 1
        for m, ln in per.items():
            if ln is chosen or ln["mape"] is None:
                continue
            tally[m]["of"] += 1
            tally[m]["wins"] += chosen["mape"] < ln["mape"]
            tally[m]["ties"] += chosen["mape"] == ln["mape"]
    out = {"head_to_head": [{"model": m, "label": SHORT[m], **tally[m]} for _, m, _, _, _ in MODELS if tally[m]["of"]],
           "products_compared": compared, "left_out_zero": left_out_zero, "forecast_products": len(keys), "band_month": month,
           "measure": "MAPE", "months": [window[0], window[-1]] if window else None}
    _OVERALL[month] = (time.time(), out)
    return out


def overall_line(o: dict) -> str | None:
    """"Across all products: the model chosen by history length had a lower error (MAPE) than MA3 in W of N products, ..." """
    if not o.get("head_to_head") or not o.get("months"):
        return None
    parts = [f"than {h['label']} in {h['wins']} of {h['of']} products" + (f" (tied in {h['ties']})" if h["ties"] else "")
             for h in o["head_to_head"]]
    line = (f"Across all products: the model chosen by history length had a lower error (MAPE) {'; '.join(parts)} "
            f"({_month_text(o['months'][0])} – {_month_text(o['months'][1])}, forecasts made before each month).")
    left = o.get("left_out_zero")
    if left:
        line += (f" {left} {'product' if left == 1 else 'products'} with a tested month that sold nothing "
                 f"{'is' if left == 1 else 'are'} left out: MAPE is not defined there.")
    return line


def overall_note(o: dict) -> str | None:
    """Under the line: which band, and which products each count covers."""
    if not o.get("head_to_head") or not o.get("band_month"):
        return None
    note = (f"History band as of the {_month_text(o['band_month'])} forecast: in an earlier month a product may have been "
            "in another band, or served the 3-month average as a fallback. Each count leaves out the products whose model by "
            "history length is that model, and those with no tested months to compare.")
    return note


def _month_text(ym: str) -> str:
    return ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][int(ym[5:7]) - 1] + f" {ym[:4]}"


def block(db: Session, product_key: int, newest: dict | None) -> dict:
    """The other_models block. `newest`: the product's newest Forecast_Result row (forecast_date, status, model_params)."""
    if not newest or newest.get("status") != "ok":
        out = {"available": False, "label": DEFAULT_LABEL,
               "reason": "No forecast for this product this month, so there is nothing to compare."}
        # No forecast this month, but it may still have tested months: the page's tested zone and tiles show them.
        bt = [dict(r) for r in db.execute(BACKTEST_SQL, {"k": product_key}).mappings().all()]
        if bt:
            window = sorted({r["month"] for r in db.execute(BACKTEST_SQL, {"k": None}).mappings().all()})
            tested = _product_lines(bt, _actuals(db, [product_key]).get(product_key, {}), window)
            last_bin = max(bt, key=lambda r: r["month"])["bin"]
            out.update({**tested, "lines": [], "window": [window[0], window[-1]],
                        "served_label": served_label(RULE.get(last_bin), {r["bin"] for r in bt})})
        return out
    month = str(newest["forecast_date"])[:7]
    params = newest.get("model_params") or {}
    bt = [dict(r) for r in db.execute(BACKTEST_SQL, {"k": product_key}).mappings().all()]
    cyc = db.execute(CYCLE_SQL, {"m": f"{month}-01", "k": product_key}).mappings().all()
    o = overall(db, month)
    if not bt and not cyc:
        return {"available": False, "label": DEFAULT_LABEL, "month": month, "overall_line": overall_line(o), "overall_note": overall_note(o),
                "reason": "The other models have not been computed for this month yet."}
    window = sorted({r["month"] for r in db.execute(BACKTEST_SQL, {"k": None}).mappings().all()}) if bt else []
    acts = _actuals(db, [product_key]).get(product_key, {})
    bin_name = params.get("bin") or (cyc[0]["bin"] if cyc else None)
    served_method = cyc[0]["served_method"] if cyc else params.get("method")
    nxt = {r["challenger"]: float(r["challenger_value"]) for r in cyc}
    tested = _product_lines(bt, acts, window) if bt else {"served": None, "lines": [], "mase_scale": None}
    if not bt:
        tested["note"] = "No tested months for this product (it was not forecast in them), so there is no line to compare."
    tested["served_label"] = served_label(RULE.get(bin_name), {r["bin"] for r in bt})
    sales_months = params.get("sales_months")
    for ln in tested["lines"]:
        # Too short for this model today: it is named, not drawn ("not eligible: needs N months").
        eligible = bin_name not in next(below for _, m, _, _, below in MODELS if m == ln["model"])
        if sales_months is not None:
            eligible = sales_months >= ln["needs_months"]
        ln["eligible"] = eligible
        ln["not_eligible_text"] = None if eligible else f"not eligible: needs {ln['needs_months']} months"
        ln["next_month_value"] = nxt.get(f"model_{ln['model']}")
        ln["used"] = ln["model"] == served_method
        ln["chosen_by_history"] = ln["model"] == RULE.get(bin_name)
    return {
        "available": True, "label": DEFAULT_LABEL, "month": month, "history_band": bin_name,
        "sales_months": params.get("sales_months"), "band_text": BAND.get(bin_name),
        "chosen_model": RULE.get(bin_name), "chosen_label": LABEL.get(RULE.get(bin_name)), "served_method": served_method,
        "fallback": bool(params.get("backup_fired")), "window": [window[0], window[-1]] if window else None, **tested,
        "overall": o, "overall_line": overall_line(o), "overall_note": overall_note(o),
        "basis": "Each line is the model's own one-step forecast, made before each month from the months before it, with the product's "
                 "calendar factor; nothing adjusted afterwards. MAPE: each month's miss as a share of that month's sales, averaged. "
                 "MASE: the average miss over the average month-to-month change in this product's sales before the tested months "
                 "(below 1 = smaller than that change).",
    }
