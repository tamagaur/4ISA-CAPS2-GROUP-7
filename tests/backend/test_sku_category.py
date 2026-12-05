"""PATCH /sku/{product_key} {"category": ...} (2026-12-05): a Unilever product's category, set by someone with sku.edit.

Only an existing category or "Not yet categorised" (stored UNCLASSIFIED) is accepted; the change is written to the Audit Log
with who, which product and old -> new, and the cached answers are dropped. The rows are FIXTURES, not SSM data.
"""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from backend import auth_utils
from backend.deps import get_current_user, get_db
from backend.main import app
from backend.routers import sku as sku_router

from tests.backend.test_sku import FakeResult, make_session, sample_rows, jwt_env, user_token  # noqa: F401

EXISTING = ["HAIR CARE", "SKIN CARE"]


class CategorySession:
    """test_sku's FakeSession plus the statements the category write issues."""

    def __init__(self, inner, before):
        self.inner, self.before = inner, before
        self.writes: list[tuple[str, dict]] = []
        self.committed = False

    def execute(self, stmt, params=None):
        sql = str(stmt).strip()
        if sql.startswith("UPDATE"):
            self.writes.append((sql, dict(params or {})))
            return FakeResult([{"product_key": 1, "sku_id": "U-1"}])
        if sql.startswith("SELECT product_name, pack_size, brand, notes"):
            return FakeResult([self.before])
        if sql.startswith("SELECT DISTINCT category_path"):
            return FakeResult([{"category_path": c} for c in EXISTING])
        return self.inner.execute(stmt, params)

    def commit(self):
        self.committed = True

    def rollback(self):
        pass

    def close(self):
        pass


def row(**over):
    return {"product_name": "Uni One", "pack_size": None, "brand": None, "notes": None, "grain": "sku",
            "principal": "unilever", "category_path": "SKIN CARE", **over}


@pytest.fixture
def seen(monkeypatch):
    """What the route did beside the write: audit entries and cache drops."""
    got = {"audit": [], "invalidated": 0}
    monkeypatch.setattr(sku_router.audit, "record", lambda db, action, details, actor=None: got["audit"].append((action, details, actor.email)))
    monkeypatch.setattr(sku_router.planning_mart, "refresh", lambda *a, **k: None)

    def drop():
        got["invalidated"] += 1

    monkeypatch.setattr(sku_router.response_cache, "invalidate", drop)
    return got


@pytest.fixture
def call(sample_rows, seen):  # noqa: F811
    """call(body, before=..., token=...) -> (response, session)."""
    def run(body, before=None, token=None):
        session = CategorySession(make_session(sample_rows), before or row())
        token = token or auth_utils.create_access_token(user_id=2, email="admin@ssmcapstone.com", role="admin", full_name="Admin")
        app.dependency_overrides[get_db] = lambda: session
        app.dependency_overrides[get_current_user] = lambda: auth_utils.decode_access_token(token)
        with TestClient(app) as c:
            return c.patch("/sku/1", json=body), session

    yield run
    app.dependency_overrides.clear()


def test_a_valid_change_is_saved_audited_and_clears_the_cache(call, seen):
    resp, session = call({"category": "HAIR CARE"})
    assert resp.status_code == 200, resp.text
    (sql, params), = session.writes
    assert "category_path = :category_path" in sql and params["category_path"] == "HAIR CARE"
    # No longer from a stock-on-hand file, so it does not keep saying so.
    assert params["category_path_source"] is None
    assert session.committed and seen["invalidated"] == 1
    assert seen["audit"] == [("Edit SKU", "SKU U-1: category: SKIN CARE → HAIR CARE", "admin@ssmcapstone.com")]


def test_not_yet_categorised_is_a_choice(call, seen):
    resp, session = call({"category": "UNCLASSIFIED"})
    assert resp.status_code == 200, resp.text
    (_, params), = session.writes
    assert (params["category_path"], params["category_path_source"]) == ("UNCLASSIFIED", "unclassified")
    assert seen["audit"][0][1] == "SKU U-1: category: SKIN CARE → Not yet categorised"


@pytest.mark.parametrize("value", ["SHAMPOO", "hair care", "", "Not yet categorised"])
def test_a_category_not_on_the_list_is_refused(call, seen, value):
    resp, session = call({"category": value})
    assert resp.status_code == 400
    assert "existing categor" in resp.json()["detail"]
    assert session.writes == [] and seen["audit"] == [] and seen["invalidated"] == 0


def test_without_sku_edit_it_is_refused(call, seen):
    resp, session = call({"category": "HAIR CARE"}, token=user_token())
    assert resp.status_code == 403 and resp.json()["permission"] == "sku.edit"
    assert session.writes == [] and seen["audit"] == []


def test_a_del_monte_product_is_refused(call):
    resp, session = call({"category": "HAIR CARE"}, before=row(principal="delmonte", category_path=None))
    assert resp.status_code == 400 and "Unilever" in resp.json()["detail"]
    assert session.writes == []


def test_sending_the_category_it_already_has_writes_nothing(call, seen):
    resp, session = call({"category": "SKIN CARE"})
    assert resp.status_code == 200
    assert session.writes == [] and seen["audit"] == []


def test_a_name_edit_leaves_the_category_and_its_source_alone(call, seen):
    resp, session = call({"product_name": "Uni One 24x"})
    assert resp.status_code == 200
    (sql, _), = session.writes
    assert "category_path" not in sql.split("RETURNING")[0]
