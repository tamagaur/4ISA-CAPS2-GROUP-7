from __future__ import annotations

import datetime

from backend.count_quality import (
    COUNT_ROWS_SQL,
    LATEST_COUNT_SQL,
    PIECES_SQL,
    PREVIOUS_COUNT_SQL,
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

    def first(self):
        return self._rows[0] if self._rows else None


COUNT_ROWS = [
    {"period": "2026-01", "product_key": 1, "sku_code": "A", "region": "North", "snapshot_date": datetime.date(2026, 2, 3)},
    {"period": "2026-01", "product_key": 2, "sku_code": "B", "region": "North", "snapshot_date": datetime.date(2026, 2, 3)},
    {"period": "2026-02", "product_key": 1, "sku_code": "A", "region": "North", "snapshot_date": datetime.date(2026, 3, 2)},
    {"period": "2026-02", "product_key": 1, "sku_code": "A", "region": "South", "snapshot_date": datetime.date(2026, 3, 2)},
    {"period": "2026-02", "product_key": 2, "sku_code": "B", "region": None, "snapshot_date": datetime.date(2026, 3, 2)},
    {"period": "2026-02", "product_key": 3, "sku_code": "B", "region": "North", "snapshot_date": datetime.date(2026, 3, 2)},
]
PIECES_ROWS = [
    {"period": "2026-01", "product_key": 1, "pieces": 100},
    {"period": "2026-01", "product_key": 2, "pieces": 100},
    {"period": "2026-02", "product_key": 1, "pieces": 200},
    {"period": "2026-02", "product_key": 2, "pieces": 50},
    {"period": "2026-02", "product_key": 3, "pieces": 400},
]
RECEIPT_ROWS = [
    {"period": "2026-01", "net_pieces": 100, "negative_products": 0, "products": 2},
    {"period": "2026-02", "net_pieces": -10, "negative_products": 2, "products": 3},
]


class FakeSession:
    """Counts exist for every month up to 2026-02; the month before a count is its calendar predecessor."""

    def __init__(self, count_months=("2025-12", "2026-01", "2026-02")):
        self.calls = []
        self.count_months = sorted(count_months)

    def execute(self, statement, params=None):
        sql, params = str(statement), params or {}
        self.calls.append((sql, params))
        if sql == LATEST_COUNT_SQL:
            return Result([{"period": max((m for m in self.count_months if m <= params["current"]), default=None)}])
        if sql == PREVIOUS_COUNT_SQL:
            return Result([{"period": max((m for m in self.count_months if m < params["current"]), default=None)}])
        return Result({COUNT_ROWS_SQL: COUNT_ROWS, PIECES_SQL: PIECES_ROWS, RECEIPTS_SQL: RECEIPT_ROWS}[sql])

    def params_of(self, sql):
        return [p for s, p in self.calls if s == sql]


def test_the_headline_count_is_compared_with_the_count_before_it():
    db = FakeSession()
    result = stock_count_quality(db, "unilever", "2026-02", "2025-03")

    assert (result["previous_period"], result["current_period"]) == ("2026-01", "2026-02")
    assert result["previous_count_date"] == "2026-02-03" and result["current_count_date"] == "2026-03-02"
    assert result["counts"] == {"previous_products": 2, "current_products": 3}
    c = result["comparison"]
    assert (c["matched_products"], c["compared_products"], c["missing_previous_count"], c["missing_current_count"]) == (2, 2, 1, 0)
    assert (c["rose"], c["fell"], c["same"], c["median_ratio"]) == (1, 1, 0, 1.25)   # 200/100 and 50/100
    assert result["duplicate_codes"] == [{"sku_code": "A", "rows": 2}, {"sku_code": "B", "rows": 2}]
    assert result["regions"] == {"rows": 4, "rows_without_region": 1, "products_in_more_than_one": ["A"]}
    assert result["implied_receipts"][1] == {"period": "2026-02", "net_pieces": -10.0, "negative_products": 2,
                                             "products": 3, "negative_month": True}
    assert db.params_of(COUNT_ROWS_SQL)[0] == {"principal": "unilever", "previous": "2026-01", "current": "2026-02"}
    assert db.params_of(RECEIPTS_SQL)[0] == {"principal": "unilever", "first": "2025-03", "current": "2026-02"}


def test_the_check_follows_the_picked_month_not_a_fixed_pair():
    db = FakeSession()
    result = stock_count_quality(db, "unilever", "2026-01", "2025-02")
    assert (result["previous_period"], result["current_period"]) == ("2025-12", "2026-01")
    assert db.params_of(COUNT_ROWS_SQL)[0]["previous"] == "2025-12"
    # A headline month with no count of its own reads the latest count before it, and says which month that is.
    later = stock_count_quality(FakeSession(), "unilever", "2026-05")
    assert later["current_period"] == "2026-02"


def test_the_only_judgement_shown_is_the_teams_reviewed_note():
    """Feb 2026 is on backend/data_notes' reviewed list; nothing in the module judges a count by a threshold."""
    result = stock_count_quality(FakeSession(), "unilever", "2026-02")
    assert [(r["period"], r["kind"]) for r in result["review"]] == [("2026-02", "flagged")]
    assert result["review"][0]["note"].startswith("About twice the stock counted")
    assert "verdict" not in result
    assert stock_count_quality(FakeSession(), "unilever", "2026-01")["review"] == []
    # A product whose count tripled is counted as "rose", not labelled by a band.
    doubled = _summarize([], [{"period": "a", "product_key": 1, "pieces": 10}, {"period": "b", "product_key": 1, "pieces": 30}],
                         [], "a", "b")
    assert doubled["comparison"]["rose"] == 1 and "ratio_bands" not in doubled["comparison"]


def test_what_the_source_cannot_show_is_stated_as_limits():
    result = stock_count_quality(FakeSession(), "unilever", "2026-02")
    assert [limit["key"] for limit in result["limits"]] == ["location", "unit"]


def test_with_no_earlier_count_there_is_nothing_to_compare():
    result = stock_count_quality(FakeSession(count_months=("2026-02",)), "unilever", "2026-02")
    assert result["previous_period"] is None and result["comparison"] is None
    assert result["counts"]["previous_products"] is None


def test_receipts_are_summed_from_the_stated_formula_over_the_range():
    assert "closing_pieces - opening_pieces + sold_pieces" in RECEIPTS_SQL
    assert "BETWEEN :first AND :current" in RECEIPTS_SQL
    assert all("principal = :principal" in sql
               for sql in (LATEST_COUNT_SQL, PREVIOUS_COUNT_SQL, COUNT_ROWS_SQL, PIECES_SQL, RECEIPTS_SQL))


def test_non_unilever_scope_is_explicitly_unavailable_without_database_reads():
    db = FakeSession()
    result = stock_count_quality(db, "all")
    assert result["available"] is False and result["reason"]
    assert db.calls == []
