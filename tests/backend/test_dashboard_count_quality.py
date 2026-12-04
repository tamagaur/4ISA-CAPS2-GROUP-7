from __future__ import annotations

import datetime

from backend.count_quality import (
    COUNT_ROWS_SQL,
    PIECES_SQL,
    RECEIPTS_SQL,
    _summarize,
    stock_count_quality,
)


class Result:
    def __init__(self, rows):
        self._rows = rows

    def mappings(self):
        return self

    def all(self):
        return self._rows


class FakeSession:
    def __init__(self):
        self.calls = []
        self.rows = {
            COUNT_ROWS_SQL: [
                {"period": "2026-01", "product_key": 1, "sku_code": "A", "region": "North",
                 "snapshot_date": datetime.date(2026, 2, 3)},
                {"period": "2026-01", "product_key": 2, "sku_code": "B", "region": "North",
                 "snapshot_date": datetime.date(2026, 2, 3)},
                {"period": "2026-02", "product_key": 1, "sku_code": "A", "region": "North",
                 "snapshot_date": datetime.date(2026, 3, 2)},
                {"period": "2026-02", "product_key": 1, "sku_code": "A", "region": "South",
                 "snapshot_date": datetime.date(2026, 3, 2)},
                {"period": "2026-02", "product_key": 2, "sku_code": "B", "region": None,
                 "snapshot_date": datetime.date(2026, 3, 2)},
                {"period": "2026-02", "product_key": 3, "sku_code": "B", "region": "North",
                 "snapshot_date": datetime.date(2026, 3, 2)},
            ],
            PIECES_SQL: [
                {"period": "2026-01", "product_key": 1, "pieces": 100},
                {"period": "2026-01", "product_key": 2, "pieces": 100},
                {"period": "2026-02", "product_key": 1, "pieces": 200},
                {"period": "2026-02", "product_key": 2, "pieces": 50},
                {"period": "2026-02", "product_key": 3, "pieces": 400},
            ],
            RECEIPTS_SQL: [
                {"period": "2026-01", "net_pieces": 100, "negative_products": 0, "products": 2},
                {"period": "2026-02", "net_pieces": -10, "negative_products": 2, "products": 3},
            ],
        }

    def execute(self, statement, params=None):
        sql = str(statement)
        self.calls.append((sql, params or {}))
        return Result(self.rows[sql])


def test_count_quality_reports_pairs_duplicates_locations_and_negative_receipts():
    db = FakeSession()

    result = stock_count_quality(db)

    assert result["previous_count_date"] == "2026-02-03"
    assert result["current_count_date"] == "2026-03-02"
    assert result["counts"] == {"previous_products": 2, "current_products": 3}
    assert result["comparison"]["matched_products"] == 2
    assert result["comparison"]["compared_products"] == 2
    assert result["comparison"]["missing_previous_count"] == 1
    assert result["comparison"]["median_ratio"] == 1.25
    assert result["duplicate_codes"] == [{"sku_code": "A", "rows": 2}, {"sku_code": "B", "rows": 2}]
    assert result["location"]["status"] == "unavailable"
    assert result["location"]["rows_without_region"] == 1
    assert result["location"]["products_multiple_locations"] is None
    assert result["location"]["products_multiple_regions"] == ["A"]
    assert result["unit"]["status"] == "unavailable"
    assert result["verdict"]["text"] == "unresolved"
    assert result["implied_receipts"][1] == {
        "period": "2026-02",
        "net_pieces": -10.0,
        "negative_products": 2,
        "products": 3,
        "negative_month": True,
    }


def test_receipts_are_summed_from_the_requested_formula():
    assert "closing_pieces - opening_pieces + sold_pieces" in RECEIPTS_SQL
    assert all("principal = :principal" in sql for sql in (COUNT_ROWS_SQL, PIECES_SQL, RECEIPTS_SQL))


def test_ratio_bands_use_the_requested_inclusive_and_exclusive_edges():
    pieces_rows = []
    count_rows = []
    ratios = (1.19, 1.2, 1.8, 2.2, 3.0, 3.01)
    for product_key, ratio in enumerate(ratios, start=1):
        pieces_rows.extend([
            {"period": "2026-01", "product_key": product_key, "pieces": 100},
            {"period": "2026-02", "product_key": product_key, "pieces": 100 * ratio},
        ])
        for period, date in (("2026-01", datetime.date(2026, 2, 3)),
                             ("2026-02", datetime.date(2026, 3, 2))):
            count_rows.append({
                "period": period, "product_key": product_key, "sku_code": f"SKU-{product_key}",
                "region": "North", "snapshot_date": date,
            })

    result = _summarize(count_rows, pieces_rows, [])

    assert result["comparison"]["ratio_bands"] == {
        "1_8_to_2_2": 2,
        "below_1_2": 1,
        "above_3": 1,
    }
    assert result["comparison"]["ratio_distribution"] == [
        {"key": "below_1_2", "label": "<1.2x", "count": 1},
        {"key": "1_2_to_1_8", "label": "1.2x–<1.8x", "count": 1},
        {"key": "1_8_to_2_2", "label": "1.8x–2.2x", "count": 2},
        {"key": "2_2_to_3", "label": ">2.2x–3x", "count": 1},
        {"key": "above_3", "label": ">3x", "count": 1},
    ]


def test_non_unilever_scope_is_explicitly_unavailable_without_database_reads():
    db = FakeSession()

    result = stock_count_quality(db, "all")

    assert result["available"] is False
    assert result["verdict"]["text"] == "unresolved"
    assert db.calls == []
