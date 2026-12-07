"""backend/stock_days.py: days left and "out of stock since" for the Call to Action (Dec 7 revisions), read only.
All products and quantities here are made up."""
import datetime
from types import SimpleNamespace as Row

from backend import stock_days as sd

CYCLE = datetime.date(2026, 3, 1)


def _plan(sku, stock, ss=50, forecast=62.0, not_in_count=False):
    return Row(sku_id=sku, product_name=sku, current_stock=stock, ss_i=ss, forecast_units=forecast,
               stock_not_in_count=not_in_count)


def _build(items, outside=(), last=None):
    return sd.build(CYCLE, list(items), list(outside), last or {}, {"2025-12": "2026-01-03", "2026-02": "2026-03-02"})


def test_days_left_is_stock_over_the_daily_forecast_rounded_down():
    out = _build([_plan("EX-1", 19)])                    # 62 pieces in a 31-day month: 2 a day
    row = out["items"]["EX-1"]
    assert (row["status"], row["days_left"], row["days_left_reason"]) == ("could_run_out", 9, None)
    assert out["days_in_month"] == 31 and out["planning_cycle_date"] == "2026-03-01"
    assert row["out_of_stock_since"] is None and row["in_could_run_out_tile"] is True


def test_days_left_does_not_lose_a_whole_day_to_rounding_error():
    assert sd.days_left(0.7, 0.7 * 31 / 7, 31) == (7, None)


def test_a_zero_or_missing_forecast_gives_null_with_a_reason_never_a_number():
    out = _build([_plan("ZERO", 10, forecast=0.0), _plan("NONE", 10, forecast=None)])
    assert (out["items"]["ZERO"]["days_left"], out["items"]["ZERO"]["days_left_reason"]) == (None, "zero_forecast")
    assert (out["items"]["NONE"]["days_left"], out["items"]["NONE"]["days_left_reason"]) == (None, "no_forecast")


def test_zero_stock_is_out_of_stock_since_the_last_count_that_had_stock_with_no_day_count():
    out = _build([_plan("EX-1", 0, not_in_count=True), _plan("EX-2", 0, ss=0)], last={"EX-1": "2025-12"})
    row = out["items"]["EX-1"]
    assert (row["status"], row["days_left"], row["days_left_reason"]) == ("out_of_stock", None, "out_of_stock")
    assert row["out_of_stock_since"] == {"month": "2025-12", "count_date": "2026-01-03",
                                         "label": "out of stock since the December 2025 count"}
    assert row["in_could_run_out_tile"] is True
    never = out["items"]["EX-2"]
    assert never["out_of_stock_since"] is None and never["out_of_stock_since_reason"] == "no_count_with_stock"
    assert never["in_could_run_out_tile"] is False       # safety stock 0: 0 is not below it


def test_stock_at_or_above_safety_stock_is_not_listed_and_unknown_stock_is_reported_apart():
    out = _build([_plan("FINE", 50), _plan("UNKNOWN", None)])
    assert out["items"] == {} and out["not_checked"] == ["UNKNOWN"]


def test_an_out_of_stock_product_outside_the_plan_is_listed_and_one_with_stock_is_not():
    outside = [Row(sku_id="OUT", product_name="o", current_stock=0.0, stock_not_in_count=True),
               Row(sku_id="HAS", product_name="h", current_stock=9.0, stock_not_in_count=False)]
    out = _build([], outside)
    assert list(out["items"]) == ["OUT"] and out["items"]["OUT"]["in_plan"] is False
    assert out["items"]["OUT"]["safety_stock"] is None and out["items"]["OUT"]["in_could_run_out_tile"] is False
    assert out["counts"] == {"could_run_out": 0, "out_of_stock": 1, "not_checked": 0}


def test_no_plan_is_unavailable(monkeypatch):
    monkeypatch.setattr(sd, "current_cycle", lambda db, who: None)
    out = sd.stock_days(object())
    assert out["available"] is False and out["reason"]
