"""
backend.routers.monthly_batch — /batch, the Data Management page's monthly batch (2026-11-02).

TWO MODES (2026-11-06). The routes are always mounted, and mode() says which one this server is in; the permissions decide who may use it.
  "practice": MONTHLY_BATCH_ENABLED is on AND the database is the throwaway local server (scripts/local_pg.py). Every step runs on ssm_practice, a copy of
     the local database (step_env), generated sales live there labelled is_demo = true, and no route passes --target-public. scripts/local_app.py
     runs this process on that copy too (backend/practice_copy.py). This is the mode of 2026-11-02 to 2026-11-05, unchanged.
  "live": any other database with a name, which is the database the pages read. The ONLY way in is this panel. A sales file is read for the month it
     contains (analytics/month_file.py), loaded labelled is_demo = true through scripts/demo_session.py (a rollback point first, then the rows, then
     scripts.run_month), and any loaded month can be rolled back (POST /batch/rollback, admin only: permission data.rollback). On a database that is not
     this machine's, load and rollback run only with an attestation for this exact code (docs/MONTH_LOAD_REHEARSAL.json, scripts/demo_rehearsal.py).
     There is no month to Close in this mode: a close needs a stock count for the month, and the sales are loaded, not counted.

It runs scripts, it does not reimplement them. A write is one child process of scripts.run_month, whose gates, order and
refusals all still apply, and the status and feedback are read by scripts.batch_status and scripts.cycle_feedback. This
keeps the boundary in backend/main.py: these routes never import the analytics package to run a step.

One job at a time, held in this process's memory. A restart forgets the job but not the work: run_month skips what is
already in the database. Each job's whole output goes to a file under local/monthly_batch/logs (git-ignored); the API gives the
page the stages reached (backend/batch_checklist.parse_steps), never the raw output, which can carry internals.

THE CHECKS BEFORE A RUN (2026-11-04, provisional, for Yuan's review: docs/MONTHLY_BATCH_REVIEW.md). GET /batch/checklist says where
the month stands. POST /batch/validate carries the Reorder page's decisions onto the practice copy (scripts.
replay_practice_decisions, through decide_row) and checks any waiting file with the loader's dry run (run_month --check-files).
POST /batch/signoff records a person's approval of a checked file (analytics.etl.transform_signoff, the same command as by hand).
POST /batch/run does the same replay and asks the checklist again, whatever the page believes, and answers 409 if anything blocks.
scripts.run_month then applies its own refusals when it starts, so nothing here is the only guard.
"""
from __future__ import annotations

import collections
import contextlib
import contextvars
import hashlib
import json
import logging
import os
import re
import subprocess
import sys
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable, Literal
from urllib.parse import urlparse

import shutil

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend import audit, batch_checklist, batch_timing, month_calendar, month_store, practice_copy, recode_state, response_cache, shared_run
from backend.api_errors import ApiError
from backend.auth_utils import TokenPayload
from backend.deps import get_db
from backend.practice_copy import PRACTICE_NOTE
from backend.permissions import permissions_for, require_permission

REPO = Path(__file__).resolve().parents[2]
UPLOADS = REPO / "local" / "monthly_batch" / "uploads"   # git-ignored: raw files hold per-product sales (hard rule 9)
VALIDATIONS = REPO / "local" / "monthly_batch" / "validation"   # git-ignored: what the last validation found, per month
LOGS = REPO / "local" / "monthly_batch" / "logs"         # git-ignored: each job's whole output
RUNS = REPO / "local" / "monthly_batch" / "runs"         # git-ignored: each live run's record while migration 0082 is not applied (backend/month_store.py)
RUN_INPUTS = REPO / "local" / "monthly_batch" / "run_inputs"   # git-ignored: the files a run loads, written out from the database, or combined
# The files a live month needs, in the order the page lists them (kind, what the page calls it). Only the sales are uploaded here: the month's stock
# count must already be in the database (scripts/demo_session.check_file refuses a month without one, and says so).
REQUIRED_FILES = (("sales", "Sales per product"),)
CLOCK: Callable[[], datetime] = month_calendar.manila_now   # tests replace it: the month gate and the reminder never read the real date directly
THROWAWAY = ("127.0.0.1", 55432)                         # scripts/local_pg.py
PRACTICE_DB = practice_copy.PRACTICE_DB
MONTH = r"^[0-9]{4}-(0[1-9]|1[0-2])$"
ALLOWED_SUFFIXES = {".xlsx", ".xls", ".csv"}             # what the page's dropzone accepts
MAX_UPLOAD_BYTES = 100 * 1024 * 1024                     # the largest raw file on record is 34.7 MB (SSIS Jan 2021) (as of 2026-11-02)
SLICES = {"sales": "unilever:unilever_sku_demand_fact:{month}", "count": "unilever:inventory_fact:{month}"}
PRACTICE_MONTH = "2026-03"                               # the only month scripts/local_pipeline_qa.py synth generates
LOG_LINES = 400
SCRIPT_TIMEOUT_S = 120
PAGES_URL_ENV = "BATCH_PAGES_DB_URL"                     # scripts/replay_practice_decisions.py
RUN_KEY = re.compile(r"^[A-Za-z0-9_-]+$")                # the loader's own run keys
_CONNECTION = re.compile(r"\b[a-z]+(?:\+[a-z0-9]+)?://\S+", re.I)
logger = logging.getLogger(__name__)

LOCAL_ONLY = "Monthly processing is not available on this server."
PRACTICE_MARKER = "PRACTICE RUN ON GENERATED SALES, NOT A RESULT"   # scripts/report_target.PRACTICE_MARKER: every file a practice run writes says it

router = APIRouter(prefix="/batch", tags=["monthly-batch"])


def enabled() -> bool:
    if os.environ.get("MONTHLY_BATCH_ENABLED", "").strip().lower() != "true":
        return False
    url = urlparse(os.environ.get("SUPABASE_DB_URL") or "")
    return (url.hostname, url.port) == THROWAWAY


LOCAL_HOSTS = {"127.0.0.1", "localhost", "::1"}


def mode() -> str | None:
    """"practice", "live", or None (no database is named, or the URL names ssm_practice without the practice switches: that answers 409 elsewhere)."""
    if enabled():
        return "practice"
    url = urlparse(os.environ.get("SUPABASE_DB_URL") or "")
    if not url.hostname or practice_copy.names_practice_copy():
        return None
    return "live"


def is_live() -> bool:
    return mode() == "live"


def live_blocked() -> str | None:
    """Why a load or a rollback may not write to this database, or None. A database on this machine is always allowed; any other needs the attestation."""
    host = urlparse(os.environ.get("SUPABASE_DB_URL") or "").hostname or ""
    if host in LOCAL_HOSTS:
        return None
    passed, why = _rehearsal_answer()
    return None if passed else why


_REHEARSAL_ANSWER: list = []


def _rehearsal_answer() -> tuple[bool, str]:
    """scripts/demo_rehearsal.ok(), asked once in a child process and kept (2026-11-30, memory): importing demo_rehearsal here computed the load's
    import closure inside the API, and what that took stayed for the life of the process. The deployed code and its attestation do not change
    while it runs, so one answer serves; a check that could not run is not kept, and says so."""
    if _REHEARSAL_ANSWER:
        return _REHEARSAL_ANSWER[0]
    try:
        done = subprocess.run([sys.executable, "-m", "scripts.demo_rehearsal", "--check"], cwd=REPO, capture_output=True, text=True,
                              encoding="utf-8", errors="replace", timeout=SCRIPT_TIMEOUT_S, env=plain_env())
        got = json.loads(done.stdout.strip().splitlines()[-1])
        answer = (bool(got["passed"]), str(got["why"]))
    except (subprocess.TimeoutExpired, OSError, IndexError, ValueError, KeyError, TypeError):
        return False, "the rehearsal check could not run on this server; try again in a moment"
    _REHEARSAL_ANSWER.append(answer)
    return answer


def require_available() -> str:
    found = mode()
    if found is None:
        raise ApiError(409, LOCAL_ONLY, code="batch_not_available")
    return found


def require_local() -> None:
    """Kept for the routes that only the practice mode has (generating practice sales, signing off a file by hand)."""
    if not enabled():
        raise ApiError(409, "This step only exists on the local practice database.", code="batch_local_only")


def require_live_ready() -> None:
    why = live_blocked()
    if why:
        raise ApiError(409, "Loading and rolling back months are switched off on this server: " + why, code="batch_not_rehearsed")


def plain_env() -> dict:
    return {**os.environ, "PYTHONUTF8": "1", "PYTHONUNBUFFERED": "1"}


def step_env() -> dict:
    """A step's environment: the practice database on the throwaway server (practice mode), or this server's own database (live mode)."""
    if is_live():
        return plain_env()
    require_local()
    url = urlparse(os.environ["SUPABASE_DB_URL"])._replace(path=f"/{PRACTICE_DB}").geturl()
    return {**os.environ, "SUPABASE_DB_URL": url, "SUPABASE_DIRECT_URL": url, "DATABASE_URL": url, "PYTHONUTF8": "1", "PYTHONUNBUFFERED": "1",
            PAGES_URL_ENV: os.environ["SUPABASE_DB_URL"]}


def on_practice_copy() -> bool:
    return practice_copy.names_practice_copy()


def practice_copy_refusal(path: str) -> dict | None:
    """The 409 body for a request an API whose URL names ssm_practice must not answer, else None. Confirmed by the connection itself
    (backend/practice_copy.py), it answers everything, each answer labelled. Not confirmed, only /batch (which says what it is) and
    /health (no figure) answer."""
    if practice_copy.confirmed() or path == "/health" or path == "/batch" or path.startswith("/batch/"):
        return None
    return {"detail": f"This API is connected to {PRACTICE_DB}, which holds generated sales. Its figures are not served.", "code": "practice_copy_not_served"}


class Job:
    """The one running child process, its output and how it ended."""

    def __init__(self, env_factory: Callable[[], dict] | None = None, marker: str | None = None) -> None:
        self._env_factory = env_factory      # the live demonstration (backend/routers/live_demo.py) runs its steps on the database it is connected to
        self._marker = marker
        self._lock = threading.Lock()
        self.status = "idle"
        self.kind = None
        self.id = None
        self.month = None
        self.exit_code = None
        self.started_at = None
        self.finished_at = None
        self.lines = collections.deque(maxlen=LOG_LINES)
        self.marks: list[dict] = []          # the stage events the job printed (analytics/stage_clock.py), kept out of `lines`
        self.by = None
        self.thread = None

    def start(self, kind: str, cmd: list[str], month: str | None = None, on_finish: Callable[["Job"], None] | None = None,
              pre_marks: list[dict] | None = None, by: str | None = None) -> None:
        """pre_marks: stage events that happened in this process before the job (the checks before a run), so the stage table starts with them."""
        with self._lock:
            if self.status == "running":
                raise ApiError(409, "A batch step is already running. Wait for it to finish.", code="batch_busy")
            self.status, self.kind, self.exit_code = "running", kind, None
            self.id, self.month = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ"), month
            first = min((m.get("t") for m in pre_marks or [] if m.get("t")), default=None)
            started = datetime.fromtimestamp(first, timezone.utc) if first else datetime.now(timezone.utc)
            self.started_at, self.finished_at = started.isoformat(), None
            self.lines.clear()
            self.marks = list(pre_marks or [])
            self.by = by
        SHARED_STATUS.clear()                # a step is starting: what batch_status says is about to change
        self.thread = threading.Thread(target=self._run, args=(cmd, on_finish), daemon=True)
        self.thread.start()

    def _log_file(self):
        """The job's whole output, in the git-ignored folder. A log that cannot be written never stops the job."""
        try:
            LOGS.mkdir(parents=True, exist_ok=True)
            log = open(LOGS / f"{self.id}_{self.kind}.log", "w", encoding="utf-8")
            # A live job's log is headed as one (until 2026-11-17 every log carried the practice marker, a live load's too).
            head = ("LIVE: a month load or rollback on the database this server is connected to" if is_live()
                    else f"{PRACTICE_MARKER}\n{self._marker or PRACTICE_NOTE}")
            log.write(f"{head}\njob {self.id}, {self.kind}, month {self.month}\n\n")
            return log
        except OSError as exc:
            logger.warning("monthly batch: could not open the job log: %s", exc)
            return None

    def _run(self, cmd: list[str], on_finish) -> None:
        code = 1
        log = self._log_file()

        def record(line: str) -> None:
            line = _CONNECTION.sub("[connection hidden]", line)
            mark = batch_timing.parse_mark(line)
            if mark is not None:
                with self._lock:
                    self.marks.append(mark)
            else:
                self.lines.append(line)
            if log:
                log.write(line + "\n")
                log.flush()

        try:
            env = {**(self._env_factory or step_env)(), STAGE_CLOCK_ENV: "1"}    # the load prints its stage times (analytics/stage_clock.py)
            proc = subprocess.Popen(cmd, cwd=REPO, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8",
                                    errors="replace", env=env)
            for line in proc.stdout:
                record(line.rstrip())
            code = proc.wait()
        except (OSError, ApiError) as exc:
            record(f"could not start the step: {exc}")
        if log:
            log.write(f"\nexit code {code}\n")
            log.close()
        with self._lock:
            self.status = "done" if code == 0 else "failed"
            self.exit_code = code
            self.finished_at = datetime.now(timezone.utc).isoformat()
        response_cache.invalidate()    # the step wrote from another process, and the pages read this copy
        SHARED_STATUS.clear()          # and what batch_status says changed with it
        if self.kind in ("plan", "rollback") and is_live():
            try:
                save_run(self)
            except Exception as exc:  # noqa: BLE001 - the job has ended; a failure to keep its timing must not hide that
                logger.warning("monthly batch: could not keep the timing of job %s: %s", self.id, exc)
        if on_finish:
            try:
                on_finish(self)
            except Exception as exc:  # noqa: BLE001 - the job has ended; a failure to record it must not hide that
                logger.warning("monthly batch: could not record the end of job %s: %s", self.id, exc)

    def timing(self) -> dict | None:
        """The stage table so far (backend/batch_timing.py): a running stage shows how long it has run."""
        if not self.id:
            return None
        return batch_timing.build(list(self.marks), self.started_at, self.finished_at, now=datetime.now(timezone.utc).timestamp())

    def state(self) -> dict:
        with self._lock:
            steps, failed_stage = batch_checklist.parse_steps(list(self.lines))
            marks = list(self.marks)
            snapshot = {"practice_note": None if is_live() else PRACTICE_NOTE, "id": self.id, "status": self.status, "kind": self.kind,
                        "month": self.month, "exit_code": self.exit_code, "started_at": self.started_at, "finished_at": self.finished_at,
                        "steps": steps, "failed_stage": failed_stage,
                        # The server's clock when it answered: the page ticks the elapsed time from the job's own start times, corrected by
                        # the gap between this and the browser's clock, so every viewer and every reload shows the same time (2026-12-02).
                        "server_now": datetime.now(timezone.utc).isoformat(timespec="milliseconds")}
        snapshot["timing"] = (batch_timing.build(marks, snapshot["started_at"], snapshot["finished_at"], now=datetime.now(timezone.utc).timestamp())
                              if snapshot["id"] else None)
        return snapshot


STAGE_CLOCK_ENV = "SSM_STAGE_CLOCK"      # analytics.stage_clock.ENV (a name only: this process never imports the analytics package to run a step)
JOB = Job()


# ----------------------------------------------------------------------------------------------------------------- where files and runs are kept

def _db_tables() -> bool:
    """Migration 0082's tables exist on this server's database (asked at most once a minute, backend/month_store.tables_present)."""
    from backend.deps import _get_engine
    return month_store.tables_present(_get_engine)


def store():
    """The database once migration 0082 is applied, else this server's disk (which Render empties on a restart). The answers name which."""
    if _db_tables():
        from backend.deps import _get_engine
        return month_store.DbStore(_get_engine(), RUN_INPUTS)
    return month_store.DiskStore(UPLOADS, RUNS, RUN_INPUTS)


def save_run(job: "Job") -> None:
    timing = job.timing()
    store().save_run({"run_id": job.id, "kind": job.kind, "month": job.month, "status": job.status, "exit_code": job.exit_code,
                      "started_at": job.started_at, "finished_at": job.finished_at, "started_by": job.by,
                      "total_seconds": (timing or {}).get("totals", {}).get("total_seconds"), "timing": timing})


STATUS_FAILED = ("The batch status could not be read.", "batch_status_failed")
CHECK_FAILED = ("The file could not be checked: the check stopped with an error before it could say why. Nothing was loaded or changed; "
                "try again, and if it repeats, save the file again as .csv or .xlsx.", "batch_file_check_failed")


def _script_json(*args: str, failure: tuple[str, str] = STATUS_FAILED) -> dict:
    """A read-only script's JSON answer. Its own process, so this one never imports analytics. `failure` is what a crash of the script
    says: an upload whose check crashed used to read "The batch status could not be read." (2026-11-30)."""
    try:
        done = subprocess.run([sys.executable, "-m", *args], cwd=REPO, capture_output=True, text=True, encoding="utf-8", errors="replace",
                              timeout=SCRIPT_TIMEOUT_S, env=step_env())
    except subprocess.TimeoutExpired:
        # A very large workbook, or a read blocked behind a rollback's brief lock: say so instead of a bare 500 (2026-11-18).
        raise ApiError(504, "Reading that took too long. Try again in a moment; a very large file may need to be split.", code="batch_status_timeout") from None
    if done.returncode != 0:
        raise ApiError(502, failure[0], code=failure[1])
    return json.loads(done.stdout.strip().splitlines()[-1])


def _read_status_now(month: str | None, slices: tuple[str, ...], run_key: str | None) -> dict:
    args = ["--month", month] if month else []
    for spec in slices:
        args += ["--slice", spec]
    return _script_json("scripts.batch_status", *args, *(["--run-key", run_key] if run_key else []))


# One run of scripts.batch_status for a page load (2026-12-06): GET /batch/status and GET /batch/checklist ask for the same month at the same moment,
# and each used to start its own (12-13 s). While those two GET routes are answering on the live database, `read_status` waits on one shared run and
# the answer is kept 60 s (backend/shared_run.py). Every route that decides or changes something (validate, run, rollback, close, the checks before a
# run) still reads fresh, and everything that changes what the read would say clears it: a job starting or ending, an upload, a removal, a validation.
SHARED_STATUS = shared_run.SharedRun(wait_s=SCRIPT_TIMEOUT_S + 15)
_SHARE_STATUS_READS = contextvars.ContextVar("batch_status_shared", default=False)


@contextlib.contextmanager
def _sharing_status():
    token = _SHARE_STATUS_READS.set(True)
    try:
        yield
    finally:
        _SHARE_STATUS_READS.reset(token)


def read_status(month: str | None = None, slices: tuple[str, ...] = (), run_key: str | None = None) -> dict:
    if _SHARE_STATUS_READS.get() and is_live():
        return SHARED_STATUS.get((month, tuple(slices), run_key), lambda: _read_status_now(month, slices, run_key))
    return _read_status_now(month, slices, run_key)


def replay_decisions(month: str) -> dict:
    """Carries the Reorder page's decisions onto the practice copy, through decide_row. Safe to call again: nothing is applied twice."""
    return _script_json("scripts.replay_practice_decisions", "--cycle", month, "--write", "--json")


def _month_folder(month: str, kind: str) -> Path:
    return UPLOADS / month / kind


def uploaded_files(month: str) -> dict:
    out = {}
    for kind in SLICES:
        folder = _month_folder(month, kind)
        files = sorted(folder.iterdir()) if folder.is_dir() else []
        if files:
            out[kind] = {"name": files[0].name, "bytes": files[0].stat().st_size}
    return out


def check_file(path: Path, kind: str, month: str) -> dict:
    """Will the loader read this file? scripts/check_upload.py decides, by the loader's own rules, in its own process."""
    return _script_json("scripts.check_upload", "--kind", kind, "--month", month, "--file", str(path), failure=CHECK_FAILED)
def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def file_hashes(month: str) -> dict:
    """{kind: {name, sha256}} for the files there now, so a check on record can be told from a check of something else."""
    out = {}
    for kind in SLICES:
        folder = _month_folder(month, kind)
        files = sorted(folder.iterdir()) if folder.is_dir() else []
        if files:
            out[kind] = {"name": files[0].name, "sha256": _sha256(files[0])}
    return out


def _validation_path(month: str) -> Path:
    return VALIDATIONS / f"{month}.json"


def _file_check_path(month: str) -> Path:
    return VALIDATIONS / f"{month}.files.json"


def read_validation(month: str) -> dict | None:
    """What the last validation of this month recorded, with the loader's report when it has written one."""
    path = _validation_path(month)
    if not path.is_file():
        return None
    record = json.loads(path.read_text(encoding="utf-8"))
    report = _file_check_path(month)
    if record.get("expects_file_check") and report.is_file():
        record["file_check"] = json.loads(report.read_text(encoding="utf-8"))
    return record


def write_validation(month: str, record: dict) -> None:
    VALIDATIONS.mkdir(parents=True, exist_ok=True)
    _file_check_path(month).unlink(missing_ok=True)
    _validation_path(month).write_text(json.dumps({"marker": PRACTICE_MARKER, **record}, indent=2, default=str), encoding="utf-8")


def _load_args(month: str, checks: dict) -> list[str]:
    """--slice and --file for the waiting files, as a run would pass them. Once the ABC has run, run_month refuses to load again, rightly."""
    args = []
    if checks.get("abc_run"):
        return args
    for kind in SLICES:
        folder = _month_folder(month, kind)
        for path in sorted(folder.iterdir()) if folder.is_dir() else []:
            args += ["--slice", SLICES[kind].format(month=month), "--file", str(path)]
    return args


def _waiting_slices(month: str) -> tuple[str, ...]:
    return tuple(SLICES[kind].format(month=month) for kind in SLICES if uploaded_files(month).get(kind))


def _run_key(validation: dict | None) -> str | None:
    key = ((validation or {}).get("file_check") or {}).get("run_key")
    return key if key and RUN_KEY.match(key) else None


def checklist_for(month: str | None = None, replay: dict | None = None) -> tuple[dict, dict]:
    """(checklist, status), read fresh. The month, when not named, is the one run_month says is in play."""
    if month is None:
        month = read_status()["month"]
    if is_live():
        return _live_checklist(month)
    validation = read_validation(month)
    status = read_status(month, _waiting_slices(month), _run_key(validation))
    # A replay just run on this request is fresher than its comparison, and it reports what would not carry over.
    if replay and status.get("replay") and replay.get("refused"):
        status["replay"]["refused"] = replay["refused"]
    job = JOB.state()
    checklist = batch_checklist.build_checklist(status, uploaded_files(month), validation, file_hashes(month), job)
    return {"practice_note": PRACTICE_NOTE, **checklist, "result": batch_checklist.run_result(status, job), "job": job}, status


def _live_checklist(month: str) -> tuple[dict, dict]:
    """A live month's checklist: its files from the store, checked file by file when they were uploaded (or checked again), plus the two
    conditions of Run analytics (every required file, the month closed)."""
    entries = store().files(month)
    files, hashes = live_files_and_hashes(entries)
    status = read_status(month, _live_slices(month, files))
    status["unfinished_load"] = unfinished_load(month)
    job = JOB.state()
    checklist = batch_checklist.build_checklist(status, files, live_validation(month, entries, hashes), hashes, job)
    checklist = batch_checklist.with_month_gate(batch_checklist.for_loaded_month(checklist), month_gate(month, entries))
    return {"practice_note": None, **checklist, "result": batch_checklist.run_result(status, job), "job": job,
            "month_files": month_files(month, entries)}, status


def audit_event(action: str, details: str, user: TokenPayload) -> bool:
    """One entry on the pages' database, in its own transaction. A failure to write it is logged and returns False; only
    the entries written before a job starts (_audit_before_start) stop anything."""
    session = get_db()
    try:
        db = next(session)
        audit.record(db, action, details, actor=user)
        db.commit()
        return True
    except Exception as exc:  # noqa: BLE001
        logger.warning("monthly batch: could not write the audit entry %r: %s", action, exc)
        return False
    finally:
        session.close()


AUDIT_FIRST_FAILED = "The audit log could not be written, so nothing was started. Try again in a moment."


def _audit_before_start(action: str, details: str, user: TokenPayload) -> None:
    """Audit BE-6 (2026-12-05): a load, rollback or close has its "Started" entry written BEFORE its job starts, and does not
    start when that entry cannot be written (503), so no change reaches the database without its entry (backend/audit.py:
    "no change without its entry"). Before, the entry came after the job started and a failure was only logged. The job's
    id is on its Completed or Failed entry."""
    if audit_event(action, details, user) is False:
        raise ApiError(503, AUDIT_FIRST_FAILED, code="audit_unavailable")


def _failed_names(checklist: dict) -> str:
    return ", ".join(c["name"] for c in checklist["checks"] if c["blocking"] and c["status"] in ("failed", "not_checked"))


def _finish_audit(action_done: str, action_failed: str, month: str, user: TokenPayload) -> Callable[[Job], None]:
    def finish(job: Job) -> None:
        if job.status == "done":
            audit_event(action_done, f"Month {month}, job {job.id}" + (
                ". Decisions made on the Reorder page since then are undone; their entries above stay in this log"
                if action_done == "Month Rolled Back" else ""), user)
        else:
            _, stage = batch_checklist.parse_steps(list(job.lines))
            audit_event(action_failed, f"Month {month}, job {job.id}, exit code {job.exit_code}" + (f", stopped at {stage}" if stage else ""), user)
    return finish


def _finish_run_audit(month: str, user: TokenPayload) -> Callable[[Job], None]:
    """Who, which month, how it ended and the run it wrote. Read after the job, so the run id is the one that exists."""
    def finish(job: Job) -> None:
        if job.status != "done":
            _finish_audit("", "Monthly Batch Run Failed", month, user)(job)
            return
        try:
            plan = read_status(month).get("next_plan") or {}
        except (ApiError, OSError, ValueError, subprocess.SubprocessError):
            plan = {}
        audit_event("Monthly Batch Run Completed",
                    f"Month {month}, job {job.id}, LP run {plan.get('run_key')}, {plan.get('rows')} rows, {round(plan.get('pieces') or 0):,} pieces", user)
    return finish


def _finish_validation_audit(month: str, user: TokenPayload) -> Callable[[Job], None]:
    def finish(job: Job) -> None:
        report = (read_validation(month) or {}).get("file_check") or {}
        refused = [e for e in report.get("events") or [] if e.get("status") == "refused"]
        if job.status != "done" or refused or not report.get("completed"):
            audit_event("Monthly Batch Validation Failed",
                        f"Month {month}, job {job.id}: {len(refused)} refused file or table check(s)" + ("" if report.get("completed") else ", the check did not finish"), user)
        else:
            audit_event("Monthly Batch Validation Passed", f"Month {month}, job {job.id}: the file checks found nothing that stops a load", user)
    return finish


def _approver(user: TokenPayload) -> str:
    return user.email or f"user {user.user_id}"


class RunBody(BaseModel):
    month: str = Field(pattern=MONTH)
    calendar_factor: Literal["on", "off"]
    accept_waiting: bool = False          # live mode: accept the plan's waiting orders at the recommended quantity as part of the load


class CloseBody(RunBody):
    expect_plan_pieces: int = Field(ge=0)


class PracticeBody(BaseModel):
    month: str = Field(pattern=MONTH)


class RollbackBody(BaseModel):
    month: str = Field(pattern=MONTH)
    confirm: bool = False


def _month_args(body: RunBody, user: TokenPayload) -> list[str]:
    return [sys.executable, "-m", "scripts.run_month", "--month", body.month, "--calendar-factor", body.calendar_factor,
            "--approved-by", _approver(user), "--expect-month", body.month]


def _refuse_while_running() -> None:
    if JOB.state()["status"] == "running":
        raise ApiError(409, "A batch step is already running. Wait for it to finish.", code="batch_busy")


# ----------------------------------------------------------------------------------------------------------------- a live month's files

def _live_slices(month: str, files: dict) -> tuple[str, ...]:
    """The slice scripts/batch_status is asked about while a live month has a usable sales file waiting (as the single file was before)."""
    return (SLICES["sales"].format(month=month),) if files else ()


def _usable(entry: dict) -> bool:
    return bool((entry.get("check") or {}).get("ok"))


def _public(entry: dict) -> dict:
    """A file as the page sees it: its check without the product list (the list is for the no-overlap rule, not for reading)."""
    check = {k: v for k, v in (entry.get("check") or {}).items() if k != "products"}
    return {**{k: v for k, v in entry.items() if k != "check"}, "check": check}


def month_gate(month: str, entries: list[dict] | None = None) -> dict:
    entries = store().files(month) if entries is None else entries
    required = [{"kind": kind, "label": label, "uploaded": any(e["kind"] == kind and _usable(e) for e in entries)} for kind, label in REQUIRED_FILES]
    return {**month_calendar.state(month, required, CLOCK()), "required": required}


def month_files(month: str, entries: list[dict] | None = None) -> dict:
    """What the page lists under the two buttons: the files uploaded for the month, what is still missing, whether Run analytics may start and
    why not, the reminder, and where the files are kept."""
    used = store()
    entries = used.files(month) if entries is None else entries
    return {**month_gate(month, entries), "files": [_public(e) for e in entries], "storage": used.name, "durable": used.durable}


def live_files_and_hashes(entries: list[dict]) -> tuple[dict, dict]:
    """The checklist's view of a live month's files: one 'sales' entry for all the usable sales files, and a hash over their hashes, so a check on
    record counts only for exactly these files."""
    usable = [e for e in entries if e["kind"] == "sales" and _usable(e)]
    if not usable:
        return {}, {}
    names = ", ".join(e["name"] for e in usable)
    joined = hashlib.sha256("\n".join(f"{e['name']}:{e['sha256']}" for e in usable).encode()).hexdigest()
    return {"sales": {"name": names, "bytes": sum(e["bytes"] for e in usable), "files": len(usable)}}, {"sales": {"name": names, "sha256": joined}}


def live_validation(month: str, entries: list[dict], hashes: dict) -> dict | None:
    """The validation on record, read from the files themselves: each was checked when it was uploaded, or when they were checked again."""
    if not entries:
        return None
    refused = [e for e in entries if e["kind"] == "sales" and not _usable(e)]
    events = [{"status": "refused", "reason": "file_not_usable", "slice": SLICES["sales"].format(month=month), "files": [e["name"]],
               "detail": (e.get("check") or {}).get("message")} for e in refused]
    checked = [(e.get("check") or {}).get("checked_at") or e.get("uploaded_at") for e in entries]
    return {"month": month, "validated_at": max((c for c in checked if c), default=None), "hashes": hashes, "expects_file_check": True,
            "file_check": {"completed": True, "events": events, "checked_at": max((c for c in checked if c), default=None), "run_key": None}}


def _check_one(path: Path) -> dict:
    """scripts/month_inputs check: the load's own check of one file (scripts/demo_session.check_file) and the products it holds."""
    checked = _script_json("scripts.month_inputs", "check", "--file", str(path), "--json", failure=CHECK_FAILED)
    keep = ("ok", "message", "period", "basis", "first_day", "last_day", "rows", "products")
    return {**{k: checked.get(k) for k in keep}, "checked_at": datetime.now(timezone.utc).isoformat(timespec="seconds")}


def _overlap(check: dict, name: str, kind: str, entries: list[dict]) -> str | None:
    """Why this file cannot join the month's other files, or None: a product already in another file of the month (a file of the same name is
    being replaced, so it does not count)."""
    mine = set(check.get("products") or [])
    for other in entries:
        if other["kind"] != kind or other["name"] == name:
            continue
        both = sorted(mine & set((other.get("check") or {}).get("products") or []))
        if both:
            return (f"{len(both)} product(s) in this file are already in {other['name']} (first: {', '.join(both[:3])}). A product can be in one file "
                    f"of the month only. Remove {other['name']} first, or upload the new file under the same name to replace it.")
    return None


# ----------------------------------------------------------------------------------------------------------------- live mode

def read_loaded() -> dict:
    """Which months are loaded and what each can roll back to (scripts/demo_session.py status). Read-only."""
    return _script_json("scripts.demo_session", "status", "--json")


def unfinished_load(month: str, loaded: dict | None = None) -> bool:
    """The month's rollback point exists and its load did not finish (state 'taken' or 'failed'): Run analytics continues it, skipping what is done
    (scripts/demo_session.py load). Read from the database, so a server restart does not forget it (2026-12-03)."""
    return any(e.get("month") == month and e.get("state") in ("taken", "failed") for e in (loaded or read_loaded()).get("loaded") or [])


def live_month(loaded: dict | None = None) -> str:
    return (loaded or read_loaded())["expected_month"]


def _check_path(month: str) -> Path:
    return VALIDATIONS / f"{month}.file.json"


def _live_status(month: str | None) -> dict:
    loaded = read_loaded()
    month = month or loaded["expected_month"]
    entries = store().files(month)
    files, _ = live_files_and_hashes(entries)
    current = read_status(month, _live_slices(month, files))
    job = JOB.state()
    return {"enabled": True, "mode": "live", "blocked": live_blocked(), **current, "files": files, "month_files": month_files(month, entries),
            "practice_month": None, "practice_note": None,
            "job": job, "result": batch_checklist.run_result(current, job), "loaded": loaded["loaded"],
            "loaded_without_rollback_point": loaded.get("loaded_without_rollback_point", []),
            "max_rollback_points": loaded["max_rollback_points"], "expected_month": loaded["expected_month"]}


@router.get("/status")
def status(month: str | None = Query(default=None, pattern=MONTH),
           _user: TokenPayload = Depends(require_permission("upload.run"))) -> dict:
    found = mode()
    if found is None:
        return {"enabled": False}
    if found == "live":
        with _sharing_status():
            return _live_status(month)
    current = read_status(month)
    job = JOB.state()
    return {"enabled": True, "mode": "practice", "practice_note": PRACTICE_NOTE, **current, "files": uploaded_files(current["month"]), "practice_month": PRACTICE_MONTH,
            "job": job, "result": batch_checklist.run_result(current, job)}


@router.get("/checklist")
def checklist(month: str | None = Query(default=None, pattern=MONTH), _user: TokenPayload = Depends(require_permission("upload.run"))) -> dict:
    """Where the month stands, check by check, read fresh. Reads only: the decisions are carried over by POST /batch/validate."""
    found = require_available()
    with _sharing_status():
        return checklist_for(month if month or found != "live" else live_month())[0]


@router.get("/job")
def job(_user: TokenPayload = Depends(require_permission("upload.run"))) -> dict:
    require_available()
    return JOB.state()


@router.get("/feedback")
def feedback(cycle: str = Query(pattern=MONTH), _user: TokenPayload = Depends(require_permission("upload.run"))) -> dict:
    require_available()
    return {"practice_note": PRACTICE_NOTE if not is_live() else None, **_script_json("scripts.cycle_feedback", "--cycle", cycle, "--json")}


def _clean_name(filename: str | None) -> str:
    # A browser may send a whole path, with either separator. Only the last part is kept.
    return re.sub(r"[^\w.\- ()]", "_", re.split(r"[\\/]", filename or "")[-1]).strip(". ")


def _live_upload(month: str, file: UploadFile, by: str | None = None) -> dict:
    """One sales file in live mode, beside any already uploaded for the month (2026-11-30): dated by its CONTENTS, checked against the database,
    kept only if it can load and holds no product another file of the month holds. A file with the same name as one already there replaces it.
    A refusal changes nothing. Where it is kept: backend/month_store.py."""
    name = _clean_name(file.filename)
    if not name or Path(name).suffix.lower() not in ALLOWED_SUFFIXES:
        raise ApiError(400, "Only .xlsx, .xls and .csv files are accepted.", code="batch_bad_file_type")
    holding = UPLOADS / month / f".checking-{uuid.uuid4().hex[:8]}"
    shutil.rmtree(holding, ignore_errors=True)
    holding.mkdir(parents=True)
    try:
        held, written = holding / name, 0
        digest = hashlib.sha256()
        with open(held, "wb") as out:
            while chunk := file.file.read(1024 * 1024):
                written += len(chunk)
                if written > MAX_UPLOAD_BYTES:
                    raise ApiError(413, "That file is larger than the 100 MB limit.", code="batch_file_too_large")
                digest.update(chunk)
                out.write(chunk)
        checked = _check_one(held)
        if not checked["ok"]:
            raise ApiError(422, checked["message"], code="batch_file_not_usable")
        if checked["period"] != month:
            raise ApiError(409, f"This file is for {checked['period']}, but the month to load is {month}.", code="batch_wrong_month")
        used = store()
        clash = _overlap(checked, name, "sales", used.files(month, "sales"))
        if clash:
            raise ApiError(409, clash, code="batch_file_overlaps")
        entry = used.add(month, "sales", name, held, digest.hexdigest(), checked, by)
    finally:
        shutil.rmtree(holding, ignore_errors=True)
        SHARED_STATUS.clear()
    public = {k: v for k, v in checked.items() if k != "products"}
    return {"kind": "sales", "name": name, "bytes": written, "check": public, "file": _public(entry), "month_files": month_files(month)}


@router.post("/files", status_code=201)
def upload_file(month: str = Form(pattern=MONTH), kind: str = Form(), file: UploadFile = File(...),
                user: TokenPayload = Depends(require_permission("upload.run"))) -> dict:
    found = require_available()
    _refuse_while_running()
    if found == "live":
        if kind != "sales":
            raise ApiError(400, "Only the month's sales file is loaded here.", code="batch_bad_kind")
        out = _live_upload(month, file, _approver(user))
        audit_event("Monthly Batch File Accepted", f"{out['name']}: {out['check']['rows']} products, dated {out['check']['period']} by {out['check']['basis']}", user)
        return out
    if kind not in SLICES:
        raise ApiError(400, "A file is either the month's sales or its stock count.", code="batch_bad_kind")
    name = _clean_name(file.filename)
    if Path(name).suffix.lower() not in ALLOWED_SUFFIXES:
        raise ApiError(400, "Only .xlsx, .xls and .csv files are accepted.", code="batch_bad_file_type")
    if read_status(month)["checks"].get("abc_run"):
        raise ApiError(409, "This month has already been run, so a new file would not reach the forecast or the plan.", code="batch_already_ran")
    # Checked before it replaces anything: a file the loader would refuse leaves the slot as it was. Kept beside its final
    # folder and under its own name, because the loader reads a month from the name and the folders above it.
    holding = UPLOADS / month / f".checking-{kind}"
    shutil.rmtree(holding, ignore_errors=True)
    holding.mkdir(parents=True)
    try:
        held, written = holding / name, 0
        with open(held, "wb") as out:
            while chunk := file.file.read(1024 * 1024):
                written += len(chunk)
                if written > MAX_UPLOAD_BYTES:
                    raise ApiError(413, "That file is larger than the 100 MB limit.", code="batch_file_too_large")
                out.write(chunk)
        checked = check_file(held, kind, month)
        if not checked["ok"]:
            raise ApiError(422, checked["message"], code="batch_file_not_usable")
        folder = _month_folder(month, kind)
        folder.mkdir(parents=True, exist_ok=True)
        for old in folder.iterdir():
            old.unlink()
        held.replace(folder / name)
    finally:
        shutil.rmtree(holding, ignore_errors=True)
        SHARED_STATUS.clear()
    return {"kind": kind, "name": name, "bytes": written, "check": checked}


@router.get("/files")
def list_files(month: str | None = Query(default=None, pattern=MONTH), _user: TokenPayload = Depends(require_permission("upload.run"))) -> dict:
    """The files uploaded for a live month, what is missing, whether Run analytics may start and why not, and the reminder."""
    if require_available() != "live":
        raise ApiError(409, "This list belongs to the live system.", code="batch_local_only")
    return month_files(month or live_month())


@router.delete("/files/{file_id:path}")
def remove_file(file_id: str, month: str = Query(pattern=MONTH), user: TokenPayload = Depends(require_permission("upload.run"))) -> dict:
    """Removes one uploaded file of a live month. Nothing loaded changes: a file only reaches the database when Run analytics loads it."""
    if require_available() != "live":
        raise ApiError(409, "Files are removed on the live system only.", code="batch_local_only")
    _refuse_while_running()
    gone = store().remove(month, file_id)
    SHARED_STATUS.clear()
    if gone is None:
        raise ApiError(404, "That file is not among the files uploaded for this month.", code="batch_file_not_found")
    audit_event("Monthly Batch File Removed", f"{gone['name']} (month {month})", user)
    return {"removed": _public(gone), "month_files": month_files(month)}


@router.get("/runs")
def runs(limit: int = Query(default=10, ge=1, le=50), _user: TokenPayload = Depends(require_permission("upload.run"))) -> dict:
    """The newest runs (loads and rollbacks) with their stage tables, newest first, for comparison. The running job is in GET /batch/job."""
    require_available()
    used = store()
    newest = used.runs(max(limit, batch_timing.TYPICAL_FROM_RUNS))
    # What a load usually takes, from this deployment's own completed loads (backend/batch_timing.typical): the Run progress timer.
    return {"storage": used.name, "durable": used.durable, "runs": batch_timing.with_resume_flags(newest[:limit]),
            "typical": batch_timing.typical(newest)}


def _validate_live(month: str, user: TokenPayload) -> dict:
    """Live mode's validation: every uploaded file of the month is read and checked against the database again, now, and against the others
    (no product in two files). Each file's result is kept with it, so the list shows it. Loads nothing."""
    used = store()
    entries = used.files(month)
    paths = {p.name: p for p in used.paths(month, "sales")} if entries else {}
    for entry in entries:
        path = paths.get(entry["name"])
        checked = _check_one(path) if path else {"ok": False, "message": "the file could not be read back", "products": []}
        if checked.get("ok") and checked.get("period") != month:
            checked = {**checked, "ok": False, "message": f"this file is for {checked.get('period')}, but the month to load is {month}"}
        clash = _overlap(checked, entry["name"], entry["kind"], entries) if checked.get("ok") else None
        if clash:
            checked = {**checked, "ok": False, "message": clash}
        used.set_check(month, entry["id"], checked)
    SHARED_STATUS.clear()
    current, _ = checklist_for(month)
    failing = _failed_names(current)
    audit_event("Monthly Batch Validation Failed" if failing else "Monthly Batch Validation Passed",
                f"Month {month}" + (f"; not passed: {failing}" if failing else ""), user)
    return {"practice_note": None, "started": None, "replay": None}


@router.post("/validate", status_code=202)
def validate(body: PracticeBody, user: TokenPayload = Depends(require_permission("upload.run"))) -> dict:
    """Carries the decisions over, and checks any waiting file with the loader's dry run. Loads nothing. The checklist then says
    what it found: started says whether a file check is running first."""
    found = require_available()
    _refuse_while_running()
    if found == "live":
        return _validate_live(body.month, user)
    replay = replay_decisions(body.month)
    status = read_status(body.month)
    load_args = _load_args(body.month, status["checks"])
    record = {"month": body.month, "validated_at": datetime.now(timezone.utc).isoformat(), "by": _approver(user),
              "hashes": file_hashes(body.month), "expects_file_check": bool(load_args), "replay": replay}
    write_validation(body.month, record)
    applied = f"{replay.get('applied', 0)} decision(s) carried onto the practice copy, {replay.get('reversed', 0)} reversed"
    if load_args:
        # The calendar factor plays no part in a file check; run_month asks for it on every call.
        cmd = [sys.executable, "-m", "scripts.run_month", "--month", body.month, "--calendar-factor", "on", "--check-files",
               *load_args, "--check-files-report", str(_file_check_path(body.month))]
        JOB.start("validate", cmd, body.month, _finish_validation_audit(body.month, user))
        audit_event("Monthly Batch Validation Started", f"Month {body.month}: {applied}; files {', '.join(e['name'] for e in record['hashes'].values())}", user)
        return {"practice_note": PRACTICE_NOTE, "started": "validate", "replay": replay}
    current, _ = checklist_for(body.month, replay)
    failing = _failed_names(current)
    audit_event("Monthly Batch Validation Failed" if failing else "Monthly Batch Validation Passed",
                f"Month {body.month}: {applied}" + (f"; not passed: {failing}" if failing else ""), user)
    return {"practice_note": PRACTICE_NOTE, "started": None, "replay": replay}


@router.post("/signoff")
def signoff(body: PracticeBody, user: TokenPayload = Depends(require_permission("upload.run"))) -> dict:
    """A named person's approval of a checked file: the loader's own sign-off command, on the manifest the check wrote. Refused for a
    file that was not checked, changed since, or did not pass. The loader then checks the approval against the file when it loads."""
    require_local()
    _refuse_while_running()
    validation = read_validation(body.month)
    report = (validation or {}).get("file_check")
    hashes = file_hashes(body.month)
    if not hashes or not report or not report.get("completed"):
        raise ApiError(409, "Run validation first: there is no finished file check to approve.", code="batch_not_validated")
    if not batch_checklist.validation_is_current(validation, hashes):
        raise ApiError(409, "A file changed after it was checked. Run validation again.", code="batch_validation_stale")
    if any(e.get("status") == "refused" for e in report.get("events") or []):
        raise ApiError(409, "A file with problems cannot be approved. Fix the file and run validation again.", code="batch_files_invalid")
    run_key = _run_key(validation)
    if not run_key:
        raise ApiError(409, "Run validation first: there is no finished file check to approve.", code="batch_not_validated")
    by = _approver(user)
    done = subprocess.run([sys.executable, "-m", "analytics.etl.transform_signoff", "--transform-dir", f"transform/slices/{run_key}",
                           "--decision", "approved", "--by", by, "--notes", f"Approved on the Data Management page for {body.month}"],
                          cwd=REPO, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=SCRIPT_TIMEOUT_S, env=step_env())
    if done.returncode != 0:
        logger.warning("monthly batch: the sign-off command exited %s", done.returncode)
        raise ApiError(502, "The approval could not be recorded. Run validation again and retry.", code="batch_signoff_failed")
    SHARED_STATUS.clear()
    audit_event("Monthly Batch File Approved", f"Month {body.month}: {', '.join(e['name'] for e in hashes.values())}", user)
    return {"practice_note": PRACTICE_NOTE, "signed": True, "by": by, "files": [e["name"] for e in hashes.values()]}


@router.post("/practice-month", status_code=202)
def practice_month(body: PracticeBody, _user: TokenPayload = Depends(require_permission("upload.run"))) -> dict:
    require_local()
    if body.month != PRACTICE_MONTH:
        raise ApiError(400, f"Practice sales can only be generated for {PRACTICE_MONTH}.", code="batch_no_practice_month")
    for old in _month_folder(body.month, "sales").glob("*"):
        old.unlink()    # the practice sales replace it: a run would otherwise load the file over them
    JOB.start("practice", [sys.executable, "scripts/local_pipeline_qa.py", "synth"], body.month)
    return {"started": "practice"}


def _run_live(body: RunBody, user: TokenPayload, can_decide: bool) -> dict:
    """Loads the waiting file for the month it contains, then runs the month. The checks are asked again here, whatever the page last saw."""
    require_live_ready()
    marks = [{"e": "start", "k": "check_before_run", "t": datetime.now(timezone.utc).timestamp(), "p": "api"}]
    current, _ = checklist_for(body.month)
    if not current["can_run"]:
        failing = _failed_names(current)
        audit_event("Monthly Batch Run Refused", f"Month {body.month}: {failing}", user)
        raise ApiError(409, f"This month cannot run yet: {failing}.", code="batch_checks_failed",
                       checks=[c for c in current["checks"] if c["blocking"] and c["status"] in ("failed", "not_checked")], decisions=current["decisions"])
    waiting = current["decisions"]["unresolved"]
    if waiting and not body.accept_waiting:
        raise ApiError(409, f"{waiting} orders of the {current['decisions']['cycle']} plan still await a decision. Decide them on the Reorder page, "
                            "or choose to accept them at the recommended quantity as part of this run.", code="batch_checks_failed", decisions=current["decisions"])
    if waiting and not can_decide:
        # Accepting an order is a decision, and decisions are an admin's (lp.decide, admin-only): loading a file does not widen who may accept.
        raise ApiError(403, f"{waiting} orders of the {current['decisions']['cycle']} plan await a decision, and accepting them needs the permission to decide "
                            "reorders. Ask an admin to decide them or to run this month.", code="missing_permission", permission="lp.decide")
    if body.calendar_factor != "on":
        # The live forecast uses the calendar factor (DEC-41) and the month-load rehearsal that unlocks loading here ran with it
        # (scripts/demo_session.py's default). A live load without it would plan on a forecast nobody rehearsed (2026-11-17).
        raise ApiError(422, "On this database a month is loaded with the calendar factor on, as the live forecast is made and as the "
                            "load was rehearsed.", code="batch_calendar_factor_live")
    gate = month_gate(body.month)
    if gate["run_blocked"]:
        # Asked here as well as in the checklist: whatever the page showed, an open month or a missing file never starts a load (2026-11-30).
        raise ApiError(409, " ".join(b["message"] for b in gate["run_blocked"]), code="batch_month_not_ready", blocked=gate["run_blocked"])
    path = _run_input(body.month)
    cmd = [sys.executable, "-m", "scripts.demo_session", "load", "--file", str(path), "--by", _approver(user), "--calendar-factor", body.calendar_factor, "--target-public"]
    if waiting:
        cmd.append("--accept-waiting")
    marks.append({"e": "end", "k": "check_before_run", "ok": True, "t": datetime.now(timezone.utc).timestamp(), "p": "api"})
    _audit_before_start("Monthly Batch Run Started", f"Month {body.month}, calendar factor {body.calendar_factor}"
                        + (f", {waiting} waiting orders accepted at the recommended quantity" if waiting else ""), user)
    JOB.start("plan", cmd, body.month, _finish_run_audit(body.month, user), pre_marks=marks, by=_approver(user))
    return {"started": "plan"}


def _run_input(month: str) -> Path:
    """The one file the load reads (scripts/month_inputs.py): the uploaded file itself when there is one, else the files combined, in product order."""
    paths = store().paths(month, "sales")
    if not paths:
        raise ApiError(409, "Upload the month's sales file first.", code="batch_not_validated")
    if len(paths) == 1:
        return paths[0]
    out = RUN_INPUTS / month / "combined" / f"sales_{month}_{len(paths)}_files.csv"
    done = _script_json("scripts.month_inputs", "combine", "--out", str(out), *[str(p) for p in paths], "--json", failure=CHECK_FAILED)
    if not done.get("ok"):
        raise ApiError(409, "The month's files cannot be put together: " + "; ".join(done.get("problems") or [])[:600], code="batch_files_do_not_combine")
    return out


def _refuse_unsynced_recodes(db: Session) -> None:
    """A month is loaded only when the database merges exactly the pairs of analytics/recode_pairs_confirmed.csv (Yuan's R1,
    backend/recode_state.in_sync): the load's forecast, backtests and plan read the file's pairs, so on a database that has not
    applied them (a deploy before the live merge, 2026-12-03) its results would be labelled for pairs its data does not merge."""
    synced, held, listed = recode_state.in_sync(db)
    if not synced:
        raise ApiError(409, f"The database merges {held} re-coded product pairs and analytics/recode_pairs_confirmed.csv lists {listed}. "
                       "Apply the merge first (scripts/recode_pairs_sync.py, then scripts/apply_recode_merge.py), then load the month.",
                       code="recode_pairs_not_synced")


@router.post("/run", status_code=202)
def run(body: RunBody, user: TokenPayload = Depends(require_permission("upload.run")), db: Session = Depends(get_db)) -> dict:
    """Asks every check again, whatever the page last saw: a validation on record is not permission. scripts.run_month then applies
    its own refusals when it starts."""
    found = require_available()
    _refuse_while_running()
    _refuse_unsynced_recodes(db)
    if found == "live":
        return _run_live(body, user, "lp.decide" in permissions_for(db, user))
    replay = replay_decisions(body.month)
    current, status = checklist_for(body.month, replay)
    if not current["can_run"]:
        failing = _failed_names(current)
        audit_event("Monthly Batch Run Refused", f"Month {body.month}: {failing}", user)
        raise ApiError(409, f"This month cannot run yet: {failing}.", code="batch_checks_failed",
                       checks=[c for c in current["checks"] if c["blocking"] and c["status"] in ("failed", "not_checked")],
                       decisions=current["decisions"])
    # A rerun after the ABC ran resumes the steps after it. run_month refuses to load again at that point, rightly.
    # A load needs a signed manifest; on the copy the system signs it, and says so (scripts/practice_signed_load.py).
    load_args = _load_args(body.month, status["checks"])
    cmd = _month_args(body, user)
    if load_args:
        cmd = [sys.executable, "-m", "scripts.practice_signed_load", "--pressed-by", _approver(user), "--", *cmd[1:], *load_args]
    _audit_before_start("Monthly Batch Run Started", f"Month {body.month}, calendar factor {body.calendar_factor}", user)
    JOB.start("plan", cmd, body.month, _finish_run_audit(body.month, user))
    return {"started": "plan"}


@router.post("/rollback", status_code=202)
def rollback(body: RollbackBody, user: TokenPayload = Depends(require_permission("data.rollback"))) -> dict:
    """Puts the system back to how it was before `month` was loaded, removing every month loaded after it. Admin only. One child process; the page follows it."""
    if require_available() != "live":
        raise ApiError(409, "Months are rolled back on the live system only.", code="batch_local_only")
    _refuse_while_running()
    require_live_ready()
    if not body.confirm:
        raise ApiError(400, "A rollback must be confirmed.", code="batch_unconfirmed")
    loaded = read_loaded()
    if body.month not in {entry["month"] for entry in loaded["loaded"]}:
        raise ApiError(409, f"{body.month} has no rollback point. It was never loaded, or it is older than the {loaded['max_rollback_points']} newest loads.",
                       code="batch_nothing_to_roll_back")
    later = [entry["month"] for entry in loaded["loaded"] if entry["month"] > body.month]
    _audit_before_start("Month Rollback Started", f"Rolling back {body.month}" + (f", which also removes {', '.join(later)}" if later else ""), user)
    JOB.start("rollback", [sys.executable, "-m", "scripts.demo_session", "rollback", "--month", body.month, "--by", _approver(user), "--yes", "--target-public"],
              body.month, _finish_audit("Month Rolled Back", "Month Rollback Failed", body.month, user))
    return {"started": "rollback", "also_removes": later}


@router.post("/close", status_code=202)
def close(body: CloseBody, user: TokenPayload = Depends(require_permission("upload.run"))) -> dict:
    require_local()
    _audit_before_start("Monthly Batch Close Started", f"Month {body.month}", user)
    JOB.start("close", _month_args(body, user) + ["--close", "--expect-plan-pieces", str(body.expect_plan_pieces)], body.month,
              _finish_audit("Monthly Batch Close Completed", "Monthly Batch Close Failed", body.month, user))
    return {"started": "close"}
