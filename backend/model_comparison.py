"""GET /dashboard portfolio_forecast.model_comparison: the model each product uses against the plain 3-month average.

Adviser E3 (consultation 2026-11-29 [56:15-57:49]: "show the model comparison and errors ... the dashboard is best";
decided by Kelvin 2026-12-03: this table on the Dashboard, the 1 Sep 2026 bake-off in Chapter 4, figure g).

Nothing is computed here. The figures are the pinned "Per route (stored MASE definition)" table of
docs/ACCURACY_AS_SERVED.md (written by `python -m scripts.accuracy_as_served --write`), served with the date, code
version and sales month it names, plus the same document's whole-window medians. The table cannot be rebuilt from the
stored forecasts: model_params keeps each product's WAPE but not the sums a pooled WAPE needs, and no MA3 MASE. When the
document is missing or its layout changed, the answer is unavailable with the reason, never a stand-in figure
(hard rule 3). Unilever only: Del Monte has no product-level forecast.
"""
from __future__ import annotations

import re
from pathlib import Path

DOC = Path(__file__).resolve().parents[1] / "docs" / "ACCURACY_AS_SERVED.md"
SOURCE = "docs/ACCURACY_AS_SERVED.md"

ROUTE_SECTION = "## Per route (stored MASE definition)"
HEADLINE_SECTION = "## Headline (quote these)"
ROUTE_COLUMNS = ["Route", "Served model(s)", "Products", "Scored product-months", "WAPE, selected", "WAPE, MA3",
                 "Median MASE, selected", "Median MASE, MA3", "MASE < 1, selected", "MASE < 1, MA3"]
# The router's bins by months of sales (analytics/forecasting/router.py docstring; analytics.segmentation.bins.length_v2).
ROUTE_MONTHS = {"short": "3-11", "medium": "12-23", "long": "24 or more"}
ROUTES = ("short", "medium", "long")

_COMPUTED = re.compile(r"^Computed (\d{4}-\d{2}-\d{2}) from code version `([0-9a-f]+)`", re.M)
_ACTUALS = re.compile(r"^Actuals version `[^`]+`: Unilever per-SKU sales through (\d{4}-\d{2})", re.M)
_WINDOW = re.compile(r"^Window (\d{4}-\d{2}) to (\d{4}-\d{2})", re.M)
_MA3_MEDIAN = re.compile(r"MA3 benchmark on the same product-months has a median product WAPE of ([\d.]+)%")


def unavailable(reason: str) -> dict:
    return {"available": False, "blocked_reason": reason, "source": SOURCE}


def _table_after(text: str, heading: str) -> list[list[str]] | None:
    """The first markdown table under `heading`: header row first, separator dropped, cells stripped."""
    start = text.find(heading)
    if start < 0:
        return None
    rows, seen = [], False
    for line in text[start + len(heading):].splitlines():
        if line.startswith("## "):
            break
        if line.startswith("|"):
            seen = True
            cells = [c.strip() for c in line.strip().strip("|").split("|")]
            if not all(set(c) <= set("-: ") for c in cells):
                rows.append(cells)
        elif seen:
            break
    return rows or None


def _pct(cell: str) -> float:
    return float(cell.rstrip("%").replace(",", ""))


def _int(cell: str) -> int:
    return int(cell.replace(",", ""))


def _count_of(cell: str) -> tuple[int, int]:
    n, _, of = cell.partition(" of ")
    return int(n), int(of)


def _models(cell: str) -> list[dict]:
    out = []
    for part in cell.split(","):
        method, _, n = part.strip().rpartition(" ")
        out.append({"method": method, "products": int(n)})
    return out


def _route_row(cells: list[str]) -> dict:
    passes_used, of_used = _count_of(cells[8])
    passes_ma3, of_ma3 = _count_of(cells[9])
    if of_used != of_ma3:
        raise ValueError(f"route {cells[0]}: the two pass counts are out of different totals")
    return {"products": _int(cells[2]), "product_months": _int(cells[3]),
            "miss_used_pct": _pct(cells[4]), "miss_ma3_pct": _pct(cells[5]),
            "median_mase_used": float(cells[6]), "median_mase_ma3": float(cells[7]),
            "passes_used": passes_used, "passes_ma3": passes_ma3, "models": _models(cells[1])}


def _whole_window(text: str) -> dict | None:
    """Every month of the as-served window, the typical (median) product: the model used with and without the
    calendar factor, and MA3 on the same product-months. None when the document does not state all three."""
    head = _table_after(text, HEADLINE_SECTION)
    window, ma3 = _WINDOW.search(text), _MA3_MEDIAN.search(text)
    if not head or not window or not ma3:
        return None
    plain = next((r for r in head[1:] if r[0].startswith("**As served** (no calendar factor)")), None)
    calendar = next((r for r in head[1:] if r[0].startswith("**As served, calendar-adjusted**")), None)
    if plain is None or calendar is None or head[0][1] != "Median product WAPE" or head[0][-2:] != ["Products", "Product-months"]:
        return None
    return {"start_period": window.group(1), "end_period": window.group(2),
            "products": _int(plain[-2]), "product_months": _int(plain[-1]),
            "median_miss_used_pct": _pct(plain[1]), "median_miss_used_calendar_pct": _pct(calendar[1]),
            "median_miss_ma3_pct": float(ma3.group(1))}


def per_route(doc: Path = DOC) -> dict:
    """The pinned per-route comparison, or unavailable with the reason."""
    try:
        text = doc.read_text(encoding="utf-8")
    except OSError:
        return unavailable(f"{SOURCE} is not on this server, so the model comparison cannot be shown.")
    computed, actuals, table = _COMPUTED.search(text), _ACTUALS.search(text), _table_after(text, ROUTE_SECTION)
    if not computed or not actuals or not table:
        return unavailable(f"{SOURCE} does not hold the per-route table with its date and sales month.")
    if table[0] != ROUTE_COLUMNS:
        return unavailable(f"The per-route table in {SOURCE} has different columns from the ones this card reads.")
    try:
        by_name = {cells[0]: _route_row(cells) for cells in table[1:]}
    except (ValueError, IndexError) as exc:
        return unavailable(f"The per-route table in {SOURCE} could not be read ({exc}).")
    if not all(r in by_name for r in (*ROUTES, "all routes")):
        return unavailable(f"The per-route table in {SOURCE} lacks a route.")
    return {
        "available": True,
        "source": SOURCE,
        "computed_on": computed.group(1),
        "code_version": computed.group(2),
        "sales_through": actuals.group(1),
        "routes": [{"route": r, "months_of_sales": ROUTE_MONTHS[r], **by_name[r]} for r in ROUTES],
        "all": by_name["all routes"],
        "whole_window": _whole_window(text),
    }
