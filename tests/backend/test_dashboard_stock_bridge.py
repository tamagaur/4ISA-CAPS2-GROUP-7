from backend import marts
from backend import stock_bridge


def _stock_rows(periods, product_values):
    return [
        {
            "period": period,
            "product_key": product_key,
            "sku_code": f"SKU-{product_key}",
            "product_name": f"Product {product_key}",
            "pieces": pieces,
            "missing_piece_rows": 0,
        }
        for period in periods
        for product_key, pieces in product_values.get(period, {}).items()
    ]


def test_bridge_uses_implied_receipts_and_ranks_monthly_stock_changes(monkeypatch):
    values = {
        "2025-12": {key: 100 for key in range(1, 7)},
        "2026-01": {key: 100 + key * 10 for key in range(1, 7)},
        "2026-02": {key: 110 + key * 10 for key in range(1, 7)},
    }

    def rows(_db, _sql, params):
        assert params["periods"] == ["2025-12", "2026-01", "2026-02"]
        return _stock_rows(params["periods"], values)

    monkeypatch.setattr(stock_bridge.batch, "rows", rows)
    monkeypatch.setattr(
        marts,
        "product_sales",
        lambda *_args: [
            {
                "period": "2026-01",
                "product_key": key,
                "pieces": 10,
                "data_kind": "generated" if key == 1 else "real",
                "source": "demo_backcast" if key == 1 else "unilever_sku_demand",
                "estimated": key == 1,
            }
            for key in range(1, 7)
        ],
    )

    result = stock_bridge.stock_bridge(object(), "2026-01", "2026-02", "preview")
    january = result["months"][0]

    assert result["receipts_source"] == "implied"
    assert january["opening_stock"] == 600
    assert january["pieces_sold"] == 60
    assert january["closing_stock"] == 810
    assert january["implied_receipts"] == 270
    assert january["opening_stock"] + january["implied_receipts"] - january["pieces_sold"] == january["closing_stock"]
    # Receipts are worked out, so the bridge adds up by construction and says only that (2026-12-04): no
    # always-null "unexplained" field and no guessed list of causes.
    assert "unexplained" not in january
    assert "territory_note" not in result
    assert result["receipts_label"] == "Receipts, worked out"
    assert "not recorded" in result["receipts_note"]
    assert "by construction" in result["receipts_note"]
    assert "returns" not in result["receipts_note"]
    assert january["generated_sales_month"] is True
    assert [row["sku_id"] for row in january["top_products"]] == [
        "SKU-6", "SKU-5", "SKU-4", "SKU-3", "SKU-2",
    ]


def test_blank_sales_does_not_create_an_implied_bridge(monkeypatch):
    def rows(_db, _sql, params):
        values = {
            "2025-12": {1: 100},
            "2026-01": {1: 120},
            "2026-02": {1: 130},
        }
        return _stock_rows(params["periods"], values)

    monkeypatch.setattr(stock_bridge.batch, "rows", rows)
    monkeypatch.setattr(
        marts,
        "product_sales",
        lambda *_args: [{
            "period": "2026-01", "product_key": 1, "pieces": None,
            "data_kind": "real", "source": "unilever_sku_demand", "estimated": False,
        }],
    )

    result = stock_bridge.stock_bridge(object(), "2026-01", "2026-01")
    january = result["months"][0]

    assert january["available"] is False
    assert january["implied_receipts"] is None
    assert "blank or unconfirmed piece quantity" in january["reason"]


def test_missing_opening_count_blocks_the_bridge(monkeypatch):
    def rows(_db, _sql, params):
        return _stock_rows(
            params["periods"],
            {"2026-02": {1: 130}},
        )

    monkeypatch.setattr(stock_bridge.batch, "rows", rows)
    monkeypatch.setattr(marts, "product_sales", lambda *_args: [])

    result = stock_bridge.stock_bridge(object(), "2026-02", "2026-02")
    february = result["months"][0]

    assert february["available"] is False
    assert february["implied_receipts"] is None
    assert "No complete stock count" in february["reason"]
