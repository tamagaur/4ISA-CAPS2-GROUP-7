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

from sqlalchemy.orm import Session

from backend import marts
from backend.data_notes import unusual_stock_snapshots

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
        "previous": {**prev, "change_pct": _change_pct(now, prev["pieces"])},
        "year_ago": {**ago, "change_pct": _change_pct(now, ago["pieces"])},
        # More pieces sold is better (the tile's verdict reads this, never a colour written in the page).
        "better": "up",
    }


def stock_pieces(db: Session, scope: str, range_end: str | None) -> dict:
    """The stock count at the range's end in pieces, beside the count before it and the count a year earlier.
    A count is a snapshot: the year-ago point is that exact month's count, or null with "No count for <month>"
    (it is never borrowed from a neighbouring month). Whether more stock is better depends on SSM's 3-week rule
    (decision D2b, open), so no direction is given here."""
    if scope != PIECES_PRINCIPAL:
        return {"available": False, "reason": NOT_UNILEVER_REASON.get(scope, NOT_UNILEVER_REASON["all"])}
    count = marts.stock_period_at_or_before(db, range_end, PIECES_PRINCIPAL) if range_end else None
    if count is None:
        return {"available": False, "reason": "No Unilever stock count on or before the range's end."}
    now = marts.stock_pieces_at(db, count, PIECES_PRINCIPAL)
    # A count flagged unusual (backend/data_notes, read only) is never a point of comparison, as the stock card's
    # own trend skips it: the previous point is the latest earlier count that is not flagged.
    before = marts.stock_period_at_or_before(db, marts.month_add(count, -1), PIECES_PRINCIPAL)
    for _ in range(24):
        if before is None or before not in unusual_stock_snapshots(PIECES_PRINCIPAL, [before]):
            break
        before = marts.stock_period_at_or_before(db, marts.month_add(before, -1), PIECES_PRINCIPAL)
    prev = (_compared(before, marts.stock_pieces_at(db, before, PIECES_PRINCIPAL), "No pieces in the count for")
            if before else {"period": None, "label": None, "pieces": None, "reason": "No earlier stock count."})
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
    return {
        "available": now is not None,
        "reason": None if now is not None else f"No pieces in the {marts.month_label(count)} count (no pack size on file).",
        "period": count, "label": marts.month_label(count), "pieces": now,
        "previous": {**prev, "change_pct": _change_pct(now, prev["pieces"])},
        "year_ago": {**ago, "change_pct": _change_pct(now, ago["pieces"])},
        # The count itself is flagged unusual: said with its reason, never hidden.
        "unusual": flag,
        "better": None,
        "better_note": "Whether more stock is better is judged against SSM's 3-week rule (decision D2b, not yet settled).",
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
    count = marts.stock_period_at_or_before(db, range_end, PIECES_PRINCIPAL) if range_end else None
    keys = [int(r["product_key"]) for r in ranked_rows]
    on_hand = marts.stock_pieces_by_product(db, count, keys) if count and keys else {}
    stock = {t: sum(on_hand.get(int(r["product_key"])) or 0 for r in ranked_rows if r["class"] == t) for t in tiers}
    sold_total, stock_total = sum(sold.values()), sum(stock.values())
    if sold_total <= 0:
        return {"available": False, "reason": "No pieces recorded for the ranked products in this range."}
    return {
        "available": True,
        "count_period": count, "count_label": marts.month_label(count) if count else None,
        "classes": {t: {"pieces_sold_share_pct": _share(sold[t], sold_total),
                        "stock_pieces_share_pct": _share(stock[t], stock_total) if stock_total > 0 else None}
                    for t in tiers},
        "basis": "Classes ranked on pesos sold; each row is the same classes' share of another measure.",
    }


def _weeks_in(period: str) -> float:
    y, m = int(period[:4]), int(period[5:7])
    return calendar.monthrange(y, m)[1] / 7


def stock_rule_series(db: Session, scope: str, periods: list[str], mode: str, policy_weeks: float) -> dict:
    """GET /dashboard `pieces_series` (B2, 2026-11-30, adviser A2/A3/A7; D2b decided by Kelvin 2026-11-30 on the mockup's
    default, pending Audrey): per month of the range, pieces sold, pieces sold a year earlier, month-end stock pieces,
    and SSM's 3-week rule in pieces for each product (policy_weeks x that month's pieces sold / weeks in the month), so
    the rule moves with demand. Above and below the rule are summed product by product and never netted.

    Products: every product sold in the range or the year before it. A product in the count with no sale in that span
    is not in the sums (its stock is reported by the "no sale in 6 months" card). A month with no stock count has its
    stock, rule comparison and cover null, never 0. Unilever only."""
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
    points = []
    for p in periods:
        weeks = _weeks_in(p)
        point = {"period": p, "label": marts.month_label(p), "sold": totals.get(p),
                 "sold_year_earlier": totals.get(marts.month_add(p, -12)), "weeks_in_month": round(weeks, 3),
                 "stock": None, "rule": None, "above_rule": None, "below_rule": None,
                 "products_above": None, "products_below": None, "unusual": None}
        count_here = marts.stock_period_at_or_before(db, p, PIECES_PRINCIPAL) == p
        if count_here and keys:
            on_hand = marts.stock_pieces_by_product(db, p, keys)
            above = below = rule_total = 0.0
            n_above = n_below = 0
            for k in keys:
                rule = policy_weeks * sold_by.get((k, p), 0.0) / weeks
                stock = on_hand.get(k) or 0.0          # a product missing from the count reads 0, as the plan reads it
                rule_total += rule
                if stock > rule:
                    above += stock - rule
                    n_above += 1
                elif stock < rule:
                    below += rule - stock
                    n_below += 1
            point.update({"stock": marts.stock_pieces_at(db, p, PIECES_PRINCIPAL), "rule": round(rule_total, 2),
                          "above_rule": round(above, 2), "below_rule": round(below, 2),
                          "products_above": n_above, "products_below": n_below,
                          "unusual": unusual_stock_snapshots(PIECES_PRINCIPAL, [p]).get(p)})
        points.append(point)
    return {"available": True, "policy_weeks": policy_weeks, "products": len(keys), "points": points,
            "rule_basis": f"{policy_weeks:g} weeks of each product's own pieces sold that month (pieces sold ÷ weeks in the "
                          "month × weeks), summed product by product; above and below are never netted.",
            "products_basis": "products sold in the range or the 12 months before it"}


def plan_gaps(items: list, policy_weeks: float, weeks_per_month: float, prices: dict[int, float] | None = None,
              top: int = 10) -> dict:
    """GET /dashboard `plan_gaps` (B3/B4, 2026-11-30, adviser A1/A3/G1; D3 decided by Kelvin 2026-11-30 on the mockup's
    default, pending Audrey: "More than needed" = on hand above the plan's need, forecast + target, display only, stock_status.py unchanged).
    Per product of the current plan: on hand (0 when not in the count, as the plan reads it), safety stock, target stock
    and SSM's rule in pieces (policy_weeks x the plan month's forecast / weeks per month, the policy comparison's own
    formula). Gaps against the plan's need (on hand - target) and against the rule (on hand - rule). Money tied up:
    pieces above the plan's need x each product's last purchase price per piece from the stock count (an estimate)."""
    rows = []
    for it in items:
        on_hand = 0.0 if it.stock_not_in_count or it.current_stock is None else float(it.current_stock)
        forecast = float(it.forecast_units) if it.forecast_units is not None else None
        rule = policy_weeks * forecast / weeks_per_month if forecast is not None else None
        target, ss = float(it.rop_i), float(it.ss_i)
        # The plan's need is this month's demand plus the target stock (analytics/optimization/lp.py: need = F + T - S;
        # T holds safety stock and the review-and-lead-time demand, not this month's). "More than needed" is stock
        # beyond that need: what the plan would not use even after this month's sales and the target.
        need = forecast + target if forecast is not None else None
        status = ("could_run_out" if on_hand < ss else "running_low" if on_hand < target else
                  "more_than_needed" if need is not None and on_hand > need else "covered")
        rows.append({"sku_id": it.sku_id, "product_name": it.product_name, "class": it.tier, "on_hand": round(on_hand, 2),
                     "in_count": not it.stock_not_in_count, "safety_stock": round(ss, 2), "target_stock": round(target, 2),
                     "forecast": round(forecast, 2) if forecast is not None else None,
                     "need": round(need, 2) if need is not None else None,
                     "rule": round(rule, 2) if rule is not None else None, "status": status,
                     "gap_plan": round(on_hand - need, 2) if need is not None else None,
                     "gap_rule": round(on_hand - rule, 2) if rule is not None else None,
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
        "rows_all": rows,
        "by_plan": sorted((r for r in rows if r["gap_plan"] is not None), key=lambda r: -abs(r["gap_plan"]))[: top * 2],
        "by_rule": sorted((r for r in rows if r["gap_rule"] is not None), key=lambda r: -abs(r["gap_rule"]))[: top * 2],
        "tied_up": {"total": value_total, "top": priced[:5],
                    "others": {"products": max(0, len(priced) - 5),
                               "pieces": round(sum(r["pieces_above"] for r in priced[5:]), 2),
                               "value": round(sum(r["value"] for r in priced[5:]), 2)},
                    "unpriced_products": len(over) - len(priced),
                    "basis": "value of inventory, at last purchase price (an estimate): pieces above the plan's need × the stock "
                             "count's own price per piece"},
        "basis": ("D3 (Kelvin, 2026-11-30, pending Audrey), as the mockup words the plan's need: more than needed = on "
                  "hand above this month's forecast plus target stock (the plan's own need, lp.py), display only."),
    }


def summary(db: Session, scope: str, sales_period: str | None, range_end: str | None, mode: str) -> dict:
    """GET /dashboard `pieces_summary`: the Summary tiles' pieces, each with its comparisons."""
    return {"sold": sold_pieces(db, scope, sales_period, mode), "stock": stock_pieces(db, scope, range_end)}


# ── Could the extra stock spoil? (2026-11-30, the adviser at 0:24:27 and 0:26:14) ─────────────────────────────────────
# SSM sends no spoilage, expiry or bad-order figure per product (its bad-order returns are Del Monte's only, and carry no
# product), so the risk is DERIVED: the adviser's own rule is that holding more is "goods kung non-perishable (delata)".
# The team groups Unilever's top-level categories by whether the goods expire. This grouping is the team's assumption
# (Kelvin, 2026-11-30), pending SSM's own shelf-life list; the card says so. A category not listed reads "not grouped".
EXPIRING_CATEGORIES = ("CONDIMENTS", "COOKING AIDS", "DRESSINGS", "SCRATCH COOKING AIDS")
KEEPING_CATEGORIES = ("FABRIC CLEANING", "FABRIC ENHANCERS", "HAIR CARE", "SKIN CARE", "SKIN CLEANSING",
                      "DEODORANTS & FRAGRANCES", "ORAL CARE")


def _categories_query(skus: list[str]) -> tuple[str, dict]:
    return ("SELECT sku_code, split_part(category_path, '/', 1) AS category FROM Product_Dimension "
            "WHERE principal = 'unilever' AND sku_code = ANY(:skus)", {"skus": skus})


def shelf_life_risk(db: Session, gaps: dict, policy_weeks: float, weeks_per_month: float,
                    prices: dict[str, float] | None = None, top: int = 8) -> dict:
    """GET /dashboard `shelf_life_risk`: the plan's products above SSM's rule, split by whether their goods expire (the
    team's category grouping above). Weeks of cover per product = on hand / (this month's forecast / weeks per month),
    the same formula as the cover card, product by product. Value = pieces above the rule x the count's price per piece."""
    rows = (gaps or {}).get("rows_all") or []
    if not rows:
        return {"available": False, "reason": "No order plan for this scope."}
    from backend import batch
    cats = {r["sku_code"]: r["category"] for r in batch.rows(db, *_categories_query([r["sku_id"] for r in rows]))}
    out_rows = []
    for r in rows:
        if r["rule"] is None or r["forecast"] in (None, 0):
            continue
        cat = (cats.get(r["sku_id"]) or "").upper()
        group = "expiring" if cat in EXPIRING_CATEGORIES else "keeping" if cat in KEEPING_CATEGORIES else "not_grouped"
        weekly = r["forecast"] / weeks_per_month
        above = max(0.0, r["on_hand"] - r["rule"])
        price = (prices or {}).get(r["sku_id"])
        out_rows.append({"sku_id": r["sku_id"], "product_name": r["product_name"], "category": cat.title() or None,
                         "group": group, "weeks_of_cover": round(r["on_hand"] / weekly, 1) if weekly > 0 else None,
                         "pieces_above_rule": round(above, 2),
                         "value_above_rule": round(above * price, 2) if price is not None and above > 0 else None})
    over = [r for r in out_rows if r["pieces_above_rule"] > 0]

    def summary(group: str) -> dict:
        g = [r for r in over if r["group"] == group]
        vals = [r["value_above_rule"] for r in g if r["value_above_rule"] is not None]
        return {"products": len(g), "pieces": round(sum(r["pieces_above_rule"] for r in g), 2),
                "value": round(sum(vals), 2) if vals else None}
    at_risk = sorted((r for r in over if r["group"] == "expiring"), key=lambda r: -(r["weeks_of_cover"] or 0))
    return {
        "available": True, "policy_weeks": policy_weeks,
        "expiring": summary("expiring"), "keeping": summary("keeping"), "not_grouped": summary("not_grouped"),
        "at_risk": at_risk[:top], "at_risk_more": max(0, len(at_risk) - top),
        "expiring_categories": [c.title() for c in EXPIRING_CATEGORIES],
        "basis": ("Grouping by category is the team's assumption (2026-11-30), pending SSM's shelf-life list: food "
                  "categories expire, household and personal care keep. SSM sends no spoilage figure per product."),
    }
