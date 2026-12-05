"""
backend.dashboard_pieces - the Dashboard's figures in pieces (2026-11-30, the adviser's consultation of 2026-11-29:
lead with quantity, compare like for like, items A1 and A5).

Read only. Every figure comes from a `backend.marts` reader (`pieces_by_period`, `stock_period_at_or_before`,
`stock_pieces_at`); `marts` is in the month-load closure and is called, never edited. Nothing here writes, and
nothing touches the forecast or the plan.

Pieces are Unilever's: Del Monte sends category sales in pesos with no pack size, so its pieces are never counted
(D4, docs/DASHBOARD_TAB_PLAN_2026-11-30.md). A month with no figure is null with a reason, never 0.
"""
from __future__ import annotations

import calendar

from sqlalchemy import text
from sqlalchemy.orm import Session

from backend import batch, marts
from backend import three_week_rule as rule
from backend.data_notes import partial_stock_counts, unusual_stock_snapshots

PIECES_PRINCIPAL = "unilever"

NOT_UNILEVER_REASON = {
    "delmonte": "Del Monte sends category sales in pesos only, so there are no pieces to count.",
    "all": "Pieces are counted for Unilever only (Del Monte sends pesos); pick Unilever to see them.",
}


def _compared(period: str, value: float | None, missing: str) -> dict:
    """One comparison point: the month, its pieces, and why it is empty when it is."""
    return {"period": period, "label": marts.month_label(period), "pieces": value,
            "reason": None if value is not None else f"{missing} {marts.month_label(period)}"}


def _change_pct(now: float | None, then: float | None) -> float | None:
    return round((now - then) / then * 100, 1) if now is not None and then not in (None, 0) else None


def _days(period: str) -> int:
    return calendar.monthrange(int(period[:4]), int(period[5:7]))[1]


def _per_day_change_pct(now: float | None, period: str, then: float | None, then_period: str) -> float | None:
    """Audit AN-2 (2026-12-05): pieces sold is a month's flow, so months of different length are compared per day.
    Raw totals made Feb against Jan read -9.7% from the three missing days alone, with a 'worse' verdict."""
    if now is None or then in (None, 0):
        return None
    return _change_pct(now / _days(period), then / _days(then_period))


PER_DAY_BASIS = "Changes are per day: each month's pieces are divided by its number of days, as months differ in length."


def sold_pieces(db: Session, scope: str, period: str | None, mode: str) -> dict:
    """Pieces sold in `period` (the range's end month), beside the month before and the same month a year earlier."""
    if scope != PIECES_PRINCIPAL:
        return {"available": False, "reason": NOT_UNILEVER_REASON.get(scope, NOT_UNILEVER_REASON["all"])}
    if period is None:
        return {"available": False, "reason": "No sales month in this range."}
    previous, year_ago = marts.month_add(period, -1), marts.month_add(period, -12)
    got = marts.pieces_by_period(db, [year_ago, previous, period], PIECES_PRINCIPAL, mode)
    now = got.get(period)
    prev = _compared(previous, got.get(previous), "No pieces recorded for")
    ago = _compared(year_ago, got.get(year_ago), "No pieces recorded for")
    return {
        "available": now is not None,
        "reason": None if now is not None else f"No pieces recorded for {marts.month_label(period)}",
        "period": period, "label": marts.month_label(period), "pieces": now,
        "previous": {**prev, "days": _days(previous),
                     "change_pct": _per_day_change_pct(now, period, prev["pieces"], previous)},
        "year_ago": {**ago, "days": _days(year_ago),
                     "change_pct": _per_day_change_pct(now, period, ago["pieces"], year_ago)},
        "days": _days(period), "change_basis": "per_day", "change_basis_note": PER_DAY_BASIS,
        # More pieces sold is better (the tile's verdict reads this, never a colour written in the page).
        "better": "up",
    }


# Audit AN-6 (2026-12-05): the pieces total leaves out every counted product with no pack size on file (migration 0083:
# pieces is NULL there, pieces_flag 'no_pack_size', and SUM skips it). mart.inventory_count already keeps how many; the
# tile says so instead of "all counted products". Read only.
_COUNT_COVERAGE_SQL = text(
    "SELECT products, products_no_pack_size FROM mart.inventory_count "
    "WHERE principal = :principal AND period = :period AND data_kind = 'real'"
)


def count_pack_size_coverage(db: Session, period: str) -> dict | None:
    """How many products the real count of `period` holds, and how many of them have no pack size on file."""
    row = db.execute(_COUNT_COVERAGE_SQL, {"principal": PIECES_PRINCIPAL, "period": period}).mappings().first()
    if row is None or row["products"] is None:
        return None
    return {"products": int(row["products"]), "no_pack_size": int(row["products_no_pack_size"] or 0)}


def stock_pieces(db: Session, scope: str, month: str | None) -> dict:
    """The stock count of the headline month (the range's last month, capped at the latest sales month; D1, Yuan
    2026-12-02) in pieces, beside the count before it and the count a year earlier. The headline is that month's own
    count or nothing ("No stock count for <month>"); it is never borrowed from another month, and a count flagged
    unusual is shown with its flag. A count is a snapshot: the year-ago point is that exact month's count, or null
    with "No count for <month>". Whether more stock is better depends on SSM's 3-week rule, so no direction is given."""
    if scope != PIECES_PRINCIPAL:
        return {"available": False, "reason": NOT_UNILEVER_REASON.get(scope, NOT_UNILEVER_REASON["all"])}
    if month is None:
        return {"available": False, "reason": "No sales month in this range."}
    count = month if marts.stock_period_at_or_before(db, month, PIECES_PRINCIPAL) == month else None
    if count is None:
        return {"available": False, "period": month, "label": marts.month_label(month),
                "reason": f"No Unilever stock count for {marts.month_label(month)}."}
    now = marts.stock_pieces_at(db, count, PIECES_PRINCIPAL)
    # A count flagged unusual (backend/data_notes, read only) is never a point of comparison, as the stock card's
    # own trend skips it: the previous point is the latest earlier count that is not flagged.
    before = marts.stock_period_at_or_before(db, marts.month_add(count, -1), PIECES_PRINCIPAL)
    skipped = []                                    # the flagged counts passed over, so the pill can say so (2026-12-04)
    for _ in range(24):
        if before is None or before not in unusual_stock_snapshots(PIECES_PRINCIPAL, [before]):
            break
        skipped.append({"period": before, "label": marts.month_label(before)})
        before = marts.stock_period_at_or_before(db, marts.month_add(before, -1), PIECES_PRINCIPAL)
    prev = (_compared(before, marts.stock_pieces_at(db, before, PIECES_PRINCIPAL), "No pieces in the count for")
            if before else {"period": None, "label": None, "pieces": None, "reason": "No earlier stock count."})
    prev["skipped_flagged"] = skipped
    target = marts.month_add(count, -12)
    if marts.stock_period_at_or_before(db, target, PIECES_PRINCIPAL) != target:
        ago = {"period": target, "label": marts.month_label(target), "pieces": None,
               "reason": f"No count for {marts.month_label(target)}"}
    elif unusual_stock_snapshots(PIECES_PRINCIPAL, [target]):
        ago = {"period": target, "label": marts.month_label(target), "pieces": None,
               "reason": f"The {marts.month_label(target)} count is flagged unusual"}
    else:
        ago = _compared(target, marts.stock_pieces_at(db, target, PIECES_PRINCIPAL), "No pieces in the count for")
    flag = unusual_stock_snapshots(PIECES_PRINCIPAL, [count]).get(count)
    coverage = count_pack_size_coverage(db, count)
    left_out = coverage["no_pack_size"] if coverage else None
    return {
        "products_in_count": coverage["products"] if coverage else None,
        "products_no_pack_size": left_out,
        "no_pack_size_note": (f"{left_out:,} of {coverage['products']:,} products in the {marts.month_label(count)} count have no "
                              "pack size on file, so they are left out of this total.") if left_out else None,
        "partial": partial_stock_counts(PIECES_PRINCIPAL, [count]).get(count),
        "available": now is not None,
        "reason": None if now is not None else f"No pieces in the {marts.month_label(count)} count (no pack size on file).",
        "period": count, "label": marts.month_label(count), "pieces": now,
        "previous": {**prev, "change_pct": _change_pct(now, prev["pieces"])},
        "year_ago": {**ago, "change_pct": _change_pct(now, ago["pieces"])},
        # The count itself is flagged unusual: said with its reason, never hidden.
        "unusual": flag,
        "better": None,
        "better_note": "Whether more stock is better is judged against SSM's 3-week rule (decision D2b, not yet settled).",
        # A count is a real count even in a generated sales month: backend/practice_copy does not flag it (2026-12-04).
        "stock_count": True,
    }


def _share(part: float, total: float) -> float | None:
    return round(part / total * 100, 1) if total > 0 else None


def class_shares(db: Session, scope: str, ranked_rows: list[dict], range_end: str | None) -> dict:
    """GET /dashboard `abc_pieces_shares` (B5, 2026-11-30, adviser C1/C2): each class's share of the PIECES sold over
    the range and of the stock pieces at the range-end count. The classes are the range's own Pareto (`ranked_rows`,
    ranked on pesos): they are never re-ranked by pieces (D6), each row only shows the same classes' share of another
    measure. Stock is the ranked products' pieces in the count at or before the range's end. Unilever only."""
    if scope != PIECES_PRINCIPAL:
        return {"available": False, "reason": NOT_UNILEVER_REASON.get(scope, NOT_UNILEVER_REASON["all"])}
    tiers = ("A", "B", "C")
    sold = {t: sum(r["pieces"] for r in ranked_rows if r["class"] == t and r.get("pieces") is not None) for t in tiers}
    # The headline month's own count (D1): never a neighbouring month's.
    count = range_end if range_end and marts.stock_period_at_or_before(db, range_end, PIECES_PRINCIPAL) == range_end else None
    keys = [int(r["product_key"]) for r in ranked_rows]
    on_hand = marts.stock_pieces_by_product(db, count, keys) if count and keys else {}
    stock = {t: sum(on_hand.get(int(r["product_key"])) or 0 for r in ranked_rows if r["class"] == t) for t in tiers}
    sold_total, stock_total = sum(sold.values()), sum(stock.values())
    if sold_total <= 0:
        return {"available": False, "reason": "No pieces recorded for the ranked products in this range."}
    return {
        "available": True,
        "count_period": count, "count_label": marts.month_label(count) if count else None,
        "count_unusual": unusual_stock_snapshots(PIECES_PRINCIPAL, [count]).get(count) if count else None,
        "count_partial": partial_stock_counts(PIECES_PRINCIPAL, [count]).get(count) if count else None,
        "classes": {t: {"pieces_sold_share_pct": _share(sold[t], sold_total),
                        "stock_pieces_share_pct": _share(stock[t], stock_total) if stock_total > 0 else None}
                    for t in tiers},
        "basis": "Classes ranked on pesos sold; each row is the same classes' share of another measure.",
    }


def _outside_set_query(period: str, keys: list[int]) -> tuple[str, dict]:
    """Counted products with stock that are NOT in the series' product set (never sold in the range or the 12 months
    before it): what makes above − below differ from stock − rule."""
    return ("SELECT COUNT(*) AS products, SUM(pieces) AS pieces FROM mart.inventory_mart_real "
            "WHERE period = :period AND pieces > 0 AND NOT (product_key = ANY(:keys))", {"period": period, "keys": keys})


def stock_rule_series(db: Session, scope: str, periods: list[str], mode: str, policy_weeks: float | None = None) -> dict:
    """GET /dashboard `pieces_series`: per month of the range, pieces sold, pieces sold a year earlier, month-end stock
    pieces, and SSM's 3-week rule in pieces, definition (a) of backend/three_week_rule (Yuan, D2, 2026-12-02): for each
    product, 3 weeks of that month's own pieces sold. Above and below the rule are summed product by product and never
    netted. A month with no sales recorded has no rule (None, "no sales recorded"), never 0; its stock still shows.

    Products: every product sold in the range or the year before it. Counted products outside that set are reported
    per month (`outside_set`), so above − below reconciles with stock − rule. A month with no stock count has its
    stock, rule comparison and cover null, never 0. Unilever only. `policy_weeks` is accepted for old callers and
    ignored: the weeks come from backend/three_week_rule."""
    if scope != PIECES_PRINCIPAL:
        return {"available": False, "reason": NOT_UNILEVER_REASON.get(scope, NOT_UNILEVER_REASON["all"])}
    if not periods:
        return {"available": False, "reason": "No months in this range."}
    start, end = periods[0], periods[-1]
    rows = marts.product_sales(db, marts.month_add(start, -12), end, PIECES_PRINCIPAL, mode)
    sold_by = {}
    for r in rows:
        if r.get("estimated") or r.get("pieces") is None:
            continue
        sold_by[(int(r["product_key"]), r["period"])] = sold_by.get((int(r["product_key"]), r["period"]), 0.0) + r["pieces"]
    keys = sorted({k for k, _ in sold_by})
    totals = marts.pieces_by_period(db, periods + [marts.month_add(p, -12) for p in periods], PIECES_PRINCIPAL, mode)
    flags = unusual_stock_snapshots(PIECES_PRINCIPAL, periods)
    partial = partial_stock_counts(PIECES_PRINCIPAL, periods)
    points = []
    for p in periods:
        weeks = rule.weeks_in_month(p)
        month_sold = totals.get(p)
        point = {"period": p, "label": marts.month_label(p), "sold": month_sold,
                 "sold_year_earlier": totals.get(marts.month_add(p, -12)), "weeks_in_month": round(weeks, 3),
                 "stock": None, "rule": None, "rule_reason": None, "above_rule": None, "below_rule": None,
                 "products_above": None, "products_below": None, "outside_set": None,
                 "unusual": flags.get(p), "partial": partial.get(p)}
        count_here = marts.stock_period_at_or_before(db, p, PIECES_PRINCIPAL) == p
        if count_here:
            point["stock"] = marts.stock_pieces_at(db, p, PIECES_PRINCIPAL)
        if count_here and month_sold is None:
            point["rule_reason"] = rule.NO_SALES_REASON      # definition (a) has no value without sales
        elif count_here and keys:
            on_hand = marts.stock_pieces_by_product(db, p, keys)
            above = below = rule_total = 0.0
            n_above = n_below = 0
            for k in keys:
                # Audit AN-5 (2026-12-05): a product whose returns outran its sales that month nets below zero; its rule
                # is 0, not negative, or its stock would read as above a rule below nothing and shrink the month's total.
                r_k = rule.rule_from_sales(max(sold_by.get((k, p), 0.0), 0.0), p)
                stock = on_hand.get(k) or 0.0          # a product missing from the count reads 0, as the plan reads it
                rule_total += r_k
                if stock > r_k:
                    above += stock - r_k
                    n_above += 1
                elif stock < r_k:
                    below += r_k - stock
                    n_below += 1
            out = batch.first(db, *_outside_set_query(p, keys)) or {}
            point.update({"rule": round(rule_total, 2),
                          "above_rule": round(above, 2), "below_rule": round(below, 2),
                          "products_above": n_above, "products_below": n_below,
                          "outside_set": {"products": int(out.get("products") or 0),
                                          "pieces": round(float(out.get("pieces") or 0), 2)}})
        points.append(point)
    before = marts.month_add(start, -1)
    before_count = before if marts.stock_period_at_or_before(db, before, PIECES_PRINCIPAL) == before else None
    before_unusual = unusual_stock_snapshots(PIECES_PRINCIPAL, [before_count]).get(before_count) if before_count else None
    before_partial = partial_stock_counts(PIECES_PRINCIPAL, [before_count]).get(before_count) if before_count else None
    return {"available": True, "policy_weeks": rule.RULE_WEEKS, "products": len(keys), "points": points,
            "rule_definition": rule.DEFINITIONS["sales"],
            "rule_basis": f"{rule.LABEL_SALES}: {rule.FORMULA_SALES}, for each product, summed product by product; above "
                          "and below are never netted. A month with no sales recorded has no rule.",
            "products_basis": "products sold in the range or the 12 months before it",
            # The count just before the range, for turnover's average stock in the range's first month.
            "count_before_range": ({"period": before_count, "label": marts.month_label(before_count),
                                    "stock": marts.stock_pieces_at(db, before_count, PIECES_PRINCIPAL),
                                    "unusual": before_unusual, "partial": before_partial}
                                   if before_count else None)}


def plan_gaps(items: list, policy_weeks: float | None = None, weeks_per_month: float | None = None,
              prices: dict[int, float] | None = None, top: int = 10, count_label: str | None = None) -> dict:
    """GET /dashboard `plan_gaps`: the current plan's products against their need and against SSM's rule.
    Per product of the current plan: on hand in the plan's own opening count (0 when not in the count, as the plan
    reads it), safety stock, target stock, and SSM's rule in pieces, definition (b) of backend/three_week_rule (3 weeks
    of forecast demand). Gaps against the plan's need ("required on hand" = this month's forecast + target stock) and
    against the rule. Each view's status (the bar colour) is read on that view's own baseline, so a negative gap is
    never "more than needed" (Yuan, 2026-12-02): plan view, more than required / below required / could run out (below
    safety stock, the Could run out tile's own test); rule view, above / below the rule. Every product is served
    (`by_plan`, `by_rule`, sorted by the size of the gap); `top` is accepted for old callers and ignored.
    Money tied up: pieces above the need x each product's price per piece in the same count (an estimate).
    `policy_weeks` and `weeks_per_month` are accepted for old callers and ignored (backend/three_week_rule)."""
    rows = []
    for it in items:
        on_hand = 0.0 if it.stock_not_in_count or it.current_stock is None else float(it.current_stock)
        forecast = float(it.forecast_units) if it.forecast_units is not None else None
        rule_pcs = rule.rule_from_forecast(forecast)
        target, ss = float(it.rop_i), float(it.ss_i)
        # The plan's need is this month's demand plus the target stock (analytics/optimization/lp.py: need = F + T - S;
        # T holds safety stock and the review-and-lead-time demand, not this month's). "More than needed" is stock
        # beyond that need: what the plan would not use even after this month's sales and the target.
        need = forecast + target if forecast is not None else None
        gap_plan = on_hand - need if need is not None else None
        gap_rule = on_hand - rule_pcs if rule_pcs is not None else None
        status = ("could_run_out" if on_hand < ss else
                  "more_than_needed" if gap_plan is not None and gap_plan > 0 else "below_required")
        status_rule = (None if gap_rule is None else "above_rule" if gap_rule > 0 else
                       "below_rule" if gap_rule < 0 else "at_rule")
        rows.append({"sku_id": it.sku_id, "product_name": it.product_name, "class": it.tier, "on_hand": round(on_hand, 2),
                     "in_count": not it.stock_not_in_count, "safety_stock": round(ss, 2), "target_stock": round(target, 2),
                     "forecast": round(forecast, 2) if forecast is not None else None,
                     "need": round(need, 2) if need is not None else None,
                     "rule": round(rule_pcs, 2) if rule_pcs is not None else None,
                     "status": status, "status_rule": status_rule,
                     "gap_plan": round(gap_plan, 2) if gap_plan is not None else None,
                     "gap_rule": round(gap_rule, 2) if gap_rule is not None else None,
                     "product_key": getattr(it, "product_key", None)})
    over = [r for r in rows if r["status"] == "more_than_needed"]
    short = [r for r in rows if r["status"] == "could_run_out"]
    priced = []
    for r in over:
        price = (prices or {}).get(r["sku_id"])
        if price is not None:
            priced.append({**r, "pieces_above": round(r["gap_plan"], 2), "value": round(r["gap_plan"] * price, 2)})
    priced.sort(key=lambda r: -r["value"])
    value_total = round(sum(r["value"] for r in priced), 2) if priced else None
    return {
        "available": bool(rows),
        "products": len(rows),
        "more_than_needed": {"products": len(over), "pieces": round(sum(r["gap_plan"] for r in over), 2),
                             "value": value_total, "valued_products": len(priced)},
        "could_run_out": {"products": len(short), "pieces_short": round(sum(r["safety_stock"] - r["on_hand"] for r in short), 2),
                          "not_in_count": sum(1 for r in short if not r["in_count"])},
        "above_rule": {"products": sum(1 for r in rows if (r["gap_rule"] or 0) > 0),
                       "pieces": round(sum(r["gap_rule"] for r in rows if (r["gap_rule"] or 0) > 0), 2)},
        "below_rule": {"products": sum(1 for r in rows if (r["gap_rule"] or 0) < 0),
                       "pieces": round(-sum(r["gap_rule"] for r in rows if (r["gap_rule"] or 0) < 0), 2)},
        "below_required": {"products": sum(1 for r in rows if r["status"] == "below_required")},
        "rows_all": rows,
        "by_plan": sorted((r for r in rows if r["gap_plan"] is not None), key=lambda r: -abs(r["gap_plan"])),
        "by_rule": sorted((r for r in rows if r["gap_rule"] is not None), key=lambda r: -abs(r["gap_rule"])),
        "rule_definition": rule.DEFINITIONS["forecast"],
        "baselines": {
            "plan": "Required on hand = this month's forecast + target stock; gap = on hand − required on hand.",
            "rule": f"SSM's rule, {rule.LABEL_FORECAST} ({rule.FORMULA_FORECAST}); gap = on hand − the rule.",
        },
        "product_set": (f"The {len(rows):,} products in the current plan, on the plan's own stock count"
                        f"{f' ({count_label})' if count_label else ''}; a product missing from the count reads 0."),
        # `items`: every valued product above its need, most value first, for the card's "See all" list (2026-12-03,
        # Kelvin; adviser F1 "break it down per product"); `top` stays the first five, for old callers.
        "tied_up": {"total": value_total, "top": priced[:5], "items": priced,
                    "others": {"products": max(0, len(priced) - 5),
                               "pieces": round(sum(r["pieces_above"] for r in priced[5:]), 2),
                               "value": round(sum(r["value"] for r in priced[5:]), 2)},
                    "unpriced_products": len(over) - len(priced),
                    "basis": "value of inventory, at last purchase price (an estimate): pieces above the plan's need × the stock "
                             "count's own price per piece"},
        "basis": ("D3 (Kelvin, 2026-11-30, pending Audrey), as the mockup words the plan's need: more than needed = on "
                  "hand above this month's forecast plus target stock (the plan's own need, lp.py), display only."),
    }


def summary(db: Session, scope: str, sales_period: str | None, headline_month: str | None, mode: str) -> dict:
    """GET /dashboard `pieces_summary`: the Summary tiles' pieces, each with its comparisons. Both tiles read the same
    month, the headline month (D1): the range's last month, capped at the latest month with sales."""
    return {"sold": sold_pieces(db, scope, sales_period, mode), "stock": stock_pieces(db, scope, headline_month)}


# -- Could the extra stock spoil? -----------------------------------------------------------------------------------
# SSM sends no spoilage, expiry or bad-order figure per product (its bad-order returns are Del Monte's only, and carry no
# product), so shelf life is ASSUMED FROM CATEGORY. The grouping is Yuan's decision D4 (2026-12-02), pending SSM's own
# shelf-life list: food categories have a shelf life to watch; Home & Hygiene and the personal-care and fabric
# categories have a longer shelf life; Unclassified, and any category in neither list, is its own "unknown" group,
# shown separately, never folded into either.
# Beverages are food, they expire (Yuan's D8, 2026-12-02): Unilever's category reads BEVERAGES, Del Monte's BEVERAGE.
# Unilever's category is named "NON CORPORATE PERSONAL CARE CATEGORY" in product_dimension (2 products): longer shelf life
# (Yuan's R3, 2026-12-02; the D4 list said "NON CORPORATE PERSONAL CARE", which matched nothing).
FOOD_CATEGORIES = ("CONDIMENTS", "COOKING AIDS", "DRESSINGS", "SCRATCH COOKING AIDS", "MINI MEALS", "OTHER FOODS",
                   "OTHER NUTRITION", "BEVERAGES", "BEVERAGE")
LONGER_SHELF_LIFE_CATEGORIES = ("HOME & HYGIENE", "FABRIC CLEANING", "FABRIC ENHANCERS", "HAIR CARE", "SKIN CARE",
                                "SKIN CLEANSING", "DEODORANTS & FRAGRANCES", "ORAL CARE", "NON CORPORATE PERSONAL CARE CATEGORY")
# Old names, kept for any caller that imported them.
EXPIRING_CATEGORIES = FOOD_CATEGORIES
KEEPING_CATEGORIES = LONGER_SHELF_LIFE_CATEGORIES


def shelf_group(category: str | None) -> str:
    """'expiring' (food), 'keeping' (longer shelf life) or 'unknown' (Unclassified or in neither list), per D4."""
    cat = (category or "").upper()
    return "expiring" if cat in FOOD_CATEGORIES else "keeping" if cat in LONGER_SHELF_LIFE_CATEGORIES else "unknown"


def _categories_query(skus: list[str]) -> tuple[str, dict]:
    return ("SELECT sku_code, split_part(category_path, '/', 1) AS category FROM Product_Dimension "
            "WHERE principal = 'unilever' AND sku_code = ANY(:skus)", {"skus": skus})


def shelf_life_risk(db: Session, gaps: dict, policy_weeks: float | None = None, weeks_per_month: float | None = None,
                    prices: dict[str, float] | None = None, top: int = 8) -> dict:
    """GET /dashboard `shelf_life_risk`: the plan's products above SSM's rule, definition (b) of backend/three_week_rule
    (3 weeks of forecast demand), split by the category grouping above. Weeks of cover per product = on hand ÷ (this
    month's forecast ÷ 4.348214), definition (b)'s weekly rate. Value = pieces above the rule x the price per piece in
    the plan's own count. Listed by value at risk, highest first (Yuan, 2026-12-02); a product with no price in that
    count has no value and is listed after the priced ones. `policy_weeks` / `weeks_per_month` are ignored."""
    rows = (gaps or {}).get("rows_all") or []
    if not rows:
        return {"available": False, "reason": "No order plan for this scope."}
    cats = {r["sku_code"]: r["category"] for r in batch.rows(db, *_categories_query([r["sku_id"] for r in rows]))}
    out_rows = []
    for r in rows:
        if r["rule"] is None or r["forecast"] in (None, 0):
            continue
        cat = (cats.get(r["sku_id"]) or "").upper()
        cover = rule.weeks_of_cover(r["on_hand"], rule.weekly_from_forecast(r["forecast"]))
        above = max(0.0, r["on_hand"] - r["rule"])
        price = (prices or {}).get(r["sku_id"])
        out_rows.append({"sku_id": r["sku_id"], "product_name": r["product_name"], "category": cat.title() or None,
                         "group": shelf_group(cat), "weeks_of_cover": round(cover, 1) if cover is not None else None,
                         "pieces_above_rule": round(above, 2),
                         "value_above_rule": round(above * price, 2) if price is not None and above > 0 else None})
    over = [r for r in out_rows if r["pieces_above_rule"] > 0]

    def summary(group: str) -> dict:
        g = [r for r in over if r["group"] == group]
        vals = [r["value_above_rule"] for r in g if r["value_above_rule"] is not None]
        return {"products": len(g), "pieces": round(sum(r["pieces_above_rule"] for r in g), 2),
                "value": round(sum(vals), 2) if vals else None, "unpriced_products": len(g) - len(vals),
                "categories": sorted({r["category"] for r in g if r["category"]})}
    at_risk = sorted((r for r in over if r["group"] == "expiring"),
                     key=lambda r: (r["value_above_rule"] is None, -(r["value_above_rule"] or 0), -r["pieces_above_rule"]))
    unknown = summary("unknown")
    return {
        "available": True, "policy_weeks": rule.RULE_WEEKS, "rule_definition": rule.DEFINITIONS["forecast"],
        "expiring": summary("expiring"), "keeping": summary("keeping"), "unknown": unknown,
        "not_grouped": unknown,            # old name of the unknown group
        "at_risk": at_risk[:top], "at_risk_more": max(0, len(at_risk) - top),
        "expiring_categories": [c.title() for c in FOOD_CATEGORIES if c != "BEVERAGE"],  # one "Beverages" label
        "keeping_categories": [c.title() for c in LONGER_SHELF_LIFE_CATEGORIES],
        "sort": "value at risk, highest first",
        "product_set": (f"The {len(rows):,} products in the current plan, on the plan's own stock count; the "
                        f"{len(out_rows):,} with a forecast above 0 are measured."),
        "cover_formula": f"on hand ÷ (this month's forecast ÷ {rule.FORECAST_WEEKS_PER_MONTH:.6f} weeks), "
                         f"against {rule.LABEL_FORECAST}",
        "basis": ("Shelf life assumed from category (the team's grouping D4, 2026-12-02, pending SSM's shelf-life list): food "
                  "categories have a shelf life to watch; household, personal-care and fabric categories have a longer "
                  "shelf life; Unclassified is unknown. SSM sends no spoilage figure per product."),
    }
