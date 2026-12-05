

def test_generated_months_are_labelled_in_preview_history(monkeypatch):
    """Audit 2026-10-23 finding 8: a generated 2021-22 point carried no label of its own."""
    from backend.routers import category_trends as ct

    class _Rows:
        def __init__(self, rows): self.rows = rows
        def mappings(self): return self
        def all(self): return self.rows

    class _Db:
        def execute(self, *_a, **_k):
            return _Rows([{"category": "SOAP", "period": p, "revenue": 10.0, "positive_rows": 1}
                          for p in ("2022-12", "2023-01", "2023-02")])

    monkeypatch.setattr(ct, "placeholder_window", lambda db: {"start": "2021-01", "end": "2022-12"})
    history = ct.trends_for(_Db(), "unilever", ct.PREVIEW)["categories"][0]["history"]
    assert [p.get("origin") for p in history] == ["backcast", None, None]
    real = ct.trends_for(_Db(), "unilever", ct.REAL)["categories"][0]["history"]
    assert all("origin" not in p for p in real)


def test_delmonte_category_absent_month_has_no_revenue_value():
    """QA finding 7 (2026-10-30): a Del Monte category with no row in a reported month is a gap, not 0.0; Unilever's is a real zero."""
    from backend.routers import category_trends as ct

    class _Rows:
        def __init__(self, rows): self.rows = rows
        def mappings(self): return self
        def all(self): return self.rows

    class _Db:
        def execute(self, *_a, **_k):
            return _Rows([{"category": "A", "period": "2023-01", "revenue": 10.0, "positive_rows": 1},
                          {"category": "A", "period": "2023-02", "revenue": 10.0, "positive_rows": 1},
                          {"category": "B", "period": "2023-01", "revenue": 5.0, "positive_rows": 1}])

    for principal, expect in (("delmonte", None), ("unilever", 0.0)):
        cats = {c["category"]: c for c in ct.trends_for(_Db(), principal, ct.REAL)["categories"]}
        point = cats["B"]["history"][1]
        assert point["reason"] and point["revenue"] == expect, principal


def test_the_group_with_no_category_is_never_fitted_and_is_listed_last():
    """2026-12-05: products with no category are not a category. Their revenue is served, with no trend, after every
    real category, whatever its size. A category whose name merely contains "Other" is a category like any other."""
    from backend.routers import category_trends

    months = [f"2025-{m:02d}" for m in range(1, 13)] + [f"2024-{m:02d}" for m in range(1, 13)]
    rows = [{"category": c, "period": p, "revenue": v, "positive_rows": 1}
            for c, v in (("UNCLASSIFIED", 900.0), ("OTHER FOODS", 10.0), ("HAIR CARE", 100.0)) for p in months]

    class _Db:
        def execute(self, *_a, **_k):
            return type("R", (), {"mappings": lambda s: type("M", (), {"all": lambda s2: rows})()})()

    out = category_trends.trends_for(_Db(), "unilever")["categories"]
    assert [c["category"] for c in out] == ["HAIR CARE", "OTHER FOODS", "UNCLASSIFIED"]
    # The manuscript's figure, table and held checks name the group as the pages do.
    from scripts import manuscript_figures as mf
    assert mf.cat_name("UNCLASSIFIED") == mf.pin_name("UNCLASSIFIED") == category_trends.NOT_CATEGORISED_LABEL
    assert (mf.cat_name("OTHER FOODS"), mf.pin_name("OTHER FOODS")) == ("Other Foods", "OTHER FOODS")
    last = out[-1]
    assert last["not_categorised"] is True and last["available"] is False
    assert "direction" not in last and "change_pct" not in last and not last["projection_periods"]
    assert last["revenue_last_12"] == 10800.0
    assert last["points"] == 0, "no months go into a fit, so preview's longer history cannot move the row"
    assert all(c.get("not_categorised") is not True and c["available"] for c in out[:2])
