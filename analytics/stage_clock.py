"""
analytics.stage_clock - when each stage of a month load starts and ends (2026-11-30).

A load runs in several processes (scripts/demo_session.py, scripts/run_month.py, the ABC, the forecast, the LP). Each stage prints one line per
event on its own output, which is the job's output the API reads line by line; backend/batch_timing.py turns the lines into the stage table that
the Data Management page shows and GET /batch/runs returns.

    with stage_clock.stage("forecast_write", kind="write"):    # start and end lines, with the wall-clock time of each
        ...
    XGBOOST = stage_clock.Span("xgboost")                       # a stage spread over many short calls (XGBoost inside the routing loop):
    with XGBOOST.time():                                        # one line at process exit with the first start, the last end and the
        ...                                                     # seconds spent inside, summed

OFF unless the environment variable SSM_STAGE_CLOCK is "1" (the API sets it for a job it starts), so a command run by hand prints exactly what it
printed before. Printing is the only effect: no stage reads anything this module writes, and no value a load computes depends on it.
"""
from __future__ import annotations

import atexit
import json
import os
import sys
import time
from contextlib import contextmanager

ENV = "SSM_STAGE_CLOCK"
MARK = "@@stage "


def enabled() -> bool:
    return os.environ.get(ENV) == "1"


def _emit(event: dict) -> None:
    if not enabled():
        return
    try:
        sys.stdout.write(MARK + json.dumps({**event, "p": os.getpid()}, separators=(",", ":")) + "\n")
        sys.stdout.flush()
    except (OSError, ValueError):    # a closed or broken output never stops a stage
        pass


def begin(key: str, kind: str | None = None) -> None:
    _emit({"e": "start", "k": key, "kind": kind, "t": time.time()})


def end(key: str, ok: bool = True) -> None:
    _emit({"e": "end", "k": key, "ok": ok, "t": time.time()})


@contextmanager
def stage(key: str, kind: str | None = None):
    begin(key, kind)
    ok = False
    try:
        yield
        ok = True
    finally:
        end(key, ok)


class Span:
    """A stage made of many short calls. Reported once, when the process exits: first start, last end, seconds inside and the number of calls."""

    def __init__(self, key: str, kind: str | None = None) -> None:
        self.key, self.kind = key, kind
        self.first: float | None = None
        self.last: float | None = None
        self.seconds = 0.0
        self.calls = 0
        self._registered = False

    @contextmanager
    def time(self):
        if not enabled():
            yield
            return
        t0 = time.time()
        try:
            yield
        finally:
            t1 = time.time()
            self.first = t0 if self.first is None else self.first
            self.last = t1
            self.seconds += t1 - t0
            self.calls += 1
            if not self._registered:
                atexit.register(self.emit)
                self._registered = True

    def emit(self) -> None:
        if self.calls:
            _emit({"e": "span", "k": self.key, "kind": self.kind, "start": self.first, "end": self.last, "s": round(self.seconds, 3), "n": self.calls})
