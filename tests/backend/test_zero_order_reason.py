"""A Critical row that orders 0 says why (2026-12-03). KNORR 64957375 on the Apr 2026 plan: 0 counted, forecast 469 + target
4,083, order 0, with 4,704 pieces of an accepted March order still on the way. The page read "4,552 short", as if the supplier
allocation had cut it, because short_units left out the receipts the optimisation counts into opening stock (stock_opening_v).
Figures are the live row's, read 2026-12-03; the products here are made up."""
import datetime

from backend.routers import recommendations as rec

CYCLE = datetime.date(2026, 4, 1)


def _row(**overrides) -> dict:
    row = {
        "recommendation_key": 1, "sku_id": "S1", "product_name": "Product 1", "principal": "unilever",
        "pack_size": 48, "planning_cycle_date": CYCLE, "q_i": 0.0, "rop_i": 4083.2, "ss_i": 3910.79,
        "status": "pending", "current_stock": None, "current_stock_cases": None, "stock_value_pesos": None,
        "in_stock_count": False, "revenue_share": 0.0088, "tier": "A", "tier_period": "2026-03",
        "avg_monthly_sales_pesos": 34303.48, "forecast_units": 468.54, "on_order_pieces": None, "on_order_cases": None,
        "on_order_unparsed": None, "needs_review": None, "review_reasons": None, "review_over_run_months": None,
        "review_collapse_ratio": None,
    }
    return {**row, **overrides}


def test_receipts_on_the_way_cover_the_need_so_nothing_is_cut():
    item = rec._to_item(_row(), rec._MART_PRESENT, CYCLE, receipts={("2026-04-01", "S1"): (4704.0, 1)})
    assert item.urgency == "CRITICAL"            # the shelf count is still 0: urgency is unchanged
    assert item.short_units == 0.0               # was 4,552: no allocation cut happened
    assert item.receipts_on_the_way == 4704.0 and item.receipts_on_the_way_count == 1
    assert item.zero_order_reason.startswith("0 because 4,704 pieces are already on the way (1 accepted order")


def test_without_the_receipts_lookup_the_row_reads_as_before():
    item = rec._to_item(_row(), rec._MART_PRESENT, CYCLE)
    assert item.receipts_on_the_way is None
    assert item.short_units == 4551.74           # forecast + target - 0 on hand - 0 ordered
    assert item.zero_order_reason.startswith("0 because the supplier allocation ran out: 4,552 pieces")


def test_receipts_that_cover_only_part_of_the_need_leave_the_rest_as_the_cut():
    item = rec._to_item(_row(), rec._MART_PRESENT, CYCLE, receipts={("2026-04-01", "S1"): (1000.0, 2)})
    assert item.short_units == 3551.74
    assert "allocation ran out: 3,552 pieces" in item.zero_order_reason


def test_a_row_that_orders_or_is_covered_by_its_own_stock_has_no_reason():
    assert rec._to_item(_row(q_i=96.0), rec._MART_PRESENT, CYCLE, receipts={}).zero_order_reason is None
    covered = _row(in_stock_count=True, current_stock=6000.0, current_stock_cases=125.0)
    assert rec._to_item(covered, rec._MART_PRESENT, CYCLE, receipts={}).zero_order_reason is None


def test_receipts_are_read_once_per_cycle_by_sku():
    class Db:
        def __init__(self):
            self.params = []

        def execute(self, statement, params=None):
            self.params.append(params)
            self.rows = [{"sku_id": "S1", "pieces": 4704, "receipts": 1}] if params["receipt_cycle"] == "2026-04-01" else []
            return self

        def mappings(self):
            return iter(self.rows)

    db = Db()
    got = rec.receipts_on_the_way(db, [_row(), _row(sku_id="S2"), _row(planning_cycle_date=datetime.date(2026, 3, 1))])
    assert [p["receipt_cycle"] for p in db.params] == ["2026-04-01", "2026-03-01"]
    assert db.params[0]["receipt_skus"] == ["S1", "S2"]
    assert got == {("2026-04-01", "S1"): (4704.0, 1)}
