"""The two buttons on the live Data Management page (backend/routers/monthly_batch.py, 2026-11-30): Upload files, any number of times, one file per
request, each checked and kept beside the others; Run analytics, which loads what was uploaded (one file as it is, several combined). And the stage
timing of a job: what GET /batch/job shows while it runs, and what GET /batch/runs keeps afterwards."""
from __future__ import annotations

import io
import os
import sys
from datetime import datetime, timedelta, timezone

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.api_errors import ApiError, api_error_handler
from backend.auth_utils import TokenPayload
from backend.deps import get_current_user, get_db
from backend.routers import monthly_batch as mb

LIVE = "postgresql://user:pw@aws-0.pooler.supabase.com:6543/postgres"
CLOSED = datetime(2026, 11, 30, 12, 0, tzinfo=timezone(timedelta(hours=8)))      # March 2026 closed long before
PRODUCTS = {"part_a.csv": ["1", "2"], "part_b.csv": ["3"], "part_a_v2.csv": ["2", "4"], "whole.csv": ["1", "2", "3"]}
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
    monkeypatch.setattr(mb, "CLOCK", lambda: CLOSED)
    monkeypatch.setattr(mb, "permissions_for", lambda db, user: set(user.permissions))
    audits = []
    monkeypatch.setattr(mb, "audit_event", lambda action, details, user: audits.append((action, details)))
    calls = {"started": [], "combined": [], "audits": audits}

    def script(*args, **kw):
        if args[:2] == ("scripts.month_inputs", "check"):
            path = args[args.index("--file") + 1]
            name = os.path.basename(path)
            return {"ok": True, "period": "2026-03", "basis": "its calendar_month column", "first_day": None, "last_day": None,
                    "rows": len(PRODUCTS.get(name, [])), "message": "ok", "products": PRODUCTS.get(name, ["9"])}
        if args[:2] == ("scripts.month_inputs", "combine"):
            calls["combined"].append(args)
            return {"ok": True, "period": "2026-03", "rows": 3, "problems": []}
        raise AssertionError(args)
    monkeypatch.setattr(mb, "_script_json", script)
    monkeypatch.setattr(mb.JOB, "start", lambda kind, cmd, *a, **k: calls["started"].append((cmd, k)))
    monkeypatch.setattr(mb, "checklist_for", lambda month=None, replay=None: (
        {"can_run": True, "checks": [], "decisions": {"unresolved": 0, "cycle": "2026-03", "staff_requests": 0}}, {}))
    app.dependency_overrides[get_db] = lambda: None
    app.dependency_overrides[get_current_user] = _admin
    yield calls
    app.dependency_overrides.clear()


def up(name, month="2026-03"):
    return TestClient(app).post("/batch/files", data={"month": month, "kind": "sales"}, files={"file": (name, io.BytesIO(name.encode()), "text/csv")})


def listing():
    return TestClient(app).get("/batch/files?month=2026-03").json()


def test_files_uploaded_in_separate_uploads_are_all_kept_and_listed_with_their_check(live):
    assert listing()["files"] == [] and listing()["missing"] == ["Sales per product"]
    first = up("part_a.csv")
    assert first.status_code == 201 and first.json()["month_files"]["uploaded"] == 1
    assert up("part_b.csv").status_code == 201
    body = listing()
    assert [(f["name"], f["check"]["ok"], f["check"]["rows"]) for f in body["files"]] == [("part_a.csv", True, 2), ("part_b.csv", True, 1)]
    assert all(f["uploaded_at"] and f["uploaded_by"] == "admin@ssmcapstone.com" and "products" not in f["check"] for f in body["files"])
    assert body["missing"] == [] and body["run_blocked"] == [] and body["storage"] == "server_disk" and body["durable"] is False
    assert [a for a, _ in live["audits"]] == ["Monthly Batch File Accepted", "Monthly Batch File Accepted"]


def test_a_file_holding_a_product_another_file_holds_is_refused_and_changes_nothing(live):
    up("part_a.csv")
    res = up("part_a_v2.csv")
    assert res.status_code == 409 and res.json()["code"] == "batch_file_overlaps"
    assert "already in part_a.csv (first: 2)" in res.json()["detail"] and "same name to replace it" in res.json()["detail"]
    assert [f["name"] for f in listing()["files"]] == ["part_a.csv"]


def test_a_file_with_the_same_name_replaces_the_one_there(live, monkeypatch):
    up("part_a.csv")
    PRODUCTS_V2 = {**PRODUCTS, "part_a.csv": ["1", "2", "5"]}
    monkeypatch.setitem(PRODUCTS, "part_a.csv", PRODUCTS_V2["part_a.csv"])
    assert up("part_a.csv").status_code == 201
    (only,) = listing()["files"]
    assert only["name"] == "part_a.csv" and only["check"]["rows"] == 3


def test_a_file_is_removed_by_hand_and_an_unknown_one_is_a_404(live):
    up("part_a.csv")
    up("part_b.csv")
    fid = next(f["id"] for f in listing()["files"] if f["name"] == "part_a.csv")
    res = TestClient(app).delete(f"/batch/files/{fid}?month=2026-03")
    assert res.status_code == 200 and res.json()["removed"]["name"] == "part_a.csv"
    assert [f["name"] for f in res.json()["month_files"]["files"]] == ["part_b.csv"]
    assert TestClient(app).delete("/batch/files/sales/nothing.csv?month=2026-03").status_code == 404
    assert ("Monthly Batch File Removed", "part_a.csv (month 2026-03)") in live["audits"]


def test_run_analytics_loads_one_uploaded_file_as_it_is(live):
    up("whole.csv")
    assert TestClient(app).post("/batch/run", json={"month": "2026-03", "calendar_factor": "on"}).status_code == 202
    (cmd, kw), = live["started"]
    assert cmd[2:4] == ["scripts.demo_session", "load"] and os.path.basename(cmd[cmd.index("--file") + 1]) == "whole.csv"
    assert live["combined"] == []
    assert [m["k"] for m in kw["pre_marks"]] == ["check_before_run", "check_before_run"] and kw["by"] == "admin@ssmcapstone.com"


def test_run_analytics_combines_several_files_into_the_one_file_the_load_reads(live):
    up("part_b.csv")
    up("part_a.csv")
    assert TestClient(app).post("/batch/run", json={"month": "2026-03", "calendar_factor": "on"}).status_code == 202
    (combine,) = live["combined"]
    out = combine[combine.index("--out") + 1]
    assert [os.path.basename(a) for a in combine if a.endswith(".csv") and a != out] == ["part_a.csv", "part_b.csv"]
    (cmd, _), = live["started"]
    assert cmd[cmd.index("--file") + 1] == out and out.endswith("sales_2026-03_2_files.csv")


def test_files_that_do_not_combine_stop_the_run_before_anything_starts(live, monkeypatch):
    up("part_a.csv")
    up("part_b.csv")
    inner = mb._script_json
    monkeypatch.setattr(mb, "_script_json", lambda *a, **k: {"ok": False, "problems": ["product 2 is in both part_a.csv and part_b.csv"]}
                        if a[1] == "combine" else inner(*a, **k))
    res = TestClient(app).post("/batch/run", json={"month": "2026-03", "calendar_factor": "on"})
    assert res.status_code == 409 and res.json()["code"] == "batch_files_do_not_combine" and live["started"] == []


def test_checking_the_files_again_keeps_each_files_result_with_it(live, monkeypatch):
    up("part_a.csv")
    up("part_b.csv")
    inner = mb._script_json

    def recheck(*a, **k):
        got = inner(*a, **k)
        if a[1] == "check" and a[a.index("--file") + 1].endswith("part_b.csv"):
            return {**got, "ok": False, "message": "this file is for 2026-03, which is already in the system"}
        return got
    monkeypatch.setattr(mb, "_script_json", recheck)
    monkeypatch.setattr(mb, "read_status", lambda *a, **k: {"month": "2026-03", "checks": {}, "preflight": [], "decisions": {}})
    monkeypatch.setattr(mb, "checklist_for", lambda month=None, replay=None: ({"checks": []}, {}))
    assert TestClient(app).post("/batch/validate", json={"month": "2026-03"}).status_code == 202
    files = {f["name"]: f["check"] for f in listing()["files"]}
    assert files["part_a.csv"]["ok"] is True and files["part_b.csv"] == {**files["part_b.csv"], "ok": False}
    assert "already in the system" in files["part_b.csv"]["message"]
    assert listing()["missing"] == []           # one usable sales file is still there


def test_a_jobs_stage_times_show_while_it_runs_and_are_kept_as_a_run_afterwards(monkeypatch, tmp_path):
    """A real child process printing the markers analytics/stage_clock.py prints, through the Job that runs a load."""
    monkeypatch.delenv("MONTHLY_BATCH_ENABLED", raising=False)
    monkeypatch.setenv("SUPABASE_DB_URL", LIVE)
    monkeypatch.setattr(mb, "LOGS", tmp_path / "logs")
    code = ("from analytics import stage_clock\nimport time\n"
            "with stage_clock.stage('validation'):\n    time.sleep(0.05)\n"
            # every real load writes its sales rows; a run without them is a resume (backend/batch_timing.is_resume, 2026-12-03)
            "with stage_clock.stage('sales_rows'):\n    time.sleep(0.05)\nprint('[abc] running', flush=True)\n"
            "with stage_clock.stage('abc'):\n    time.sleep(0.05)\n")
    job = mb.Job(env_factory=lambda: dict(os.environ))
    pre = [{"e": "start", "k": "check_before_run", "t": datetime.now(timezone.utc).timestamp() - 1, "p": "api"},
           {"e": "end", "k": "check_before_run", "t": datetime.now(timezone.utc).timestamp(), "p": "api"}]
    job.start("plan", [sys.executable, "-c", code], "2026-03", pre_marks=pre, by="admin@ssmcapstone.com")
    job.thread.join(timeout=60)
    state = job.state()
    assert state["status"] == "done"
    assert [r["key"] for r in state["timing"]["rows"]] == ["check_before_run", "validation", "sales_rows", "abc"]
    assert all(r["state"] == "done" and r["seconds"] >= 0.04 for r in state["timing"]["rows"][1:])
    assert not any("@@stage" in line for line in job.lines)                         # the markers never reach the page's step list
    assert state["steps"] == [{"stage": "abc", "label": "ABC classification", "state": "running"}]
    (kept,) = mb.store().runs(5)
    assert kept["run_id"] == job.id and kept["kind"] == "plan" and kept["started_by"] == "admin@ssmcapstone.com"
    assert [r["key"] for r in kept["timing"]["rows"]] == ["check_before_run", "validation", "sales_rows", "abc"] and kept["total_seconds"] >= 1
    app.dependency_overrides[get_current_user] = _admin
    try:
        body = TestClient(app).get("/batch/runs?limit=5").json()
    finally:
        app.dependency_overrides.clear()
    assert body["storage"] == "server_disk" and body["runs"][0]["run_id"] == job.id
    # the timer's "usually about" (2026-12-02): this deployment's one completed load is the usual time, stage by stage
    assert body["typical"]["runs"] == 1 and body["typical"]["total_seconds"] == round(kept["total_seconds"], 1)
    assert set(body["typical"]["stages"]) == {"check_before_run", "validation", "sales_rows", "abc"}
    assert datetime.fromisoformat(state["server_now"]) <= datetime.now(timezone.utc), "the server's clock rides on every job answer"
