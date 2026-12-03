"""backend/plan_vs_rule.by_class: the plan's target stock against SSM's 3-week rule, by ABC class."""
import pytest

from backend import plan_vs_rule
from backend.three_week_rule import rule_from_forecast


def _row(tier, forecast, target, safety):
    return {"tier": tier, "forecast_value": forecast, "rop_i": target, "ss_i": safety}


def test_groups_add_up_to_the_headline_totals_in_class_order():
    rows = [_row("B", 50.0, 30.0, 10.0), _row("A", 100.0, 120.0, 40.0), _row("A", 20.0, 10.0, 2.0), _row(None, 8.0, 9.0, 3.0)]
    out = plan_vs_rule.by_class(rows)
    assert [g["class"] for g in out] == ["A", "B", None]  # no C product: no C group
    assert sum(g["sku_count"] for g in out) == len(rows)
    assert sum(g["lp_target_stock_units"] for g in out) == pytest.approx(169.0)
    assert sum(g["rule_stock_units"] for g in out) == pytest.approx(rule_from_forecast(178.0), abs=0.05)
    a = out[0]
    assert a["sku_count"] == 2
    assert a["lp_target_stock_units"] == pytest.approx(130.0)
    assert a["lp_safety_stock_units"] == pytest.approx(42.0)
    assert a["rule_stock_units"] == pytest.approx(rule_from_forecast(120.0), abs=0.005)


def test_percent_uses_the_headline_formula_and_sign():
    out = plan_vs_rule.by_class([_row("A", 100.0, 120.0, 40.0), _row("B", 50.0, 30.0, 10.0)])
    a, b = out
    rule_a, rule_b = rule_from_forecast(100.0), rule_from_forecast(50.0)
    # More than the rule reads negative, less reads positive (policy_comparison.target_vs_rule_pct).
    assert a["target_vs_rule_pct"] == pytest.approx(round((rule_a - 120.0) / rule_a * 100, 1))
    assert a["target_vs_rule_pct"] < 0 < b["target_vs_rule_pct"]
    assert b["target_vs_rule_pct"] == pytest.approx(round((rule_b - 30.0) / rule_b * 100, 1))
    # 120 is above 3 weeks of 100; 30 is below 3 weeks of 50 (the headline's per-product test).
    assert (a["skus_above_rule"], b["skus_above_rule"]) == (1, 0)


def test_unknown_tier_and_zero_forecast():
    out = plan_vs_rule.by_class([_row("Z", 0.0, 0.0, 0.0)])
    assert out == [{"class": None, "sku_count": 1, "lp_target_stock_units": 0.0, "lp_safety_stock_units": 0.0,
                    "rule_stock_units": 0.0, "target_vs_rule_pct": None, "skus_above_rule": 0}]
    assert plan_vs_rule.by_class([]) == []


def _named(sku, tier, forecast, target, safety):
    return {**_row(tier, forecast, target, safety), "sku_id": sku, "product_name": f"Product {sku}"}


def test_by_rule_splits_on_the_headline_test_and_adds_up():
    # Rule = 3 weeks of forecast: 100 -> 69.0, 50 -> 34.5, 20 -> 13.8.
    rows = [_named("a", "A", 100.0, 120.0, 60.0), _named("b", "A", 50.0, 30.0, 6.0),
            _named("c", "A", 20.0, 40.0, 25.0), _named("d", None, 20.0, 13.0, 1.0)]
    out = plan_vs_rule.by_rule(rows)
    assert [g["key"] for g in out] == ["above", "at_or_below"]
    above, below = out
    assert [p["sku_id"] for p in above["products"]] == ["a", "c"]          # biggest gap over the rule first
    assert [p["sku_id"] for p in below["products"]] == ["b", "d"]          # furthest under the rule first
    assert above["sku_count"] + below["sku_count"] == 4
    assert above["lp_target_stock_units"] + below["lp_target_stock_units"] == pytest.approx(203.0)
    assert above["safety_stock_share_pct"] == pytest.approx(round(85 / 160 * 100, 1))
    assert below["safety_stock_share_pct"] == pytest.approx(round(7 / 43 * 100, 1))
    assert above["target_vs_rule_pct"] < 0 < below["target_vs_rule_pct"]
    p = above["products"][0]
    assert p["rule_stock_units"] == pytest.approx(round(rule_from_forecast(100.0), 2))
    assert p["gap_units"] == pytest.approx(round(120.0 - rule_from_forecast(100.0), 2))
    assert p["target_weeks"] == pytest.approx(round(120.0 / (100.0 / 4.348214), 2), abs=0.01)
    assert below["products"][1]["class"] is None


def test_by_rule_leaves_out_an_empty_side_and_reads_a_target_equal_to_the_rule_as_at_or_below():
    rule = rule_from_forecast(10.0)
    out = plan_vs_rule.by_rule([_named("x", "A", 10.0, rule, 1.0), _named("z", "A", 0.0, 0.0, 0.0)])
    assert [g["key"] for g in out] == ["at_or_below"]
    assert out[0]["products"][-1]["target_weeks"] is None                  # no forecast: no weeks
    assert plan_vs_rule.by_rule([]) == []
