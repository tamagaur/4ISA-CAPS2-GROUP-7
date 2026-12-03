"""backend/forecast_tested.py: GET /dashboard portfolio_forecast.tested (2026-12-03), read only, stored values only."""
from backend import forecast_tested as ft


class _Result:
    def __init__(self, rows):
        self._rows = rows

    def mappings(self):
        return self

    def all(self):
        return self._rows


class _DB:
    def __init__(self, run, sold, generated=()):
        self.run, self.sold, self.generated = run, sold, generated

    def execute(self, stmt, params=None):
        sql = str(stmt)
        if "mart.forecast_run_value" in sql:
            return _Result([r for r in self.run if params["a"] <= r["month"] <= params["b"]])
        if "unilever_sku_demand_fact_real" in sql:
            return _Result(self.sold)
        if "unilever_sku_demand_fact" in sql:
            return _Result([{"m": m} for m in self.generated])
        raise AssertionError(sql)


def _patch(monkeypatch):
    monkeypatch.setattr(ft.marts, "default_backtest_label", lambda db: "run X, calendar-adjusted")


def test_sums_only_products_with_a_backtest_row_and_leaves_generated_months_out(monkeypatch):
    _patch(monkeypatch)
    run = [{"product_key": 1, "month": "2026-01", "forecast_pieces": 10}, {"product_key": 2, "month": "2026-01", "forecast_pieces": 5},
           {"product_key": 1, "month": "2026-02", "forecast_pieces": 8}]
    sold = [{"product_key": 1, "month": "2026-01", "q": 12, "n": 1}, {"product_key": 2, "month": "2026-01", "q": -3, "n": 1},
            {"product_key": 1, "month": "2026-02", "q": None, "n": 0}]
    out = ft.tested(_DB(run, sold, ["2026-03"]), [1, 2, 3], ["2025-12", "2026-01", "2026-02", "2026-03"])
    assert out["available"] and out["calendar_adjusted"] and out["left_out_generated"] == ["2026-03"]
    assert [m["month"] for m in out["months"]] == ["2026-01"]          # Feb: its only product's month is blank, so untested
    jan = out["months"][0]
    assert (jan["forecast_pieces"], jan["actual_pieces"]) == (15, 12)    # net returns count as 0 sold
    assert (jan["products_scored"], jan["products_in_card"], jan["net_miss_pieces"], jan["direction"]) == (2, 3, 3, "above")
    assert out["untested_months"] == ["2025-12", "2026-02"]
    assert "2 of the 3" in out["covered"]
    assert not any(k in m for m in out["months"] for k in ("wape", "mape", "mase"))   # no percentage served


def test_nothing_tested_says_so(monkeypatch):
    _patch(monkeypatch)
    out = ft.tested(_DB([], []), [1], ["2026-01"])
    assert out["available"] is False and out["reason"]
    assert ft.tested(_DB([], []), [], ["2026-01"]) is None
