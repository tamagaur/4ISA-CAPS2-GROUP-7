"""One page load starts one scripts.batch_status run (backend/shared_run.py, backend/routers/monthly_batch.py, 2026-12-06).

GET /batch/status and GET /batch/checklist each ran scripts.batch_status for the same month: two child processes, each with its own connection, for
one page. The two now wait on one run, which is kept 60 s and cleared by anything that changes what it would say. The answers are the same fields and
values as before; every route that decides or changes something still reads fresh."""
from __future__ import annotations

import io
import threading
import time
from datetime import datetime, timedelta, timezone

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.api_errors import ApiError, api_error_handler
from backend.auth_utils import TokenPayload
from backend.deps import get_current_user, get_db
from backend.routers import monthly_batch as mb
from backend.shared_run import SharedRun

LIVE = "postgresql://user:pw@aws-0.pooler.supabase.com:6543/postgres"
LOCAL = "postgresql://postgres@127.0.0.1:55432/ssm_local"
CLOSED = datetime(2026, 11, 30, 12, 0, tzinfo=timezone(timedelta(hours=8)))
app = FastAPI()
app.add_exception_handler(ApiError, api_error_handler)
app.include_router(mb.router)


# ---- SharedRun on its own -------------------------------------------------------------------------------------------------------------------

class Clock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now


def test_askers_at_the_same_moment_wait_on_one_run():
    shared, gate, started = SharedRun(), threading.Event(), []

    def compute():
        started.append(1)
        gate.wait(5)
        return {"n": len(started)}
    answers = []
    threads = [threading.Thread(target=lambda: answers.append(shared.get("k", compute))) for _ in range(4)]
    [t.start() for t in threads]
    time.sleep(0.2)                       # all four are in, the one run has not finished
    assert started == [1]
    gate.set()
    [t.join(5) for t in threads]
    assert answers == [{"n": 1}] * 4 and shared.runs == 1


def test_the_answer_is_kept_for_sixty_seconds_and_then_asked_again():
    clock = Clock()
    shared = SharedRun(clock=clock)
    runs = []
    compute = lambda: runs.append(1) or {"n": len(runs)}  # noqa: E731
    assert shared.get("k", compute) == {"n": 1}
    clock.now += 59.9
    assert shared.get("k", compute) == {"n": 1} and len(runs) == 1
    clock.now += 0.2
    assert shared.get("k", compute) == {"n": 2} and len(runs) == 2


def test_different_keys_do_not_share():
    shared = SharedRun()
    assert shared.get(("2026-03", (), None), lambda: "a") == "a"
    assert shared.get(("2026-04", (), None), lambda: "b") == "b"


def test_clear_drops_what_was_kept():
    shared = SharedRun()
    shared.get("k", lambda: 1)
    shared.clear()
    assert shared.get("k", lambda: 2) == 2


def test_a_run_in_flight_when_cleared_is_not_kept_and_is_not_joined_by_a_later_asker():
    shared, gate = SharedRun(), threading.Event()
    first = []
    t = threading.Thread(target=lambda: first.append(shared.get("k", lambda: gate.wait(5) and "old")))
    t.start()
    time.sleep(0.2)
    shared.clear()                                       # something changed while it ran
    assert shared.get("k", lambda: "new") == "new"       # a new run, not the old one's answer
    gate.set()
    t.join(5)
    assert first == ["old"]
    assert shared.get("k", lambda: "newer") == "new"     # what is kept is the new run's, not the old one's


def test_a_failed_run_is_given_to_everyone_waiting_and_is_not_kept():
    shared, gate = SharedRun(), threading.Event()
    errors = []

    def compute():
        gate.wait(5)
        raise ApiError(504, "too slow", code="x")

    def ask():
        try:
            shared.get("k", compute)
        except ApiError as e:
            errors.append(e.status_code)
    threads = [threading.Thread(target=ask) for _ in range(3)]
    [t.start() for t in threads]
    time.sleep(0.2)
    gate.set()
    [t.join(5) for t in threads]
    assert errors == [504, 504, 504] and shared.runs == 1
    assert shared.get("k", lambda: "fine") == "fine"


def test_every_asker_gets_its_own_copy():
    shared = SharedRun()
    first = shared.get("k", lambda: {"checks": {"a": 1}})
    first["checks"]["a"] = 99
    first["added"] = True
    assert shared.get("k", lambda: {"never": 1}) == {"checks": {"a": 1}}


# ---- the Data Management routes ---------------------------------------------------------------------------------------------------------------

def _status(**over):
    checks = {"sales_loaded": False, "count_loaded": True, "abc_run": False, "forecast_next": False, "lp_next": False}
    return {"month": "2026-03", "next_month": "2026-04", "checks": checks, "cycle_state": "open", "synthetic_rows": 0, "generated_rows": 0,
            "latest_sales_month": "2026-02", "decisions": {"cycle": "2026-03", "actionable_pending": 0, "open_requests": 0},
            "preflight": [], "next_plan": {"rows": 0, "pieces": 0}, "plan": {"rows": 109, "pieces": 1}, "signoff": None, "replay": None,
            "close_missing": [], "count_lines": [], "reorder_page_month": "2026-03", "live": True, **over}


LOADED = {"loaded": [], "loaded_without_rollback_point": [], "expected_month": "2026-03", "max_rollback_points": 3, "window_in_force": True}


@pytest.fixture
def live(monkeypatch, tmp_path):
    monkeypatch.delenv("MONTHLY_BATCH_ENABLED", raising=False)
    monkeypatch.setenv("SUPABASE_DB_URL", LIVE)
    monkeypatch.setattr(mb, "UPLOADS", tmp_path / "uploads")
    monkeypatch.setattr(mb, "live_blocked", lambda: None)
    monkeypatch.setattr(mb, "_db_tables", lambda: False)
    monkeypatch.setattr(mb, "CLOCK", lambda: CLOSED)
    monkeypatch.setattr(mb, "audit_event", lambda *a, **k: True)
    runs = {"batch_status": 0, "demo_session": 0, "args": []}
    lock = threading.Lock()

    def script(*args, **kw):
        if args[0] == "scripts.batch_status":
            with lock:
                runs["batch_status"] += 1
                runs["args"].append(args)
            time.sleep(0.4)             # long enough for two requests to overlap
            return _status()
        if args[:2] == ("scripts.demo_session", "status"):
            with lock:
                runs["demo_session"] += 1
            return dict(LOADED)
        if args[:2] == ("scripts.month_inputs", "check"):
            return {"ok": True, "period": "2026-03", "basis": "its calendar_month column", "first_day": None, "last_day": None, "rows": 1,
                    "message": "ok", "products": ["1"]}
        raise AssertionError(args)
    monkeypatch.setattr(mb, "_script_json", script)
    app.dependency_overrides[get_db] = lambda: None
    app.dependency_overrides[get_current_user] = lambda: TokenPayload(
        user_id=2, email="admin@ssmcapstone.com", role="admin", full_name="Admin", session_id="s", permissions=frozenset({"upload.run"}))
    yield runs
    app.dependency_overrides.clear()


def _page_load():
    """What the page does: status and checklist asked at the same moment."""
    out = {}

    def ask(path):
        out[path] = TestClient(app).get(path)
    threads = [threading.Thread(target=ask, args=(p,)) for p in ("/batch/status", "/batch/checklist")]
    [t.start() for t in threads]
    [t.join(10) for t in threads]
    return out


def test_one_page_load_starts_one_batch_status_run(live):
    out = _page_load()
    assert out["/batch/status"].status_code == 200 and out["/batch/checklist"].status_code == 200
    assert live["batch_status"] == 1


def test_a_second_page_load_within_sixty_seconds_starts_none(live):
    _page_load()
    again = _page_load()
    assert again["/batch/status"].status_code == 200 and again["/batch/checklist"].status_code == 200
    assert live["batch_status"] == 1


def test_after_sixty_seconds_it_is_asked_again(live, monkeypatch):
    clock = Clock()
    monkeypatch.setattr(mb, "SHARED_STATUS", SharedRun(clock=clock))
    _page_load()
    clock.now += 61
    _page_load()
    assert live["batch_status"] == 2


def test_the_answers_are_the_same_fields_and_values_as_a_fresh_read(live):
    out = _page_load()
    status_body, checklist_body = out["/batch/status"].json(), out["/batch/checklist"].json()
    # What each route returned before the change: its own read, nothing shared.
    kept_again = TestClient(app).get("/batch/status").json()   # a second GET, served from the kept run
    assert {k: v for k, v in kept_again.items() if k != "job"} == {k: v for k, v in status_body.items() if k != "job"}   # `job` is read live: server_now moves
    mb.SHARED_STATUS.clear()
    unshared = mb._live_status(None)                       # outside a GET: reads fresh
    assert set(status_body) == set(unshared)
    for key in status_body:
        if key != "job":
            assert status_body[key] == unshared[key], key
    # The checklist adds `unfinished_load` to the status it reads; that must not leak into the status route's answer.
    assert "unfinished_load" not in status_body
    assert checklist_body["processing_month"] == "2026-03"


def test_an_upload_clears_it(live):
    _page_load()
    assert live["batch_status"] == 1
    res = TestClient(app).post("/batch/files", data={"month": "2026-03", "kind": "sales"}, files={"file": ("a.csv", io.BytesIO(b"x"), "text/csv")})
    assert res.status_code == 201
    _page_load()
    assert live["batch_status"] == 2


def test_a_removal_clears_it(live):
    res = TestClient(app).post("/batch/files", data={"month": "2026-03", "kind": "sales"}, files={"file": ("a.csv", io.BytesIO(b"x"), "text/csv")})
    fid = res.json()["file"]["id"]
    _page_load()
    assert live["batch_status"] == 1
    assert TestClient(app).delete(f"/batch/files/{fid}?month=2026-03").status_code == 200
    _page_load()
    assert live["batch_status"] == 2


def test_a_validation_clears_it(live):
    TestClient(app).post("/batch/files", data={"month": "2026-03", "kind": "sales"}, files={"file": ("a.csv", io.BytesIO(b"x"), "text/csv")})
    _page_load()
    assert live["batch_status"] == 1
    assert TestClient(app).post("/batch/validate", json={"month": "2026-03"}).status_code == 202
    assert mb.SHARED_STATUS._kept == {}


def test_a_job_starting_and_a_job_ending_both_clear_it(live):
    _page_load()
    assert mb.SHARED_STATUS._kept
    job = mb.Job()
    job.start("plan", ["python", "-c", "pass"], "2026-03")        # a real, instant child process; clears at the start
    assert mb.SHARED_STATUS._kept == {}
    job.thread.join(20)
    assert job.status == "done"
    mb.SHARED_STATUS.get(("2026-03", (), None), lambda: {"x": 1})
    assert mb.SHARED_STATUS._kept
    mb.SHARED_STATUS.clear()


def test_a_read_that_decides_something_is_never_served_from_it(live):
    """The checks before a run, a validation and the rollback read through read_status outside the two GET routes: always fresh."""
    _page_load()
    assert live["batch_status"] == 1
    mb.read_status("2026-03", ())
    mb.read_status("2026-03", ())
    assert live["batch_status"] == 3


def test_the_practice_copy_is_not_shared(live, monkeypatch):
    monkeypatch.setenv("MONTHLY_BATCH_ENABLED", "true")
    monkeypatch.setenv("SUPABASE_DB_URL", LOCAL)
    monkeypatch.setattr(mb, "step_env", lambda: {})
    TestClient(app).get("/batch/status")
    TestClient(app).get("/batch/status")
    assert live["batch_status"] == 2
