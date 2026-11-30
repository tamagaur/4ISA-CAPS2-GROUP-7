"""GET /summary/v2/comparison and /summary/v2/stock-lines (backend/summary_v2.py, 2026-11-30) on a made-up dataset, through a fake database
that answers each of the module's SQL statements the way Postgres would for these rows. Covers: a single month, a multi-month range, ranges
touching the first and the last month of data, a range partly outside the data, Unilever and Del Monte, pieces and pesos, and that a value
which cannot be computed is null with a reason, never 0. No figure here is SSM's: every number is invented for the test."""
from __future__ import annotations

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend import summary_v2 as sv
from backend.api_errors import ApiError, api_error_handler
from backend.auth_utils import TokenPayload
from backend.deps import get_current_user, get_db
from backend.routers import summary_v2 as route

# ---------------------------------------------------------------------------------------------------------------- the made-up data
U_MONTHS = sv.months_between("2024-01", "2025-06")          # Unilever sales and counts: 18 months
PRODUCTS = {1: ("A1", "Alpha", "CAT1"), 2: ("B1", "Beta", "CAT2"), 3: ("C1", "Gamma", "CAT2")}
SALES = ([(1, m, 10.0, 100.0) for m in U_MONTHS]                         # Alpha sells 10 pieces every month
         + [(2, m, 5.0, 60.0) for m in U_MONTHS if m >= "2025-01"]        # Beta launched 2025-01
         + [(3, "2024-03", 4.0, 40.0), (3, "2024-06", 2.0, 20.0)])        # Gamma sold twice in 2024, then stopped
STOCK = {(1, m): (20.0, 200.0) for m in U_MONTHS} | {(2, m): (8.0, 96.0) for m in U_MONTHS if m >= "2025-02"}
COUNT_DATES = {m: f"{sv.month_add(m, 1)}-01" for m in U_MONTHS}
DM_MONTHS = [m for m in sv.months_between("2024-01", "2025-06") if m not in ("2024-05",)]   # 2024-05: nothing reported (a collection gap)
DM_SALES = [("FRUITS", m, 1000.0) for m in DM_MONTHS] + [("DAIRY", m, 300.0) for m in DM_MONTHS if m != "2025-03"]
DM_COUNTS = {m: 5000.0 for m in DM_MONTHS if m >= "2024-06"}
PLAN = {(1, "2025-07"): (12.0, 40.0), (2, "2025-07"): (6.0, 20.0)}       # the "live" plan: cycle 2025-07, forecast and target per product
BACKTEST = {(1, m): 11.0 for m in U_MONTHS if m >= "2025-01"} | {(2, m): 5.0 for m in U_MONTHS if m >= "2025-03"}


class _Result:
    def __init__(self, rows):
        self._rows = rows

    def mappings(self):
        return self

    def all(self):
        return self._rows


class FakeDB:
    """Answers each statement of backend/summary_v2.py from the lists above."""

    def execute(self, clause, params=None):
        sql, p = str(clause), params or {}
        if sql == sv.SPAN_SQL:
            months = U_MONTHS if p["p"] == "unilever" else DM_MONTHS
            return _Result([{"period": m} for m in months])
        if sql == sv.STOCK_COUNTS_SQL:
            if p["p"] == "unilever":
                return _Result([{"period": m, "count_date": COUNT_DATES[m], "pesos_basis": "last_purchase_price", "products": 2,
                                 "pieces": sum(v[0] for (k, mm), v in STOCK.items() if mm == m),
                                 "pesos": sum(v[1] for (k, mm), v in STOCK.items() if mm == m)} for m in U_MONTHS])
            return _Result([{"period": m, "count_date": None, "pesos_basis": "last_purchase_price", "products": 9, "pieces": None, "pesos": v}
                            for m, v in DM_COUNTS.items()])
        if "SELECT DISTINCT pesos_basis" in sql:
            return _Result([{"pesos_basis": "vat_inclusive" if p["p"] == "unilever" else "ex_vat"}])
        if sql == sv.UNILEVER_SALES_SQL:
            out = []
            for pk, (sku, name, cat) in PRODUCTS.items():
                mine = [s for s in SALES if s[0] == pk]
                row = {"product_key": pk, "sku_code": sku, "product_name": name, "category": cat,
                       "first_period": min(s[1] for s in mine), "last_period": max(s[1] for s in mine)}
                for prefix, a, b in (("cur", "cs", "ce"), ("prev", "ps", "pe"), ("year", "ys", "ye")):
                    inside = [s for s in mine if p[a] <= s[1] <= p[b]]
                    row[f"{prefix}_pieces"] = sum(s[2] for s in inside) if inside else None
                    row[f"{prefix}_pesos"] = sum(s[3] for s in inside) if inside else None
                    row[f"{prefix}_rows"] = len(inside)
                out.append(row)
            return _Result(out)
        if sql == sv.DELMONTE_SALES_SQL:
            return _Result([{"category": c, "period": m, "pesos": v} for c, m, v in DM_SALES if p["lo"] <= m <= p["hi"]])
        if sql == sv.UNILEVER_STOCK_SQL:
            return _Result([{"product_key": pk, "sku_code": PRODUCTS[pk][0], "product_name": PRODUCTS[pk][1], "category": PRODUCTS[pk][2],
                             "period": m, "pieces": v[0], "pesos": v[1], "pieces_missing": False}
                            for (pk, m), v in STOCK.items() if m in p["periods"]])
        if sql == sv.PLAN_POPULATION_SQL:
            return _Result([{"cycle": "2025-07-01", "lp_run_key": 7}])
        if sql == sv.POPULATION_PRODUCTS_SQL:
            return _Result([{"product_key": pk, "sku_code": PRODUCTS[pk][0], "product_name": PRODUCTS[pk][1], "category": PRODUCTS[pk][2]}
                            for pk in (1, 2)])
        if sql == sv.PLAN_ROWS_SQL:
            return _Result([{"month": m, "product_key": pk, "forecast_pieces": f, "target_stock": t, "safety_stock": 1.0, "opening_period": "2025-06",
                             "opening_count_date": "2025-07-01", "lp_run_key": 7} for (pk, m), (f, t) in PLAN.items() if m in p["months"]])
        if sql == sv.BACKTEST_RUN_SQL:
            return _Result([{"run_id": 21, "label": "as-served backtest, calendar-adjusted"}])
        if sql == sv.BACKTEST_FORECAST_SQL:
            return _Result([{"month": m, "product_key": pk, "forecast_pieces": v} for (pk, m), v in BACKTEST.items()
                            if m in p["months"] and pk in p["keys"]])
        raise AssertionError(f"unexpected statement: {sql[:80]}")


DB = FakeDB()


def _metric(body, name):
    return next(m for m in body["metrics"] if m["metric"] == name)


def _total(body, name):
    return _metric(body, name)["rows"][0]


# ---------------------------------------------------------------------------------------------------------------- comparison, Unilever

def test_single_month_compares_with_last_month_and_the_same_month_last_year():
    body = sv.comparison(DB, "2025-03", "2025-03", "unilever")
    row = _total(body, "sales")
    assert body["previous_period"]["start"] == body["previous_period"]["end"] == "2025-02"
    assert body["year_earlier"]["start"] == "2024-03"
    assert row["current"] == {"value": 15.0, "unit": "pieces", "period": "Mar 2025", "reason": None}
    assert row["previous_period"]["value"] == 15.0 and row["year_earlier"]["value"] == 14.0          # Alpha 10 + Gamma 4 in Mar 2024
    assert row["change_vs_year_earlier"] == {"absolute": 1.0, "pct": 7.1, "unit": "pieces", "reason": None}


def test_a_three_month_range_is_compared_with_the_three_months_before_it():
    body = sv.comparison(DB, "2025-04", "2025-06", "unilever")
    assert (body["previous_period"]["start"], body["previous_period"]["end"]) == ("2025-01", "2025-03")
    assert (body["year_earlier"]["start"], body["year_earlier"]["end"]) == ("2024-04", "2024-06")
    row = _total(body, "sales")
    assert row["current"]["value"] == 45.0 and row["previous_period"]["value"] == 45.0 and row["year_earlier"]["value"] == 32.0
    assert row["change_vs_previous_period"]["pct"] == 0.0


def test_pesos_name_their_price_basis():
    body = sv.comparison(DB, "2025-04", "2025-06", "unilever", unit=sv.PESOS)
    row = _total(body, "sales")
    assert row["current"]["unit"] == "PHP" and row["current"]["value"] == 480.0
    assert row["current"]["price_basis"] == "selling price, VAT-inclusive"
    stock = _total(body, "stock_on_hand_at_period_end")
    assert stock["current"]["price_basis"].startswith("at last purchase price") and stock["current"]["value"] == 296.0


def test_a_range_starting_at_the_first_data_month_has_null_comparisons_with_a_reason_never_zero():
    body = sv.comparison(DB, "2024-01", "2024-03", "unilever")
    row = _total(body, "sales")
    assert row["current"]["value"] == 34.0
    assert row["previous_period"] == {"value": None, "unit": "pieces", "period": "Oct 2023 – Dec 2023", "reason": "outside_data"}
    assert row["year_earlier"]["value"] is None and row["year_earlier"]["reason"] == "outside_data"
    assert row["change_vs_previous_period"]["reason"] == "comparison_missing" and row["change_vs_previous_period"]["pct"] is None


def test_a_range_ending_at_the_last_data_month_works():
    body = sv.comparison(DB, "2025-06", "2025-06", "unilever")
    assert _total(body, "sales")["current"]["value"] == 15.0
    assert _total(body, "stock_on_hand_at_period_end")["current"]["period"] == "count of Jun 2025, taken 2025-07-01"


def test_a_range_partly_outside_the_data_is_null_with_a_reason():
    body = sv.comparison(DB, "2025-05", "2025-08", "unilever")
    row = _total(body, "sales")
    assert row["current"]["value"] is None and row["current"]["reason"] == "partly_outside_data"
    assert row["previous_period"]["value"] == 60.0          # Jan-Apr 2025, inside the data: Alpha 40 + Beta 20


def test_a_range_wholly_outside_the_data():
    row = _total(sv.comparison(DB, "2026-01", "2026-02", "unilever"), "sales")
    assert row["current"]["reason"] == "outside_data" and row["current"]["value"] is None


def test_product_level_keeps_zeros_real_and_lifespans_null():
    body = sv.comparison(DB, "2024-09", "2024-11", "unilever", level="product")
    rows = {r["key"]: r for r in _metric(body, "sales")["rows"]}
    assert rows["C1"]["current"]["value"] is None and rows["C1"]["current"]["reason"] == "outside_product_lifespan"   # stopped after 2024-06
    assert "B1" not in rows          # launched 2025-01: not on sale in any of the three periods, so left out
    assert set(rows) == {"A1", "C1"}
    body = sv.comparison(DB, "2024-04", "2024-05", "unilever", level="product")
    gamma = {r["key"]: r for r in _metric(body, "sales")["rows"]}["C1"]
    assert gamma["current"] == {"value": 0.0, "unit": "pieces", "period": "Apr 2024 – May 2024", "reason": "no_sale"}       # inside its life


def test_a_product_missing_from_a_taken_count_is_a_real_zero_and_a_missing_count_is_null():
    body = sv.comparison(DB, "2025-01", "2025-01", "unilever", level="product")
    beta = {r["key"]: r for r in _metric(body, "stock_on_hand_at_period_end")["rows"]}.get("B1")
    assert beta is None or beta["current"] == {"value": 0.0, "unit": "pieces", "period": "count of Jan 2025, taken 2025-02-01", "reason": "not_in_count"}
    body = sv.comparison(DB, "2025-03", "2025-03", "unilever", level="product")
    beta = {r["key"]: r for r in _metric(body, "stock_on_hand_at_period_end")["rows"]}["B1"]
    assert beta["current"]["value"] == 8.0 and beta["previous_period"]["value"] == 8.0
    assert beta["year_earlier"] == {"value": 0.0, "unit": "pieces", "period": "count of Mar 2024, taken 2024-04-01", "reason": "not_in_count"}


def test_category_level_sums_its_products():
    body = sv.comparison(DB, "2025-04", "2025-06", "unilever", level="category")
    rows = {r["key"]: r for r in _metric(body, "sales")["rows"]}
    assert rows["CAT1"]["current"]["value"] == 30.0 and rows["CAT2"]["current"]["value"] == 15.0


def test_the_stock_change_inside_the_range_is_first_count_against_last():
    row = _total(sv.comparison(DB, "2025-01", "2025-06", "unilever"), "stock_change_within_range")
    assert row["first"]["value"] == 20.0 and row["last"]["value"] == 28.0
    assert row["change"] == {"absolute": 8.0, "pct": 40.0, "unit": "pieces", "reason": None}


def test_a_product_level_limit_keeps_the_largest():
    body = sv.comparison(DB, "2025-04", "2025-06", "unilever", level="product", limit=1)
    assert [r["key"] for r in _metric(body, "sales")["rows"]] == ["A1"]


# ---------------------------------------------------------------------------------------------------------------- comparison, Del Monte and both

def test_delmonte_is_pesos_by_category_and_says_pieces_do_not_exist():
    body = sv.comparison(DB, "2025-04", "2025-06", "delmonte", unit=sv.PIECES, level="category")
    assert body["unit"] == "PHP" and body["pieces_available"] is False and body["product_level"]["available"] is False
    rows = {r["key"]: r for r in _metric(body, "sales")["rows"]}
    assert rows["FRUITS"]["current"] == {"value": 3000.0, "unit": "PHP", "period": "Apr 2025 – Jun 2025", "reason": None,
                                         "price_basis": "selling price, ex-VAT"}
    assert rows["DAIRY"]["current"]["value"] == 900.0
    assert rows["DAIRY"]["previous_period"]["value"] is None and rows["DAIRY"]["previous_period"]["reason"] == "category_absent"   # 2025-03 absent


def test_delmonte_uncollected_month_is_null_never_zero():
    body = sv.comparison(DB, "2024-05", "2024-05", "delmonte")
    row = _total(body, "sales")
    assert row["current"]["value"] is None and row["current"]["reason"] == "not_collected"
    assert row["previous_period"]["value"] == 1300.0


def test_both_principals_combine_only_when_both_have_a_value():
    body = sv.comparison(DB, "2024-05", "2024-05", "all")
    sales = body["metrics"][0]["rows"][0]
    assert sales["current"]["reason"] == "combined_needs_both" and sales["current"]["value"] is None
    body = sv.comparison(DB, "2025-04", "2025-04", "all")
    assert body["metrics"][0]["rows"][0]["current"]["value"] == 100.0 + 60.0 + 1300.0


# ---------------------------------------------------------------------------------------------------------------- stock lines

def test_stock_lines_serve_the_plan_month_from_the_plan_and_past_months_with_target_null():
    body = sv.stock_lines(DB, "2025-06", "2025-07", "unilever")
    jun, jul = body["series"][0]["months"]
    assert body["population"].startswith("the 2 products in the Jul 2025 order plan (LP run 7)")
    assert jul["stock_on_hand"]["value"] == 28.0 and jul["count_period"] == "2025-06"
    assert jul["rule"]["value"] == pytest.approx(3 * 18.0 / sv.WEEKS_PER_MONTH, abs=0.01)
    assert jul["target_stock"]["value"] == 60.0 and jul["target_stock"]["source"] == "order plan of Jul 2025"
    assert jun["target_stock"]["value"] is None and jun["target_stock"]["reason"] == "not_stored_for_this_month"
    assert jun["rule"]["value"] == pytest.approx(3 * 16.0 / sv.WEEKS_PER_MONTH, abs=0.01)
    assert jun["rule"]["forecast_source"] == ["as-served backtest, forecast run 21"]
    assert body["definitions"]["rule_pieces"].startswith("SSM's rule in pieces = 3 weeks")


def test_stock_lines_say_when_a_total_is_partial_and_why():
    jan = sv.stock_lines(DB, "2025-01", "2025-01", "unilever")["series"][0]["months"][0]
    assert jan["rule"]["products_with_value"] == 1 and jan["rule"]["complete"] is False
    assert jan["rule"]["missing_reasons"] == ["no_stored_forecast"]


def test_stock_lines_product_level_carries_the_not_in_count_reason():
    body = sv.stock_lines(DB, "2025-02", "2025-02", "unilever", level="product")
    beta = next(s for s in body["series"] if s["key"] == "B1")["months"][0]
    assert beta["stock_on_hand"] == {**beta["stock_on_hand"], "value": 0.0, "reason": "not_in_count"}


def test_stock_lines_month_with_no_count_is_null():
    m = sv.stock_lines(DB, "2024-01", "2024-01", "unilever")["series"][0]["months"][0]
    assert m["stock_on_hand"]["value"] is None and m["stock_on_hand"]["reason"] == "no_stock_count"


def test_stock_lines_without_lp_view_withhold_the_target():
    jul = sv.stock_lines(DB, "2025-07", "2025-07", "unilever", can_see_lp=False)["series"][0]["months"][0]
    assert jul["target_stock"]["value"] is None and jul["target_stock"]["reason"] == "needs_lp_view"


def test_stock_lines_category_and_product_levels():
    cats = sv.stock_lines(DB, "2025-07", "2025-07", "unilever", level="category")["series"]
    assert {s["key"] for s in cats} == {"CAT1", "CAT2"}
    prods = sv.stock_lines(DB, "2025-07", "2025-07", "unilever", level="product")["series"]
    assert {s["key"] for s in prods} == {"A1", "B1"}


def test_delmonte_stock_lines_are_pesos_with_the_lines_null():
    body = sv.stock_lines(DB, "2024-05", "2024-07", "delmonte")
    assert body["product_level_pieces"] is False and body["unit"] == "PHP"
    may, jun, jul = body["series"][0]["months"]
    assert may["stock_on_hand"]["reason"] == "no_stock_count" and jul["stock_on_hand"]["value"] == 5000.0
    assert jul["rule"]["reason"] == "no_product_forecast_delmonte" and jul["target_stock"]["value"] is None


# ---------------------------------------------------------------------------------------------------------------- the routes

@pytest.fixture
def client(monkeypatch):
    app = FastAPI()
    app.add_exception_handler(ApiError, api_error_handler)
    app.include_router(route.router)
    app.dependency_overrides[get_db] = lambda: DB
    app.dependency_overrides[get_current_user] = lambda: TokenPayload(1, "a@example.com", "admin", "A", session_id="s")
    from backend import permissions
    monkeypatch.setattr(permissions, "permissions_for", lambda db, user: {"dashboard.view", "lp.view"})
    monkeypatch.setattr(route, "can_see_lp", lambda db, user: True)
    return TestClient(app)


def test_the_routes_answer_a_range(client):
    res = client.get("/summary/v2/comparison", params={"start": "2025-04", "end": "2025-06", "unit": "pesos"})
    assert res.status_code == 200 and res.json()["route"] == "GET /summary/v2/comparison" and res.json()["unit"] == "PHP"
    res = client.get("/summary/v2/stock-lines", params={"start": "2025-06", "end": "2025-07", "level": "category"})
    assert res.status_code == 200 and len(res.json()["series"]) == 2


def test_an_inverted_range_is_refused_in_words(client):
    res = client.get("/summary/v2/comparison", params={"start": "2025-06", "end": "2025-04"})
    assert res.status_code == 422 and res.json()["code"] == "summary_bad_range"


def test_a_range_too_long_is_refused(client):
    res = client.get("/summary/v2/comparison", params={"start": "2019-01", "end": "2025-06"})
    assert res.status_code == 422 and res.json()["code"] == "summary_range_too_long"


def test_both_principals_at_category_level_is_refused(client):
    res = client.get("/summary/v2/comparison", params={"start": "2025-04", "end": "2025-06", "principal": "all", "level": "category"})
    assert res.status_code == 422 and res.json()["code"] == "summary_level_needs_one_principal"
