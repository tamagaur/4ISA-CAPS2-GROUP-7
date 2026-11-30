"""
backend.month_store - where a month's uploaded files wait for Run analytics, and where each run's stage timing is kept (2026-11-30).

Two places, one interface:
  DATABASE   public.month_upload (the files, their bytes and their last check) and public.batch_run (one row per load or rollback, with its stage
             table), migration 0082. A file uploaded on Monday is still there on Friday whatever the server did in between. Used once both tables exist.
  SERVER DISK  the fallback while 0082 is not applied: local/monthly_batch/uploads/<month>/<kind>/<name> (the layout the page used before), a
             sidecar per file under <month>/.meta/, and local/monthly_batch/runs/<job id>.json. Render empties this disk on every restart or redeploy,
             so the API says which place is in use ("storage") and the page says what that means.
Both are left alone by a month's rollback: the files were uploaded by a person, and a run's timing is a record of what happened
(scripts/demo_revert.EXCLUDED_TABLES names the two tables). A file is replaced by uploading one with the same name, or removed by hand; nothing
else deletes it.

Every value is bound as a parameter, timestamps travel as ISO text and the checks as JSON text, so the same SQL runs on Postgres and on the SQLite
the tests use (tests/backend/test_month_store.py); tests/backend/test_month_store.py also holds the migration's columns equal to the ones used here.
"""
from __future__ import annotations

import hashlib
import json
import re
import shutil
import time
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import text

UPLOAD_TABLE = "month_upload"
RUN_TABLE = "batch_run"
UPLOAD_COLUMNS = ("upload_key", "month", "kind", "file_name", "n_bytes", "sha256", "content", "uploaded_at", "uploaded_by", "check_json")
RUN_COLUMNS = ("run_id", "kind", "month", "status", "exit_code", "started_at", "finished_at", "total_seconds", "started_by", "stages_json", "recorded_at")
_PRESENT: dict = {"at": 0.0, "value": None}
PRESENT_TTL_S = 60          # how long the answer "are the tables there" is kept: a migration applied while the server runs is seen within a minute


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def sha256_of(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()


def _iso(value) -> str | None:
    if value is None:
        return None
    return value.isoformat() if isinstance(value, datetime) else str(value)


def _json(value) -> dict:
    if value is None:
        return {}
    if isinstance(value, dict):
        return value
    try:
        return json.loads(value)
    except (TypeError, ValueError):
        return {}


def file_entry(file_id: str, month: str, kind: str, name: str, n_bytes: int, sha256: str, uploaded_at, uploaded_by, check) -> dict:
    return {"id": str(file_id), "month": month, "kind": kind, "name": name, "bytes": int(n_bytes or 0), "sha256": sha256,
            "uploaded_at": _iso(uploaded_at), "uploaded_by": uploaded_by, "check": _json(check)}


class DiskStore:
    name = "server_disk"
    durable = False

    def __init__(self, uploads: Path, runs: Path, inputs: Path) -> None:
        self.uploads, self.runs_dir, self.inputs = Path(uploads), Path(runs), Path(inputs)

    def _folder(self, month: str, kind: str) -> Path:
        return self.uploads / month / kind

    def _meta(self, month: str, kind: str, name: str) -> Path:
        return self.uploads / month / ".meta" / kind / f"{name}.json"

    def files(self, month: str, kind: str | None = None) -> list[dict]:
        out = []
        base = self.uploads / month
        kinds = [kind] if kind else sorted(p.name for p in base.iterdir() if p.is_dir() and not p.name.startswith(".")) if base.is_dir() else []
        for k in kinds:
            folder = self._folder(month, k)
            for path in sorted(folder.iterdir()) if folder.is_dir() else []:
                if not path.is_file():
                    continue
                # A file with no sidecar was kept by the single-file upload before 2026-11-30, which kept a file only once its check passed.
                meta = {"check": {"ok": True, "legacy": True, "message": "accepted when it was uploaded, before files were listed one by one"}}
                if self._meta(month, k, path.name).is_file():
                    meta = _json(self._meta(month, k, path.name).read_text(encoding="utf-8"))
                stat = path.stat()
                out.append(file_entry(f"{k}/{path.name}", month, k, path.name, stat.st_size, meta.get("sha256") or _sha_file(path),
                                      meta.get("uploaded_at") or datetime.fromtimestamp(stat.st_mtime, timezone.utc).isoformat(timespec="seconds"),
                                      meta.get("uploaded_by"), meta.get("check")))
        return out

    def add(self, month: str, kind: str, name: str, held: Path, sha256: str, check: dict, by: str | None) -> dict:
        folder = self._folder(month, kind)
        folder.mkdir(parents=True, exist_ok=True)
        target = folder / name
        held.replace(target)
        meta = {"sha256": sha256, "uploaded_at": now_iso(), "uploaded_by": by, "check": check}
        self._meta(month, kind, name).parent.mkdir(parents=True, exist_ok=True)
        self._meta(month, kind, name).write_text(json.dumps(meta), encoding="utf-8")
        return file_entry(f"{kind}/{name}", month, kind, name, target.stat().st_size, sha256, meta["uploaded_at"], by, check)

    def remove(self, month: str, file_id: str) -> dict | None:
        kind, _, name = str(file_id).partition("/")
        target = self._folder(month, kind) / name
        if not name or not target.is_file() or target.parent != self._folder(month, kind):
            return None
        entry = next((f for f in self.files(month, kind) if f["name"] == name), None)
        target.unlink()
        self._meta(month, kind, name).unlink(missing_ok=True)
        return entry

    def set_check(self, month: str, file_id: str, check: dict) -> None:
        kind, _, name = str(file_id).partition("/")
        meta_path = self._meta(month, kind, name)
        meta = _json(meta_path.read_text(encoding="utf-8")) if meta_path.is_file() else {}
        meta["check"] = check
        meta_path.parent.mkdir(parents=True, exist_ok=True)
        meta_path.write_text(json.dumps(meta), encoding="utf-8")

    def paths(self, month: str, kind: str) -> list[Path]:
        """The files as they are on disk, in name order: the load reads them where they are."""
        folder = self._folder(month, kind)
        return [p for p in sorted(folder.iterdir()) if p.is_file()] if folder.is_dir() else []

    def save_run(self, record: dict) -> None:
        self.runs_dir.mkdir(parents=True, exist_ok=True)
        (self.runs_dir / f"{_safe(record['run_id'])}.json").write_text(json.dumps({**record, "recorded_at": now_iso()}, default=str), encoding="utf-8")

    def runs(self, limit: int = 10) -> list[dict]:
        if not self.runs_dir.is_dir():
            return []
        found = [_json(p.read_text(encoding="utf-8")) for p in self.runs_dir.glob("*.json")]
        return sorted((r for r in found if r.get("run_id")), key=lambda r: r.get("started_at") or "", reverse=True)[:limit]


class DbStore:
    name = "database"
    durable = True

    def __init__(self, engine, inputs: Path) -> None:
        self.engine, self.inputs = engine, Path(inputs)

    @staticmethod
    def present(engine) -> bool:
        with engine.connect() as conn:
            if engine.dialect.name == "sqlite":
                names = {r[0] for r in conn.execute(text("SELECT name FROM sqlite_master WHERE type = 'table'"))}
                return {UPLOAD_TABLE, RUN_TABLE} <= names
            return bool(conn.execute(text(f"SELECT to_regclass('public.{UPLOAD_TABLE}') IS NOT NULL AND to_regclass('public.{RUN_TABLE}') IS NOT NULL")).scalar())

    def files(self, month: str, kind: str | None = None) -> list[dict]:
        sql = (f"SELECT upload_key, month, kind, file_name, n_bytes, sha256, uploaded_at, uploaded_by, check_json FROM {UPLOAD_TABLE} "
               "WHERE month = :month" + (" AND kind = :kind" if kind else "") + " ORDER BY kind, file_name")
        with self.engine.connect() as conn:
            rows = conn.execute(text(sql), {"month": month, "kind": kind}).all()
        return [file_entry(r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8]) for r in rows]

    def add(self, month: str, kind: str, name: str, held: Path, sha256: str, check: dict, by: str | None) -> dict:
        content = Path(held).read_bytes()
        at = now_iso()
        with self.engine.begin() as conn:
            conn.execute(text(f"DELETE FROM {UPLOAD_TABLE} WHERE month = :month AND kind = :kind AND file_name = :name"),
                         {"month": month, "kind": kind, "name": name})
            key = conn.execute(text(f"INSERT INTO {UPLOAD_TABLE} (month, kind, file_name, n_bytes, sha256, content, uploaded_at, uploaded_by, check_json) "
                                    "VALUES (:month, :kind, :name, :n, :sha, :content, :at, :by, :check) RETURNING upload_key"),
                               {"month": month, "kind": kind, "name": name, "n": len(content), "sha": sha256, "content": content, "at": at, "by": by,
                                "check": json.dumps(check, default=str)}).scalar()
        Path(held).unlink(missing_ok=True)
        return file_entry(key, month, kind, name, len(content), sha256, at, by, check)

    def remove(self, month: str, file_id: str) -> dict | None:
        if not str(file_id).isdigit():
            return None
        entry = next((f for f in self.files(month) if f["id"] == str(file_id)), None)
        if entry is None:
            return None
        with self.engine.begin() as conn:
            conn.execute(text(f"DELETE FROM {UPLOAD_TABLE} WHERE upload_key = :key AND month = :month"), {"key": int(file_id), "month": month})
        return entry

    def set_check(self, month: str, file_id: str, check: dict) -> None:
        with self.engine.begin() as conn:
            conn.execute(text(f"UPDATE {UPLOAD_TABLE} SET check_json = :check WHERE upload_key = :key AND month = :month"),
                         {"check": json.dumps(check, default=str), "key": int(file_id), "month": month})

    def paths(self, month: str, kind: str) -> list[Path]:
        """The files written out to a fresh folder under their own names, in name order, for the load to read. The bytes are the uploaded bytes."""
        with self.engine.connect() as conn:
            rows = conn.execute(text(f"SELECT file_name, content FROM {UPLOAD_TABLE} WHERE month = :month AND kind = :kind ORDER BY file_name"),
                                {"month": month, "kind": kind}).all()
        folder = self.inputs / month / kind
        shutil.rmtree(folder, ignore_errors=True)
        folder.mkdir(parents=True)
        out = []
        for name, content in rows:
            path = folder / name
            path.write_bytes(bytes(content))
            out.append(path)
        return out

    def save_run(self, record: dict) -> None:
        values = {c: record.get(c) for c in RUN_COLUMNS if c not in ("stages_json", "recorded_at")}
        values.update(stages_json=json.dumps(record.get("timing") or {}, default=str), recorded_at=now_iso())
        cols = ", ".join(values)
        updates = ", ".join(f"{c} = excluded.{c}" for c in values if c != "run_id")
        with self.engine.begin() as conn:
            conn.execute(text(f"INSERT INTO {RUN_TABLE} ({cols}) VALUES ({', '.join(':' + c for c in values)}) ON CONFLICT (run_id) DO UPDATE SET {updates}"),
                         values)

    def runs(self, limit: int = 10) -> list[dict]:
        with self.engine.connect() as conn:
            rows = conn.execute(text(f"SELECT {', '.join(RUN_COLUMNS)} FROM {RUN_TABLE} ORDER BY started_at DESC LIMIT :n"), {"n": int(limit)}).mappings().all()
        out = []
        for r in rows:
            rec = {c: (_iso(r[c]) if c.endswith("_at") else r[c]) for c in RUN_COLUMNS if c != "stages_json"}
            rec["total_seconds"] = None if r["total_seconds"] is None else float(r["total_seconds"])
            rec["timing"] = _json(r["stages_json"])
            out.append(rec)
        return out


def _sha_file(path: Path) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _safe(run_id: str) -> str:
    return re.sub(r"[^A-Za-z0-9_-]", "_", str(run_id))


def tables_present(engine_factory) -> bool:
    """Whether migration 0082's two tables exist, asked at most once a minute. A database that cannot be asked counts as no (the disk is used)."""
    if _PRESENT["value"] is not None and time.monotonic() - _PRESENT["at"] < PRESENT_TTL_S:
        return _PRESENT["value"]
    try:
        value = DbStore.present(engine_factory())
    except Exception:  # noqa: BLE001 - the page keeps working on the disk; the answer names the storage in use
        value = False
    _PRESENT.update(at=time.monotonic(), value=value)
    return value
