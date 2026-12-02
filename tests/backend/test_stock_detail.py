"""The products behind the stock cards (2026-10-19; D1/D2, Yuan 2026-12-02).

backend.marts.stock_detail lists ONE principal's stock count at one month: stock pesos and pieces per product and
their totals, nothing more. SSM's 3-week rule, weekly sales, weeks of cover and pesos above the rule are worked out
by backend.routers.dashboard_range.stock_detail_for with definition (a) of backend/three_week_rule: 3 x that month's
own pieces sold / (days in the month / 7), per product, the piece rule priced at the product's own pesos per piece
in the count. A month with no sales recorded has no rule; a month with no count of its own has no list."""
from __future__ import annotations

import pytest

from backend import marts
from backend.routers import dashboard_range


class FakeResult:
    def __init__(self, rows):
        self._rows = rows

    def mappings(self):
        return self

    def all(self):
        return self._rows


class FakeDB:
    def __init__(self, rows):
        self.rows = rows
        self.params = None

    def execute(self, stmt, params=None):
        sql = str(stmt)
        assert "WITH stock AS" in sql and "mart.inventory_mart_real" in sql
        self.params = params
        return FakeResult(self.rows)


def _row(key, pesos, pieces=100.0):
    return {"product_key": key, "sku_code": f"SKU{key}", "product_name": f"Product {key}",
            "category_path": "CAT", "pesos": pesos, "pieces": pieces, "sales_pesos": None}


@pytest.fixture
def counted(monkeypatch):
    """Feb 2026 (28 days, so exactly 4 weeks) has a Unilever count, counted 2 Mar 2026; Jan 2026 has none."""
    counts = {"2026-02"}
    monkeypatch.setattr(marts, "count_dates", lambda db, periods, scope: {"2026-02": "2026-03-02"})
    monkeypatch.setattr(marts, "stock_period_at_or_before",
                        lambda db, end, scope: max((p for p in counts if end and p <= end), default=None))
    monkeypatch.setattr(marts, "stock_coverage",
                        lambda db, period, scope: [] if period is None else (["delmonte"] if scope == "delmonte" else ["unilever"]))
    return counts


def _sales(monkeypatch, month_total, per_product):
    """The month's pieces sold: the principal's total and each product's (product_key -> pieces)."""
    monkeypatch.setattr(marts, "pieces_by_period", lambda db, periods, who, mode="real": {p: month_total for p in periods})
    monkeypatch.setattr(marts, "product_sales", lambda db, s, e, who, mode="real": [
        {"product_key": k, "period": s, "pieces": v, "estimated": False} for k, v in per_product.items()])


def test_marts_stock_detail_lists_stock_only_for_the_counts_own_month(counted):
    db = FakeDB([_row(1, 2_000.0, 1_000.0), _row(2, 200.0, 100.0)])
    out = marts.stock_detail(db, "unilever", "2026-02")
    assert out["totals"] == {"products": 2, "pesos": 2_200.0, "pieces": 1_100.0}
    assert set(out["items"][0]) == {"product_key", "sku_id", "product_name", "category_path", "pesos", "pieces"}, \
        "no copy of the rule lives in marts"
    assert out["count_date"] == "2026-03-02"
    assert db.params["period"] == db.params["start"] == db.params["end"] == "2026-02"


def test_each_products_cover_and_pesos_above_the_rule(counted, monkeypatch):
    """Definition (a): rule = 3 x the month's own pieces sold / 4 weeks (Feb 2026), priced at each product's own
    pesos per piece in the count."""
    db = FakeDB([
        _row(1, 2_000.0, 1_000.0),   # 2/pc; sold 400 -> 100 a week -> 10 weeks; rule 300 pcs; 700 pcs above = 1,400
        _row(2, 200.0, 100.0),       # 2/pc; sold 400 -> 100 a week -> 1 week: within the rule, 0 above
        _row(3, 500.0, 250.0),       # 2/pc; no sale this month: all 250 pcs (500 pesos) beyond the rule
    ])
    _sales(monkeypatch, 1_200.0, {1: 400.0, 2: 400.0})
    out = dashboard_range.stock_detail_for(db, "unilever", "2026-02")
    items = {i["product_key"]: i for i in out["items"]}
    assert items[1]["weekly_sales"] == pytest.approx(100.0)
    assert items[1]["weeks_of_cover"] == pytest.approx(10.0)
    assert items[1]["rule_pieces"] == pytest.approx(300.0)
    assert items[1]["above_rule_pesos"] == pytest.approx(1_400.0)
    assert items[2]["weeks_of_cover"] == pytest.approx(1.0)
    assert items[2]["above_rule_pesos"] == 0
    assert items[3]["weeks_of_cover"] is None and items[3]["no_sale_in_window"]
    assert items[3]["above_rule_pesos"] == pytest.approx(500.0)
    t = out["totals"]
    assert t["pesos"] == pytest.approx(2_700.0)
    assert t["above_rule_pesos"] == pytest.approx(1_900.0)
    assert t["above_rule_products"] == 2
    assert t["no_sale_products"] == 1
    # The card's cover: the count's pieces over the principal's own weekly sales that month (1,200 / 4 weeks).
    assert t["weekly_sales"] == pytest.approx(300.0)
    assert t["weeks_of_cover"] == pytest.approx(1_350.0 / 300.0, abs=0.01)
    assert out["months_used"] == 1
    assert out["sales_window"] == {"start": "2026-02", "end": "2026-02"}
    assert out["rule_definition"]["key"] == "sales"
    assert out["count_date"] == "2026-03-02"


def test_net_returns_never_raise_the_pesos_above_the_rule(counted, monkeypatch):
    """A product whose returns exceed its sales has no weekly sales, not negative ones."""
    _sales(monkeypatch, 1_200.0, {1: -50.0})
    out = dashboard_range.stock_detail_for(FakeDB([_row(1, 300.0, 150.0)]), "unilever", "2026-02")
    assert out["items"][0]["weekly_sales"] == 0
    assert out["items"][0]["above_rule_pesos"] == pytest.approx(300.0)


def test_del_monte_lists_stock_without_cover(counted, monkeypatch):
    _sales(monkeypatch, 1_200.0, {})
    out = dashboard_range.stock_detail_for(FakeDB([_row(1, 900.0, pieces=None)]), "delmonte", "2026-02")
    assert out["items"][0]["pesos"] == 900.0
    assert out["items"][0].get("weeks_of_cover") is None and out["items"][0].get("above_rule_pesos") is None
    assert out["totals"]["above_rule_pesos"] is None
    assert "category" in out["cover_blocked_reason"]


def test_a_month_with_no_sales_recorded_has_no_rule_never_zero(counted, monkeypatch):
    monkeypatch.setattr(marts, "pieces_by_period", lambda db, periods, who, mode="real": {p: None for p in periods})
    out = dashboard_range.stock_detail_for(FakeDB([_row(1, 2_000.0, 1_000.0)]), "unilever", "2026-02")
    assert out["totals"]["pesos"] == 2_000.0, "the stock still shows"
    assert out["totals"]["above_rule_pesos"] is None and out["months_used"] == 0
    assert out["cover_blocked_reason"] == "no sales recorded for Feb 2026"


def test_no_count_is_a_reason_not_a_zero(counted):
    out = marts.stock_detail(FakeDB([]), "unilever", None)
    assert out["totals"] is None and out["items"] == []
    assert out["blocked_reason"]


def test_a_month_without_its_own_count_never_borrows_an_earlier_one(counted):
    """D1: Mar 2026 has no count; the Feb 2026 count before it is not shown in its place."""
    out = dashboard_range.stock_detail_for(FakeDB([_row(1, 2_000.0, 1_000.0)]), "unilever", "2026-03")
    assert out["count_period"] is None and out["totals"] is None and out["items"] == []
    assert out["blocked_reason"] == "No stock count for Mar 2026."


def test_without_items_keeps_the_totals(counted, monkeypatch):
    _sales(monkeypatch, 1_200.0, {1: 400.0})
    out = dashboard_range.stock_detail_for(FakeDB([_row(1, 2_000.0, 1_000.0)]), "unilever", "2026-02", with_items=False)
    assert out["items"] == []
    assert out["totals"]["above_rule_pesos"] == pytest.approx(1_400.0)
