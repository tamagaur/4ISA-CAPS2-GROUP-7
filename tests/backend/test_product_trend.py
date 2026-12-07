"""backend/product_trend.py: the product list and one product's monthly stock and pieces sold (Dec 7 revisions), read only.
All products and quantities here are made up."""
import pytest

from backend import product_trend as pt

LATEST = "2026-02"


def _wire(monkeypatch, *, sales=(), stock=(), counts=None, product=True, tier="A"):
    """The module's four reads for one product. counts: the months a stock count was taken."""
    counts = [f"2025-{m:02d}" for m in range(3, 13)] + ["2026-01", "2026-02"] if counts is None else counts

    def rows(_db, sql, params=None):
        if sql is pt.PRODUCT_SQL:
            return [{"product_key": 1, "sku_code": "EX-1", "product_name": "Example"}] if product else []
        if sql is pt.SALES_SQL:
            return [{"period": p, "pieces": q} for p, q in sales]
        if sql is pt.STOCK_SQL:
            return [{"period": p, "pieces": q, "missing": 0 if q is not None else 1} for p, q in stock]
        if sql is pt.COUNTS_SQL:
            return [{"period": p, "count_date": f"{p}-28"} for p in counts]
        if sql == pt.tier_sql():
            return [{"tier": tier}] if tier else []
        raise AssertionError(sql)

    monkeypatch.setattr(pt.batch, "rows", rows)
    monkeypatch.setattr(pt.marts, "latest_sales_period", lambda db, who: LATEST)
    monkeypatch.setattr(pt, "latest_abc_periods", lambda db, who: {"unilever": LATEST})


def test_twelve_months_by_default_ending_at_the_latest_sales_month_each_one_selectable_in_the_stock_bridge(monkeypatch):
    _wire(monkeypatch, sales=[("2025-03", 10), (LATEST, 20)], stock=[("2025-03", 5), (LATEST, 7)])
    out = pt.series(object(), "EX-1")
    assert [p["month"] for p in out["points"]][:1] == ["2025-03"] and out["points"][-1]["month"] == LATEST
    assert len(out["points"]) == 12 and out["window"] == {"start": "2025-03", "end": LATEST, "months": 12, "label": out["window"]["label"]}
    assert out["abc_class"] == "A" and out["abc_period"] == LATEST
    last = out["points"][-1]
    assert (last["stock_pieces"], last["sold_pieces"]) == (7, 20)
    assert last["bridge_query"] == {"principal": "unilever", "period": LATEST, "start_period": LATEST, "sku": "EX-1"}


def test_six_months_and_an_end_after_the_latest_sales_month_is_capped(monkeypatch):
    _wire(monkeypatch, sales=[("2025-03", 10), (LATEST, 20)])
    out = pt.series(object(), "EX-1", months=6, end="2026-05")
    assert [p["month"] for p in out["points"]] == ["2025-09", "2025-10", "2025-11", "2025-12", "2026-01", LATEST]
    assert out["requested_end"] == "2026-05" and out["window"]["end"] == LATEST


def test_a_product_with_under_six_months_of_history_has_nulls_before_it_started_never_zeros(monkeypatch):
    _wire(monkeypatch, sales=[("2025-12", 4), (LATEST, 6)], stock=[("2025-12", 3), (LATEST, 2)])
    out = pt.series(object(), "EX-1")
    assert out["months_of_history"] == 3 and out["short_history"] is True
    by_month = {p["month"]: p for p in out["points"]}
    before = by_month["2025-11"]
    assert (before["sold_pieces"], before["sold_reason"]) == (None, "outside_product_lifespan")
    assert (before["stock_pieces"], before["stock_reason"]) == (None, "outside_product_lifespan")
    gap = by_month["2026-01"]          # on sale, no row: sold nothing; counted month without it: 0 on hand
    assert (gap["sold_pieces"], gap["sold_reason"]) == (0.0, "no_sale")
    assert (gap["stock_pieces"], gap["stock_reason"]) == (0.0, "not_in_count")
    assert out["gap_note"] and "outside_product_lifespan" in out["reasons"]


def test_zero_stock_is_zero_and_a_month_with_no_count_is_null(monkeypatch):
    _wire(monkeypatch, sales=[("2025-03", 10), (LATEST, 20)], stock=[("2025-03", 5), (LATEST, 0)], counts=["2025-03", LATEST])
    by_month = {p["month"]: p for p in pt.series(object(), "EX-1")["points"]}
    assert (by_month[LATEST]["stock_pieces"], by_month[LATEST]["stock_reason"]) == (0.0, None)
    assert (by_month["2026-01"]["stock_pieces"], by_month["2026-01"]["stock_reason"]) == (None, "no_stock_count")


def test_blank_quantity_and_missing_pack_size_are_null_with_their_reason(monkeypatch):
    _wire(monkeypatch, sales=[("2025-03", 10), (LATEST, None)], stock=[(LATEST, None)])
    last = pt.series(object(), "EX-1")["points"][-1]
    assert (last["sold_pieces"], last["sold_reason"]) == (None, "blank_capture")
    assert (last["stock_pieces"], last["stock_reason"]) == (None, "no_pack_size")


def test_an_unknown_product_is_none_and_only_six_or_twelve_months_are_allowed(monkeypatch):
    _wire(monkeypatch, product=False)
    assert pt.series(object(), "NOPE") is None
    with pytest.raises(ValueError):
        pt.series(object(), "EX-1", months=9)


def test_the_product_list_puts_class_a_first_then_b_c_and_unclassified(monkeypatch):
    listed = [
        {"sku_code": "U", "product_name": "u", "tier": None, "revenue_share": None, "has_sales": False, "has_stock": True},
        {"sku_code": "C", "product_name": "c", "tier": "C", "revenue_share": 0.001, "has_sales": True, "has_stock": True},
        {"sku_code": "A2", "product_name": "a2", "tier": "A", "revenue_share": 0.01, "has_sales": True, "has_stock": True},
        {"sku_code": "B", "product_name": "b", "tier": "B", "revenue_share": 0.005, "has_sales": True, "has_stock": False},
        {"sku_code": "A1", "product_name": "a1", "tier": "A", "revenue_share": 0.09, "has_sales": True, "has_stock": True},
    ]
    monkeypatch.setattr(pt.batch, "rows", lambda db, sql, params=None: listed)
    monkeypatch.setattr(pt, "latest_abc_periods", lambda db, who: {"unilever": LATEST})
    out = pt.product_list(object())
    assert [p["sku_id"] for p in out["products"]] == ["A1", "A2", "B", "C", "U"]
    assert [p["abc_class"] for p in out["products"]] == ["A", "A", "B", "C", None]
    assert out["count"] == 5 and out["class_a_count"] == 2 and out["abc"]["period"] == LATEST and out["abc"]["method"] == "t12m_new"
