"""backend.summary_v2 - the figures behind the rebuilt Summary page (2026-11-30, for Audrey's redesign; docs/API_SUMMARY_V2.md).

The story is pieces: what SSM should hold against what it holds. Two readers, both over ANY range the user picks:

  comparison(...)   a range's sales and stock against the previous period of equal length and the same months a year earlier,
                    with the change against each (absolute and %), at total, category or product level, in pieces (default) or pesos.
  stock_lines(...)  per planning month: the stock on hand at that month's opening count, SSM's 3-week rule in pieces, and the
                    DSD target stock, at total, category or product level.

Rules kept here, so the page never has to:
  - Every number is an object {value, unit, period, reason}; a pesos value also names its price basis. A value that cannot be computed
    is null with a reason code from REASONS, never 0. A real zero (a Unilever product that sold nothing inside its own selling life,
    or a product missing from a stock count that was taken: Unilever's count omits zero stock) is 0 with its reason said.
  - Real rows only (mart.*_real views, data_kind = 'real'): the same filter every other dashboard reader uses (backend/marts._kind_filter).
  - Nothing is recomputed: sales and stock come from the marts, the target and the plan's forecast from mart.planning_mart, a past
    month's forecast from the as-served backtest stored in mart.accuracy_mart. No forecast runs inside a request.
  - Del Monte has no product-level pieces anywhere (the Sales Register is invoice-level; the sell-out is by category): pesos by
    category only, and a month in which no category reported is not_collected.

Nothing here is imported by the month load, so the load's attestation (docs/MONTH_LOAD_REHEARSAL.json) does not depend on it.
"""
from __future__ import annotations

from collections import defaultdict

from sqlalchemy import text
from sqlalchemy.orm import Session

from analytics.params import POLICY_COVER_WEEKS, WEEKS_PER_MONTH
from backend import three_week_rule
from backend.marts import PESOS_BASIS_LABEL, month_add, month_label, range_label

MAX_MONTHS = 60
PIECES, PESOS = "pieces", "PHP"

REASONS = {
    "outside_data": "The whole period lies outside the months that have data.",
    "partly_outside_data": "Part of the period lies outside the months that have data, so a total would be incomplete.",
    "not_collected": "Del Monte: no category reported sales in at least one month of the period (a collection gap, not a zero).",
    "category_absent": "Del Monte: this category reported nothing in at least one collected month of the period.",
    "outside_product_lifespan": "The product was not on sale in this period (before its first or after its last recorded sale).",
    "no_sale": "A real zero: the product sold nothing in this period, inside its own selling life.",
    "blank_capture": "Every sales row of this product in the period has a blank quantity: excluded, never read as zero.",
    "no_stock_count": "No stock count exists for this month.",
    "not_in_count": "A real zero: the count was taken and this product was not in it (Unilever's count lists no zero-stock item).",
    "fewer_than_two_counts": "The range holds fewer than two stock counts, so there is no change inside it (use the previous-period comparison).",
    "no_pack_size": "The product has no pack size on file, so its cases cannot be turned into pieces.",
    "base_is_zero": "The comparison value is zero, so a percentage change is undefined.",
    "comparison_missing": "One side of the comparison is null, so there is no change to report.",
    "no_stored_forecast": "No forecast is stored for this product and month (not in the order plan, nor in the as-served backtest).",
    "not_stored_for_this_month": "No order plan is stored for this month: the target stock exists only for the cycles the live plan holds.",
    "needs_lp_view": "Target stock is an order-plan figure: it needs the permission to view reorder recommendations.",
    "no_pieces_delmonte": "Del Monte has no product-level pieces in any source: its sales are recorded in pesos by category.",
    "no_product_forecast_delmonte": "Del Monte has no per-product forecast, so neither the 3-week rule in pieces nor a target stock exists.",
    "stock_not_by_category_delmonte": "Del Monte's stock count has no category, so stock cannot be split by category.",
    "combined_needs_both": "The combined figure needs both principals to have a value for this period.",
}

RULE_DEFINITION = (f"SSM's rule in pieces = {POLICY_COVER_WEEKS} weeks of the month's forecast demand: "
                   f"{POLICY_COVER_WEEKS} x forecast pieces / {WEEKS_PER_MONTH:.4f} weeks per month (365.25 / 12 / 7). The same definition as "
                   "the policy comparison (GET /policy-comparison, backend/routers/policy_comparison.py) and the pieces reading of the "
                   "Section 4.2.3.1.5 backtest. The forecast is the order plan's for a month the plan holds, otherwise the as-served backtest's "
                   "stored forecast for that month.")
TARGET_DEFINITION = ("DSD target stock = the order plan's target (order-up-to) level per product, as stored with the plan "
                     "(mart.planning_mart.target_stock = lp_recommendation.rop_i): the weekly forecast x (review + lead days) / 5 + safety stock.")
STOCK_DEFINITION = ("Stock on hand at the month's opening: the count taken at the start of the month (stored as the previous month's count; "
                    "its count date is given), cases x pack size + loose pieces.")


def months_between(start: str, end: str) -> list[str]:
    out, m = [], start
    while m <= end:
        out.append(m)
        m = month_add(m, 1)
    return out


def _num(v):
    return float(v) if v is not None else None


def value(v, unit: str, period: str | None, reason: str | None = None, basis: str | None = None) -> dict:
    out = {"value": None if v is None else round(float(v), 2), "unit": unit, "period": period, "reason": reason}
    if unit == PESOS:
        out["price_basis"] = basis
    return out


def change(cur: dict, base: dict) -> dict:
    a, b = cur["value"], base["value"]
    if a is None or b is None:
        return {"absolute": None, "pct": None, "unit": cur["unit"], "reason": "comparison_missing"}
    return {"absolute": round(a - b, 2), "pct": None if b == 0 else round((a - b) / abs(b) * 100, 1),
            "unit": cur["unit"], "reason": "base_is_zero" if b == 0 else None}


def _windows(start: str, end: str) -> dict:
    n = len(months_between(start, end))
    prev_end = month_add(start, -1)
    w = {"current": (start, end), "previous_period": (month_add(prev_end, -(n - 1)), prev_end),
         "year_earlier": (month_add(start, -12), month_add(end, -12))}
    return {k: {"start": s, "end": e, "label": range_label(s, e), "months": n} for k, (s, e) in w.items()}


def _coverage_reason(win: dict, months_with_data: set[str]) -> str | None:
    """None when every month of the window has data; outside_data when none does; partly_outside_data otherwise."""
    months = months_between(win["start"], win["end"])
    have = [m for m in months if m in months_with_data]
    if len(have) == len(months):
        return None
    return "outside_data" if not have else "partly_outside_data"


# ---------------------------------------------------------------------------------------------------------------- reads

SPAN_SQL = """
    SELECT period FROM mart.sales_mart_real
    WHERE principal = :p AND in_principal_total AND level = :level GROUP BY period
"""
STOCK_COUNTS_SQL = """
    SELECT period, count_date, pesos, pieces, pesos_basis, products FROM mart.inventory_count
    WHERE principal = :p AND data_kind = 'real'
"""
UNILEVER_SALES_SQL = """
    SELECT s.product_key, pd.sku_code, pd.product_name, COALESCE(pd.category_path, 'UNCLASSIFIED') AS category,
           MIN(s.period) AS first_period, MAX(s.period) AS last_period,
           SUM(s.pieces) FILTER (WHERE s.period BETWEEN :cs AND :ce) AS cur_pieces,
           SUM(s.pesos)  FILTER (WHERE s.period BETWEEN :cs AND :ce) AS cur_pesos,
           COUNT(*)      FILTER (WHERE s.period BETWEEN :cs AND :ce) AS cur_rows,
           SUM(s.pieces) FILTER (WHERE s.period BETWEEN :ps AND :pe) AS prev_pieces,
           SUM(s.pesos)  FILTER (WHERE s.period BETWEEN :ps AND :pe) AS prev_pesos,
           COUNT(*)      FILTER (WHERE s.period BETWEEN :ps AND :pe) AS prev_rows,
           SUM(s.pieces) FILTER (WHERE s.period BETWEEN :ys AND :ye) AS year_pieces,
           SUM(s.pesos)  FILTER (WHERE s.period BETWEEN :ys AND :ye) AS year_pesos,
           COUNT(*)      FILTER (WHERE s.period BETWEEN :ys AND :ye) AS year_rows
    FROM mart.sales_mart_real s JOIN product_dimension pd ON pd.product_key = s.product_key
    WHERE s.principal = 'unilever' AND s.level = 'product' AND s.in_principal_total
    GROUP BY s.product_key, pd.sku_code, pd.product_name, pd.category_path
"""
DELMONTE_SALES_SQL = """
    SELECT category_path AS category, period, SUM(pesos) AS pesos
    FROM mart.sales_mart_real
    WHERE principal = 'delmonte' AND level = 'category' AND in_principal_total AND period BETWEEN :lo AND :hi
    GROUP BY category_path, period
"""
UNILEVER_STOCK_SQL = """
    SELECT im.product_key, pd.sku_code, pd.product_name, COALESCE(pd.category_path, 'UNCLASSIFIED') AS category,
           im.period, SUM(im.pieces) AS pieces, SUM(im.pesos) AS pesos, BOOL_OR(im.pieces IS NULL) AS pieces_missing
    FROM mart.inventory_mart_real im JOIN product_dimension pd ON pd.product_key = im.product_key
    WHERE im.principal = 'unilever' AND im.period = ANY(:periods)
    GROUP BY im.product_key, pd.sku_code, pd.product_name, pd.category_path, im.period
"""
PLAN_POPULATION_SQL = """
    SELECT pm.planning_cycle_date::text AS cycle, MAX(pm.lp_run_key) AS lp_run_key
    FROM mart.planning_mart pm
    WHERE pm.principal = 'unilever' AND pm.lp_run_key IS NOT NULL
    GROUP BY pm.planning_cycle_date ORDER BY pm.planning_cycle_date DESC LIMIT 1
"""
PLAN_ROWS_SQL = """
    SELECT to_char(pm.planning_cycle_date, 'YYYY-MM') AS month, pm.product_key, pm.forecast_pieces, pm.target_stock, pm.safety_stock,
           pm.opening_period, pm.opening_count_date::text AS opening_count_date, pm.lp_run_key
    FROM mart.planning_mart pm
    WHERE pm.principal = 'unilever' AND pm.lp_run_key IS NOT NULL AND to_char(pm.planning_cycle_date, 'YYYY-MM') = ANY(:months)
"""
POPULATION_PRODUCTS_SQL = """
    SELECT pm.product_key, pd.sku_code, pd.product_name, COALESCE(pd.category_path, 'UNCLASSIFIED') AS category
    FROM mart.planning_mart pm JOIN product_dimension pd ON pd.product_key = pm.product_key
    WHERE pm.principal = 'unilever' AND pm.lp_run_key IS NOT NULL AND pm.planning_cycle_date = CAST(:cycle AS date)
"""
BACKTEST_RUN_SQL = """
    SELECT run_id, label FROM mart.forecast_run
    WHERE kind = 'backtest_recreated' AND label LIKE 'as-served backtest%' AND label LIKE '%calendar-adjusted%'
    ORDER BY run_id DESC LIMIT 1
"""
BACKTEST_FORECAST_SQL = """
    SELECT month, product_key, forecast_pieces FROM mart.accuracy_mart
    WHERE run_id = :run AND principal = 'unilever' AND month = ANY(:months) AND product_key = ANY(:keys)
"""


def _rows(db: Session, sql: str, **params) -> list[dict]:
    return [dict(r) for r in db.execute(text(sql), params).mappings().all()]


def _basis_label(db: Session, principal: str) -> str:
    codes = [r["pesos_basis"] for r in _rows(db, "SELECT DISTINCT pesos_basis FROM mart.sales_mart_real WHERE principal = :p AND in_principal_total "
                                             "AND pesos_basis IS NOT NULL", p=principal)]
    labels = sorted({PESOS_BASIS_LABEL.get(c, c) for c in codes})
    return " / ".join(labels) if labels else "as recorded"


def data_span(db: Session, principal: str) -> dict:
    level = "product" if principal == "unilever" else "category"
    sales = sorted(r["period"] for r in _rows(db, SPAN_SQL, p=principal, level=level))
    counts = sorted(r["period"] for r in _rows(db, STOCK_COUNTS_SQL, p=principal))
    return {"sales_months": set(sales), "stock_months": set(counts),
            "sales": {"first": sales[0] if sales else None, "last": sales[-1] if sales else None, "months": len(sales)},
            "stock_counts": {"first": counts[0] if counts else None, "last": counts[-1] if counts else None, "months": len(counts)}}


# ---------------------------------------------------------------------------------------------------------------- comparison

def _unilever_product_side(r: dict, prefix: str, win: dict, window_reason: str | None, unit: str):
    """(value or None, reason) for one product and one window, in the backend/series_gaps vocabulary."""
    if window_reason:
        return None, window_reason
    rows = r.get(f"{prefix}_rows") or 0
    v = r.get(f"{prefix}_{'pieces' if unit == PIECES else 'pesos'}")
    if rows and v is None:
        return None, "blank_capture"
    if rows:
        return float(v), None
    if r["last_period"] < win["start"] or r["first_period"] > win["end"]:
        return None, "outside_product_lifespan"
    return 0.0, "no_sale"


def _row(key: str, label: str, population: str, sides: dict, unit: str, wins: dict, basis: str | None, extra: dict | None = None) -> dict:
    vals = {k: value(sides[k][0], unit, wins[k]["label"], sides[k][1], basis) for k in ("current", "previous_period", "year_earlier")}
    return {"key": key, "label": label, "population": population, **(extra or {}), **vals,
            "change_vs_previous_period": change(vals["current"], vals["previous_period"]),
            "change_vs_year_earlier": change(vals["current"], vals["year_earlier"])}


def _sum_sides(items: list[dict], window_reasons: dict) -> dict:
    """A group's total per window: the sum of its members' values; null when the window is outside the data or no member has a value."""
    out = {}
    for k in ("current", "previous_period", "year_earlier"):
        if window_reasons[k]:
            out[k] = (None, window_reasons[k])
            continue
        vals = [i[k][0] for i in items if i[k][0] is not None]
        out[k] = (sum(vals), None) if vals else (None, "outside_product_lifespan")
    return out


def _unilever_sales(db: Session, wins: dict, span: dict, unit: str, level: str, sku: str | None, category: str | None, basis: str | None,
                    limit: int | None = None) -> dict:
    reasons = {k: _coverage_reason(w, span["sales_months"]) for k, w in wins.items()}
    rows = _rows(db, UNILEVER_SALES_SQL, cs=wins["current"]["start"], ce=wins["current"]["end"], ps=wins["previous_period"]["start"],
                 pe=wins["previous_period"]["end"], ys=wins["year_earlier"]["start"], ye=wins["year_earlier"]["end"])
    if sku:
        rows = [r for r in rows if r["sku_code"] == sku]
    if category:
        rows = [r for r in rows if r["category"] == category]
    items = []
    for r in rows:
        sides = {k: _unilever_product_side(r, {"current": "cur", "previous_period": "prev", "year_earlier": "year"}[k], wins[k], reasons[k], unit)
                 for k in wins}
        items.append({"r": r, **sides})
    on_sale = [i for i in items if i["current"][1] != "outside_product_lifespan"]
    pop = f"{len(on_sale)} Unilever products on sale in {wins['current']['label']}" + (f" (product {sku})" if sku else "") + (f" (category {category})" if category else "")
    out_rows = []
    if level == "total":
        out_rows.append(_row("total", "All Unilever products" if not (sku or category) else (sku or category), pop, _sum_sides(items, reasons), unit, wins, basis))
    elif level == "category":
        groups = defaultdict(list)
        for i in items:
            groups[i["r"]["category"]].append(i)
        for cat, members in sorted(groups.items()):
            n = sum(1 for m in members if m["current"][1] != "outside_product_lifespan")
            out_rows.append(_row(cat, cat, f"{n} products of {cat} on sale in {wins['current']['label']}", _sum_sides(members, reasons), unit, wins, basis))
    else:
        # A product not on sale in any of the three periods says nothing here: left out (it only made the answer longer).
        shown = [i for i in items if any(i[k][0] is not None for k in wins)]
        for i in sorted(shown, key=lambda i: -(i["current"][0] or 0))[:limit]:
            r = i["r"]
            out_rows.append(_row(r["sku_code"], r["product_name"], "one product", {k: i[k] for k in wins}, unit, wins, basis,
                                 {"product_key": int(r["product_key"]), "sku_code": r["sku_code"], "category": r["category"]}))
    return {"metric": "sales", "what": f"Sales over the period ({'pieces sold' if unit == PIECES else 'pesos'}), real rows only",
            "unit": unit, "price_basis": basis, "rows": out_rows}


def _count_side(counts: dict, period: str) -> tuple:
    return (counts[period], None) if period in counts else (None, "no_stock_count")


def _unilever_stock(db: Session, wins: dict, span: dict, unit: str, level: str, sku: str | None, category: str | None,
                    limit: int | None = None) -> list[dict]:
    """Stock at each window's end (the count of its last month), and the change from the first to the last count inside the range."""
    counts = {r["period"]: r for r in _rows(db, STOCK_COUNTS_SQL, p="unilever")}
    cur = wins["current"]
    inside = [m for m in months_between(cur["start"], cur["end"]) if m in counts]
    ends = {k: w["end"] for k, w in wins.items()}
    periods = sorted(set(ends.values()) | set(inside[:1] + inside[-1:]))
    stock = _rows(db, UNILEVER_STOCK_SQL, periods=periods)
    basis_code = next((counts[p]["pesos_basis"] for p in periods if p in counts and counts[p]["pesos_basis"]), "last_purchase_price")
    basis = PESOS_BASIS_LABEL.get(basis_code, basis_code) + ", an estimate" if unit == PESOS else None
    field = "pieces" if unit == PIECES else "pesos"
    by_product = defaultdict(dict)
    meta = {}
    for r in stock:
        by_product[r["product_key"]][r["period"]] = r
        meta[r["product_key"]] = r
    if sku:
        meta = {k: v for k, v in meta.items() if v["sku_code"] == sku}
    if category:
        meta = {k: v for k, v in meta.items() if v["category"] == category}

    def product_value(pk: int, period: str) -> tuple:
        if period not in counts:
            return None, "no_stock_count"
        r = by_product[pk].get(period)
        if r is None:
            return 0.0, "not_in_count"
        if unit == PIECES and r["pieces_missing"]:
            return None, "no_pack_size"
        return _num(r[field]), None

    def total_value(period: str, keys) -> tuple:
        if period not in counts:
            return None, "no_stock_count"
        if not (sku or category):
            v = counts[period][field]
            return (_num(v), None) if v is not None else (None, "no_pack_size")
        vals = [product_value(k, period) for k in keys]
        got = [v for v, _ in vals if v is not None]
        return (sum(got), None) if got else (None, "no_pack_size")

    def label(period: str) -> str:
        c = counts.get(period)
        return f"count of {month_label(period)}" + (f", taken {c['count_date']}" if c and c.get("count_date") else "")

    swins = {k: {**w, "label": label(w["end"])} for k, w in wins.items()}
    first, last = (inside[0], inside[-1]) if len(inside) >= 2 else (None, None)

    def end_sides(fn) -> dict:
        return {k: fn(ends[k]) for k in wins}

    def within(fn) -> dict:
        if not first:
            why = "fewer_than_two_counts" if inside else "no_stock_count"
            empty = value(None, unit, None, why, basis)
            return {"first": empty, "last": empty, "change": {"absolute": None, "pct": None, "unit": unit, "reason": "comparison_missing"}}
        fa, fb = fn(first), fn(last)
        va, vb = value(fa[0], unit, label(first), fa[1], basis), value(fb[0], unit, label(last), fb[1], basis)
        return {"first": va, "last": vb, "change": change(vb, va)}

    groups: dict[str, list[int]] = defaultdict(list)
    for pk, m in meta.items():
        groups[m["category"]].append(pk)
    end_rows, within_rows = [], []
    if level == "total":
        keys = list(meta)
        pop = "Unilever products in the stock count" + (f" (product {sku})" if sku else "") + (f" (category {category})" if category else "")
        end_rows.append(_row("total", "All Unilever stock" if not (sku or category) else (sku or category), pop,
                             end_sides(lambda p: total_value(p, keys)), unit, swins, basis))
        within_rows.append({"key": "total", "label": "All Unilever stock", "population": pop, **within(lambda p: total_value(p, keys))})
    elif level == "category":
        for cat, keys in sorted(groups.items()):
            sides = end_sides(lambda p, ks=keys: _group(product_value, ks, p, counts))
            end_rows.append(_row(cat, cat, f"{len(keys)} products of {cat} counted in one of these months", sides, unit, swins, basis))
            within_rows.append({"key": cat, "label": cat, "population": f"{len(keys)} products of {cat}",
                                **within(lambda p, ks=keys: _group(product_value, ks, p, counts))})
    else:
        ranked = sorted(meta.items(), key=lambda kv: (-(product_value(kv[0], ends["current"])[0] or 0), kv[1]["sku_code"]))
        for pk, m in ranked[:limit]:
            extra = {"product_key": int(pk), "sku_code": m["sku_code"], "category": m["category"]}
            end_rows.append(_row(m["sku_code"], m["product_name"], "one product", end_sides(lambda p, k=pk: product_value(k, p)), unit, swins, basis, extra))
            within_rows.append({"key": m["sku_code"], "label": m["product_name"], "population": "one product", **extra,
                                **within(lambda p, k=pk: product_value(k, p))})
    return [
        {"metric": "stock_on_hand_at_period_end", "what": "Stock on hand at the count of each period's last month", "unit": unit,
         "price_basis": basis, "rows": end_rows},
        {"metric": "stock_change_within_range", "what": "Stock at the range's first count against its last count (the Sales & stock card's "
         "'stock value up/down X% from <first> to <last>')", "unit": unit, "price_basis": basis, "rows": within_rows},
    ]


def _group(product_value, keys, period, counts) -> tuple:
    if period not in counts:
        return None, "no_stock_count"
    vals = [product_value(k, period) for k in keys]
    got = [v for v, _ in vals if v is not None]
    return (sum(got), None) if got else (None, "no_pack_size")


def _delmonte(db: Session, wins: dict, span: dict, level: str, category: str | None) -> list[dict]:
    lo = min(w["start"] for w in wins.values())
    hi = max(w["end"] for w in wins.values())
    rows = _rows(db, DELMONTE_SALES_SQL, lo=lo, hi=hi)
    basis = _basis_label(db, "delmonte")
    collected = span["sales_months"]
    by_cat = defaultdict(dict)
    for r in rows:
        by_cat[r["category"]][r["period"]] = _num(r["pesos"])

    def window_reason(w) -> str | None:
        months = months_between(w["start"], w["end"])
        if all(m in collected for m in months):
            return None
        first, last = span["sales"]["first"], span["sales"]["last"]
        if first and (w["end"] < first or w["start"] > last):
            return "outside_data"
        inside = [m for m in months if first and first <= m <= last]
        return "not_collected" if len(inside) == len(months) else "partly_outside_data"

    reasons = {k: window_reason(w) for k, w in wins.items()}

    def cat_side(cat: str, k: str) -> tuple:
        if reasons[k]:
            return None, reasons[k]
        months = months_between(wins[k]["start"], wins[k]["end"])
        vals = [by_cat[cat].get(m) for m in months]
        if any(v is None for v in vals):
            return None, "category_absent"
        return sum(vals), None

    def total_side(k: str) -> tuple:
        if reasons[k]:
            return None, reasons[k]
        months = months_between(wins[k]["start"], wins[k]["end"])
        return sum(v for c in by_cat.values() for m, v in c.items() if m in months and v is not None), None

    out_rows = []
    if level == "total" and not category:
        out_rows.append(_row("total", "All Del Monte categories", "every Del Monte category that reported in the period",
                             {k: total_side(k) for k in wins}, PESOS, wins, basis))
    else:
        cats = [category] if category else sorted(c for c in by_cat if any(wins["current"]["start"] <= m <= wins["current"]["end"] for m in by_cat[c]))
        for cat in cats:
            out_rows.append(_row(cat, cat, "one Del Monte category", {k: cat_side(cat, k) for k in wins}, PESOS, wins, basis))
    counts = {r["period"]: r for r in _rows(db, STOCK_COUNTS_SQL, p="delmonte")}
    sbasis = PESOS_BASIS_LABEL.get(next((c["pesos_basis"] for c in counts.values() if c["pesos_basis"]), "last_purchase_price"), "at last purchase price") + ", an estimate"
    swins = {k: {**w, "label": f"count of {month_label(w['end'])}"} for k, w in wins.items()}
    stock_rows = [_row("total", "All Del Monte stock", "Del Monte products in the stock count",
                       {k: _count_side({p: _num(c["pesos"]) for p, c in counts.items()}, w["end"]) for k, w in wins.items()}, PESOS, swins, sbasis)]
    if level != "total" or category:
        stock_rows = [{"key": "by_category", "label": "Del Monte stock by category", "population": None, "reason": "stock_not_by_category_delmonte"}]
    return [{"metric": "sales", "what": "Sales over the period, pesos by category", "unit": PESOS, "price_basis": basis, "rows": out_rows},
            {"metric": "stock_on_hand_at_period_end", "what": "Stock on hand at the count of each period's last month", "unit": PESOS,
             "price_basis": sbasis, "rows": stock_rows}]


def comparison(db: Session, start: str, end: str, principal: str, unit: str = PIECES, level: str = "total",
               sku: str | None = None, category: str | None = None, limit: int | None = None) -> dict:
    wins = _windows(start, end)
    head = {"principal": principal, "level": level, "range": wins["current"], "previous_period": wins["previous_period"],
            "year_earlier": wins["year_earlier"], "reasons": REASONS}
    if principal == "unilever":
        span = data_span(db, "unilever")
        basis = _basis_label(db, "unilever") if unit == PESOS else None
        metrics = [_unilever_sales(db, wins, span, unit, level, sku, category, basis, limit),
                   *_unilever_stock(db, wins, span, unit, level, sku, category, limit)]
        return {**head, "unit": unit, "limit": limit if level == "product" else None, "data_span": {"sales": span["sales"], "stock_counts": span["stock_counts"]},
                "product_level": {"available": True}, "metrics": metrics}
    if principal == "delmonte":
        span = data_span(db, "delmonte")
        metrics = _delmonte(db, wins, span, "category" if level == "product" else level, category)
        return {**head, "unit": PESOS, "unit_requested": unit,
                "unit_note": "Del Monte is served in pesos only" + ("" if unit == PESOS else ": pieces were asked for, and none exist"),
                "pieces_available": False, "pieces_reason": "no_pieces_delmonte",
                "product_level": {"available": False, "reason": "no_pieces_delmonte"},
                "data_span": {"sales": span["sales"], "stock_counts": span["stock_counts"]}, "metrics": metrics}
    # all: total level only, pesos only, each principal beside the combined figure
    u = comparison(db, start, end, "unilever", PESOS, "total")
    d = comparison(db, start, end, "delmonte", PESOS, "total")
    combined = []
    for mu in u["metrics"]:
        md = next((m for m in d["metrics"] if m["metric"] == mu["metric"]), None)
        if not md or mu["metric"] == "stock_change_within_range":
            continue
        ru, rd = mu["rows"][0], md["rows"][0]
        sides = {}
        for k in ("current", "previous_period", "year_earlier"):
            a, b = ru[k]["value"], rd[k]["value"]
            sides[k] = (a + b, None) if a is not None and b is not None else (None, "combined_needs_both")
        labels = {k: {**wins[k], "label": ru[k]["period"]} for k in wins}     # the stock rows are dated by their count, not the range
        combined.append({"metric": mu["metric"], "unit": PESOS, "price_basis": f"Unilever: {mu['price_basis']}; Del Monte: {md['price_basis']}",
                         "rows": [_row("total", "Both principals", "Unilever and Del Monte", sides, PESOS, labels,
                                       f"Unilever: {mu['price_basis']}; Del Monte: {md['price_basis']}")]})
    return {**head, "unit": PESOS, "unit_requested": unit, "level": "total",
            "unit_note": "Both principals together are served in pesos only (Del Monte has no pieces)",
            "metrics": combined, "by_principal": {"unilever": u["metrics"], "delmonte": d["metrics"]}}


# ---------------------------------------------------------------------------------------------------------------- stock lines

def stock_lines(db: Session, start: str, end: str, principal: str, level: str = "total", sku: str | None = None,
                category: str | None = None, can_see_lp: bool = True) -> dict:
    months = months_between(start, end)
    head = {"principal": principal, "level": level, "range": {"start": start, "end": end, "label": range_label(start, end), "months": len(months)},
            "definitions": {"stock_on_hand": STOCK_DEFINITION, "rule_pieces": RULE_DEFINITION, "target_stock": TARGET_DEFINITION},
            "reasons": REASONS}
    if principal != "unilever":
        counts = {r["period"]: r for r in _rows(db, STOCK_COUNTS_SQL, p="delmonte")}
        series = []
        for m in months:
            cp = month_add(m, -1)
            c = counts.get(cp)
            series.append({"month": m, "label": month_label(m), "count_period": cp, "count_date": (c or {}).get("count_date") and str(c["count_date"]),
                           "stock_on_hand": value(_num(c["pesos"]) if c else None, PESOS, f"count of {month_label(cp)}", None if c else "no_stock_count",
                                                  "at last purchase price, an estimate"),
                           "rule": value(None, PIECES, month_label(m), "no_product_forecast_delmonte"),
                           "target_stock": value(None, PIECES, month_label(m), "no_product_forecast_delmonte")})
        return {**head, "unit": PESOS, "product_level_pieces": False, "pieces_reason": "no_pieces_delmonte",
                "level_served": "total", "level_note": None if level == "total" else "stock_not_by_category_delmonte",
                "population": "Del Monte products in the stock count", "series": [{"key": "total", "label": "All Del Monte stock", "months": series}]}

    pop_cycle = _rows(db, PLAN_POPULATION_SQL)
    if not pop_cycle:
        return {**head, "unit": PIECES, "population": None, "series": [], "reason": "not_stored_for_this_month"}
    cycle, run_key = pop_cycle[0]["cycle"], pop_cycle[0]["lp_run_key"]
    products = _rows(db, POPULATION_PRODUCTS_SQL, cycle=cycle)
    if sku:
        products = [p for p in products if p["sku_code"] == sku]
    if category:
        products = [p for p in products if p["category"] == category]
    keys = [int(p["product_key"]) for p in products]
    counts = {r["period"]: r for r in _rows(db, STOCK_COUNTS_SQL, p="unilever")}
    count_periods = [month_add(m, -1) for m in months]
    stock = defaultdict(dict)
    for r in _rows(db, UNILEVER_STOCK_SQL, periods=count_periods):
        stock[int(r["product_key"])][r["period"]] = r
    plan = defaultdict(dict)
    plan_months = set()
    for r in _rows(db, PLAN_ROWS_SQL, months=months):
        plan[int(r["product_key"])][r["month"]] = r
        plan_months.add(r["month"])
    run = _rows(db, BACKTEST_RUN_SQL)
    run_id = run[0]["run_id"] if run else None
    backtest = defaultdict(dict)
    if run_id is not None and keys:
        for r in _rows(db, BACKTEST_FORECAST_SQL, run=run_id, months=months, keys=keys):
            backtest[int(r["product_key"])][r["month"]] = _num(r["forecast_pieces"])

    def cell(pk: int, m: str) -> dict:
        cp = month_add(m, -1)
        if cp not in counts:
            s = (None, "no_stock_count")
        else:
            r = stock[pk].get(cp)
            s = (0.0, "not_in_count") if r is None else ((None, "no_pack_size") if r["pieces_missing"] else (_num(r["pieces"]), None))
        p = plan[pk].get(m)
        if p is not None and p["forecast_pieces"] is not None:
            f, fsrc = _num(p["forecast_pieces"]), f"order plan of {month_label(m)} (LP run {p['lp_run_key']})"
        elif backtest[pk].get(m) is not None:
            f, fsrc = backtest[pk][m], f"as-served backtest, forecast run {run_id}"
        else:
            f, fsrc = None, None
        rule = (three_week_rule.rule_from_forecast(f), None) if f is not None else (None, "no_stored_forecast")   # D2 (b)
        if not can_see_lp:
            t = (None, "needs_lp_view")
        elif p is not None and p["target_stock"] is not None:
            t = (_num(p["target_stock"]), None)
        else:
            t = (None, "not_stored_for_this_month")
        return {"stock": s, "rule": rule, "target": t, "forecast": f, "forecast_source": fsrc}

    def month_row(m: str, members: list[int]) -> dict:
        cells = [cell(pk, m) for pk in members]
        cp = month_add(m, -1)
        c = counts.get(cp)
        out = {"month": m, "label": month_label(m), "count_period": cp, "count_date": str(c["count_date"]) if c and c.get("count_date") else None,
               "products": len(members)}
        for field, name in (("stock", "stock_on_hand"), ("rule", "rule"), ("target", "target_stock")):
            got = [x[field][0] for x in cells if x[field][0] is not None]
            reasons = sorted({x[field][1] for x in cells if x[field][0] is None and x[field][1]})
            # One product: its own reason travels with its value (a not_in_count zero says so); a group says why it has no value.
            why = cells[0][field][1] if len(cells) == 1 else (None if got else (reasons[0] if reasons else None))
            v = value(sum(got) if got else None, PIECES, f"count of {month_label(cp)}" if field == "stock" else month_label(m), why)
            v["products_with_value"] = len(got)
            v["complete"] = len(got) == len(members)
            if got and len(got) < len(members):
                v["missing_reasons"] = reasons
            out[name] = v
        srcs = sorted({x["forecast_source"] for x in cells if x["forecast_source"]})
        out["rule"]["forecast_source"] = srcs
        out["target_stock"]["source"] = (f"order plan of {month_label(m)}" if m in plan_months else None)
        return out

    def series_for(key: str, label: str, members: list[int], extra: dict | None = None) -> dict:
        return {"key": key, "label": label, **(extra or {}), "months": [month_row(m, members) for m in months]}

    if level == "total":
        series = [series_for("total", "Planned Unilever products" if not (sku or category) else (sku or category), keys)]
    elif level == "category":
        groups = defaultdict(list)
        for p in products:
            groups[p["category"]].append(int(p["product_key"]))
        series = [series_for(cat, cat, ks, {"products": len(ks)}) for cat, ks in sorted(groups.items())]
    else:
        series = [series_for(p["sku_code"], p["product_name"], [int(p["product_key"])],
                             {"product_key": int(p["product_key"]), "sku_code": p["sku_code"], "category": p["category"]})
                  for p in sorted(products, key=lambda p: p["sku_code"])]
    return {**head, "unit": PIECES,
            "population": f"the {len(keys)} products in the {month_label(cycle[:7])} order plan (LP run {run_key})"
                          + (f", product {sku}" if sku else "") + (f", category {category}" if category else ""),
            "population_cycle": cycle[:7], "lp_run_key": run_key, "backtest_forecast_run": run_id,
            "months_with_stored_plan": sorted(plan_months),
            "past_targets_note": ("Target stock is stored only for the cycles the order plan holds (" + ", ".join(sorted(plan_months)) + " in this range). "
                                  "The backtest's monthly plan exists in script output only (not in the database): a past month answers null with "
                                  "not_stored_for_this_month.") if plan_months else "No month of this range has a stored order plan.",
            "series": series}
