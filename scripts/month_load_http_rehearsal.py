"""scripts/month_load_http_rehearsal.py - the month-load rehearsal driven through the HTTP routes the Data Management page calls (2026-11-30).

    python -m scripts.local_pg start
    python -m scripts.month_load_http_rehearsal --backup backups/full_backup_<stamp> [--port 8765] [--steps all|four]

The same eleven steps as scripts/month_load_rehearsal.py, on the same fingerprints (its fingerprint_all, differences, changed_tables and plan_of are
imported, not copied), but every load and rollback goes through a real API process started on the restored copy, exactly as the page does it:

    POST /batch/files (multipart: month, kind=sales, file)  ->  POST /batch/validate  ->  GET /batch/checklist  ->  POST /batch/run  ->  poll GET /batch/job
    POST /batch/rollback {month, confirm: true}                                                                                     ->  poll GET /batch/job

Each step is compared with docs/MONTH_LOAD_REHEARSAL.json: a load must reach the attested plan and change the attested number of tables; a rollback must
equal the fingerprint it rolls back to exactly. The crash step kills the load's child process while the ABC runs, as the scripted rehearsal does.

SINCE 2026-11-30 (the two buttons): March is always uploaded as TWO files in two separate requests (its rows split alternately, the second half sent
first), so every March load also proves that separate uploads, combined by Run analytics, give the tables the scripted rehearsal's single file gave
(the attested plan and number of tables changed, and exact rollbacks). Pending migrations are applied to the restored copy first (0082: the uploads and
the run records are then kept in the database, as on live once Yuan applies it; --no-pending-migrations keeps the server-disk fallback instead).
Each load's stage timing (GET /batch/job) and, at the end, GET /batch/runs and GET /batch/files are saved as evidence. The driver and every process it
starts run inside scripts/egress_fence: a connection beyond this machine is refused and recorded, and the summary counts them.

It never writes the attestation, and it refuses any database but ssm_http_rehearsal on 127.0.0.1:55432. The API process gets that URL in all three
database variables (SUPABASE_DB_URL, SUPABASE_DIRECT_URL, DATABASE_URL) so the repo's .env, which names live, cannot fill one in. Its sign-in is a
user_session row opened on the copy for an admin account and a token signed with a key made for this run (user_session is outside the fingerprint, as
the rollback leaves it alone). Memory: the API's process tree, sampled every 1.5 s from Win32_Process (Windows working set, not Render's measure).
Writes its evidence to local/http_rehearsal/<stamp>/ (git-ignored).
"""
from __future__ import annotations

import argparse
import json
import os
import secrets
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO))

import psycopg2  # noqa: E402

from scripts import local_pg  # noqa: E402
from scripts import month_load_rehearsal as mlr  # noqa: E402
from scripts.egress_fence import attempts as fence_attempts, pin_here  # noqa: E402

DB = "ssm_http_rehearsal"
MARCH, APRIL, MAY = mlr.MARCH, mlr.APRIL, mlr.MAY
PROOF = REPO / "docs" / "MONTH_LOAD_REHEARSAL.json"
LOGS = REPO / "local" / "monthly_batch" / "logs"


def say(text: str) -> None:
    print(f"[http-rehearsal {time.strftime('%H:%M:%S')}] {text}", flush=True)


# ------------------------------------------------------------------------------------------------------------------------ the API process

class Api:
    def __init__(self, url: str, port: int, out: Path) -> None:
        self.url, self.port, self.out = url, port, out
        self.base = f"http://127.0.0.1:{port}"
        self.secret = secrets.token_hex(32)
        self.token = None
        self.proc = None
        self.requests: list[dict] = []
        self.mem_peak_mb = 0.0
        self.mem_peak_at = None
        self._sampling = False

    def env(self) -> dict:
        return {**os.environ, "SUPABASE_DB_URL": self.url, "SUPABASE_DIRECT_URL": self.url, "DATABASE_URL": self.url, "JWT_SECRET_KEY": self.secret,
                "JWT_ALGORITHM": "HS256", "JWT_EXPIRY_HOURS": "12", "MONTHLY_BATCH_ENABLED": "", "DM_DEMO_ENABLED": "", "PYTHONUTF8": "1",
                "SMTP_HOST": "", "PYTHONUNBUFFERED": "1"}

    def start(self) -> None:
        log = open(self.out / "api.log", "w", encoding="utf-8")
        self.proc = subprocess.Popen([sys.executable, "-m", "uvicorn", "backend.main:app", "--host", "127.0.0.1", "--port", str(self.port)],
                                     cwd=REPO, env=self.env(), stdout=log, stderr=subprocess.STDOUT)
        for _ in range(240):
            try:
                with urllib.request.urlopen(self.base + "/health", timeout=5) as r:
                    if r.status == 200:
                        say(f"API up on {self.base} (pid {self.proc.pid})")
                        break
            except Exception:  # noqa: BLE001
                time.sleep(1)
        else:
            raise SystemExit("the API did not start: see api.log")
        self._sampling = True
        threading.Thread(target=self._sample, daemon=True).start()

    def stop(self) -> None:
        self._sampling = False
        if self.proc:
            subprocess.run(["taskkill", "/PID", str(self.proc.pid), "/T", "/F"], capture_output=True)

    def _tree(self) -> list[dict]:
        ps = ("Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,WorkingSetSize,CommandLine | ConvertTo-Json -Compress")
        got = subprocess.run(["powershell", "-NoProfile", "-Command", ps], capture_output=True, text=True, encoding="utf-8", errors="replace").stdout
        rows = json.loads(got or "[]")
        kids, tree, todo = {}, [], [self.proc.pid]
        for r in rows:
            kids.setdefault(r["ParentProcessId"], []).append(r)
        by_pid = {r["ProcessId"]: r for r in rows}
        if self.proc.pid in by_pid:
            tree.append(by_pid[self.proc.pid])
        while todo:
            for r in kids.get(todo.pop(), []):
                tree.append(r)
                todo.append(r["ProcessId"])
        return tree

    def _sample(self) -> None:
        while self._sampling:
            try:
                total = sum((r.get("WorkingSetSize") or 0) for r in self._tree()) / 2**20
                if total > self.mem_peak_mb:
                    self.mem_peak_mb, self.mem_peak_at = total, time.strftime("%H:%M:%S")
            except Exception:  # noqa: BLE001 - a missed sample is not a failure
                pass
            time.sleep(1.5)

    def child(self, needle: str) -> int | None:
        for r in self._tree():
            if needle in (r.get("CommandLine") or ""):
                return r["ProcessId"]
        return None

    def sign_in(self) -> None:
        """Opens a session for an admin account on the copy and signs a token for it with this run's key."""
        from backend.auth_utils import create_access_token
        conn = psycopg2.connect(self.url)
        try:
            cur = conn.cursor()
            cur.execute("SELECT user_id, email, role, full_name FROM app.users WHERE role = 'admin' ORDER BY user_id LIMIT 1")
            user_id, email, role, name = cur.fetchone()
            sid = str(uuid.uuid4())
            cur.execute("INSERT INTO app.user_session (session_id, user_id, user_email, user_name, role, started_at, last_seen_at) "
                        "VALUES (%s, %s, %s, %s, %s, now(), now())", (sid, user_id, email, name, role))
            conn.commit()
        finally:
            conn.close()
        os.environ["JWT_SECRET_KEY"] = self.secret
        self.token = create_access_token(user_id=user_id, email=email, role=role, full_name=name or "", session_id=sid)
        say(f"signed in as admin user {user_id}")

    def call(self, method: str, path: str, body: dict | None = None, files: dict | None = None, fields: dict | None = None,
             label: str | None = None) -> tuple[int, dict]:
        headers = {"Authorization": f"Bearer {self.token}"}
        data = None
        if files is not None:
            boundary = uuid.uuid4().hex
            parts = []
            for k, v in (fields or {}).items():
                parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode())
            for k, p in files.items():
                parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"; filename="{Path(p).name}"\r\n'
                             f'Content-Type: text/csv\r\n\r\n'.encode() + Path(p).read_bytes() + b"\r\n")
            parts.append(f"--{boundary}--\r\n".encode())
            data = b"".join(parts)
            headers["Content-Type"] = f"multipart/form-data; boundary={boundary}"
        elif body is not None:
            data = json.dumps(body).encode()
            headers["Content-Type"] = "application/json"
        req = urllib.request.Request(self.base + path, data=data, method=method, headers=headers)
        t0 = time.monotonic()
        try:
            with urllib.request.urlopen(req, timeout=600) as r:
                code, raw = r.status, r.read()
        except urllib.error.HTTPError as e:
            code, raw = e.code, e.read()
        secs = time.monotonic() - t0
        try:
            out = json.loads(raw or b"{}")
        except ValueError:
            out = {"raw": raw[:300].decode("utf-8", "replace")}
        if label is not None or not path.startswith("/batch/job"):
            self.requests.append({"step": label, "method": method, "path": path.split("?")[0], "status": code, "seconds": round(secs, 2)})
        return code, out

    def wait_job(self, label: str, on_line=None) -> dict:
        t0 = time.monotonic()
        while True:
            code, job = self.call("GET", "/batch/job")
            if code != 200:
                raise SystemExit(f"GET /batch/job answered {code}: {job}")
            if on_line and on_line(job):
                return job
            if job["status"] != "running":
                job["wall_seconds"] = round(time.monotonic() - t0)
                return job
            time.sleep(2)


# ------------------------------------------------------------------------------------------------------------------------ the steps

def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--backup", required=True)
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--steps", choices=["all", "four"], default="all")
    ap.add_argument("--no-restore", action="store_true", help="reuse ssm_http_rehearsal as it is (it must be at the starting plan)")
    ap.add_argument("--no-pending-migrations", action="store_true", help="do not apply pending migrations to the copy (files and runs then stay on disk)")
    args = ap.parse_args()
    url = local_pg.local_url(db=DB)
    if "127.0.0.1" not in url or f"/{DB}" not in url:
        raise SystemExit(f"REFUSED: this rehearsal runs only on {DB} on 127.0.0.1")
    out = REPO / "local" / "http_rehearsal" / time.strftime("%Y%m%dT%H%M%S")
    out.mkdir(parents=True, exist_ok=True)
    pin_here(url, out / "egress_refused.log", out / "egress_processes.log")      # this process and every child: the copy only, the fence on
    attested = json.loads(PROOF.read_text(encoding="utf-8"))["steps"]

    if not args.no_restore:
        say(f"restoring {args.backup} into {DB}")
        t0 = time.monotonic()
        bad = local_pg.restore(Path(args.backup), db=DB)
        if bad:
            raise SystemExit(f"REFUSED: the restore does not match its manifest: {bad}")
        say(f"restored in {time.monotonic() - t0:.0f} s")
    if not args.no_pending_migrations:
        done = subprocess.run([sys.executable, "-m", "scripts.run_canonical_load", "--schema", "public", "--target-public", "--schema-only"], cwd=REPO,
                              env=mlr.child_env(url), capture_output=True, text=True, encoding="utf-8", errors="replace")
        applied = [ln.strip() for ln in done.stdout.splitlines() if ln.strip().startswith("applied ")]
        if done.returncode:
            raise SystemExit(f"the pending migrations did not apply: {done.stdout[-600:]} {done.stderr[-600:]}")
        say(f"pending migrations applied to the copy: {applied or 'none'}")
    files = {}
    for month in (MARCH, APRIL, MAY):
        f = REPO / "local" / "demo" / f"http_rehearsal_sales_{month}.csv"
        if subprocess.run([sys.executable, "-m", "scripts.make_demo_sales_file", "--month", month, "--out", str(f)], cwd=REPO,
                          env=mlr.child_env(url)).returncode:
            raise SystemExit(f"could not make the {month} file")
        files[month] = str(f)
    # March in two parts, its rows taken alternately; the second part is uploaded first (scripts/month_inputs.py sorts the combined rows by product).
    import csv
    with open(files[MARCH], newline="", encoding="utf-8") as fh:
        rows = list(csv.reader(fh))
    parts = []
    for i in (1, 2):
        part = REPO / "local" / "demo" / f"http_rehearsal_sales_{MARCH}_part{i}.csv"
        with open(part, "w", newline="", encoding="utf-8") as fh:
            csv.writer(fh).writerows([rows[0]] + rows[i::2])
        parts.append(str(part))
    uploads = {MARCH: [parts[1], parts[0]], APRIL: [files[APRIL]], MAY: [files[MAY]]}
    say(f"March is uploaded as {len(uploads[MARCH])} files ({', '.join(Path(x).name for x in uploads[MARCH])}), "
        f"{len(rows) - 1} rows in all; April and May as one file each")

    f0 = mlr.fingerprint_all(url)
    start = mlr.plan_of(url)
    start_plan = (start["plan"]["rows"], start["plan"]["pieces"])
    say(f"start: {start['newest_cycle']} {start_plan}; STATE.md says {mlr.START_PLAN}")
    if start_plan != mlr.START_PLAN:
        raise SystemExit("the copy does not start at the STATE.md plan")

    api = Api(url, args.port, out)
    api.start()
    api.sign_in()
    steps: dict[str, dict] = {}
    state = {"f": f0}

    def record(name: str, exact: bool, detail: dict) -> bool:
        steps[name] = {"exact": exact, **detail}
        say(f"{name}: {'EXACT' if exact else 'NOT EXACT'} {json.dumps(detail, default=str)[:700]}")
        (out / "steps.json").write_text(json.dumps(steps, indent=2, default=str), encoding="utf-8")
        return exact

    def upload_month(month: str, label: str) -> list[tuple[int, dict]]:
        """Upload files: one request per file, as the page sends them."""
        return [api.call("POST", "/batch/files", files={"file": f}, fields={"month": month, "kind": "sales"}, label=label) for f in uploads[month]]

    def http_load(name: str, month: str) -> tuple[bool, dict]:
        """The page's load: upload (one request per file), validate, checklist, run, poll. Returns (started and finished with exit 0, timings)."""
        t = {}
        answers = upload_month(month, name)
        t["upload"] = [{"status": c, "code": u.get("code"), "detail": u.get("detail"), "file": (u.get("file") or {}).get("name")} for c, u in answers]
        if any(c != 201 for c, _ in answers):
            return False, t
        t["files_listed"] = [f["name"] for f in api.call("GET", f"/batch/files?month={month}", label=name)[1].get("files", [])]
        code, val = api.call("POST", "/batch/validate", {"month": month}, label=name)
        t["validate"] = {"status": code}
        code, chk = api.call("GET", f"/batch/checklist?month={month}", label=name)
        t["checklist"] = {"status": code, "can_run": chk.get("can_run"), "waiting": (chk.get("decisions") or {}).get("unresolved")}
        code, run = api.call("POST", "/batch/run", {"month": month, "calendar_factor": "on", "accept_waiting": True}, label=name)
        t["run"] = {"status": code, "code": run.get("code"), "detail": run.get("detail")}
        if code != 202:
            return False, t
        job = api.wait_job(name)
        t["job"] = {"status": job["status"], "exit_code": job["exit_code"], "seconds": job["wall_seconds"], "failed_stage": job.get("failed_stage"),
                    "stages": [s.get("name") or s.get("key") for s in job.get("steps") or []],
                    "timing_totals": (job.get("timing") or {}).get("totals")}
        (out / f"timing_{name}.json").write_text(json.dumps(job.get("timing"), indent=2), encoding="utf-8")
        return job["status"] == "done", t

    def load(name: str, month: str) -> bool:
        before = state["f"]
        ok_http, t = http_load(name, month)
        after = mlr.fingerprint_all(url)
        changed = mlr.changed_tables(before, after)
        status = mlr.plan_of(url)
        entry = next((m for m in status["loaded"] if m["month"] == month), None)
        want = attested[name]
        ok = (ok_http and entry is not None and entry["state"] == "loaded" and not [x for x in mlr.MUST_HAVE_CHANGED if x not in changed]
              and status["plan"] == want["plan"] and len(changed) == want["tables_changed"] and status["newest_cycle"] == want["newest_cycle"])
        state["f"] = after
        state[name] = after
        return record(name, ok, {"http": t, "tables_changed": len(changed), "attested_tables_changed": want["tables_changed"],
                                 "loaded": [m["month"] for m in status["loaded"]], "plan": status["plan"], "attested_plan": want["plan"],
                                 "newest_cycle": status["newest_cycle"]})

    def rollback(name: str, month: str, expect: dict, expect_plan: tuple | None = None) -> bool:
        code, body = api.call("POST", "/batch/rollback", {"month": month, "confirm": True}, label=name)
        job = api.wait_job(name) if code == 202 else {"status": "not started", "exit_code": None, "wall_seconds": 0}
        after = mlr.fingerprint_all(url)
        diff = mlr.differences(expect, after)
        status = mlr.plan_of(url)
        want = attested[name]
        plan_ok = status["plan"] == want["plan"] and (expect_plan is None or (status["plan"]["rows"], status["plan"]["pieces"]) == expect_plan)
        ok = code == 202 and job["status"] == "done" and not diff and plan_ok and [m["month"] for m in status["loaded"]] == want["loaded_after"]
        state["f"] = after
        return record(name, ok, {"http": {"rollback": code, "also_removes": body.get("also_removes"), "job": job["status"], "seconds": job["wall_seconds"]},
                                 "differences": diff[:8], "plan": status["plan"], "attested_plan": want["plan"],
                                 "loaded_after": [m["month"] for m in status["loaded"]]})

    def third() -> bool:
        """May over HTTP: the upload is refused (no stock count to open the plan from) before anything is written."""
        (code, up), = upload_month(MAY, "third_month_refused")
        after = mlr.fingerprint_all(url)
        diff = mlr.differences(state["f"], after)
        months = [m["month"] for m in mlr.plan_of(url)["loaded"]]
        said = up.get("detail") or ""
        exact = code in (409, 422) and not diff and months == [MARCH, APRIL] and "stock count" in said
        return record("third_month_refused_before_anything_changes", exact, {"upload_status": code, "code": up.get("code"), "said": said[:220],
                                                                            "differences": diff[:8], "loaded_after": months})

    def crash() -> bool:
        """A load killed during the ABC: the month reads 'taken', April is refused until it is settled, and the rollback restores F0 exactly."""
        upload_month(MARCH, "crash")
        api.call("POST", "/batch/validate", {"month": MARCH}, label="crash")
        code, run = api.call("POST", "/batch/run", {"month": MARCH, "calendar_factor": "on", "accept_waiting": True}, label="crash")
        if code != 202:
            return record("crash_mid_run_then_rollback", False, {"run": code, "detail": run.get("detail")})
        job_id = api.call("GET", "/batch/job")[1]["id"]
        log = LOGS / f"{job_id}_plan.log"
        reached = False
        deadline = time.monotonic() + 900
        while time.monotonic() < deadline:
            text = log.read_text(encoding="utf-8", errors="replace") if log.is_file() else ""
            if "[abc] running" in text:
                reached = True
                break
            if api.call("GET", "/batch/job")[1]["status"] != "running":
                break
            time.sleep(0.5)
        pid = api.child("scripts.demo_session load")
        if pid:
            subprocess.run(["taskkill", "/PID", str(pid), "/T", "/F"], capture_output=True)
        job = api.wait_job("crash")
        status = mlr.plan_of(url)
        unfinished = [(m["month"], m["state"]) for m in status["loaded"]]
        (code_apr, up_apr), = upload_month(APRIL, "crash")
        said = up_apr.get("detail") or ""
        rb_code, _ = api.call("POST", "/batch/rollback", {"month": MARCH, "confirm": True}, label="crash")
        rb = api.wait_job("crash") if rb_code == 202 else {"status": "not started"}
        after = mlr.fingerprint_all(url)
        diff = mlr.differences(f0, after)
        final = mlr.plan_of(url)
        exact = (reached and bool(pid) and job["status"] == "failed" and unfinished == [(MARCH, "taken")] and "has not finished" in said and rb_code == 202
                 and rb["status"] == "done" and not diff and not final["loaded"] and (final["plan"]["rows"], final["plan"]["pieces"]) == mlr.START_PLAN)
        state["f"] = after
        return record("crash_mid_run_then_rollback", exact, {"reached_abc": reached, "killed_pid": bool(pid), "job_after_kill": job["status"],
                                                              "state_after_crash": unfinished, "april_upload": code_apr, "april_said": said[:180],
                                                              "rollback": rb_code, "differences": diff[:8], "plan": final["plan"]})

    sequence = [
        lambda: load("load_first", MARCH),
        lambda: load("load_second", APRIL),
        lambda: rollback("rollback_second", APRIL, state["load_first"]),
        lambda: rollback("rollback_first", MARCH, f0, mlr.START_PLAN),
    ]
    if args.steps == "all":
        sequence += [
            lambda: load("load_first_again", MARCH),
            lambda: load("load_second_again", APRIL),
            lambda: rollback("rollback_first_with_second_loaded", MARCH, f0, mlr.START_PLAN),
            crash,
            lambda: load("load_first_third", MARCH),
            lambda: load("load_second_third", APRIL),
            third,
        ]
    ok = True
    try:
        for step in sequence:
            if not step():
                ok = False
                say("STOPPED at the first inexact step.")
                break
    finally:
        for path, name in (("/batch/runs?limit=50", "runs.json"), (f"/batch/files?month={MARCH}", f"files_{MARCH}.json"),
                           (f"/batch/files?month={APRIL}", f"files_{APRIL}.json")):
            try:
                (out / name).write_text(json.dumps(api.call("GET", path, label="evidence")[1], indent=2), encoding="utf-8")
            except Exception as exc:  # noqa: BLE001 - evidence only; the steps above are the result
                say(f"could not save {name}: {exc}")
        api.stop()
        refused = fence_attempts(out / "egress_refused.log")
        summary = {"database": f"127.0.0.1/{DB}", "backup": Path(args.backup).name, "exact": sum(1 for s in steps.values() if s["exact"]),
                   "march_uploaded_as": [Path(x).name for x in uploads[MARCH]], "pending_migrations_applied": not args.no_pending_migrations,
                   "connections_refused_by_the_fence": refused,
                   "of": len(sequence), "steps": steps, "requests": api.requests,
                   "longest_request": max(api.requests, key=lambda r: r["seconds"]) if api.requests else None,
                   "memory_peak_mb_windows_working_set": round(api.mem_peak_mb, 1), "memory_peak_at": api.mem_peak_at}
        (out / "summary.json").write_text(json.dumps(summary, indent=2, default=str), encoding="utf-8")
        say(f"fence: {len(refused)} connection(s) beyond this machine refused")
        say(f"{summary['exact']} of {summary['of']} steps exact; longest request {summary['longest_request']}; "
            f"peak working set of the API tree {summary['memory_peak_mb_windows_working_set']} MB; evidence {out}")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
