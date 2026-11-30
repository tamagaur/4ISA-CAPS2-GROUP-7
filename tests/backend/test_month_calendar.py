"""When Run analytics may start and when the page reminds people to upload (backend/month_calendar.py, backend/routers/monthly_batch.py, 2026-11-30).
Every date here comes from a fixed clock, never from the real one: the functions take `now`, and the routes read monthly_batch.CLOCK."""
from __future__ import annotations

import io
from datetime import datetime, timedelta, timezone

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend import month_calendar as mc
from backend.api_errors import ApiError, api_error_handler
from backend.auth_utils import TokenPayload
from backend.deps import get_current_user, get_db
from backend.routers import monthly_batch as mb

MANILA = timezone(timedelta(hours=8))
SALES = [{"kind": "sales", "label": "Sales per product"}]


def at(y, m, d, hh=12, mm=0) -> datetime:
    return datetime(y, m, d, hh, mm, tzinfo=MANILA)


def need(uploaded: bool):
    return [{**SALES[0], "uploaded": uploaded}]


# ---- the reminder (task 5): 11 days before the month's end, none; 10 and 3 days before, shown; every file uploaded, none

def test_eleven_days_before_the_month_ends_there_is_no_reminder():
    assert mc.state("2026-12", need(False), at(2026, 12, 20))["reminder"] is None          # December 31 minus 11 days


def test_ten_days_before_the_month_ends_the_reminder_names_the_month_its_close_and_the_count():
    got = mc.state("2026-12", need(False), at(2026, 12, 21))
    assert got["reminder"] == "December 2026 closes on 31 December 2026: 0 of 1 files uploaded" and got["days_to_close"] == 10


def test_three_days_before_the_month_ends_the_reminder_shows():
    assert mc.state("2026-12", need(False), at(2026, 12, 28))["reminder"] == "December 2026 closes on 31 December 2026: 0 of 1 files uploaded"


def test_with_every_file_uploaded_there_is_no_reminder():
    assert mc.state("2026-12", need(True), at(2026, 12, 28))["reminder"] is None
    assert mc.state("2026-12", need(True), at(2026, 12, 21))["reminder"] is None


def test_a_short_month_counts_from_its_own_last_day_and_a_closed_month_still_missing_its_file_is_said_in_the_past():
    assert mc.state("2027-02", need(False), at(2027, 2, 17))["reminder"] is None              # 28 minus 11
    assert mc.state("2027-02", need(False), at(2027, 2, 18))["reminder"].startswith("February 2027 closes on 28 February 2027")
    assert mc.state("2026-03", need(False), at(2026, 11, 30))["reminder"] == "March 2026 closed on 31 March 2026: 0 of 1 files uploaded"


# ---- the run gate (task 4): a missing file named, an open month with the date it becomes available; uploading during an open month allowed

def test_run_analytics_is_blocked_while_a_required_file_is_missing_and_the_reason_names_it():
    got = mc.state("2026-03", need(False), at(2026, 4, 2))
    assert [b["code"] for b in got["run_blocked"]] == ["files_missing"]
    assert "Sales per product" in got["run_blocked"][0]["message"] and got["missing"] == ["Sales per product"]


def test_run_analytics_is_blocked_until_the_month_closes_in_manila_and_says_the_date_it_becomes_available():
    last_evening = mc.state("2026-12", need(True), at(2026, 12, 31, 23, 59))
    assert [b["code"] for b in last_evening["run_blocked"]] == ["month_open"]
    assert "available from 1 January 2027 (Asia/Manila time)" in last_evening["run_blocked"][0]["message"]
    assert mc.state("2026-12", need(True), at(2027, 1, 1, 0, 0))["run_blocked"] == []


def test_the_close_is_manila_midnight_not_utc_midnight():
    # 16:30 UTC on December 31 is already 00:30 on January 1 in Manila: closed. 15:30 UTC is still December 31 there: open.
    assert mc.is_closed("2026-12", datetime(2026, 12, 31, 16, 30, tzinfo=timezone.utc)) is True
    assert mc.is_closed("2026-12", datetime(2026, 12, 31, 15, 30, tzinfo=timezone.utc)) is False
    with pytest.raises(ValueError):
        mc.is_closed("2026-12", datetime(2026, 12, 31, 15, 30))                                # a clock without a timezone is refused


def test_an_open_month_takes_uploads_with_a_note_that_its_sales_are_incomplete():
    got = mc.state("2026-12", need(False), at(2026, 12, 15))
    assert got["upload_note"].startswith("December 2026 is still open (it closes on 31 December 2026, Asia/Manila time), so its sales are still incomplete")
    assert mc.state("2026-12", need(False), at(2027, 1, 3))["upload_note"] is None


# ---- the same rules through the routes, with the route's clock replaced

LIVE = "postgresql://user:pw@aws-0.pooler.supabase.com:6543/postgres"
app = FastAPI()
app.add_exception_handler(ApiError, api_error_handler)
app.include_router(mb.router)


def _admin():
    return TokenPayload(user_id=2, email="admin@ssmcapstone.com", role="admin", full_name="Admin", session_id="s",
                        permissions=frozenset({"upload.run", "lp.decide", "data.rollback"}))


@pytest.fixture
def live(monkeypatch, tmp_path):
    monkeypatch.delenv("MONTHLY_BATCH_ENABLED", raising=False)
    monkeypatch.setenv("SUPABASE_DB_URL", LIVE)
    monkeypatch.setattr(mb, "UPLOADS", tmp_path / "uploads")
    monkeypatch.setattr(mb, "live_blocked", lambda: None)
    monkeypatch.setattr(mb, "audit_event", lambda *a, **k: None)
    monkeypatch.setattr(mb, "permissions_for", lambda db, user: set(user.permissions))
    started = []
    monkeypatch.setattr(mb.JOB, "start", lambda kind, cmd, *a, **k: started.append(cmd))
    monkeypatch.setattr(mb, "checklist_for", lambda month=None, replay=None: (
        {"can_run": True, "checks": [], "decisions": {"unresolved": 0, "cycle": "2026-11", "staff_requests": 0}}, {}))
    app.dependency_overrides[get_db] = lambda: None
    app.dependency_overrides[get_current_user] = _admin
    yield started
    app.dependency_overrides.clear()


def _accepting(monkeypatch, month):
    monkeypatch.setattr(mb, "_script_json", lambda *a, **k: {"ok": True, "period": month, "basis": "its calendar_month column", "first_day": None,
                                                              "last_day": None, "rows": 2, "message": f"2 products for {month}", "products": ["1", "2"]})


def _upload(month):
    return TestClient(app).post("/batch/files", data={"month": month, "kind": "sales"}, files={"file": ("sales.csv", io.BytesIO(b"x"), "text/csv")})


def test_the_run_route_refuses_an_open_month_with_the_date_and_starts_nothing(live, monkeypatch):
    monkeypatch.setattr(mb, "CLOCK", lambda: at(2026, 12, 20))
    _accepting(monkeypatch, "2026-12")
    up = _upload("2026-12")
    assert up.status_code == 201 and "still incomplete" in up.json()["month_files"]["upload_note"]          # uploading while open is allowed
    res = TestClient(app).post("/batch/run", json={"month": "2026-12", "calendar_factor": "on"})
    assert res.status_code == 409 and res.json()["code"] == "batch_month_not_ready" and live == []
    assert "available from 1 January 2027" in res.json()["detail"]
    monkeypatch.setattr(mb, "CLOCK", lambda: at(2027, 1, 1, 0, 5))
    assert TestClient(app).post("/batch/run", json={"month": "2026-12", "calendar_factor": "on"}).status_code == 202 and len(live) == 1


def test_the_run_route_refuses_a_month_with_a_missing_file_and_names_it(live, monkeypatch):
    monkeypatch.setattr(mb, "CLOCK", lambda: at(2027, 1, 5))
    res = TestClient(app).post("/batch/run", json={"month": "2026-12", "calendar_factor": "on"})
    assert res.status_code == 409 and res.json()["code"] == "batch_month_not_ready" and "Sales per product" in res.json()["detail"] and live == []


def test_the_file_list_carries_the_reminder_and_drops_it_once_the_file_is_in(live, monkeypatch):
    monkeypatch.setattr(mb, "CLOCK", lambda: at(2026, 12, 28))
    body = TestClient(app).get("/batch/files?month=2026-12").json()
    assert body["reminder"] == "December 2026 closes on 31 December 2026: 0 of 1 files uploaded" and body["missing"] == ["Sales per product"]
    _accepting(monkeypatch, "2026-12")
    assert _upload("2026-12").status_code == 201
    body = TestClient(app).get("/batch/files?month=2026-12").json()
    assert body["reminder"] is None and body["missing"] == [] and body["uploaded"] == 1 and body["storage"] == "server_disk"
