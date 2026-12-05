"""
tests/backend/test_dashboard_pieces.py - backend/dashboard_pieces.py, the Summary tiles in pieces (2026-11-30).

The marts readers are replaced by fakes, so nothing touches a database. What is pinned: Unilever only (any other
scope says why, never 0); each comparison names its month; a missing month or count is null with a reason; the
year-ago stock point is that exact month's count, never a neighbour's; and stock carries no "better" direction
while decision D2b (which 3-week rule) is open.
"""
from __future__ import annotations

import pytest

from backend import dashboard_pieces, marts


@pytest.fixture
def fake_marts(monkeypatch):
    sold = {"2026-02": 268400.0, "2026-01": 286200.0, "2025-02": 257100.0}
    counts = {"2026-02": 271000.0, "2026-01": 262000.0}          # no Feb 2025 count

    monkeypatch.setattr(marts, "pieces_by_period", lambda db, periods, who, mode="real": {p: sold.get(p) for p in periods})
    monkeypatch.setattr(marts, "stock_pieces_at", lambda db, period, who: counts.get(period))

    def at_or_before(db, end, scope):
        earlier = [p for p in counts if p <= end]
        return max(earlier) if earlier else None
    monkeypatch.setattr(marts, "stock_period_at_or_before", at_or_before)
    monkeypatch.setattr(dashboard_pieces, "unusual_stock_snapshots", lambda who, periods: {})
    monkeypatch.setattr(dashboard_pieces, "count_pack_size_coverage", lambda db, period: {"products": 300, "no_pack_size": 0})
    return sold, counts


def test_a_count_flagged_unusual_is_never_the_point_compared_with(fake_marts, monkeypatch):
    """Live, 2026-11-30: Unilever's Feb 2026 count is flagged unusual (backend/data_notes), and the stock card's own
    trend skips it. The tile does too: the previous point is the latest earlier count that is not flagged."""
    _, counts = fake_marts
    counts.update({"2026-03": 1685621.0, "2026-02": 3800930.0, "2026-01": 262000.0})
    monkeypatch.setattr(dashboard_pieces, "unusual_stock_snapshots",
                        lambda who, periods: {p: "flagged" for p in periods if p == "2026-02"})
    out = dashboard_pieces.stock_pieces(None, "unilever", "2026-03")
    assert out["period"] == "2026-03" and out["unusual"] is None
    assert out["previous"]["label"] == "Jan 2026", "Feb 2026 is flagged, so the point is Jan 2026"
    # D1 (Yuan, 2026-12-02): as the headline month itself, a flagged count is shown, with its flag.
    flagged = dashboard_pieces.stock_pieces(None, "unilever", "2026-02")
    assert (flagged["period"], flagged["pieces"], flagged["unusual"]) == ("2026-02", 3800930.0, "flagged")


def test_sold_pieces_compare_with_the_month_before_and_a_year_earlier(fake_marts):
    out = dashboard_pieces.sold_pieces(None, "unilever", "2026-02", "real")
    assert out["available"] and out["pieces"] == 268400.0 and out["better"] == "up"
    # Per day (audit AN-2, 2026-12-05): 268,400 / 28 against 286,200 / 31 is +3.8%; the raw totals' -6.2% was the day count.
    assert (out["previous"]["label"], out["previous"]["change_pct"]) == ("Jan 2026", 3.8)
    assert (out["year_ago"]["label"], out["year_ago"]["change_pct"]) == ("Feb 2025", 4.4), "28 days each, as before"
    assert (out["days"], out["previous"]["days"], out["change_basis"]) == (28, 31, "per_day")


def test_flat_daily_sales_read_the_same_from_january_to_february(monkeypatch):
    """Audit AN-2's check: 1,000 pieces a day every day is no change, whatever the month's length."""
    monkeypatch.setattr(marts, "pieces_by_period", lambda db, periods, who, mode="real": {
        p: 1000.0 * dashboard_pieces._days(p) for p in periods})
    out = dashboard_pieces.sold_pieces(None, "unilever", "2026-02", "real")
    assert out["previous"]["change_pct"] == 0.0 and out["year_ago"]["change_pct"] == 0.0
    leap = dashboard_pieces.sold_pieces(None, "unilever", "2025-02", "real")   # against Feb 2024's 29 days
    assert (leap["year_ago"]["days"], leap["year_ago"]["change_pct"]) == (29, 0.0)


def test_a_month_with_no_pieces_is_null_with_a_reason_never_zero(fake_marts):
    out = dashboard_pieces.sold_pieces(None, "unilever", "2025-01", "real")   # neither Jan 2025 nor its neighbours
    assert out["available"] is False and out["pieces"] is None
    assert out["reason"] == "No pieces recorded for Jan 2025"
    assert out["previous"]["pieces"] is None and out["previous"]["change_pct"] is None


@pytest.mark.parametrize("scope", ["delmonte", "all"])
def test_pieces_are_unilevers_and_other_scopes_say_why(fake_marts, scope):
    for out in (dashboard_pieces.sold_pieces(None, scope, "2026-02", "real"),
                dashboard_pieces.stock_pieces(None, scope, "2026-02")):
        assert out["available"] is False and "pieces" not in out
        assert "Del Monte" in out["reason"]


def test_the_year_ago_stock_point_is_that_months_count_or_says_there_is_none(fake_marts):
    out = dashboard_pieces.stock_pieces(None, "unilever", "2026-02")
    assert (out["period"], out["pieces"]) == ("2026-02", 271000.0), "the headline month's own count"
    assert (out["previous"]["label"], out["previous"]["change_pct"]) == ("Jan 2026", 3.4)
    assert out["year_ago"]["pieces"] is None and out["year_ago"]["reason"] == "No count for Feb 2025"
    assert out["better"] is None and "D2b" in out["better_note"], "no direction until the team picks the rule"


def test_the_stock_tile_says_how_many_counted_products_have_no_pack_size(fake_marts, monkeypatch):
    """Audit AN-6 (2026-12-05): the pieces total leaves out a product with no pack size; the tile says how many, and says
    nothing extra when none is left out."""
    whole = dashboard_pieces.stock_pieces(None, "unilever", "2026-02")
    assert (whole["products_in_count"], whole["products_no_pack_size"], whole["no_pack_size_note"]) == (300, 0, None)
    monkeypatch.setattr(dashboard_pieces, "count_pack_size_coverage", lambda db, period: {"products": 1300, "no_pack_size": 12})
    out = dashboard_pieces.stock_pieces(None, "unilever", "2026-02")
    assert out["products_no_pack_size"] == 12
    assert out["no_pack_size_note"] == ("12 of 1,300 products in the Feb 2026 count have no pack size on file, "
                                       "so they are left out of this total.")
    monkeypatch.setattr(dashboard_pieces, "count_pack_size_coverage", lambda db, period: None)
    unknown = dashboard_pieces.stock_pieces(None, "unilever", "2026-02")
    assert unknown["products_no_pack_size"] is None and unknown["no_pack_size_note"] is None


def test_the_headline_stock_is_the_months_own_count_never_an_earlier_one(fake_marts):
    """D1 (Yuan, 2026-12-02): a headline month with no count has no stock headline; Feb 2026's count is not borrowed."""
    out = dashboard_pieces.stock_pieces(None, "unilever", "2026-12")
    assert out["available"] is False and "pieces" not in out
    assert (out["period"], out["reason"]) == ("2026-12", "No Unilever stock count for Dec 2026.")


def test_class_shares_show_the_pesos_classes_share_of_pieces_never_a_re_ranking(fake_marts, monkeypatch):
    """Adviser C1/C2 (2026-11-29): "Class A = 16% is by peso; it will differ by quantity". The classes stay the pesos
    ranking (D6); each row is their share of pieces sold and of stock pieces."""
    ranked = [{"product_key": 1, "class": "A", "pieces": 60.0}, {"product_key": 2, "class": "B", "pieces": 30.0},
              {"product_key": 3, "class": "C", "pieces": 10.0}, {"product_key": 4, "class": "C", "pieces": None}]
    monkeypatch.setattr(marts, "stock_pieces_by_product", lambda db, period, keys: {1: 50.0, 2: 25.0, 3: 25.0})
    out = dashboard_pieces.class_shares(None, "unilever", ranked, "2026-02")
    assert out["available"] and out["count_label"] == "Feb 2026"
    assert out["classes"]["A"] == {"pieces_sold_share_pct": 60.0, "stock_pieces_share_pct": 50.0}
    assert out["classes"]["C"]["pieces_sold_share_pct"] == 10.0, "a product with no pieces adds nothing, never a 0 share made up"
    assert dashboard_pieces.class_shares(None, "delmonte", ranked, "2026-02")["available"] is False


def _item(sku, on_hand, ss, target, forecast, not_counted=False, tier="A"):
    from types import SimpleNamespace
    return SimpleNamespace(sku_id=sku, product_name=f"P{sku}", tier=tier, current_stock=on_hand, stock_not_in_count=not_counted,
                           ss_i=ss, rop_i=target, forecast_units=forecast)


def test_plan_gaps_measure_more_than_needed_against_the_plans_own_need():
    """D3 (Yuan, 2026-12-02): the plan's need is this month's forecast plus target stock (lp.py: need = F + T - S).
    Statuses: could_run_out (on hand < safety stock), more_than_needed (gap_plan > 0), below_required otherwise, so
    stock above target but within the month's demand is "below required", never "more than needed"."""
    items = [_item("1", 500, 100, 300, 100),     # 500 > 300 + 100: 100 more than needed
             _item("2", 350, 100, 300, 100),     # above target, within this month's demand: below required, not excess
             _item("3", 50, 100, 300, 100),      # below safety stock: could run out, 50 short
             _item("4", None, 100, 300, 100, not_counted=True)]   # not in the count: read as 0, as the plan reads it
    out = dashboard_pieces.plan_gaps(items, 3, 4.33, prices={"1": 2.5})
    assert out["more_than_needed"] == {"products": 1, "pieces": 100.0, "value": 250.0, "valued_products": 1}
    assert out["could_run_out"] == {"products": 2, "pieces_short": 150.0, "not_in_count": 1}
    status = {r["sku_id"]: r["status"] for r in out["by_plan"]}
    assert status == {"1": "more_than_needed", "2": "below_required", "3": "could_run_out", "4": "could_run_out"}
    assert out["below_required"] == {"products": 1}
    # Against the rule (definition b, 3 x 100 / 4.348214 = 69.0 pieces): its own status on its own baseline.
    rule_status = {r["sku_id"]: r["status_rule"] for r in out["by_rule"]}
    assert rule_status == {"1": "above_rule", "2": "above_rule", "3": "below_rule", "4": "below_rule"}
    assert len(out["by_plan"]) == len(out["by_rule"]) == 4, "every row is listed, no top-N cut"


def test_the_rule_series_sums_above_and_below_product_by_product(monkeypatch):
    """Adviser A3/A7: one product's extra stock never hides another's shortfall."""
    monkeypatch.setattr(marts, "product_sales", lambda db, s, e, who, mode="real": [
        {"product_key": 1, "period": "2026-02", "pieces": 40.0, "estimated": False},
        {"product_key": 2, "period": "2026-02", "pieces": 40.0, "estimated": False}])
    monkeypatch.setattr(marts, "pieces_by_period", lambda db, periods, who, mode="real": {p: 80.0 for p in periods})
    monkeypatch.setattr(marts, "stock_period_at_or_before", lambda db, end, scope: end)
    monkeypatch.setattr(marts, "stock_pieces_by_product", lambda db, p, keys: {1: 100.0, 2: 0.0})
    monkeypatch.setattr(marts, "stock_pieces_at", lambda db, p, who: 100.0)
    monkeypatch.setattr(dashboard_pieces, "unusual_stock_snapshots", lambda who, periods: {})
    # Counted products outside the series' product set: one query per month, answered here without a database.
    monkeypatch.setattr(dashboard_pieces.batch, "first", lambda db, sql, params=None: {"products": 0, "pieces": None})
    out = dashboard_pieces.stock_rule_series(None, "unilever", ["2026-02"], "real", 3)
    pt = out["points"][0]
    assert pt["rule"] == 60.0, "3 weeks of 40 pieces over the 4 weeks of Feb, per product, summed"
    assert (pt["above_rule"], pt["below_rule"]) == (70.0, 30.0), "never netted to 40"
    assert (pt["products_above"], pt["products_below"]) == (1, 1)
    assert pt["outside_set"] == {"products": 0, "pieces": 0.0}
    assert out["rule_definition"]["key"] == "sales"


def test_a_product_netting_below_zero_has_a_rule_of_zero_not_less(monkeypatch):
    """Audit AN-5 (2026-12-05): returns that outrun a month's sales give that product no rule, never a negative one."""
    monkeypatch.setattr(marts, "product_sales", lambda db, s, e, who, mode="real": [
        {"product_key": 1, "period": "2026-02", "pieces": 40.0, "estimated": False},
        {"product_key": 2, "period": "2026-02", "pieces": -20.0, "estimated": False}])
    monkeypatch.setattr(marts, "pieces_by_period", lambda db, periods, who, mode="real": {p: 20.0 for p in periods})
    monkeypatch.setattr(marts, "stock_period_at_or_before", lambda db, end, scope: end)
    monkeypatch.setattr(marts, "stock_pieces_by_product", lambda db, p, keys: {1: 100.0, 2: 10.0})
    monkeypatch.setattr(marts, "stock_pieces_at", lambda db, p, who: 110.0)
    monkeypatch.setattr(dashboard_pieces, "unusual_stock_snapshots", lambda who, periods: {})
    monkeypatch.setattr(dashboard_pieces.batch, "first", lambda db, sql, params=None: {"products": 0, "pieces": None})
    pt = dashboard_pieces.stock_rule_series(None, "unilever", ["2026-02"], "real")["points"][0]
    assert pt["rule"] == 30.0, "product 1's 3 weeks of 40 over Feb's 4 weeks, plus 0 for product 2 (was 30 - 15 = 15)"
    assert (pt["above_rule"], pt["below_rule"]) == (80.0, 0.0), "product 2's 10 pieces are 10 above 0, not 25 above -15"
    assert (pt["products_above"], pt["products_below"]) == (2, 0)


def test_a_month_with_no_sales_recorded_has_no_rule_never_zero(monkeypatch):
    """D2 definition (a): no sales recorded means no rule value (None, "no sales recorded"); the stock still shows."""
    monkeypatch.setattr(marts, "product_sales", lambda db, s, e, who, mode="real": [
        {"product_key": 1, "period": "2026-01", "pieces": 40.0, "estimated": False}])
    monkeypatch.setattr(marts, "pieces_by_period", lambda db, periods, who, mode="real": {p: None for p in periods})
    monkeypatch.setattr(marts, "stock_period_at_or_before", lambda db, end, scope: end)
    monkeypatch.setattr(marts, "stock_pieces_at", lambda db, p, who: 100.0)
    monkeypatch.setattr(dashboard_pieces, "unusual_stock_snapshots", lambda who, periods: {})
    pt = dashboard_pieces.stock_rule_series(None, "unilever", ["2026-02"], "real")["points"][0]
    assert (pt["stock"], pt["rule"], pt["rule_reason"]) == (100.0, None, "no sales recorded")
    assert pt["above_rule"] is None and pt["below_rule"] is None


def test_count_before_range_carries_its_partial_count_flag(monkeypatch):
    monkeypatch.setattr(marts, "product_sales", lambda db, start, end, who, mode="real": [])
    monkeypatch.setattr(marts, "pieces_by_period", lambda db, periods, who, mode="real": {p: None for p in periods})
    monkeypatch.setattr(marts, "stock_period_at_or_before", lambda db, end, scope: end)
    monkeypatch.setattr(marts, "stock_pieces_at", lambda db, period, who: 100.0)
    monkeypatch.setattr(dashboard_pieces, "unusual_stock_snapshots", lambda who, periods: {})
    monkeypatch.setattr(
        dashboard_pieces,
        "partial_stock_counts",
        lambda who, periods: {"2026-01": "Partial opening count"} if "2026-01" in periods else {},
    )

    out = dashboard_pieces.stock_rule_series(None, "unilever", ["2026-02"], "real")

    assert out["count_before_range"]["partial"] == "Partial opening count"


class _CatSession:
    """Answers dashboard_pieces._categories_query with fixed categories."""
    def __init__(self, cats):
        self.cats = cats

    def execute(self, stmt, params=None):
        from tests.backend.test_dashboard_range import FakeResult
        return FakeResult([{"sku_code": k, "category": v} for k, v in self.cats.items() if k in params["skus"]])


def test_shelf_life_risk_splits_the_excess_by_whether_the_goods_expire():
    """Adviser 0:24:27 / 0:26:14: spoilage differs by product; over-cover is fine for goods that keep. SSM sends no
    spoilage figure, so the split is by category (Yuan's grouping D4, 2026-12-02); only stock above SSM's rule counts,
    the rule being definition (b), 3 x forecast / 4.348214. Unclassified is its own 'unknown' group (also served as
    'not_grouped'), and at_risk is sorted by value above the rule, highest first, unpriced last."""
    from analytics.params import WEEKS_PER_MONTH
    f = 10 * WEEKS_PER_MONTH                     # a forecast of 10 a week: the rule is 30 pieces
    items = [_item("F1", 300, 10, 50, f),        # food, 270 above, 30 weeks, priced 2.0 -> 540
             _item("F3", 130, 10, 50, f),        # food (Mini Meals, added by D4), 100 above, priced 9.0 -> 900
             _item("F4", 80, 10, 50, f),         # food, 50 above, no price -> listed last
             _item("H1", 500, 10, 50, f),        # Home & Hygiene, 470 above: money tied up, keeps
             _item("U1", 60, 10, 50, f),         # Unclassified: 30 above, unknown
             _item("F2", 20, 10, 50, f)]         # food under the rule: not at risk
    gaps = dashboard_pieces.plan_gaps(items)
    session = _CatSession({"F1": "COOKING AIDS", "F3": "MINI MEALS", "F4": "CONDIMENTS", "H1": "HOME & HYGIENE",
                           "U1": "UNCLASSIFIED", "F2": "CONDIMENTS"})
    out = dashboard_pieces.shelf_life_risk(session, gaps, prices={"F1": 2.0, "F3": 9.0})
    assert (out["expiring"]["products"], out["expiring"]["pieces"], out["expiring"]["value"]) == (3, 420.0, 1440.0)
    assert out["expiring"]["unpriced_products"] == 1
    assert out["keeping"]["products"] == 1 and out["keeping"]["value"] is None, "no price: no value, never a 0"
    assert out["unknown"]["products"] == 1 and out["not_grouped"] == out["unknown"]
    assert [r["sku_id"] for r in out["at_risk"]] == ["F3", "F1", "F4"], "by value at risk, unpriced last"
    assert out["at_risk"][1]["weeks_of_cover"] == 30.0
    assert "assumed from category" in out["basis"]


def test_beverages_are_food_that_expires():
    """Yuan's D8 (2026-12-02): Beverages = food (expires). Unilever's category reads BEVERAGES, Del Monte's BEVERAGE;
    both are in the food group, listed once as 'Beverages'."""
    assert dashboard_pieces.shelf_group("BEVERAGES") == "expiring"
    assert dashboard_pieces.shelf_group("Beverage") == "expiring"
    assert dashboard_pieces.shelf_group("UNCLASSIFIED") == "unknown"
    # R3 (Yuan, 2026-12-02): Unilever's category is named with "CATEGORY" at the end (2 products); longer shelf life.
    assert dashboard_pieces.shelf_group("NON CORPORATE PERSONAL CARE CATEGORY") == "keeping"
    from analytics.params import WEEKS_PER_MONTH
    f = 10 * WEEKS_PER_MONTH
    gaps = dashboard_pieces.plan_gaps([_item("B1", 130, 10, 50, f), _item("H1", 500, 10, 50, f)])
    out = dashboard_pieces.shelf_life_risk(_CatSession({"B1": "BEVERAGES", "H1": "HOME & HYGIENE"}), gaps,
                                           prices={"B1": 3.0})
    assert (out["expiring"]["products"], out["expiring"]["pieces"]) == (1, 100.0)
    assert [r["sku_id"] for r in out["at_risk"]] == ["B1"]
    assert out["expiring_categories"].count("Beverages") == 1 and "Beverage" not in out["expiring_categories"]


def test_money_tied_up_lists_every_valued_product_most_value_first():
    """The card's "See all" list (2026-12-03, adviser F1): every product above its need that has a price, most value
    first; the first five are still `top`, and the rest's totals still match `others`. An unpriced product is counted,
    never valued at 0."""
    f = 10
    items = [_item(str(k), 400 + 10 * k, 10, 50, f) for k in range(1, 8)] + [_item("U", 900, 10, 50, f)]
    prices = {str(k): float(k) for k in range(1, 8)}
    tied = dashboard_pieces.plan_gaps(items, prices=prices)["tied_up"]
    assert [r["sku_id"] for r in tied["items"]] == ["7", "6", "5", "4", "3", "2", "1"]
    assert tied["top"] == tied["items"][:5]
    assert tied["others"]["products"] == 2
    assert tied["others"]["value"] == round(sum(r["value"] for r in tied["items"][5:]), 2)
    assert tied["total"] == round(sum(r["value"] for r in tied["items"]), 2)
    assert tied["unpriced_products"] == 1 and all(r["sku_id"] != "U" for r in tied["items"])
