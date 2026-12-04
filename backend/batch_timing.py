"""
backend.batch_timing - the stage table of one month load: when each stage started and ended, and how long it took (2026-11-30).

The load prints a line per stage event (analytics/stage_clock.py, switched on by the API for the jobs it starts); the job keeps those lines apart from
the output it shows (backend/routers/monthly_batch.Job) and this module turns them into rows. Pure: no database, no file, no clock of its own.

THE ROWS. Top-level stages run one after another; a sub-stage is placed under the top-level stage whose span holds its start, so a stage that runs
in another process (the forecast's database write, XGBoost inside the forecast) still lands under the step that ran it. A key seen more than once
under one parent (the LP solve of two cycles) is one row: first start, last end, the seconds summed, and the count.
  XGBoost is many short calls spread through the forecast: its row's start and end are the first and the last call, and its seconds are the time
  spent INSIDE XGBoost, summed, which is shorter than end minus start.
THE TOTALS. total = job start to job end (the API's own clock). Database writes = every write stage summed (rollback point, accepted orders, sales
rows, classification rows, forecast rows, plan rows). Summary tables = every refresh summed (the forecast, the LP and the end of the run each
refresh them). Not in any stage = total minus the top-level stages: process start-up, the reads between stages.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from statistics import median

from analytics.stage_clock import MARK   # a constant only: the API never runs a step through this import

# key: (label, kind). kind "write" counts toward Database writes, "summary" toward Summary tables.
LABELS: dict[str, tuple[str, str | None]] = {
    "check_before_run": ("Validation: checks before the run", None),
    "validation": ("Validation: the load reads and checks the file", None),
    "rollback_point": ("Database writes: rollback point", "write"),
    "accept_orders": ("Database writes: waiting orders accepted", "write"),
    "sales_rows": ("Database writes: sales rows", "write"),
    "abc": ("Classification (ABC)", None),
    "abc_write": ("Database writes: classification rows", "write"),
    "forecast": ("Forecast", None),
    "other_models": ("Other models (SKU Forecast switch)", None),
    "xgboost": ("XGBoost (time inside training and prediction)", None),
    "forecast_write": ("Database writes: forecast rows", "write"),
    "lp": ("Order plan (LP step)", None),
    "safety_stock": ("Safety stock inputs and opening stock, per product", None),
    "lp_solve": ("LP solve and case-pack rounding", None),
    "lp_write": ("Database writes: plan rows", "write"),
    "summary_tables": ("Summary tables refreshed", "summary"),
    "review": ("Review of the new plan", None),
    "load": ("Loading the files", None),
    # A rollback's four checks (2026-12-03): a failed rollback's table says which one failed.
    "rollback_restore": ("Rollback 1/4: tables, views and functions put back", "write"),
    "rollback_plan_check": ("Rollback 2/4: plan equals the one before the load", None),
    "rollback_pins_check": ("Rollback 3/4: pinned figures reproduce", None),
    "rollback_drop_point": ("Database writes: rollback point dropped", "write"),
}
TOP_LEVEL = ("check_before_run", "validation", "rollback_point", "accept_orders", "sales_rows", "load", "abc", "forecast", "other_models", "lp", "review",
             "rollback_restore", "rollback_plan_check", "rollback_pins_check", "rollback_drop_point")


def parse_mark(line: str) -> dict | None:
    """The event carried by one output line, or None. The marker may follow a prefix (the forecast labels its lines on the practice copy)."""
    at = line.find(MARK)
    if at < 0:
        return None
    try:
        event = json.loads(line[at + len(MARK):])
    except ValueError:
        return None
    return event if isinstance(event, dict) and event.get("k") and event.get("e") in ("start", "end", "span") else None


def _iso(t: float | None) -> str | None:
    return None if t is None else datetime.fromtimestamp(t, timezone.utc).isoformat(timespec="milliseconds")


def _epoch(value) -> float | None:
    if value is None:
        return None
    if isinstance(value, (int, float)):
        return float(value)
    try:
        return datetime.fromisoformat(str(value)).timestamp()
    except ValueError:
        return None


def intervals(events: list[dict], now: float | None = None, finished: bool = False) -> list[dict]:
    """Each stage occurrence as {key, kind, start, end, seconds, ok, running}. A start with no end is running (or stopped, once the job ended:
    `now` is then the job's end, and the occurrence says ok False)."""
    open_: dict[tuple, dict] = {}
    out: list[dict] = []
    for ev in sorted(events, key=lambda e: e.get("t") or e.get("start") or 0):
        key = ev["k"]
        if ev["e"] == "span":
            out.append({"key": key, "kind": ev.get("kind"), "start": ev.get("start"), "end": ev.get("end"), "seconds": float(ev.get("s") or 0),
                        "count": int(ev.get("n") or 1), "ok": True, "running": False})
        elif ev["e"] == "start":
            open_[(ev.get("p"), key)] = ev
        else:
            begun = open_.pop((ev.get("p"), key), None)
            if begun is not None:
                out.append({"key": key, "kind": begun.get("kind"), "start": begun["t"], "end": ev["t"], "seconds": ev["t"] - begun["t"], "count": 1,
                            "ok": bool(ev.get("ok", True)), "running": False})
    for begun in open_.values():
        stop = now if now is not None else begun["t"]
        out.append({"key": begun["k"], "kind": begun.get("kind"), "start": begun["t"], "end": None, "seconds": max(stop - begun["t"], 0.0), "count": 1,
                    "ok": False, "running": not finished})
    return out


def _merge(rows: list[dict]) -> dict:
    first = min(rows, key=lambda r: r["start"] or 0)
    ends = [r["end"] for r in rows if r["end"] is not None]
    return {**first, "end": max(ends) if ends and all(r["end"] is not None for r in rows) else None, "seconds": sum(r["seconds"] for r in rows),
            "count": sum(r["count"] for r in rows), "ok": all(r["ok"] for r in rows), "running": any(r["running"] for r in rows)}


def build(events: list[dict], started_at=None, finished_at=None, now: float | None = None) -> dict:
    """The stage table: {"rows": [...], "totals": {...}}. started_at / finished_at are the job's (ISO text or epoch seconds); `now` stands in for an
    unfinished job's end (the API passes its clock), so a running stage shows how long it has run so far."""
    start, finish = _epoch(started_at), _epoch(finished_at)
    occurrences = intervals(events, finish if finish is not None else now, finished=finish is not None)
    tops = [o for o in occurrences if o["key"] in TOP_LEVEL]
    subs = [o for o in occurrences if o["key"] not in TOP_LEVEL]

    def parent_of(o):
        for t in tops:
            t_end = t["end"] if t["end"] is not None else float("inf")
            if t["start"] is not None and o["start"] is not None and t["start"] <= o["start"] < t_end and t["key"] != o["key"]:
                return t["key"]
        return None

    groups: dict[tuple, list[dict]] = {}
    order: list[tuple] = []
    for o in sorted(tops, key=lambda r: r["start"] or 0):
        k = (o["key"], None)
        if k not in groups:
            order.append(k)
        groups.setdefault(k, []).append(o)
    for o in sorted(subs, key=lambda r: r["start"] or 0):
        parent = parent_of(o)
        k = (o["key"], parent)
        if parent is None and k not in groups:
            order.append(k)
        groups.setdefault(k, []).append(o)
    order.sort(key=lambda k: min((o["start"] or 0) for o in groups[k]))
    rows: list[dict] = []
    for k in order:
        rows.append(_row(k, groups[k], level=0))
        for sk in [g for g in groups if g[1] == k[0]]:
            rows.append(_row(sk, groups[sk], level=1))
    writes = sum(o["seconds"] for o in occurrences if (o.get("kind") or LABELS.get(o["key"], ("", None))[1]) == "write")
    summary = sum(o["seconds"] for o in occurrences if o["key"] == "summary_tables")
    end_t = finish if finish is not None else now
    total = (end_t - start) if (start is not None and end_t is not None) else None
    top_seconds = sum(r["seconds"] for r in rows if r["level"] == 0)
    return {"rows": rows, "totals": {
        "total_seconds": None if total is None else round(total, 3),
        "database_writes_seconds": round(writes, 3),
        "summary_tables_seconds": round(summary, 3),
        "not_in_a_stage_seconds": None if total is None else round(max(total - top_seconds, 0.0), 3),
        "finished": finish is not None,
    }}


def _row(k: tuple, occurrences: list[dict], level: int) -> dict:
    merged = _merge(occurrences)
    key, parent = k
    label, kind = LABELS.get(key, (key.replace("_", " ").capitalize(), None))
    return {"key": key, "parent": parent, "level": level, "label": label, "kind": merged.get("kind") or kind,
            "started_at": _iso(merged["start"]), "finished_at": _iso(merged["end"]), "seconds": round(merged["seconds"], 3),
            "count": merged["count"], "state": "running" if merged["running"] else ("done" if merged["ok"] else "stopped")}


# -- What a load usually takes (2026-12-02, Kelvin's brief: the Data Management timer) ------------------------------------------------------
# Only from THIS deployment's own run records (backend/month_store: the database's batch_run table, or this server's disk), so a rehearsal on a
# copy or a run on another machine never sets the expectation. Only completed loads count: a load that stopped, a rollback, or a run whose total
# was not recorded does not. With none, there is no "usually": the page shows elapsed time only.
TYPICAL_FROM_RUNS = 20


def _top_seconds(run: dict) -> dict[str, float]:
    out: dict[str, float] = {}
    for row in ((run.get("timing") or {}).get("rows") or []):
        if row.get("level") == 0 and row.get("seconds") is not None:
            out[row["key"]] = out.get(row["key"], 0.0) + float(row["seconds"])
    return out


# A full load writes the month's sales rows (stage sales_rows on live, load on the local copy). A resume picks up a load that stopped after them
# (2026-12-03: live's 1 min 47 s resume of the March load, which counted as a full load in "Usually"), so it has neither. A run with no stage
# table at all (recorded before the stage clock) is not judged a resume.
LOAD_STAGES = ("sales_rows", "load")


def is_resume(run: dict) -> bool:
    if run.get("kind") != "plan":
        return False
    tops = _top_seconds(run)
    return bool(tops) and not any(key in tops for key in LOAD_STAGES)


def with_resume_flags(runs: list[dict]) -> list[dict]:
    """Each run with `resumed` (is_resume), for the page's Earlier loads."""
    return [{**r, "resumed": is_resume(r)} for r in runs]


def typical(runs: list[dict]) -> dict:
    """{"runs": N, "total_seconds": median or None, "stages": {top-level key: median seconds}, "basis": words}. The median of the completed
    loads among `runs` (the newest TYPICAL_FROM_RUNS); a stage's median is over the completed loads that reached it. A resume is not a load."""
    done = [r for r in runs if r.get("kind") == "plan" and r.get("status") == "done" and r.get("total_seconds") is not None
            and not is_resume(r)]
    done = sorted(done, key=lambda r: r.get("started_at") or "", reverse=True)[:TYPICAL_FROM_RUNS]
    if not done:
        return {"runs": 0, "total_seconds": None, "stages": {},
                "basis": "No completed load on this deployment yet, so there is no usual time: elapsed time only."}
    per_stage: dict[str, list[float]] = {}
    for run in done:
        for key, seconds in _top_seconds(run).items():
            per_stage.setdefault(key, []).append(seconds)
    return {"runs": len(done), "total_seconds": round(median(float(r["total_seconds"]) for r in done), 1),
            "stages": {k: round(median(v), 1) for k, v in per_stage.items()},
            "basis": f"The median of the {len(done)} completed load{'s' if len(done) != 1 else ''} recorded on this deployment."}
