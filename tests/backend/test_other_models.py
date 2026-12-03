"""backend/other_models.py: the scores and notes of SKU Forecast's "Show the other models" (2026-12-03), from stored rows only."""
from backend import other_models as om

WINDOW = [f"2025-{m:02d}" for m in range(3, 13)] + ["2026-01", "2026-02"]


def _row(model, month, value, served, bin_="medium"):
    return {"challenger": f"model_{model}", "month": month, "challenger_value": value, "served_value": served, "bin": bin_}


def test_a_month_reads_as_the_as_served_backtest_reads_it():
    s = {"2025-03": 10.0, "2025-04": None, "2025-05": -4.0}
    assert om._sold(s, "2025-03") == 10.0
    assert om._sold(s, "2025-04") is None          # blank capture: not scored
    assert om._sold(s, "2025-05") == 0.0           # net returns: 0 sold
    assert om._sold(s, "2025-06") == 0.0           # no row: sold nothing


def test_wape_and_mase_from_the_stored_values():
    series = {"2025-01": 10.0, "2025-02": 20.0, "2025-03": 30.0, "2025-04": 10.0}
    scale = om._mase_scale(series, "2025-03")      # |20-10| over one change
    assert scale == 10.0
    got = om._scores([("2025-03", 20.0), ("2025-04", 20.0)], series, scale)
    assert got == {"wape": round(20 / 40, 6), "mase": round(10 / 10, 6), "months_scored": 2}
    assert om._mase_scale({"2025-05": 3.0}, "2025-03") is None   # no sale before the tested months: no MASE


def test_every_score_object_is_dated_before_the_cycle_so_real_months_keep_their_figures():
    rows = [_row(m, mo, 5.0, 5.0) for m in ("ma3", "tsb", "xgb_ma3_avg") for mo in WINDOW]
    out = om._product_lines(rows, {mo: 5.0 for mo in ["2024-12", "2025-01", "2025-02", *WINDOW]}, WINDOW)
    for obj in [out["served"], *out["lines"]]:
        assert obj["last_month"] == "2026-02" and obj["first_month"] == "2025-03"
    assert out["tested_note"] is None


def test_a_short_line_says_why_and_months_not_forecast_are_not_gaps():
    tested = ["2026-01", "2026-02"]
    rows = [_row("ma3", mo, 5.0, 5.0, "short") for mo in tested] + [_row("tsb", mo, 4.0, 5.0, "short") for mo in tested]
    out = om._product_lines(rows, {"2025-12": 5.0, "2026-01": 5.0, "2026-02": 5.0}, WINDOW)
    notes = {ln["model"]: ln["note"] for ln in out["lines"]}
    assert notes["ma3"] is None                                   # 2 of 12 months forecast: the other 10 are not "could not run"
    assert notes["tsb"] == "below this model's minimum history (needs 12 months)"
    assert notes["xgb_ma3_avg"] == "not enough history to run"
    assert out["tested_note"] == "This product was forecast in 2 of the 12 tested months; the others are not scored."


def test_the_overall_line_is_head_to_head_and_names_the_band():
    o = {"head_to_head": [{"model": "ma3", "label": "MA3", "wins": 91, "of": 138, "ties": 0},
                          {"model": "tsb", "label": "TSB", "wins": 65, "of": 137, "ties": 0},
                          {"model": "xgb_ma3_avg", "label": "XGBoost+MA3", "wins": 22, "of": 53, "ties": 1}],
         "products_compared": 164, "forecast_products": 176, "band_month": "2026-04", "months": ["2025-03", "2026-02"]}
    line = om.overall_line(o)
    assert line.startswith("The model chosen by history length had a lower error than MA3 in 91 of 138 products; "
                           "than TSB in 65 of 137 products; than XGBoost+MA3 in 22 of 53 products (tied in 1)")
    assert "Mar 2025 – Feb 2026" in line and "best" not in line
    assert om.overall_note(o).startswith("History band as of the Apr 2026 forecast")
    assert om.overall_line({"head_to_head": [], "months": None}) is None


def test_the_default_label_never_says_champion():
    assert om.DEFAULT_LABEL == "Model used for this product's history length (MA3 / TSB / XGBoost+MA3)"
    assert "champion" not in om.DEFAULT_LABEL.lower()
