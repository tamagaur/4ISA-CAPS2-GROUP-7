// SSM's 3-week rule, the two definitions (Yuan, D2, 2026-12-02). Mirrors backend/three_week_rule.py: every view that
// states the rule, or converts a month's figure to a weekly rate to compare with it, uses these and nothing else.
//   (a) looking back at a past month: 3 x that month's pieces sold / (days in the month / 7)
//   (b) the plan and What to order:   3 x the month's forecast / 4.348214 (365.25 / 12 / 7)
// A month with no sales recorded has no rule value (null), never 0.

export const RULE_WEEKS = 3;
export const FORECAST_WEEKS_PER_MONTH = 365.25 / 12 / 7;
export const LABEL_SALES = `${RULE_WEEKS} weeks of that month's sales`;
export const LABEL_FORECAST = `${RULE_WEEKS} weeks of forecast demand`;
export const NO_SALES = 'no sales recorded';

// Days in the month 'YYYY-MM' / 7: definition (a)'s divisor.
export const weeksInMonth = (period) => {
  const y = Number(String(period).slice(0, 4));
  const m = Number(String(period).slice(5, 7));
  return new Date(y, m, 0).getDate() / 7;
};

// A past month's weekly rate (definition a); null when no sales are recorded.
export const weeklyFromSales = (sold, period) => (sold == null || !period ? null : sold / weeksInMonth(period));

// A forecast month's weekly rate (definition b).
export const weeklyFromForecast = (forecast) => (forecast == null ? null : forecast / FORECAST_WEEKS_PER_MONTH);

// Stock / weekly rate; null when either is missing or the rate is not positive.
export const coverWeeks = (stock, weekly) => (stock != null && weekly != null && weekly > 0 ? stock / weekly : null);
