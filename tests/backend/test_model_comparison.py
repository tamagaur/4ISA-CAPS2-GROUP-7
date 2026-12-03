"""backend/model_comparison.py: the Dashboard's model comparison (adviser E3) reads the pinned per-route table of
docs/ACCURACY_AS_SERVED.md as it stands, and is unavailable, never a stand-in figure, when it cannot.

No figure is typed here: the checks are the table's own sums, so the test holds after the document is regenerated."""
import re

from backend import model_comparison as mc


def test_reads_the_pinned_table_and_its_sums_agree():
    out = mc.per_route()
    assert out["available"] is True, out.get("blocked_reason")
    assert re.fullmatch(r"\d{4}-\d{2}-\d{2}", out["computed_on"])
    assert re.fullmatch(r"\d{4}-\d{2}", out["sales_through"])
    assert [r["route"] for r in out["routes"]] == ["short", "medium", "long"]
    routes, total = out["routes"], out["all"]
    assert sum(r["products"] for r in routes) == total["products"]
    assert sum(r["product_months"] for r in routes) == total["product_months"]
    assert sum(r["passes_used"] for r in routes) == total["passes_used"]
    assert sum(r["passes_ma3"] for r in routes) == total["passes_ma3"]
    for r in [*routes, total]:
        assert sum(m["products"] for m in r["models"]) == r["products"]
        assert 0 <= r["passes_used"] <= r["products"] and 0 <= r["passes_ma3"] <= r["products"]
        assert 0 < r["miss_used_pct"] < 100 and 0 < r["miss_ma3_pct"] < 100


def test_whole_window_line_is_read_from_the_same_document():
    w = mc.per_route()["whole_window"]
    assert w is not None
    assert w["start_period"] < w["end_period"]
    assert w["products"] > 0 and w["product_months"] > 0
    for k in ("median_miss_used_pct", "median_miss_used_calendar_pct", "median_miss_ma3_pct"):
        assert 0 < w[k] < 100


def test_missing_document_is_unavailable_with_a_reason(tmp_path):
    out = mc.per_route(tmp_path / "absent.md")
    assert out["available"] is False and out["blocked_reason"]
    assert "routes" not in out


def test_changed_columns_are_refused_not_guessed(tmp_path):
    text = mc.DOC.read_text(encoding="utf-8").replace("| WAPE, selected |", "| WAPE, chosen |", 1)
    doc = tmp_path / "ACCURACY_AS_SERVED.md"
    doc.write_text(text, encoding="utf-8")
    out = mc.per_route(doc)
    assert out["available"] is False and "columns" in out["blocked_reason"]
