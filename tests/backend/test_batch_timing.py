"""The stage table of a month load (backend/batch_timing.py, 2026-11-30): stages from several processes put in order and under the step that ran
them, XGBoost's summed seconds, the database-write and summary-table totals, and a stage still running."""
from __future__ import annotations

import json
from statistics import median

from analytics.stage_clock import MARK
from backend import batch_timing as bt


def ev(e, k, t, p=1, **kw):
    return {"e": e, "k": k, "t": t, "p": p, **kw}


def load_events():
    """A load as its processes would print it: times in seconds from 1000."""
    return [
        ev("start", "check_before_run", 1000, p="api"), ev("end", "check_before_run", 1002, p="api"),
        ev("start", "validation", 1003), ev("end", "validation", 1005),
        ev("start", "rollback_point", 1005, kind="write"), ev("end", "rollback_point", 1020),
        ev("start", "accept_orders", 1020, kind="write"), ev("end", "accept_orders", 1024),
        ev("start", "sales_rows", 1024, kind="write"), ev("end", "sales_rows", 1025),
        ev("start", "abc", 1026, p=2), ev("start", "abc_write", 1030, p=3, kind="write"), ev("end", "abc_write", 1031, p=3), ev("end", "abc", 1032, p=2),
        ev("start", "forecast", 1032, p=2),
        {"e": "span", "k": "xgboost", "start": 1040, "end": 1090, "s": 31.5, "n": 400, "p": 4},
        ev("start", "forecast_write", 1091, p=4, kind="write"), ev("end", "forecast_write", 1095, p=4),
        ev("start", "summary_tables", 1095, p=4, kind="summary"), ev("end", "summary_tables", 1105, p=4),
        ev("end", "forecast", 1106, p=2),
        ev("start", "lp", 1106, p=2), ev("start", "safety_stock", 1110, p=5), ev("end", "safety_stock", 1112, p=5),
        ev("start", "lp_solve", 1112, p=5), ev("end", "lp_solve", 1114, p=5),
        ev("start", "lp_write", 1114, p=5, kind="write"), ev("end", "lp_write", 1116, p=5),
        ev("start", "summary_tables", 1116, p=5, kind="summary"), ev("end", "summary_tables", 1126, p=5),
        ev("end", "lp", 1127, p=2),
        ev("start", "summary_tables", 1127, p=2, kind="summary"), ev("end", "summary_tables", 1137, p=2),
        ev("start", "review", 1137, p=2), ev("end", "review", 1139, p=2),
    ]


def test_every_stage_of_a_load_is_a_row_in_order_with_its_substages_under_the_step_that_ran_them():
    table = bt.build(load_events(), started_at=1000, finished_at=1140)
    rows = [(r["level"], r["key"], r["parent"]) for r in table["rows"]]
    assert rows == [
        (0, "check_before_run", None), (0, "validation", None), (0, "rollback_point", None), (0, "accept_orders", None), (0, "sales_rows", None),
        (0, "abc", None), (1, "abc_write", "abc"),
        (0, "forecast", None), (1, "xgboost", "forecast"), (1, "forecast_write", "forecast"), (1, "summary_tables", "forecast"),
        (0, "lp", None), (1, "safety_stock", "lp"), (1, "lp_solve", "lp"), (1, "lp_write", "lp"), (1, "summary_tables", "lp"),
        (0, "summary_tables", None), (0, "review", None),
    ]
    by = {(r["key"], r["parent"]): r for r in table["rows"]}
    assert by[("forecast", None)]["seconds"] == 74 and by[("rollback_point", None)]["seconds"] == 15
    assert all(r["state"] == "done" and r["started_at"] and r["finished_at"] for r in table["rows"])


def test_xgboost_reports_the_time_spent_inside_it_not_its_first_to_last_call():
    row = next(r for r in bt.build(load_events(), 1000, 1140)["rows"] if r["key"] == "xgboost")
    assert row["seconds"] == 31.5 and row["count"] == 400
    assert row["started_at"].startswith("1970-01-01T00:17:20") and row["finished_at"].startswith("1970-01-01T00:18:10")


def test_the_totals_are_the_job_span_every_write_summed_every_refresh_summed_and_what_no_stage_covers():
    totals = bt.build(load_events(), started_at=1000, finished_at=1140)["totals"]
    assert totals["total_seconds"] == 140
    assert totals["database_writes_seconds"] == 15 + 4 + 1 + 1 + 4 + 2      # rollback point, orders, sales, ABC, forecast, plan
    assert totals["summary_tables_seconds"] == 30
    tops = 2 + 2 + 15 + 4 + 1 + 6 + 74 + 21 + 10 + 2
    assert totals["not_in_a_stage_seconds"] == 140 - tops and totals["finished"] is True


def test_a_stage_still_running_shows_how_long_so_far_and_a_stage_that_never_ended_after_the_job_did_is_stopped():
    events = [ev("start", "validation", 1000), ev("end", "validation", 1001), ev("start", "forecast", 1001, p=2)]
    running = bt.build(events, started_at=1000, now=1031)
    forecast = next(r for r in running["rows"] if r["key"] == "forecast")
    assert forecast["state"] == "running" and forecast["seconds"] == 30 and forecast["finished_at"] is None
    assert running["totals"]["finished"] is False and running["totals"]["total_seconds"] == 31
    stopped = next(r for r in bt.build(events, started_at=1000, finished_at=1050)["rows"] if r["key"] == "forecast")
    assert stopped["state"] == "stopped" and stopped["seconds"] == 49 and stopped["finished_at"] is None   # open at the job's end


def test_a_key_seen_twice_under_one_step_is_one_row_with_the_seconds_summed():
    events = [ev("start", "lp", 0, p=1), ev("start", "lp_solve", 1, p=2), ev("end", "lp_solve", 3, p=2),
              ev("start", "lp_solve", 4, p=2), ev("end", "lp_solve", 9, p=2), ev("end", "lp", 10, p=1)]
    solve = next(r for r in bt.build(events, 0, 10)["rows"] if r["key"] == "lp_solve")
    assert solve["seconds"] == 7 and solve["count"] == 2


def test_a_marker_line_is_read_even_behind_a_prefix_and_anything_else_is_not_a_marker():
    line = "[computed on generated sales] " + MARK + json.dumps(ev("start", "forecast_write", 5.0, kind="write"))
    assert bt.parse_mark(line)["k"] == "forecast_write"
    assert bt.parse_mark("[abc] running") is None
    assert bt.parse_mark(MARK + "{not json") is None
    assert bt.parse_mark(MARK + json.dumps({"e": "start"})) is None


def test_the_job_start_and_end_may_be_iso_text():
    table = bt.build([ev("start", "abc", 1_700_000_001.0), ev("end", "abc", 1_700_000_011.0)],
                     started_at="2023-11-14T22:13:20+00:00", finished_at="2023-11-14T22:13:40+00:00")
    assert table["totals"]["total_seconds"] == 20 and table["rows"][0]["seconds"] == 10


# -- what a load usually takes (2026-12-02: the Data Management timer) --------------------------------------------------------------------

def _run(run_id, total, forecast, status="done", kind="plan", started=None):
    # A full load writes its sales rows (sales_rows); a resume does not (bt.is_resume, 2026-12-03).
    return {"run_id": run_id, "kind": kind, "status": status, "total_seconds": total, "started_at": started or run_id,
            "timing": {"rows": [{"key": "sales_rows", "level": 0, "seconds": 1.0},
                                {"key": "forecast", "level": 0, "seconds": forecast},
                                {"key": "xgboost", "level": 1, "seconds": 5.0},
                                {"key": "abc", "level": 0, "seconds": 6.0}]}}


def test_with_no_completed_load_there_is_no_usual_time():
    out = bt.typical([])
    assert (out["runs"], out["total_seconds"], out["stages"]) == (0, None, {})
    # a stopped load, a rollback and a load whose total was never recorded do not count either
    out = bt.typical([_run("a", 15, 2, status="failed"), _run("b", 40, 0, kind="rollback"), _run("c", None, 60)])
    assert out["runs"] == 0 and out["total_seconds"] is None and "elapsed time only" in out["basis"]


def test_one_completed_load_is_the_usual_time():
    out = bt.typical([_run("2026-12-01T10:00", 139.0, 61.0)])
    assert (out["runs"], out["total_seconds"]) == (1, 139.0)
    assert out["stages"] == {"sales_rows": 1.0, "forecast": 61.0, "abc": 6.0}, "top-level stages only (XGBoost runs inside the forecast)"
    assert "1 completed load " in out["basis"]


def test_several_loads_give_the_median_so_one_slow_load_does_not_move_it():
    runs = [_run("r1", 139.0, 61.0), _run("r2", 146.0, 64.0), _run("r3", 600.0, 500.0),     # r3: a forced slow forecast
            _run("r4", 141.0, 60.0), _run("r5", 15.0, 2.0, status="failed")]
    out = bt.typical(runs)
    assert out["runs"] == 4
    assert out["total_seconds"] == 143.5 and out["stages"]["forecast"] == 62.5, "median, not mean (mean would be 256.5)"


def test_the_usual_time_reads_the_newest_completed_loads_only():
    runs = [_run(f"2026-12-{d:02d}", 100.0 + d, 50.0, started=f"2026-12-{d:02d}") for d in range(1, 26)]
    out = bt.typical(runs)
    assert out["runs"] == bt.TYPICAL_FROM_RUNS
    assert out["total_seconds"] == float(median(100 + d for d in range(6, 26)))


def _resume(run_id, total):
    """Live's resume of the March load, 2026-12-03: the dashboard tables only, 106.6 s by the job's clock."""
    return {"run_id": run_id, "kind": "plan", "status": "done", "total_seconds": total, "started_at": run_id,
            "timing": {"rows": [{"key": "check_before_run", "level": 0, "seconds": 0.5},
                                {"key": "summary_tables", "level": 0, "seconds": total - 1}]}}


def test_a_resume_is_not_a_load_so_it_does_not_set_the_usual_time():
    out = bt.typical([_run("r1", 193.0, 90.0), _resume("r2", 106.6)])
    assert (out["runs"], out["total_seconds"]) == (1, 193.0)
    assert bt.typical([_resume("r2", 106.6)])["runs"] == 0


def test_runs_say_which_was_a_resume():
    flagged = bt.with_resume_flags([_run("r1", 193.0, 90.0), _resume("r2", 106.6),
                                    {"run_id": "old", "kind": "plan", "status": "done", "total_seconds": 80.0, "timing": {}},
                                    _run("rb", 40.0, 0.0, kind="rollback")])
    assert [r["resumed"] for r in flagged] == [False, True, False, False], "no stage table, or a rollback: never judged a resume"
    local = {"run_id": "p", "kind": "plan", "timing": {"rows": [{"key": "load", "level": 0, "seconds": 3.0}]}}
    assert bt.is_resume(local) is False, "the local copy's load stage is a full load too"


def test_a_rollback_reports_each_check_and_which_one_failed():
    """2026-12-03: a failed rollback on Render showed no stage table; the rollback now marks its four checks."""
    t = 1000.0
    events = [{"e": "start", "k": "rollback_restore", "kind": "write", "t": t, "p": 1}, {"e": "end", "k": "rollback_restore", "ok": True, "t": t + 20, "p": 1},
              {"e": "start", "k": "rollback_plan_check", "t": t + 20, "p": 1}, {"e": "end", "k": "rollback_plan_check", "ok": True, "t": t + 21, "p": 1},
              {"e": "start", "k": "rollback_pins_check", "t": t + 21, "p": 1}, {"e": "end", "k": "rollback_pins_check", "ok": False, "t": t + 40, "p": 1}]
    out = bt.build(events)
    flat = json.dumps(out)
    assert "Rollback 3/4: pinned figures reproduce" in flat and "Rollback 1/4" in flat
    assert all(k in bt.TOP_LEVEL for k in ("rollback_restore", "rollback_plan_check", "rollback_pins_check", "rollback_drop_point"))


def test_the_other_models_stage_has_its_own_row_in_the_table():
    from backend import batch_timing

    assert batch_timing.LABELS["other_models"][0] == "Other models (SKU Forecast switch)"
    assert "other_models" in batch_timing.TOP_LEVEL
