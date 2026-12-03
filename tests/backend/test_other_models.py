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


def test_mape_wape_and_mase_from_the_stored_values():
    series = {"2025-01": 10.0, "2025-02": 20.0, "2025-03": 30.0, "2025-04": 10.0}
    scale = om._mase_scale(series, "2025-03")      # |20-10| over one change
    assert scale == 10.0
    got = om._scores([("2025-03", 20.0), ("2025-04", 20.0)], series, scale)
    # misses 10 of 30 and 10 of 10: MAPE their mean share, WAPE the pieces pooled
    assert got == {"mape": round((10 / 30 + 10 / 10) / 2, 6), "mape_reason": None,
                   "wape": round(20 / 40, 6), "mase": round(10 / 10, 6), "months_scored": 2}
    assert om._mase_scale({"2025-05": 3.0}, "2025-03") is None   # no sale before the tested months: no MASE


def test_every_score_object_is_dated_before_the_cycle_so_real_months_keep_their_figures():
    rows = [_row(m, mo, 5.0, 5.0) for m in ("ma3", "tsb", "xgb_ma3_avg") for mo in WINDOW]
    out = om._product_lines(rows, {mo: 5.0 for mo in ["2024-12", "2025-01", "2025-02", *WINDOW]}, WINDOW)
    for obj in [out["served"], *out["lines"]]:
        assert obj["last_month"] == "2026-02" and obj["first_month"] == "2025-03"
    assert out["tested_note"] is None


def test_a_tested_month_that_sold_nothing_leaves_mape_undefined_on_every_line_with_the_reason():
    rows = [_row(m, mo, 5.0, 5.0) for m in ("ma3", "tsb") for mo in ("2026-01", "2026-02")]
    out = om._product_lines(rows, {"2025-12": 5.0, "2026-01": 5.0}, WINDOW)       # Feb 2026 has no row: sold nothing
    for obj in [out["served"], out["naive"], *out["lines"][:2]]:
        assert obj["mape"] is None and obj["mape_reason"].startswith("MAPE is not defined: nothing sold in Feb 2026")
    assert out["served"]["wape"] is not None                                       # WAPE still works


def test_repeat_last_month_is_the_month_before_from_the_first_sale_on():
    series = {"2025-12": 8.0, "2026-01": 10.0, "2026-02": 5.0}
    rows = [_row("ma3", mo, 5.0, 5.0) for mo in ("2025-12", "2026-01", "2026-02")]
    out = om._product_lines(rows, series, WINDOW)
    assert out["naive"]["points"] == [{"month": "2026-01", "value": 8.0}, {"month": "2026-02", "value": 10.0}]
    assert out["naive"]["mape"] == round((2 / 10 + 5 / 5) / 2, 6)
    assert out["actuals"][-1] == {"month": "2026-02", "value": 5.0}


def test_the_served_line_is_named_by_the_products_band():
    assert om.served_label("tsb", {"short", "medium"}) == "Forecast served (TSB, or the 3-month average when history was too short)"
    assert om.served_label("ma3", {"short"}) == "Forecast served (the 3-month average)"
    assert om.served_label("xgb_ma3_avg", {"long"}) == "Forecast served (XGBoost+MA3, or the 3-month average when history was too short)"
    assert "TSB" in om.served_label("xgb_ma3_avg", {"medium", "long"})


def test_a_short_line_says_why_and_months_not_forecast_are_not_gaps():
    tested = ["2026-01", "2026-02"]
    rows = [_row("ma3", mo, 5.0, 5.0, "short") for mo in tested] + [_row("tsb", mo, 4.0, 5.0, "short") for mo in tested]
    out = om._product_lines(rows, {"2025-12": 5.0, "2026-01": 5.0, "2026-02": 5.0}, WINDOW)
    notes = {ln["model"]: ln["note"] for ln in out["lines"]}
    assert notes["ma3"] is None                                   # 2 of 12 months forecast: the other 10 are not "could not run"
    assert notes["tsb"] == "below this model's minimum history (needs 12 months)"
    assert notes["xgb_ma3_avg"] == "not enough history to run"
    assert out["tested_note"] == "This product was forecast in 2 of the 12 tested months; the others are not scored."


def test_the_overall_line_is_head_to_head_on_mape_across_all_products_and_names_what_is_left_out():
    o = {"head_to_head": [{"model": "ma3", "label": "MA3", "wins": 3, "of": 5, "ties": 0},
                          {"model": "xgb_ma3_avg", "label": "XGBoost+MA3", "wins": 1, "of": 2, "ties": 1}],
         "products_compared": 6, "left_out_zero": 4, "forecast_products": 10, "band_month": "2026-04",
         "months": ["2025-03", "2026-02"]}
    line = om.overall_line(o)
    assert line.startswith("Across all products: the model chosen by history length had a lower error (MAPE) than MA3 in 3 of 5 "
                           "products; than XGBoost+MA3 in 1 of 2 products (tied in 1)")
    assert "Mar 2025 – Feb 2026" in line and "best" not in line and "WAPE" not in line
    assert line.endswith("4 products with a tested month that sold nothing are left out: MAPE is not defined there.")
    assert om.overall_note(o).startswith("History band as of the Apr 2026 forecast")
    assert om.overall_line({"head_to_head": [], "months": None}) is None


def test_the_default_label_never_says_champion():
    assert om.DEFAULT_LABEL == "Model used for this product's history length (MA3 / TSB / XGBoost+MA3)"
    assert "champion" not in om.DEFAULT_LABEL.lower()


def test_the_tested_months_figures_survive_the_generated_month_label():
    """The block is dated at the cycle month (after a loaded month), but its scores cover real months only: MAPE stays."""
    from backend import practice_copy as pc
    rows = [_row(m, mo, 4.0, 4.0) for m in ("ma3", "tsb") for mo in WINDOW]
    scored = om._product_lines(rows, {mo: 5.0 for mo in ["2025-02", *WINDOW]}, WINDOW)
    out = pc.label_payload({"other_models": {"month": "2026-04", **scored}}, ["2026-03"])["other_models"]
    for obj in [out["served"], out["naive"], out["lines"][0]]:
        assert obj["mape"] is not None and "accuracy_withheld" not in obj
