"""Review flags of a forecast made on labelled generated sales (2026-12-03). The month load runs scripts.compute_review_flags after the
plan; the first rehearsal of it stopped on "history contains 1 placeholder (is_demo) months" because review_flag scored the over-forecast
run without the permission the forecast itself had. The permission is passed on, never assumed: without it the guard still refuses."""
import pandas as pd
import pytest

from analytics.forecasting.global_model import PLACEHOLDER_ATTR
from analytics.forecasting.review_flag import review_flag

CYCLE = pd.Timestamp("2026-04-01")


def _series():
    idx = pd.date_range("2024-01-01", "2026-03-01", freq="MS")
    s = pd.Series([100.0 + (i % 5) * 10 for i in range(len(idx))], index=idx)
    s.attrs[PLACEHOLDER_ATTR] = [pd.Timestamp("2026-03-01")]      # the generated March
    return s


def test_without_the_permission_a_labelled_month_is_refused():
    with pytest.raises(ValueError, match="placeholder"):
        review_flag(_series(), CYCLE, "short", None)


def test_with_the_forecasts_permission_the_flag_is_computed():
    got = review_flag(_series(), CYCLE, "short", None, allow_placeholder=True)
    assert got["over_run_months"] is not None and got["collapse_ratio"] is not None
