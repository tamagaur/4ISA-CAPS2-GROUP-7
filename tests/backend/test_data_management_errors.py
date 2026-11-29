"""The Data Management page's four refusals, as the live server sends them (2026-11-30): a wrong month, a duplicate month, a malformed file,
a missing permission. Each must come back as a status and a sentence the page can show (frontend/src/utils/batchErrors.js formats them),
never a bare "Not Found" or a status with no reason. The file check itself is scripts/demo_session.check_file; here its answers are the
sentences that function writes, so the route's handling is what is tested."""
from __future__ import annotations

import io
import subprocess

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.api_errors import ApiError, api_error_handler
from backend.auth_utils import TokenPayload
from backend.deps import get_current_user, get_db
from backend.routers import monthly_batch as mb

LIVE = "postgresql://user:pw@aws-0.pooler.supabase.com:6543/postgres"

app = FastAPI()
app.add_exception_handler(ApiError, api_error_handler)
app.include_router(mb.router)


def _user(perms=("upload.run",)):
    return TokenPayload(user_id=1, email="planner@example.com", role="staff", full_name="Planner", session_id="s", permissions=frozenset(perms))


@pytest.fixture
def live(monkeypatch, tmp_path):
    monkeypatch.delenv("MONTHLY_BATCH_ENABLED", raising=False)
    monkeypatch.setenv("SUPABASE_DB_URL", LIVE)
    monkeypatch.setattr(mb, "UPLOADS", tmp_path / "uploads")
    monkeypatch.setattr(mb, "VALIDATIONS", tmp_path / "validation")
    monkeypatch.setattr(mb, "LOGS", tmp_path / "logs")
    monkeypatch.setattr(mb, "live_blocked", lambda: None)
    monkeypatch.setattr(mb, "audit_event", lambda *a, **k: None)
    app.dependency_overrides[get_db] = lambda: None
    app.dependency_overrides[get_current_user] = _user
    yield tmp_path
    app.dependency_overrides.clear()


def _upload(month="2026-03", name="sales.csv"):
    return TestClient(app).post("/batch/files", data={"month": month, "kind": "sales"}, files={"file": (name, io.BytesIO(b"sku,qty\n1,2\n"), "text/csv")})


def _checked(monkeypatch, answer):
    monkeypatch.setattr(mb, "_script_json", lambda *a, **k: answer)


def _readable(res):
    body = res.json()
    assert isinstance(body["detail"], str) and len(body["detail"]) > 20 and body["detail"] != "Not Found"
    return body


def test_wrong_month_is_refused_with_the_month_it_is_for_and_the_month_expected(live, monkeypatch):
    why = "this file is for 2026-05, but 2026-03 has not been loaded yet. Load 2026-03 first"
    _checked(monkeypatch, {"ok": False, "period": "2026-05", "message": why})
    res = _upload()
    assert res.status_code == 422 and _readable(res)["code"] == "batch_file_not_usable" and "2026-05" in res.json()["detail"]
    assert not (live / "uploads" / "2026-03" / "sales").exists()


def test_a_file_dated_another_month_than_the_page_asked_for_is_a_409_naming_both(live, monkeypatch):
    _checked(monkeypatch, {"ok": True, "period": "2026-04", "basis": "its calendar_month column", "first_day": None, "last_day": None, "rows": 709})
    res = _upload(month="2026-03")
    assert res.status_code == 409 and _readable(res)["code"] == "batch_wrong_month"
    assert "2026-04" in res.json()["detail"] and "2026-03" in res.json()["detail"]


def test_duplicate_month_is_refused_and_says_to_roll_back_first(live, monkeypatch):
    why = "2026-03 is already loaded. Roll it back first if it has to be loaded again"
    _checked(monkeypatch, {"ok": False, "period": "2026-03", "message": why})
    res = _upload()
    assert res.status_code == 422 and "Roll it back first" in _readable(res)["detail"]


def test_malformed_file_is_refused_with_what_is_wrong(live, monkeypatch):
    why = "the file cannot be dated: it has no date or month column and no month written above the table"
    _checked(monkeypatch, {"ok": False, "period": None, "message": why})
    res = _upload()
    assert res.status_code == 422 and _readable(res)["detail"] == why


def test_a_file_type_the_page_does_not_take_is_refused_in_words(live):
    res = _upload(name="sales.pdf")
    assert res.status_code == 400 and _readable(res)["code"] == "batch_bad_file_type"


def test_missing_permission_is_a_403_with_a_sentence_and_the_key(live, monkeypatch):
    from backend import permissions
    monkeypatch.setattr(permissions, "permissions_for", lambda db, user: set(user.permissions))
    app.dependency_overrides[get_current_user] = lambda: _user(perms=("dashboard.view",))
    for method, path, kw in (("get", "/batch/status", {}), ("post", "/batch/run", {"json": {"month": "2026-03", "calendar_factor": "on"}}),
                             ("post", "/batch/rollback", {"json": {"month": "2026-03", "confirm": True}})):
        res = getattr(TestClient(app), method)(path, **kw)
        assert res.status_code == 403, path
        body = _readable(res)
        assert body["code"] == "missing_permission" and body["permission"] in ("upload.run", "data.rollback")


def test_a_check_that_crashes_says_the_file_could_not_be_checked_not_that_the_status_could_not_be_read(live, monkeypatch):
    monkeypatch.setattr(subprocess, "run", lambda *a, **k: subprocess.CompletedProcess(a, 1, stdout="", stderr="Traceback"))
    res = _upload()
    assert res.status_code == 502 and _readable(res)["code"] == "batch_file_check_failed"
    assert "could not be checked" in res.json()["detail"] and "Nothing was loaded" in res.json()["detail"]


def test_a_status_read_that_crashes_keeps_its_own_message(live, monkeypatch):
    monkeypatch.setattr(subprocess, "run", lambda *a, **k: subprocess.CompletedProcess(a, 1, stdout="", stderr="Traceback"))
    with pytest.raises(ApiError) as err:
        mb.read_loaded()
    assert err.value.status_code == 502 and err.value.code == "batch_status_failed"
