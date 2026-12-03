"""Our plan vs SSM's 3-week rule, by ABC class (2026-12-04, Kelvin: the What to order tab's "Our plan vs SSM's 3-week
rule, in pieces", the mockup's bars by class). Sir Catubag, 29 Nov: the rule in pieces (A2), one unit side by side
(principle 1), and "of what?" (principle 3): each class says how many products it holds.

The rows are the ones GET /dashboard's policy_comparison sums (one per plan product with a forecast for the plan's month,
routers/dashboard._policy_rows_query), grouped by each product's class in the plan month's ABC run: the exact period, as
every cohort reads it (routers/recommendations.py's `abc` join; the carried-forward `abc_last` tier is for display only).
A product with no class in that run is its own group, `class: None`, so the groups add up to the headline's totals.
Reads nothing and decides nothing: sums of served figures, and SSM's rule from backend/three_week_rule (definition (b),
3 weeks of forecast demand), the function the headline uses.
"""
from __future__ import annotations

from backend import three_week_rule

CLASSES = ("A", "B", "C")


def _pct_less(rule: float, target: float) -> float | None:
    """How much less (positive) or more (negative) stock the targets hold than the rule, as a percent of the rule: the
    headline's own formula (policy_comparison.target_vs_rule_pct)."""
    return round((rule - target) / rule * 100, 1) if rule > 0 else None


def by_class(rows: list[dict]) -> list[dict]:
    """rows: dicts with forecast_value, ss_i, rop_i and tier (None when the product has no class in the run). Classes A,
    B, C in that order, then the unclassified group; a group with no product is left out."""
    groups: dict[str | None, dict] = {}
    for r in rows:
        tier = r.get("tier") if r.get("tier") in CLASSES else None
        forecast, target = float(r["forecast_value"]), float(r["rop_i"])
        g = groups.setdefault(tier, {"forecast": 0.0, "target": 0.0, "safety": 0.0, "count": 0, "above": 0})
        g["forecast"] += forecast
        g["target"] += target
        g["safety"] += float(r["ss_i"])
        g["count"] += 1
        # The headline's per-product test (policy_comparison.skus_above_rule).
        if target > three_week_rule.rule_from_forecast(forecast):
            g["above"] += 1
    out = []
    for tier in (*CLASSES, None):
        g = groups.get(tier)
        if g is None:
            continue
        rule = three_week_rule.rule_from_forecast(g["forecast"])
        out.append({
            "class": tier,
            "sku_count": g["count"],
            "lp_target_stock_units": round(g["target"], 2),
            "lp_safety_stock_units": round(g["safety"], 2),
            "rule_stock_units": round(rule, 2),
            "target_vs_rule_pct": _pct_less(rule, g["target"]),
            "skus_above_rule": g["above"],
        })
    return out


# The two sides of the rule (2026-12-04, Kelvin: option 2 "with both"). The live plan holds Class A products only, so
# by_class has one bar; this splits the same rows by the headline's own per-product test (target above 3 weeks of the
# product's forecast, or not), with each side's products and its safety stock's share of its target. The split is
# defined by the rule, so it says where the plan puts more stock and where less, not why: the why is the safety stock,
# which the share shows.
RULE_SIDES = ("above", "at_or_below")


def _product(r: dict) -> dict:
    forecast, target, safety = float(r["forecast_value"]), float(r["rop_i"]), float(r["ss_i"])
    rule = three_week_rule.rule_from_forecast(forecast)
    weeks = three_week_rule.weeks_of_cover(target, three_week_rule.weekly_from_forecast(forecast))
    return {
        "sku_id": r.get("sku_id"),
        "product_name": r.get("product_name"),
        "class": r.get("tier") if r.get("tier") in CLASSES else None,
        "forecast_units": round(forecast, 2),
        "rule_stock_units": round(rule, 2),
        "lp_target_stock_units": round(target, 2),
        "lp_safety_stock_units": round(safety, 2),
        "gap_units": round(target - rule, 2),
        "target_weeks": round(weeks, 2) if weeks is not None else None,
    }


def by_rule(rows: list[dict]) -> list[dict]:
    """rows: as by_class, plus sku_id and product_name. Two groups, `above` (target > the rule, the headline's
    skus_above_rule) then `at_or_below`; a side with no product is left out. Each lists its products, the furthest
    from the rule first."""
    sides: dict[str, list[dict]] = {k: [] for k in RULE_SIDES}
    for r in rows:
        p = _product(r)
        sides["above" if p["lp_target_stock_units"] > p["rule_stock_units"] else "at_or_below"].append(p)
    out = []
    for key in RULE_SIDES:
        products = sides[key]
        if not products:
            continue
        products.sort(key=lambda p: p["gap_units"], reverse=(key == "above"))
        forecast = sum(p["forecast_units"] for p in products)
        target = sum(p["lp_target_stock_units"] for p in products)
        safety = sum(p["lp_safety_stock_units"] for p in products)
        rule = three_week_rule.rule_from_forecast(forecast)
        weeks = three_week_rule.weeks_of_cover(target, three_week_rule.weekly_from_forecast(forecast))
        out.append({
            "key": key,
            "sku_count": len(products),
            "lp_target_stock_units": round(target, 2),
            "lp_safety_stock_units": round(safety, 2),
            "rule_stock_units": round(rule, 2),
            "target_vs_rule_pct": _pct_less(rule, target),
            "safety_stock_share_pct": round(safety / target * 100, 1) if target > 0 else None,
            "lp_target_weeks": round(weeks, 2) if weeks is not None else None,
            "products": products,
        })
    return out
