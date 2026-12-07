"""Read-only monthly stock bridges for Unilever's SKU-level inventory."""
from __future__ import annotations

from collections import defaultdict

from sqlalchemy.orm import Session

from backend import batch, marts

STOCK_ROWS_SQL = """
    SELECT i.period, i.product_key, pd.sku_code, pd.product_name,
           SUM(i.pieces) AS pieces,
           COUNT(*) FILTER (WHERE i.pieces IS NULL) AS missing_piece_rows
    FROM mart.inventory_mart_real AS i
    LEFT JOIN product_dimension AS pd ON pd.product_key = i.product_key
    WHERE i.principal = :principal AND i.period = ANY(:periods)
    GROUP BY i.period, i.product_key, pd.sku_code, pd.product_name
    ORDER BY i.period, i.product_key
"""

SAMPLE_SOURCE_TAGS = {"demo_untagged", "qa_synthetic_march"}

# SSM's files hold no Unilever receipts by product, so the receipts bar is worked out from the two counts and the
# month's sales and the bridge adds up by construction (2026-12-04). It says only that. The earlier note's list of
# possible causes ("sales outside the stock territory, returns, or bad orders") was a guess with no data behind it,
# and the "unexplained" field it referred to could never hold a value, so both are gone; the location caveat itself
# is on the dashboard tab that shows this card (data.location_caveat).
RECEIPTS_LABEL = "Receipts, worked out"

RECEIPTS_NOTE = (
    "SSM's files hold no Unilever delivery records by product, so receipts here are not recorded: they are worked "
    "out as closing count − opening count + pieces sold. The bars therefore add up every month by construction. "
    "Any error in either count or in the sales lands in the receipts bar too."
)


def _float(value) -> float | None:
    return float(value) if value is not None else None


def _periods_between(start: str, end: str) -> list[str]:
    periods = []
    current = start
    while current <= end:
        periods.append(current)
        current = marts.month_add(current, 1)
    return periods


def _stock_by_period(db: Session, stock_periods: list[str]) -> dict[str, dict[int, dict]]:
    rows = batch.rows(db, STOCK_ROWS_SQL, {"principal": "unilever", "periods": stock_periods})
    by_period: dict[str, dict[int, dict]] = defaultdict(dict)
    for row in rows:
        product_key = int(row["product_key"])
        by_period[row["period"]][product_key] = {
            "sku_id": row.get("sku_code"),
            "product_name": row.get("product_name"),
            "pieces": None if row["missing_piece_rows"] else _float(row["pieces"]),
        }
    return by_period


def _sales_by_period(rows: list[dict]) -> dict[str, dict]:
    by_period: dict[str, dict] = defaultdict(
        lambda: {"by_product": {}, "has_rows": False, "has_blank": False, "sample": False}
    )
    for row in rows:
        period = row["period"]
        product_key = int(row["product_key"])
        slot = by_period[period]
        slot["has_rows"] = True
        slot["sample"] = (
            slot["sample"]
            or bool(row.get("estimated"))
            or row.get("data_kind") != "real"
            or row.get("source") in SAMPLE_SOURCE_TAGS
        )
        pieces = _float(row.get("pieces"))
        if pieces is None:
            slot["has_blank"] = True
            slot["by_product"][product_key] = None
        elif product_key not in slot["by_product"]:
            slot["by_product"][product_key] = pieces
        elif slot["by_product"][product_key] is not None:
            slot["by_product"][product_key] += pieces
    return by_period


def _total_stock(stock: dict[int, dict]) -> float | None:
    if not stock or any(product["pieces"] is None for product in stock.values()):
        return None
    return sum(product["pieces"] for product in stock.values())


def _product_bridges(
    opening: dict[int, dict],
    closing: dict[int, dict],
    sales: dict[int, float | None],
    limit: int = 5,
) -> tuple[list[dict], int]:
    products = []
    for key in opening.keys() & closing.keys():
        open_row, close_row = opening[key], closing[key]
        open_pieces, close_pieces = open_row["pieces"], close_row["pieces"]
        sold_pieces = sales.get(key, 0.0)
        if open_pieces is None or close_pieces is None or sold_pieces is None:
            continue
        products.append({
            "product_key": key,
            "sku_id": close_row.get("sku_id") or open_row.get("sku_id"),
            "product_name": close_row.get("product_name") or open_row.get("product_name"),
            "opening_stock": open_pieces,
            "implied_receipts": close_pieces - open_pieces + sold_pieces,
            "pieces_sold": sold_pieces,
            "closing_stock": close_pieces,
            "stock_change": close_pieces - open_pieces,
        })
    products.sort(key=lambda product: (-abs(product["stock_change"]), product["sku_id"] or "", product["product_key"]))
    return products[:limit], len(products)


PRODUCT_SQL = """
    SELECT product_key, sku_code, product_name FROM product_dimension WHERE principal = 'unilever' AND sku_code = :sku
"""


def find_product(db: Session, sku: str) -> dict | None:
    """The Unilever product the optional `sku` names, or None."""
    rows = batch.rows(db, PRODUCT_SQL, {"sku": sku})
    return ({"product_key": int(rows[0]["product_key"]), "sku_id": rows[0]["sku_code"], "product_name": rows[0]["product_name"]}
            if rows else None)


def _one_product(counted: dict[int, dict], product: dict) -> tuple[dict[int, dict], bool]:
    """(that product's row only, whether it was missing). A count that was not taken stays empty (no figure); a
    product missing from a count that was taken holds 0 there, as Unilever's count lists no zero-stock item."""
    if not counted:
        return {}, False
    key = product["product_key"]
    absent = key not in counted
    row = counted.get(key) or {"sku_id": product["sku_id"], "product_name": product["product_name"], "pieces": 0.0}
    return {key: row}, absent


def stock_bridge(db: Session, start: str, end: str, mode: str = marts.REAL, product: dict | None = None) -> dict:
    """Return one month-selectable waterfall per count month, plus its five largest SKU changes. With `product`
    (find_product's row) every figure is that product's alone."""
    periods = _periods_between(start, end)
    if not periods:
        return {"available": False, "reason": "No months are available for this range."}

    before_first = marts.month_add(periods[0], -1)
    stock_periods = [before_first, *periods]
    stocks = _stock_by_period(db, stock_periods)
    sales_rows = marts.product_sales(db, periods[0], periods[-1], "unilever", mode)
    sales = _sales_by_period(sales_rows)

    months = []
    for period in periods:
        opening_period = marts.month_add(period, -1)
        opening_rows = stocks.get(opening_period, {})
        closing_rows = stocks.get(period, {})
        sales_period = sales.get(period, {"by_product": {}, "has_rows": False, "has_blank": False, "sample": False})
        if product is not None:
            opening_rows, opening_absent = _one_product(opening_rows, product)
            closing_rows, closing_absent = _one_product(closing_rows, product)
            quantity = sales_period["by_product"].get(product["product_key"], 0.0)
            sales_period = {"by_product": {product["product_key"]: quantity}, "has_rows": True,
                            "has_blank": quantity is None, "sample": sales_period["sample"]}
        opening_stock = _total_stock(opening_rows)
        closing_stock = _total_stock(closing_rows)
        pieces_sold = None if sales_period["has_blank"] else (
            sum(sales_period["by_product"].values()) if sales_period["has_rows"] else 0.0
        )
        reason = None
        if opening_stock is None:
            reason = f"No complete stock count for {marts.month_label(opening_period)}, the opening month."
        elif closing_stock is None:
            reason = f"No complete stock count for {marts.month_label(period)}."
        elif pieces_sold is None:
            reason = f"Sales include a blank or unconfirmed piece quantity for {marts.month_label(period)}."

        top_products, eligible_products = _product_bridges(
            opening_rows, closing_rows, sales_period["by_product"]
        )
        available = reason is None
        months.append({
            "period": period,
            "label": marts.month_label(period),
            "available": available,
            "reason": reason,
            "opening_stock": opening_stock,
            "implied_receipts": closing_stock - opening_stock + pieces_sold if available else None,
            "pieces_sold": pieces_sold,
            "closing_stock": closing_stock,
            "generated_sales_month": sales_period["sample"],
            "top_products": top_products,
            "eligible_products": eligible_products,
        })
        if product is not None:
            months[-1].update({"opening_not_in_count": opening_absent, "closing_not_in_count": closing_absent})

    return {
        **({"product": {"sku_id": product["sku_id"], "product_name": product["product_name"]}} if product else {}),
        "available": True,
        "principal": "unilever",
        "start_period": periods[0],
        "end_period": periods[-1],
        "receipts_source": "implied",
        "receipts_label": RECEIPTS_LABEL,
        "receipts_note": RECEIPTS_NOTE,
        "product_ranking_basis": (
            "Top products are ranked by absolute month-to-month stock change among SKUs with both counts "
            "and usable sales data; a missing Unilever sales row counts as zero."
        ),
        "months": months,
    }
