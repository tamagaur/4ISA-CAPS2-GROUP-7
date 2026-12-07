"""backend.product_trend - one product's monthly stock on hand beside pieces sold, and the product dropdown behind it
(Dec 7 revisions, GET /product-trend/*). Read only, real rows only, nothing recomputed.

Both lines read what the stock bridge reads (mart.sales_mart_real, mart.inventory_mart_real), so a month's stock here is
that month's `closing_stock` in GET /dashboard/stock-bridge?sku=..: the count stored under month M is the one that closes M.
The classes are the stored ABC run's (analytics.params.TIER_A_BASIS); nothing is re-ranked. Unilever only.
"""
from __future__ import annotations

from sqlalchemy.orm import Session

from analytics.params import abc_method, abc_method_sql
from backend import batch, marts
from backend.principals import latest_abc_periods
from backend.series_gaps import REASON_OUTSIDE_LIFESPAN, REASON_TEXT, gap_note, month_range, unilever_points
from backend.summary_v2 import REASONS as STOCK_REASONS

WINDOWS = (6, 12)
SHORT_HISTORY_MONTHS = 6
STOCK_BASIS = ("Stock on hand: the stock count stored under that month (the count that closes it; count_date says when it was "
               "taken), in pieces. The same figure as that month's closing_stock in the stock bridge.")
SOLD_BASIS = "Pieces sold: SSM's recorded sales of the month, net of returns, real rows only."

PRODUCT_SQL = """
    SELECT product_key, sku_code, product_name FROM product_dimension WHERE principal = 'unilever' AND sku_code = :sku
"""
SALES_SQL = """
    SELECT period, CASE WHEN pieces_unit_confirmed THEN pieces END AS pieces
    FROM mart.sales_mart_real
    WHERE principal = 'unilever' AND level = 'product' AND data_kind = 'real' AND product_key = :key
    ORDER BY period
"""
STOCK_SQL = """
    SELECT period, SUM(pieces) AS pieces, COUNT(*) FILTER (WHERE pieces IS NULL) AS missing
    FROM mart.inventory_mart_real
    WHERE principal = 'unilever' AND product_key = :key
    GROUP BY period
"""
COUNTS_SQL = """
    SELECT period, count_date FROM mart.inventory_count WHERE principal = 'unilever' AND data_kind = 'real'
"""


def tier_sql() -> str:
    return ("SELECT ac.tier FROM abc_classification ac WHERE ac.principal = 'unilever' AND ac.product_key = :key "
            "AND ac.classification_period = :period AND " + abc_method_sql("ac"))


def _list_sql() -> str:
    return f"""
        SELECT pd.sku_code, pd.product_name, ac.tier, ac.revenue_share,
               s.product_key IS NOT NULL AS has_sales, i.product_key IS NOT NULL AS has_stock
        FROM product_dimension pd
        LEFT JOIN (SELECT DISTINCT product_key FROM mart.sales_mart_real
                   WHERE principal = 'unilever' AND level = 'product' AND data_kind = 'real') s ON s.product_key = pd.product_key
        LEFT JOIN (SELECT DISTINCT product_key FROM mart.inventory_mart_real
                   WHERE principal = 'unilever') i ON i.product_key = pd.product_key
        LEFT JOIN abc_classification ac ON ac.product_key = pd.product_key AND ac.principal = 'unilever'
             AND ac.classification_period = :period AND {abc_method_sql("ac")}
        WHERE pd.principal = 'unilever' AND (s.product_key IS NOT NULL OR i.product_key IS NOT NULL)
    """


def _abc_period(db: Session) -> str | None:
    return latest_abc_periods(db, "unilever").get("unilever")


def product_list(db: Session) -> dict:
    """Every Unilever product with a sale or a stock count on record, Class A first, then B, C and unclassified; inside a
    class by its share of revenue, then code."""
    period = _abc_period(db)
    rows = batch.rows(db, _list_sql(), {"period": period})
    rank = {"A": 0, "B": 1, "C": 2}
    rows = sorted(rows, key=lambda r: (rank.get(r["tier"], 3), -float(r["revenue_share"] or 0), str(r["sku_code"])))
    products = [{"sku_id": r["sku_code"], "product_name": r["product_name"], "abc_class": r["tier"],
                 "has_sales": bool(r["has_sales"]), "has_stock": bool(r["has_stock"])} for r in rows]
    return {"available": True, "principal": "unilever", "count": len(products),
            "class_a_count": sum(1 for p in products if p["abc_class"] == "A"),
            "abc": {"method": abc_method("unilever"), "period": period}, "products": products}


def _stock_point(month: str, counts: dict, stock: dict, first_seen: str | None) -> tuple[float | None, str | None]:
    if month not in counts:
        return None, "no_stock_count"
    row = stock.get(month)
    if row is not None:
        return (None, "no_pack_size") if row["missing"] else (float(row["pieces"]), None)
    if first_seen is None or month < first_seen:
        return None, REASON_OUTSIDE_LIFESPAN
    return 0.0, "not_in_count"


def series(db: Session, sku: str, months: int = 12, end: str | None = None) -> dict | None:
    """One row per month of the 6 or 12 months ending at `end` (default, and at the latest: the latest month with sales).
    None for a code that is not a Unilever product."""
    if months not in WINDOWS:
        raise ValueError(f"months must be one of {WINDOWS}")
    found = batch.rows(db, PRODUCT_SQL, {"sku": sku})
    if not found:
        return None
    key, name = int(found[0]["product_key"]), found[0]["product_name"]
    latest = marts.latest_sales_period(db, "unilever")
    if latest is None:
        return {"available": False, "principal": "unilever", "sku_id": sku, "reason": "No month of real sales is loaded."}
    last_month = min(end, latest) if end else latest
    window = month_range(marts.month_add(last_month, 1 - months), last_month)

    sold = {r["period"]: None if r["pieces"] is None else float(r["pieces"])
            for r in batch.rows(db, SALES_SQL, {"key": key})}
    stock = {r["period"]: r for r in batch.rows(db, STOCK_SQL, {"key": key})}
    counts = {r["period"]: r["count_date"] for r in batch.rows(db, COUNTS_SQL)}
    sold_points = {p["period"]: p for p in unilever_points(sold, grid_start=window[0], grid_end=window[-1])}
    seen = [*sold, *stock]
    first_seen = min(seen) if seen else None
    first_sale = min(sold) if sold else None
    history = len(month_range(first_sale, last_month)) if first_sale and first_sale <= last_month else 0

    points = []
    for m in window:
        point = sold_points.get(m) or {"quantity": None, "reason": REASON_OUTSIDE_LIFESPAN}
        on_hand, why = _stock_point(m, counts, stock, first_seen)
        count_date = counts.get(m)
        points.append({
            "month": m, "label": marts.month_label(m),
            "stock_pieces": on_hand, "stock_reason": why, "count_date": str(count_date) if count_date else None,
            "sold_pieces": point["quantity"], "sold_reason": point["reason"],
            "bridge_query": {"principal": "unilever", "period": m, "start_period": m, "sku": sku},
        })
    tier = batch.rows(db, tier_sql(), {"key": key, "period": _abc_period(db)})
    used = {p[k] for p in points for k in ("stock_reason", "sold_reason") if p[k]}
    return {
        "available": True, "principal": "unilever", "sku_id": sku, "product_name": name,
        "abc_class": tier[0]["tier"] if tier else None, "abc_period": _abc_period(db),
        "window": {"start": window[0], "end": window[-1], "months": months, "label": marts.range_label(window[0], window[-1])},
        "requested_end": end, "months_of_history": history, "short_history": history < SHORT_HISTORY_MONTHS,
        "stock_basis": STOCK_BASIS, "sold_basis": SOLD_BASIS,
        "points": points,
        "reasons": {code: REASON_TEXT.get(code) or STOCK_REASONS.get(code) for code in sorted(used)},
        "gap_note": gap_note(used),
    }
