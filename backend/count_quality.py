"""Read-only stock-count quality checks for the Unilever dashboard."""
from __future__ import annotations

from collections import defaultdict
from statistics import median

from sqlalchemy.orm import Session

from backend import batch

# Periods and ratio limits follow the requested audit (2026-12-04); the
# inclusive/exclusive band edges are exercised in tests/backend/test_dashboard_count_quality.py.
JANUARY = "2026-01"
FEBRUARY = "2026-02"

COUNT_ROWS_SQL = """
    SELECT _period AS period, product_key, sku_code, region, snapshot_date
    FROM inventory_fact_real
    WHERE principal = :principal AND _period IN (:january, :february)
    ORDER BY _period, product_key
"""

PIECES_SQL = """
    SELECT period, product_key, pieces
    FROM mart.inventory_mart_real
    WHERE principal = :principal AND period IN (:january, :february)
"""

RECEIPTS_SQL = """
    SELECT _period AS period,
           SUM(closing_pieces - opening_pieces + sold_pieces) AS net_pieces,
           COUNT(*) FILTER (WHERE closing_pieces - opening_pieces + sold_pieces < 0) AS negative_products,
           COUNT(*) AS products
    FROM derived_receipt_fact
    WHERE principal = :principal
    GROUP BY _period
    ORDER BY _period
"""


def _iso(value) -> str | None:
    if not value:
        return None
    return value.isoformat() if hasattr(value, "isoformat") else str(value)[:10]


def _verdict(median_ratio, bands, duplicate_count, location, unit, unmatched):
    reasons = []
    if median_ratio is None:
        reasons.append("there are no comparable positive-piece counts")
    if unmatched:
        reasons.append(f"{unmatched} products do not have both counts")
    if duplicate_count:
        reasons.append(f"{duplicate_count} duplicate product codes were found")
    if location["status"] != "verified":
        reasons.append("location is missing from some or all count rows")
    if unit["status"] != "verified":
        reasons.append("the source does not record a per-product unit")
    if reasons:
        return {"status": "unresolved", "text": "unresolved", "reason": "; ".join(reasons)}
    if 1.8 <= median_ratio <= 2.2:
        return {"status": "systematic", "text": f"systematic: median x{median_ratio:.1f}", "reason": None}
    high = bands["above_3"]
    low = bands["below_1_2"]
    if high and not low:
        return {"status": "concentrated", "text": f"concentrated in {high} products", "reason": None}
    if low and not high:
        return {"status": "concentrated", "text": f"concentrated in {low} products", "reason": None}
    return {
        "status": "unresolved",
        "text": "unresolved",
        "reason": "the ratio distribution is not systematic or concentrated in one tail",
    }


def _summarize(count_rows: list[dict], pieces_rows: list[dict], receipt_rows: list[dict]) -> dict:
    by_period: dict[str, dict[int, float | None]] = {JANUARY: {}, FEBRUARY: {}}
    for row in pieces_rows:
        period = row["period"]
        if period in by_period:
            by_period[period][int(row["product_key"])] = (
                float(row["pieces"]) if row["pieces"] is not None else None
            )

    jan, feb = by_period[JANUARY], by_period[FEBRUARY]
    paired = jan.keys() & feb.keys()
    ratios = [
        feb[key] / jan[key]
        for key in paired
        if jan[key] is not None and feb[key] is not None and jan[key] > 0 and feb[key] > 0
    ]
    median_value = median(ratios) if ratios else None
    median_ratio = round(median_value, 4) if median_value is not None else None
    bands = {
        "1_8_to_2_2": sum(1.8 <= ratio <= 2.2 for ratio in ratios),
        "below_1_2": sum(ratio < 1.2 for ratio in ratios),
        "above_3": sum(ratio > 3 for ratio in ratios),
    }
    ratio_distribution = [
        {"key": "below_1_2", "label": "<1.2x", "count": bands["below_1_2"]},
        {"key": "1_2_to_1_8", "label": "1.2x–<1.8x", "count": sum(1.2 <= ratio < 1.8 for ratio in ratios)},
        {"key": "1_8_to_2_2", "label": "1.8x–2.2x", "count": bands["1_8_to_2_2"]},
        {"key": "2_2_to_3", "label": ">2.2x–3x", "count": sum(2.2 < ratio <= 3 for ratio in ratios)},
        {"key": "above_3", "label": ">3x", "count": bands["above_3"]},
    ]

    rows_by_period: dict[str, list[dict]] = defaultdict(list)
    for row in count_rows:
        if row.get("period") in (JANUARY, FEBRUARY):
            rows_by_period[row["period"]].append(row)

    feb_codes: dict[str, int] = defaultdict(int)
    product_regions: dict[int, set[str]] = defaultdict(set)
    product_codes: dict[int, str] = {}
    missing_location_rows = 0
    for row in rows_by_period[FEBRUARY]:
        code = str(row.get("sku_code") or "").strip().upper()
        if code:
            feb_codes[code] += 1
            product_codes[int(row["product_key"])] = code
        region = str(row.get("region") or "").strip()
        if region:
            product_regions[int(row["product_key"])].add(region)
        else:
            missing_location_rows += 1

    duplicate_codes = [
        {"sku_code": code, "rows": count}
        for code, count in sorted(feb_codes.items())
        if count > 1
    ]
    multi_region_products = sorted(
        product_codes.get(product_key, str(product_key))
        for product_key, regions in product_regions.items()
        if len(regions) > 1
    )
    feb_row_count = len(rows_by_period[FEBRUARY])
    location = {
        "status": "unavailable",
        "field": "region",
        "reason": "The source records region, not a physical count-location identifier.",
        "rows": feb_row_count,
        "rows_without_region": missing_location_rows,
        "products_multiple_locations": None,
        "products_multiple_regions": multi_region_products,
    }

    dates: dict[str, set[str]] = defaultdict(set)
    product_counts: dict[str, set[int]] = defaultdict(set)
    for row in count_rows:
        period = row.get("period")
        if period in (JANUARY, FEBRUARY):
            product_counts[period].add(int(row["product_key"]))
            value = _iso(row.get("snapshot_date"))
            if value:
                dates[period].add(value)

    compared = len(ratios)
    unmatched = len(jan.keys() ^ feb.keys())
    excluded = len(paired) - compared
    receipt_months = [
        {
            "period": row["period"],
            "net_pieces": round(float(row["net_pieces"] or 0), 2),
            "negative_products": int(row["negative_products"] or 0),
            "products": int(row["products"] or 0),
            "negative_month": float(row["net_pieces"] or 0) < 0,
        }
        for row in receipt_rows
    ]

    unit = {
        "status": "unavailable",
        "reason": "The count rows do not record a per-product unit. Ratios use normalized pieces (cases × pack size + loose pieces).",
    }
    verdict = _verdict(median_value, bands, len(duplicate_codes), location, unit, unmatched)
    return {
        "available": True,
        "previous_period": JANUARY,
        "previous_count_date": next(iter(dates[JANUARY])) if len(dates[JANUARY]) == 1 else None,
        "current_period": FEBRUARY,
        "current_count_date": next(iter(dates[FEBRUARY])) if len(dates[FEBRUARY]) == 1 else None,
        "counts": {
            "previous_products": len(product_counts[JANUARY]),
            "current_products": len(product_counts[FEBRUARY]),
        },
        "comparison": {
            "matched_products": len(paired),
            "compared_products": compared,
            "unmatched_products": unmatched,
            "missing_previous_count": len(feb.keys() - jan.keys()),
            "missing_current_count": len(jan.keys() - feb.keys()),
            "excluded_nonpositive_or_missing_pieces": excluded,
            "median_ratio": median_ratio,
            "ratio_bands": bands,
            "ratio_distribution": ratio_distribution,
        },
        "duplicate_codes": duplicate_codes,
        "location": location,
        "unit": unit,
        "implied_receipts": receipt_months,
        "implied_receipts_note": (
            "Estimated from closing stock − opening stock + pieces sold; this is not a delivery log. "
            "Negative product balances are listed by month."
        ),
        "verdict": verdict,
    }


def stock_count_quality(db: Session, principal: str = "unilever") -> dict:
    """Compare the Jan/Feb 2026 real counts and summarize signed implied receipts."""
    if principal != "unilever":
        return {
            "available": False,
            "verdict": {"status": "unresolved", "text": "unresolved"},
            "reason": "This check is for Unilever's SKU-level stock counts.",
        }
    params = {"principal": principal, "january": JANUARY, "february": FEBRUARY}
    count_rows = batch.rows(db, COUNT_ROWS_SQL, params)
    pieces_rows = batch.rows(db, PIECES_SQL, params)
    receipt_rows = batch.rows(db, RECEIPTS_SQL, {"principal": principal})
    return _summarize(count_rows, pieces_rows, receipt_rows)
