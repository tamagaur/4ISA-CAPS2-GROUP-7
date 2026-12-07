"""backend/forecast_pesos.py: forecast beside actual in pieces and pesos (Dec 7 revisions), read only.
All products, quantities and prices here are made up."""
import datetime

from backend import forecast_pesos as fp
from backend import forecast_tested as ft

MONTHS = ["2025-12", "2026-01", "2026-02"]
PLAN = datetime.date(2026, 3, 1)


def _wire(monkeypatch, *, run, sold, gated, generated=(), one=None):
    """run: (key, month, forecast); sold: (key, month, pieces or None, amount or None); gated: (key, forecast)."""
    def rows(_db, sql, params=None):
        if sql is fp.SALES_SQL:
            return [{"product_key": k, "month": m, "q": q or 0 if q is not None else None, "n": 0 if q is None else 1, "amt": a}
                    for k, m, q, a in sold if k in params["keys"] and m <= params["b"]]
        if sql is fp.NAMES_SQL:
            return [{"product_key": k, "sku_code": f"EX-{k}", "product_name": f"Example {k}"} for k in params["keys"]]
        if sql is fp.ONE_PRODUCT_SQL:
            return [] if params["sku"] != "EX-1" else [{"product_key": 1, "sku_code": "EX-1", "product_name": "Example 1"}]
        if sql is fp.ONE_FORECAST_SQL:
            return [one] if one else []
        raise AssertionError(sql)

    monkeypatch.setattr(fp.batch, "rows", rows)
    monkeypatch.setattr(fp, "_run_rows", lambda db, label, a, b, keys: [
        {"product_key": k, "month": m, "forecast_pieces": f} for k, m, f in run if k in keys and a <= m <= b])
    monkeypatch.setattr(fp, "_generated_months", lambda db, a, b: set(generated))
    monkeypatch.setattr(fp, "_gated_rows", lambda db: (PLAN, [{"product_key": k, "forecast_value": f} for k, f in gated]))
    monkeypatch.setattr(fp.marts, "default_backtest_label", lambda db: "run X")


def test_each_month_is_priced_at_that_months_own_selling_price_so_the_gap_is_volume_only(monkeypatch):
    _wire(monkeypatch, run=[(1, "2026-01", 10)], sold=[(1, "2025-12", 5, 100), (1, "2026-01", 8, 240)], gated=[(1, 12)])
    out = fp.forecast_pesos(object(), MONTHS)
    jan = out["months"][0]
    assert (jan["forecast_pieces"], jan["actual_pieces"]) == (10, 8)
    assert (jan["forecast_pesos"], jan["actual_pesos"]) == (300, 240)      # 240 / 8 = 30 a piece in January itself
    assert jan["products_without_price"] == 0 and jan["products_priced_from_an_earlier_month"] == 0
    plan = out["plan_month"]
    assert (plan["month"], plan["forecast_pieces"], plan["forecast_pesos"]) == ("2026-03", 12, 360)
    assert out["price_basis"]["label"] == "selling price, VAT-inclusive"


def test_a_month_with_no_sale_uses_the_latest_earlier_price_and_actual_pesos_are_zero(monkeypatch):
    _wire(monkeypatch, run=[(1, "2026-02", 4)], sold=[(1, "2025-12", 5, 100)], gated=[(1, 2)])
    out = fp.forecast_pesos(object(), MONTHS)
    feb = out["months"][0]
    assert (feb["forecast_pesos"], feb["actual_pieces"], feb["actual_pesos"]) == (80, 0, 0)
    assert feb["products_priced_from_an_earlier_month"] == 1
    assert out["plan_month"]["by_product"][0]["price_month"] == "2025-12"


def test_net_returns_count_as_zero_sold_and_zero_pesos(monkeypatch):
    _wire(monkeypatch, run=[(1, "2026-02", 4)], sold=[(1, "2026-01", 5, 100), (1, "2026-02", -2, -40)], gated=[(1, 0)])
    out = fp.forecast_pesos(object(), MONTHS)
    feb = out["months"][0]
    assert (feb["actual_pieces"], feb["actual_pesos"], feb["forecast_pesos"]) == (0, 0, 80)


def test_a_product_with_no_price_is_left_out_of_both_peso_sides_and_counted_never_priced_at_zero(monkeypatch):
    _wire(monkeypatch, run=[(1, "2026-01", 10), (2, "2026-01", 7)], sold=[(1, "2026-01", 8, 240)], gated=[(1, 12), (2, 5)])
    out = fp.forecast_pesos(object(), MONTHS)
    jan = out["months"][0]
    assert jan["forecast_pieces"] == 17                    # pieces keep every product
    assert (jan["forecast_pesos"], jan["actual_pesos"]) == (300, 240)
    assert (jan["products_without_price"], jan["forecast_pieces_without_price"]) == (1, 7)
    plan = out["plan_month"]
    assert (plan["forecast_pieces"], plan["forecast_pesos"], plan["products_without_price"]) == (17, 360, 1)
    unpriced = [r for r in plan["by_product"] if r["sku_id"] == "EX-2"][0]
    assert (unpriced["forecast_pesos"], unpriced["price_per_piece"], unpriced["reason"]) == (None, None, "no_selling_price")


def test_when_nothing_is_priced_the_pesos_are_null_not_zero(monkeypatch):
    _wire(monkeypatch, run=[(2, "2026-01", 7)], sold=[], gated=[(2, 5)])
    out = fp.forecast_pesos(object(), MONTHS)
    assert (out["months"][0]["forecast_pesos"], out["months"][0]["actual_pesos"]) == (None, None)
    assert out["plan_month"]["forecast_pesos"] is None


def test_a_zero_forecast_is_zero_pesos(monkeypatch):
    _wire(monkeypatch, run=[], sold=[(1, "2026-02", 5, 100)], gated=[(1, 0)])
    plan = fp.forecast_pesos(object(), MONTHS)["plan_month"]
    assert (plan["forecast_pieces"], plan["forecast_pesos"]) == (0, 0)


def test_pieces_follow_the_forecast_cards_own_tested_months(monkeypatch):
    """The same stored rows and sales must give the same pieces as GET /dashboard portfolio_forecast.tested."""
    run = [(1, "2026-01", 10), (2, "2026-01", 5), (1, "2026-02", 8)]
    sold = [(1, "2026-01", 12, 120), (2, "2026-01", -3, -30), (1, "2026-02", None, None), (1, "2025-12", 2, 20)]
    _wire(monkeypatch, run=run, sold=sold, gated=[(1, 1), (2, 1)], generated=["2026-03"])
    out = fp.forecast_pesos(object(), MONTHS + ["2026-03"])

    class _DB:
        def execute(self, stmt, params=None):
            sql = str(stmt)
            if "mart.forecast_run_value" in sql:
                rows = [{"product_key": k, "month": m, "forecast_pieces": f} for k, m, f in run]
            elif "unilever_sku_demand_fact_real" in sql:
                rows = [{"product_key": k, "month": m, "q": q, "n": 0 if q is None else 1}
                        for k, m, q, _ in sold if params["a"] <= m <= params["b"]]
            else:
                rows = [{"m": "2026-03"}]
            return type("R", (), {"mappings": lambda s: s, "all": lambda s: rows})()

    monkeypatch.setattr(ft.marts, "default_backtest_label", lambda db: "run X")
    card = ft.tested(_DB(), [1, 2], MONTHS + ["2026-03"])
    keys = ("month", "forecast_pieces", "actual_pieces", "products_scored")
    assert [[m[k] for k in keys] for m in out["months"]] == [[m[k] for k in keys] for m in card["months"]]
    assert out["untested_months"] == card["untested_months"] and out["left_out_generated"] == card["left_out_generated"]


def test_one_product(monkeypatch):
    _wire(monkeypatch, run=[(1, "2026-01", 10), (2, "2026-01", 99)], sold=[(1, "2026-01", 8, 240)], gated=[(1, 12), (2, 5)],
          one={"forecast_value": 12, "status": "ok", "mase": 0.5})
    out = fp.forecast_pesos(object(), MONTHS, sku="EX-1")
    assert out["product"] == {"sku_id": "EX-1", "product_name": "Example 1"}
    jan = out["months"][0]
    assert (jan["forecast_pieces"], jan["price_per_piece"], jan["price_month"]) == (10, 30, "2026-01")
    plan = out["plan_month"]
    assert (plan["forecast_pieces"], plan["forecast_pesos"], plan["status"], plan["passes_plan_check"]) == (12, 360, "ok", True)
    assert "by_product" not in plan
    assert fp.forecast_pesos(object(), MONTHS, sku="NOPE") is None


def test_one_product_with_no_stored_forecast_says_so(monkeypatch):
    _wire(monkeypatch, run=[], sold=[(1, "2026-01", 8, 240)], gated=[])
    out = fp.forecast_pesos(object(), MONTHS, sku="EX-1")
    assert out["available"] is False and out["months"] == [] and out["plan_month"] is None and out["reason"]
