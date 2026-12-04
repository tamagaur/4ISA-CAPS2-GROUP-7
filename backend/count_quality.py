"""Read-only stock-count check for the Unilever dashboard: the range's headline count against the count before it.

What it can say (2026-12-04, Audrey: "make it follow the picked range and say plainly what it can and cannot check"):
  - review   the team's reviewed note on either count (backend/data_notes: UNUSUAL_STOCK_SNAPSHOTS, PARTIAL_STOCK_COUNTS),
             the one judgement on a count that is on record. No threshold of this module judges a count: the earlier
             ratio limits (1.2, 1.8, 2.2, 3) had no recorded source, and its verdict waited for two checks the source can
             never pass (no count location, no per-product unit), so it could only ever read "unresolved".
  - measures products in each count, products in one count only, and for products in both: how many rose, fell or
             stayed the same in pieces, and the median of this count over the one before.
  - limits   what the source cannot show (a count location, a unit per row), stated as limits, not as a failed check.
  - receipts closing - opening + sold per month over the range (derived_receipt_fact), an estimate, not a delivery log.
"""
from __future__ import annotations

from collections import defaultdict
from statistics import median

from sqlalchemy.orm import Session

from backend import batch
from backend.data_notes import partial_stock_counts, unusual_stock_snapshots

LATEST_COUNT_SQL = """
    SELECT MAX(_period) AS period FROM inventory_fact_real WHERE principal = :principal AND _period <= :current
"""

PREVIOUS_COUNT_SQL = """
    SELECT MAX(_period) AS period FROM inventory_fact_real WHERE principal = :principal AND _period < :current
"""

COUNT_ROWS_SQL = """
    SELECT _period AS period, product_key, sku_code, region, snapshot_date
    FROM inventory_fact_real
    WHERE principal = :principal AND _period IN (:previous, :current)
    ORDER BY _period, product_key
"""

PIECES_SQL = """
    SELECT period, product_key, pieces
    FROM mart.inventory_mart_real
    WHERE principal = :principal AND period IN (:previous, :current)
"""

RECEIPTS_SQL = """
    SELECT _period AS period,
           SUM(closing_pieces - opening_pieces + sold_pieces) AS net_pieces,
           COUNT(*) FILTER (WHERE closing_pieces - opening_pieces + sold_pieces < 0) AS negative_products,
           COUNT(*) AS products
    FROM derived_receipt_fact
    WHERE principal = :principal AND _period BETWEEN :first AND :current
    GROUP BY _period
    ORDER BY _period
"""

LOCATION_LIMIT = "The source records a region on each count row, not where in the warehouse the stock was counted."
UNIT_LIMIT = ("The count rows do not record a unit per product. Pieces are worked out as cases × pack size + loose "
              "pieces, so a product counted in the wrong unit cannot be told apart from a real change.")


def _iso(value) -> str | None:
    if not value:
        return None
    return value.isoformat() if hasattr(value, "isoformat") else str(value)[:10]


def _review(principal: str, previous: str | None, current: str) -> list[dict]:
    """The team's reviewed notes on the two counts, current first; [] when neither is on the list."""
    periods = [current] + ([previous] if previous else [])
    unusual = unusual_stock_snapshots(principal, periods)
    partial = partial_stock_counts(principal, periods)
    return [{"period": period, "kind": kind, "note": notes[period]}
            for period in periods for kind, notes in (("flagged", unusual), ("partial", partial)) if period in notes]


def _summarize(count_rows: list[dict], pieces_rows: list[dict], receipt_rows: list[dict],
               previous: str | None, current: str, review: list[dict] | None = None) -> dict:
    by_period: dict[str, dict[int, float | None]] = {current: {}, **({previous: {}} if previous else {})}
    for row in pieces_rows:
        if row["period"] in by_period:
            by_period[row["period"]][int(row["product_key"])] = float(row["pieces"]) if row["pieces"] is not None else None

    before, now = by_period.get(previous, {}), by_period[current]
    paired = before.keys() & now.keys()
    usable = [key for key in paired
              if before[key] is not None and now[key] is not None and before[key] > 0 and now[key] > 0]
    ratios = [now[key] / before[key] for key in usable]
    median_ratio = round(median(ratios), 4) if ratios else None

    rows_by_period: dict[str, list[dict]] = defaultdict(list)
    for row in count_rows:
        rows_by_period[row.get("period")].append(row)

    codes: dict[str, int] = defaultdict(int)
    regions: dict[int, set[str]] = defaultdict(set)
    code_of: dict[int, str] = {}
    rows_without_region = 0
    for row in rows_by_period[current]:
        code = str(row.get("sku_code") or "").strip().upper()
        if code:
            codes[code] += 1
            code_of[int(row["product_key"])] = code
        region = str(row.get("region") or "").strip()
        if region:
            regions[int(row["product_key"])].add(region)
        else:
            rows_without_region += 1

    dates: dict[str, set[str]] = defaultdict(set)
    products: dict[str, set[int]] = defaultdict(set)
    for period, rows in rows_by_period.items():
        for row in rows:
            products[period].add(int(row["product_key"]))
            if _iso(row.get("snapshot_date")):
                dates[period].add(_iso(row.get("snapshot_date")))

    def one_date(period):
        return next(iter(dates[period])) if period and len(dates[period]) == 1 else None

    return {
        "available": True,
        "previous_period": previous,
        "previous_count_date": one_date(previous),
        "current_period": current,
        "current_count_date": one_date(current),
        "review": review or [],
        "counts": {"previous_products": len(products[previous]) if previous else None,
                   "current_products": len(products[current])},
        "comparison": {
            "matched_products": len(paired),
            "compared_products": len(usable),
            "missing_previous_count": len(now.keys() - before.keys()),
            "missing_current_count": len(before.keys() - now.keys()),
            "excluded_nonpositive_or_missing_pieces": len(paired) - len(usable),
            "rose": sum(now[key] > before[key] for key in usable),
            "fell": sum(now[key] < before[key] for key in usable),
            "same": sum(now[key] == before[key] for key in usable),
            "median_ratio": median_ratio,
        } if previous else None,
        "duplicate_codes": [{"sku_code": code, "rows": n} for code, n in sorted(codes.items()) if n > 1],
        "regions": {
            "rows": len(rows_by_period[current]),
            "rows_without_region": rows_without_region,
            "products_in_more_than_one": sorted(code_of.get(key, str(key)) for key, seen in regions.items() if len(seen) > 1),
        },
        "limits": [{"key": "location", "text": LOCATION_LIMIT}, {"key": "unit", "text": UNIT_LIMIT}],
        "implied_receipts": [
            {
                "period": row["period"],
                "net_pieces": round(float(row["net_pieces"] or 0), 2),
                "negative_products": int(row["negative_products"] or 0),
                "products": int(row["products"] or 0),
                "negative_month": float(row["net_pieces"] or 0) < 0,
            }
            for row in receipt_rows
        ],
        "implied_receipts_note": (
            "Worked out as closing stock − opening stock + pieces sold; this is not a delivery log. "
            "A negative month means the counts and sales do not add up for it."
        ),
    }


def stock_count_quality(db: Session, principal: str = "unilever", current: str | None = None,
                        first: str | None = None) -> dict:
    """The count of `current` (the range's headline month; default the latest count) against the count before it,
    with the estimated receipts of `first`..`current`."""
    if principal != "unilever":
        return {"available": False, "reason": "This check is for Unilever's stock counts, which are per product."}
    current = batch.first(db, LATEST_COUNT_SQL, {"principal": principal, "current": current or "9999-12"})["period"]
    if not current:
        return {"available": False, "reason": "No Unilever stock count is loaded for this range."}
    previous = batch.first(db, PREVIOUS_COUNT_SQL, {"principal": principal, "current": current})["period"]
    params = {"principal": principal, "previous": previous or current, "current": current}
    count_rows = batch.rows(db, COUNT_ROWS_SQL, params)
    pieces_rows = batch.rows(db, PIECES_SQL, params)
    receipt_rows = batch.rows(db, RECEIPTS_SQL, {"principal": principal, "first": min(first or current, current),
                                                 "current": current})
    return _summarize(count_rows, pieces_rows, receipt_rows, previous, current, _review(principal, previous, current))
