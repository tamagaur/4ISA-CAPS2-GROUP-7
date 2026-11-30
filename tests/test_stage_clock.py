"""analytics/stage_clock.py (2026-11-30): silent unless SSM_STAGE_CLOCK=1, so a command run by hand prints what it printed before; with it on,
one parseable line per event, and a span (XGBoost's many short calls) reported once when the process exits."""
from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

from analytics import stage_clock

REPO = Path(__file__).resolve().parents[1]


def test_off_by_default_nothing_is_printed(capsys, monkeypatch):
    monkeypatch.delenv(stage_clock.ENV, raising=False)
    with stage_clock.stage("forecast"):
        pass
    span = stage_clock.Span("xgboost")
    with span.time():
        pass
    assert capsys.readouterr().out == "" and span.calls == 0


def test_on_each_stage_prints_its_start_and_end_with_the_kind(capsys, monkeypatch):
    monkeypatch.setenv(stage_clock.ENV, "1")
    with stage_clock.stage("forecast_write", kind="write"):
        pass
    lines = [json.loads(line[len(stage_clock.MARK):]) for line in capsys.readouterr().out.splitlines()]
    assert [(e["e"], e["k"]) for e in lines] == [("start", "forecast_write"), ("end", "forecast_write")]
    assert lines[0]["kind"] == "write" and lines[1]["ok"] is True and lines[1]["t"] >= lines[0]["t"]


def test_a_stage_that_raises_ends_with_ok_false(capsys, monkeypatch):
    monkeypatch.setenv(stage_clock.ENV, "1")
    try:
        with stage_clock.stage("lp"):
            raise RuntimeError("stopped")
    except RuntimeError:
        pass
    end = json.loads(capsys.readouterr().out.splitlines()[-1][len(stage_clock.MARK):])
    assert end["e"] == "end" and end["ok"] is False


def test_a_span_is_reported_once_when_the_process_exits_with_the_calls_counted():
    code = ("from analytics import stage_clock\nimport time\ns = stage_clock.Span('xgboost')\n"
            "for _ in range(3):\n    with s.time():\n        time.sleep(0.01)\nprint('done')\n")
    out = subprocess.run([sys.executable, "-c", code], cwd=REPO, capture_output=True, text=True, env={**os.environ, stage_clock.ENV: "1"}).stdout
    lines = out.splitlines()
    assert lines[0] == "done" and len(lines) == 2
    span = json.loads(lines[1][len(stage_clock.MARK):])
    # "s" is rounded to the millisecond (analytics/stage_clock.py, Span) and start/end are not, so "s" may sit up to half a millisecond above
    # the window when the calls fill almost all of it (failed 4 runs in 8 with a 1e-6 margin, 2026-11-30).
    assert span["e"] == "span" and span["k"] == "xgboost" and span["n"] == 3 and 0.03 <= span["s"] <= span["end"] - span["start"] + 0.0005 + 1e-9
