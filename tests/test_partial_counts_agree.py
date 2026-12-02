"""Partial stock counts (Yuan's decision R2, 2026-12-02): Mar 2024 and Apr 2024 are flagged the same way as May 2025.

The page's label (backend/data_notes.PARTIAL_STOCK_COUNTS) and the analytics' flag (analytics.params.POSSIBLY_PARTIAL_COUNTS: the
accuracy rows' count_possibly_partial through mart.refresh, backend/stock_signal, scripts/fill_missing) name the same months."""
from __future__ import annotations

from analytics.marts import refresh_params
from analytics.params import POSSIBLY_PARTIAL_COUNTS
from backend.data_notes import PARTIAL_STOCK_COUNTS, partial_stock_counts


def test_the_page_label_and_the_analytics_flag_name_the_same_months():
    assert set(POSSIBLY_PARTIAL_COUNTS) == {"2024-03", "2024-04", "2025-05"}
    assert {period for (who, period) in PARTIAL_STOCK_COUNTS if who == "unilever"} == set(POSSIBLY_PARTIAL_COUNTS)


def test_all_three_months_carry_the_label_and_reach_the_mart_refresh():
    notes = partial_stock_counts("unilever", ["2024-02", "2024-03", "2024-04", "2025-05", "2025-06"])
    assert sorted(notes) == ["2024-03", "2024-04", "2025-05"]
    assert all(n.startswith("Partial count:") for n in notes.values())
    assert refresh_params("test")["partial"] == list(POSSIBLY_PARTIAL_COUNTS)
