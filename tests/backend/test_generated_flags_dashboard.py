"""GET /dashboard's generated-sales flags (2026-12-04, Kelvin): a stock count is NOT flagged generated (it is counted, not
sold); weeks of cover, turnover and the plan's gaps ARE flagged when they rest on a generated sales month. Each flag is
asserted on the block the dashboard code builds, passed through the labeller the deployed API mounts
(backend/practice_copy.label_payload, PracticeBodyLabel's body rewrite)."""
from __future__ import annotations

import datetime
import inspect
from types import SimpleNamespace

from backend import dashboard_pieces as dp
from backend import practice_copy as pc
from backend.routers import dashboard as dash

MARCH = ["2026-03"]
COUNTS = {"2026-01": 900, "2026-02": 2_000, "2026-03": 1_000, "2025-03": 800}   # Feb flagged, as live's Feb 2026 count


def _stock_block(monkeypatch):
    def at_or_before(_db, month, _who):
        return max((m for m in COUNTS if m <= month), default=None)
    monkeypatch.setattr(dp.marts, "stock_period_at_or_before", at_or_before)
    monkeypatch.setattr(dp.marts, "stock_pieces_at", lambda _db, m, _who: COUNTS.get(m))
    monkeypatch.setattr(dp, "unusual_stock_snapshots", lambda _who, ms: {m: "unusually high" for m in ms if m == "2026-02"})
    monkeypatch.setattr(dp, "partial_stock_counts", lambda _who, ms: {})
    monkeypatch.setattr(dp, "count_pack_size_coverage", lambda _db, m: None)   # AN-6's read, tested in test_dashboard_pieces
    return dp.stock_pieces(None, "unilever", "2026-03")


def test_the_stock_count_block_is_not_flagged_generated_and_names_the_flagged_count_it_skips(monkeypatch):
    block = _stock_block(monkeypatch)
    assert block["stock_count"] is True
    assert block["previous"]["period"] == "2026-01"
    assert block["previous"]["skipped_flagged"] == [{"period": "2026-02", "label": "Feb 2026"}]
    out = pc.label_payload({"pieces_summary": {"stock": block}}, MARCH)
    assert "generated_sales_month" not in out["pieces_summary"]["stock"]
    assert "rests_on_generated_sales" not in out["pieces_summary"]["stock"]


def test_the_sold_block_beside_it_is_still_flagged():
    out = pc.label_payload({"pieces_summary": {"sold": {"period": "2026-03", "pieces": 5}}}, MARCH)
    assert out["pieces_summary"]["sold"]["generated_sales_month"] is True


def test_the_soh_snapshot_carries_the_stock_count_marker_and_is_not_flagged():
    src = inspect.getsource(dash)
    snap = src[src.index("    soh_snapshot = {"):src.index('    soh_snapshot["note"]')]
    assert '"stock_count": True' in snap
    out = pc.label_payload({"kpis": {"soh_snapshot": {"period": "2026-03", "value": 1.0, "stock_count": True}}}, MARCH)
    assert "generated_sales_month" not in out["kpis"]["soh_snapshot"]


def test_weeks_of_cover_resting_on_the_generated_month_is_flagged_and_one_before_it_is_not():
    cover = {"value": 3.1, "stock_period": "2026-03", "sales_window": {"start": "2026-01", "end": "2026-03"}}
    out = pc.label_payload({"kpis": {"weeks_of_cover": dict(cover), "weeks_of_cover_range_end": dict(cover)}}, MARCH)
    assert out["kpis"]["weeks_of_cover"]["rests_on_generated_sales"] is True
    assert out["kpis"]["weeks_of_cover_range_end"]["rests_on_generated_sales"] is True
    earlier = pc.label_payload({"weeks_of_cover": {"sales_window": {"start": "2025-11", "end": "2026-01"}}}, MARCH)
    assert "rests_on_generated_sales" not in earlier["weeks_of_cover"]


def test_turnovers_source_point_is_flagged():
    """Turnover is the page's sold / average stock of the pieces_series month (DashboardPieces.jsx HowFastCard): that point is flagged."""
    out = pc.label_payload({"pieces_series": {"points": [{"period": "2026-02", "sold": 9, "stock": 9},
                                                         {"period": "2026-03", "sold": 9, "stock": 9}]}}, MARCH)
    assert out["pieces_series"]["points"][1]["generated_sales_month"] is True
    assert "generated_sales_month" not in out["pieces_series"]["points"][0]


def test_plan_gaps_on_a_plan_after_the_generated_month_are_flagged(monkeypatch):
    monkeypatch.setattr(dash, "_count_prices", lambda *_a: {})
    monkeypatch.setattr(dash.dashboard_pieces, "plan_gaps", lambda *_a, **_k: {
        "available": True, "rows_all": [], "more_than_needed": {"products": 3}, "could_run_out": {"products": 66, "not_in_count": 11}})
    monkeypatch.setattr(dash.dashboard_pieces, "shelf_life_risk", lambda *_a, **_k: {"available": False})
    items = [SimpleNamespace(planning_cycle_date=datetime.date(2026, 4, 1))]
    out = pc.label_payload(dash._plan_blocks(None, "unilever", items, None), MARCH)
    gaps = out["plan_gaps"]
    assert gaps["rests_on_generated_sales"] is True
    assert gaps["more_than_needed"]["rests_on_generated_sales"] is True
    assert gaps["could_run_out"]["rests_on_generated_sales"] is True
