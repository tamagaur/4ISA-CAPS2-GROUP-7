"""
analytics.run_labels - the labels of the stored as-served backtest runs (mart.forecast_run.label), one definition.

scripts/accuracy_as_served.AS_SERVED_RUNS writes runs under these labels; backend/marts.DEFAULT_BACKTEST_LABEL (the error card's
default), scripts/challenger_forecast and the error decomposition (analytics/marts.decomposition_params, migration 0083) read
them. Moved here from scripts/accuracy_as_served.py on 2026-12-02 so the decomposition can name the runs of the merged re-codes in
force without importing the backtest script.

The pieces, in label order:
  TREATED      ", succession + fading" since 2026-11-10 (the treatments of analytics/forecasting/treatments.py, as served)
  PRODUCT_CAL  ", product calendar" since 2026-11-12 (the calendar factor per product); runs 15-18 (company factor) keep theirs
  RECODES      ", re-codes merged (<n> pairs, <hash>)" since 2026-12-02 (Yuan's R1, analytics/recode_pairs.label_suffix); empty
               with no pairs, so the file taken back to no pairs names runs 20-23 again
  the ending   ", calendar-adjusted" or ", calendar factor not applied" (backend/marts.CALENDAR_ADJUSTED_SUFFIX / CALENDAR_OFF_SUFFIX,
               migration 0064's pattern)
"""
from __future__ import annotations

from analytics import recode_pairs

TREATED = ", succession + fading"
PRODUCT_CAL = ", product calendar"
WINDOW_TEXT = "as-served backtest 2023-10..2026-02"
COUNTERFACTUAL = "COUNTERFACTUAL (never served: the live runner forecasts Tier A only) - "


def as_served_labels(rows: tuple[tuple[str, str], ...] | None = None) -> dict[str, str]:
    """{run name: label} for a pair set: `rows` ((old_code, new_code), ...), default the file's pairs
    (analytics/recode_pairs_confirmed.csv); the backend passes the pairs the database has merged (backend/recode_state)."""
    recodes = recode_pairs.label_suffix(rows)

    def tier(t: str) -> str:
        return f"{WINDOW_TEXT}, Tier {t} the month before each month" + TREATED + PRODUCT_CAL + recodes
    return {
        "as_served": tier("A") + ", calendar factor not applied",
        "as_served_calendar": tier("A") + ", calendar-adjusted",
        "as_served_calendar_B": COUNTERFACTUAL + tier("B") + ", calendar-adjusted",
        "as_served_calendar_C": COUNTERFACTUAL + tier("C") + ", calendar-adjusted",
    }


def decomposition_labels() -> list[str]:
    """The calendar-adjusted runs the error decomposition scores (Tier A, B and C), for the pair set in force."""
    labels = as_served_labels()
    return [labels["as_served_calendar"], labels["as_served_calendar_B"], labels["as_served_calendar_C"]]
