"""
backend.shared_run - one run of a slow read, shared by everyone who asks for it at the same time, and kept for a short while (2026-12-06).

Data Management's GET /batch/status and GET /batch/checklist each ran scripts.batch_status (a child process: its own connection and about 25
queries, 12-13 s on 2026-12-06) for the same month: one page load ran it twice. SharedRun lets the second asker wait for the first one's run instead
of starting its own, and serves the answer again for `ttl_s` seconds. It computes nothing itself: `compute` is the caller's own read, unchanged.

  - Concurrent askers of one key wait on one run. If it raises, they all get that error and nothing is kept.
  - Every asker gets its own copy (deep), so one route adding a field to its answer cannot change another route's.
  - `clear()` is called by whatever changes what the read would say (a load, validate, rollback, upload, remove, a job ending). A run that was already
    in flight when `clear()` was called is not kept and is not joined by anyone who asks afterwards: they start a new run.
  - Kept in this process's memory only. Nothing is written anywhere.
"""
from __future__ import annotations

import copy
import threading
import time
from concurrent.futures import Future, TimeoutError as FutureTimeout
from typing import Any, Callable, Hashable

TTL_S = 60.0


class SharedRun:
    def __init__(self, ttl_s: float = TTL_S, clock: Callable[[], float] = time.monotonic, wait_s: float = 135.0) -> None:
        self.ttl_s, self._clock, self._wait_s = ttl_s, clock, wait_s
        self._lock = threading.Lock()
        self._kept: dict[Hashable, tuple[float, Any]] = {}
        self._flying: dict[Hashable, Future] = {}
        self._generation = 0
        self.runs = 0           # how many times `compute` was started: what a test counts

    def get(self, key: Hashable, compute: Callable[[], Any]) -> Any:
        with self._lock:
            hit = self._kept.get(key)
            if hit is not None and self._clock() - hit[0] < self.ttl_s:
                return copy.deepcopy(hit[1])
            flying = self._flying.get(key)
            leader = flying is None
            if leader:
                flying = self._flying[key] = Future()
                generation = self._generation
                self.runs += 1
        if not leader:
            try:
                return copy.deepcopy(flying.result(timeout=self._wait_s))
            except FutureTimeout:
                return compute()           # the run it waited on is stuck: ask for itself, keep nothing
        try:
            value = compute()
        except BaseException as exc:
            with self._lock:
                if self._flying.get(key) is flying:
                    del self._flying[key]
            flying.set_exception(exc)
            raise
        with self._lock:
            if self._flying.get(key) is flying:
                del self._flying[key]
            if generation == self._generation:
                self._kept[key] = (self._clock(), value)
        flying.set_result(value)
        return copy.deepcopy(value)

    def clear(self) -> None:
        with self._lock:
            self._generation += 1
            self._kept.clear()
            self._flying.clear()
