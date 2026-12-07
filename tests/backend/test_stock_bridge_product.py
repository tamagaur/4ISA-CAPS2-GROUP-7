"""The stock bridge's optional single product (Dec 7 revisions). Without it the answer is unchanged.
All products and quantities here are made up."""
from backend import marts
from backend import stock_bridge


def _wire(monkeypatch, stock, sales):
    """stock: {period: {key: pieces}}; sales: (period, key, pieces)."""
    monkeypatch.setattr(stock_bridge.batch, "rows", lambda _db, _sql, params: [
        {"period": p, "product_key": k, "sku_code": f"EX-{k}", "product_name": f"Example {k}", "pieces": v, "missing_piece_rows": 0}
        for p in params["periods"] for k, v in stock.get(p, {}).items()])
    monkeypatch.setattr(marts, "product_sales", lambda *_a: [
        {"period": p, "product_key": k, "pieces": q, "data_kind": "real", "source": "x", "estimated": False} for p, k, q in sales])


PRODUCT = {"product_key": 1, "sku_id": "EX-1", "product_name": "Example 1"}


def test_one_products_bridge_adds_up(monkeypatch):
    _wire(monkeypatch, {"2025-12": {1: 100, 2: 900}, "2026-01": {1: 70, 2: 900}}, [("2026-01", 1, 45), ("2026-01", 2, 500)])
    out = stock_bridge.stock_bridge(object(), "2026-01", "2026-01", product=PRODUCT)
    month = out["months"][0]
    assert (month["opening_stock"], month["implied_receipts"], month["pieces_sold"], month["closing_stock"]) == (100, 15, 45, 70)
    assert out["product"] == {"sku_id": "EX-1", "product_name": "Example 1"}
    assert [r["sku_id"] for r in month["top_products"]] == ["EX-1"]
    assert (month["opening_not_in_count"], month["closing_not_in_count"]) == (False, False)


def test_a_product_missing_from_a_count_that_was_taken_is_zero_there(monkeypatch):
    _wire(monkeypatch, {"2025-12": {2: 900}, "2026-01": {1: 30, 2: 900}}, [])
    month = stock_bridge.stock_bridge(object(), "2026-01", "2026-01", product=PRODUCT)["months"][0]
    assert (month["opening_stock"], month["pieces_sold"], month["closing_stock"], month["implied_receipts"]) == (0, 0, 30, 30)
    assert month["opening_not_in_count"] is True and month["available"] is True


def test_a_month_with_no_count_at_all_stays_unavailable(monkeypatch):
    _wire(monkeypatch, {"2026-01": {1: 30}}, [])
    month = stock_bridge.stock_bridge(object(), "2026-01", "2026-01", product=PRODUCT)["months"][0]
    assert month["available"] is False and month["opening_stock"] is None
    assert "opening month" in month["reason"]


def test_a_blank_quantity_of_this_product_blocks_its_bridge_and_another_products_does_not(monkeypatch):
    _wire(monkeypatch, {"2025-12": {1: 10, 2: 5}, "2026-01": {1: 4, 2: 5}}, [("2026-01", 1, 6), ("2026-01", 2, None)])
    assert stock_bridge.stock_bridge(object(), "2026-01", "2026-01", product=PRODUCT)["months"][0]["available"] is True
    two = {"product_key": 2, "sku_id": "EX-2", "product_name": "Example 2"}
    month = stock_bridge.stock_bridge(object(), "2026-01", "2026-01", product=two)["months"][0]
    assert month["available"] is False and month["pieces_sold"] is None


def test_without_a_product_the_answer_has_no_new_field(monkeypatch):
    _wire(monkeypatch, {"2025-12": {1: 10}, "2026-01": {1: 4}}, [("2026-01", 1, 6)])
    out = stock_bridge.stock_bridge(object(), "2026-01", "2026-01")
    assert "product" not in out
    assert not {"opening_not_in_count", "closing_not_in_count"} & set(out["months"][0])
