"""
backend.three_week_rule - SSM's 3-week rule, the two definitions the app uses (Yuan, D2, 2026-12-02).

Every route and view that states the rule, or measures stock against it in weeks, calls one of these. There is no
other copy of either formula in backend/ or frontend/src/ (frontend/src/utils/threeWeekRule.js mirrors this file).
The order plan's optimisation (analytics/optimization/lp.py) keeps its own constraint: it is the optimiser, outside
this module on purpose (no change to the LP).

(a) Looking back at a past month: 3 x that month's actual pieces sold / (days in that month / 7).
    Label: "3 weeks of that month's sales". A month with no sales recorded has NO rule value (None, reason
    "no sales recorded"), never 0. A product that sold nothing in a month that has sales has a rule of 0: for
    Unilever a month with no sales row is a month the product sold nothing (CLAUDE.md, "Why data is missing").
(b) The plan and What to order: 3 x the month's forecast / (365.25 / 12 / 7), the weeks in an average month.
    Label: "3 weeks of forecast demand".

A peso version is the piece rule x the price per piece of the view it is shown in (rule_pesos).
Pure: no database access, so it adds nothing but arithmetic wherever it is imported.
"""
from __future__ import annotations

import calendar

from analytics.params import POLICY_COVER_WEEKS, WEEKS_PER_MONTH

RULE_WEEKS = POLICY_COVER_WEEKS                     # 3
FORECAST_WEEKS_PER_MONTH = WEEKS_PER_MONTH          # 365.25 / 12 / 7 = 4.348214...

LABEL_SALES = f"{RULE_WEEKS:g} weeks of that month's sales"
LABEL_FORECAST = f"{RULE_WEEKS:g} weeks of forecast demand"
NO_SALES_REASON = "no sales recorded"

FORMULA_SALES = (f"{RULE_WEEKS:g} × that month's pieces sold ÷ (days in the month ÷ 7)")
FORMULA_FORECAST = (f"{RULE_WEEKS:g} × the month's forecast ÷ {FORECAST_WEEKS_PER_MONTH:.6f} "
                    "(weeks in an average month, 365.25 ÷ 12 ÷ 7)")

DEFINITIONS = {
    "sales": {"key": "sales", "label": LABEL_SALES, "formula": FORMULA_SALES, "weeks": RULE_WEEKS,
              "no_value_reason": NO_SALES_REASON},
    "forecast": {"key": "forecast", "label": LABEL_FORECAST, "formula": FORMULA_FORECAST, "weeks": RULE_WEEKS},
}


def weeks_in_month(period: str) -> float:
    """Days in the month 'YYYY-MM' / 7 (definition a's divisor)."""
    y, m = int(period[:4]), int(period[5:7])
    return calendar.monthrange(y, m)[1] / 7


def weekly_from_sales(sold: float | None, period: str) -> float | None:
    """A month's weekly rate of sales (definition a): sold / (days / 7). None when no sales are recorded."""
    return None if sold is None else sold / weeks_in_month(period)


def weekly_from_forecast(forecast: float | None) -> float | None:
    """A forecast month's weekly rate (definition b): forecast / 4.348214."""
    return None if forecast is None else forecast / FORECAST_WEEKS_PER_MONTH


def rule_from_sales(sold: float | None, period: str) -> float | None:
    """Definition (a): 3 weeks of that month's sales. None when the month has no sales recorded."""
    weekly = weekly_from_sales(sold, period)
    return None if weekly is None else RULE_WEEKS * weekly


def rule_from_forecast(forecast: float | None) -> float | None:
    """Definition (b): 3 weeks of forecast demand. None when there is no forecast."""
    weekly = weekly_from_forecast(forecast)
    return None if weekly is None else RULE_WEEKS * weekly


def rule_pesos(rule_pieces: float | None, price_per_piece: float | None) -> float | None:
    """A peso version: the piece rule x the price per piece the view uses."""
    return None if rule_pieces is None or price_per_piece is None else rule_pieces * price_per_piece


def weeks_of_cover(stock: float | None, weekly: float | None) -> float | None:
    """Stock / weekly rate; None when either is missing or the weekly rate is not positive."""
    return stock / weekly if stock is not None and weekly is not None and weekly > 0 else None
