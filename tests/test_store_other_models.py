"""scripts/store_other_models: which months the stored "other models" backtest covers, and what a month load has to add to it (2026-12-04).
The window is the 12 months ending at the last month with REAL sales before the forecast month, the same months the SKU Forecast card shows
(frontend SKUForecast.jsx, vsActualEnd); it was a fixed "two months before the forecast month", right only after a generated month."""
import pandas as pd

from scripts import store_other_models as som


def _demand(real_to: str, generated: tuple[str, ...] = ()) -> pd.DataFrame:
    real = pd.date_range("2024-01-01", f"{real_to}-01", freq="MS")
    rows = [(m, False) for m in real] + [(pd.Timestamp(f"{m}-01"), True) for m in generated]
    return pd.DataFrame(rows, columns=["calendar_month", "is_demo"])


def _span(window):
    return [window[0].strftime("%Y-%m"), window[-1].strftime("%Y-%m"), len(window)]


def test_the_march_forecast_tests_up_to_february_when_february_is_real():
    # the case after a rollback of March: it used to stop at January
    assert _span(som.backtest_window(_demand("2026-02"), pd.Timestamp("2026-03-01"))) == ["2025-03", "2026-02", 12]


def test_a_generated_march_is_never_in_the_window_of_the_april_forecast():
    window = som.backtest_window(_demand("2026-02", ("2026-03",)), pd.Timestamp("2026-04-01"))
    assert _span(window) == ["2025-03", "2026-02", 12]


def test_a_real_march_is_in_the_window_of_the_april_forecast():
    assert _span(som.backtest_window(_demand("2026-03"), pd.Timestamp("2026-04-01"))) == ["2025-04", "2026-03", 12]


def test_months_at_or_after_the_forecast_month_are_not_tested():
    assert _span(som.backtest_window(_demand("2026-03"), pd.Timestamp("2026-03-01"))) == ["2025-03", "2026-02", 12]


WINDOW = [f"2025-{m:02d}" for m in range(3, 13)] + ["2026-01", "2026-02"]


def test_nothing_is_added_when_the_stored_rows_already_cover_the_window():
    plan = som.plan_backtest(WINDOW, stored=set(WINDOW), in_run=set(WINDOW), cycle_stored=set(), first_generated="2026-03")
    assert plan == {"compute": [], "promote": [], "drop": [], "left_out": []}


def test_with_nothing_stored_every_month_is_computed():
    plan = som.plan_backtest(WINDOW, stored=set(), in_run=set(WINDOW), cycle_stored=set(), first_generated=None)
    assert plan["compute"] == WINDOW and plan["promote"] == [] and plan["drop"] == []


def test_a_new_real_month_takes_the_forecasts_made_at_the_time_and_the_oldest_month_leaves():
    window = WINDOW[1:] + ["2026-03"]
    plan = som.plan_backtest(window, stored=set(WINDOW), in_run=set(WINDOW), cycle_stored={"2026-03"}, first_generated=None)
    assert plan == {"compute": [], "promote": ["2026-03"], "drop": ["2025-03"], "left_out": []}


def test_a_new_month_with_no_forecast_on_record_is_left_out_not_invented():
    window = WINDOW[1:] + ["2026-03"]
    plan = som.plan_backtest(window, stored=set(WINDOW), in_run=set(WINDOW), cycle_stored=set(), first_generated=None)
    assert plan["left_out"] == ["2026-03"] and plan["promote"] == []


def test_forecasts_made_after_a_generated_month_are_never_scored():
    window = WINDOW[1:] + ["2026-03"]
    plan = som.plan_backtest(window, stored=set(WINDOW), in_run=set(WINDOW), cycle_stored={"2026-03"}, first_generated="2026-01")
    assert plan["promote"] == [] and plan["left_out"] == ["2026-03"]
