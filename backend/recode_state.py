"""
backend.recode_state - the merged re-codes the DATABASE has applied (Yuan's R1), which is what every page must describe.

analytics/recode_pairs_confirmed.csv is the single source of the pairs; scripts/recode_pairs_sync.py copies it into
public.product_recode (migration 0083), and the two `_Real` views and mart.refresh() merge exactly the pairs in that table. So
the pages say "merged from <old code>", hide a merged old code from the product list, and default the error card to the backtest
scored on the merged pairs only for the pairs the database holds, never for the file's alone. Without this, the backend of a
deploy that reaches a database before its merge (no migration 0083 yet, or a file edited and not synced) would call products
merged whose histories are still apart, and look up a backtest run that does not exist (2026-12-03, compatibility check 3a).

  code_pairs_in_force(db)   ((old_code, new_code), ...) in public.product_recode, sorted; () when the table does not exist.
                            Cached per database for TTL_SECONDS, so a live merge is picked up within a minute without a restart.
  in_sync(db)               whether the database holds exactly the file's pairs (read fresh, not cached). The monthly batch
                            refuses to load a month while it does not (backend/routers/monthly_batch.run).
"""
from __future__ import annotations

import threading
import time

from analytics import recode_pairs
from backend import batch

TTL_SECONDS = 60.0
TABLE_SQL = "SELECT to_regclass('public.product_recode') IS NOT NULL AS present"
PAIRS_SQL = "SELECT old_sku_code, new_sku_code FROM public.product_recode ORDER BY old_sku_code"

_lock = threading.Lock()
_cache: dict[str, tuple[float, tuple[tuple[str, str], ...]]] = {}


def _database_key(db) -> str:
    try:
        return str(db.get_bind().url)
    except Exception:          # a session with no engine behind it (tests' fakes): one shared key
        return "unbound"


def _read(db) -> tuple[tuple[str, str], ...]:
    if not batch.scalar(db, TABLE_SQL):
        return ()
    return tuple(sorted((str(r["old_sku_code"]), str(r["new_sku_code"])) for r in batch.rows(db, PAIRS_SQL)))


def code_pairs_in_force(db, fresh: bool = False) -> tuple[tuple[str, str], ...]:
    """The pairs the database merges. `fresh` skips the cache (a gate must not act on a minute-old answer)."""
    key = _database_key(db)
    now = time.monotonic()
    if not fresh:
        with _lock:
            hit = _cache.get(key)
        if hit and hit[0] > now:
            return hit[1]
    pairs = _read(db)
    with _lock:
        _cache[key] = (now + TTL_SECONDS, pairs)
    return pairs


def in_sync(db) -> tuple[bool, int, int]:
    """(the database holds exactly the file's pairs, how many the database holds, how many the file lists)."""
    held = set(code_pairs_in_force(db, fresh=True))
    listed = set(recode_pairs.code_pairs())
    return held == listed, len(held), len(listed)


def clear_cache() -> None:
    with _lock:
        _cache.clear()
