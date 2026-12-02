"""
analytics.recode_pairs - the re-coded Unilever products whose histories are MERGED (Yuan's decision R1, 2026-12-02).

ONE SOURCE: analytics/recode_pairs_confirmed.csv, one row per pair (old_code -> new_code). Everything that merges reads it
through this module:
  - scripts/recode_pairs_sync.py makes public.product_recode (migration 0083) equal to the file; the two `_Real` views and
    mart.refresh() read that table, so the old code's sales and stock counts are counted under the new code by every reader
    (ABC, the forecast and its routing, the backtests, the plan, the marts and every dashboard route);
  - the backtest run labels carry label_suffix(), so a run scored on one set of pairs is never mistaken for another;
  - backend/recode_candidates says "merged" for these pairs, and the pages say "merged from <old code>".
To undo a pair: delete its row here, run scripts/recode_pairs_sync.py --write, then re-run the chain
(scripts/apply_recode_merge.py lists it). No other file holds a pair.

The 38 rows of 2026-12-02 are the HIGH candidates of docs/RECODE_CANDIDATES.md. They are Yuan's decision, NOT confirmed by
SSM. The MEDIUM candidates stay flagged, never merged (backend/recode_candidates.py).
"""
from __future__ import annotations

import csv
import hashlib
from functools import lru_cache
from pathlib import Path

PAIRS_FILE = Path(__file__).resolve().parent / "recode_pairs_confirmed.csv"
COLUMNS = ("old_code", "new_code", "old_name", "new_name", "switch_month", "decided_by", "decided_on")


class RecodePairsError(ValueError):
    pass


def read_pairs(path: Path = PAIRS_FILE) -> tuple[dict, ...]:
    """The pairs, validated: the header is COLUMNS, codes are digits, no code appears twice (on either side), so a product is
    merged at most once and never chained (A -> B -> C would need B on both sides)."""
    with open(path, newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        if tuple(reader.fieldnames or ()) != COLUMNS:
            raise RecodePairsError(f"{path.name}: header must be {','.join(COLUMNS)}, got {reader.fieldnames}")
        rows = tuple({k: (v or "").strip() for k, v in r.items()} for r in reader)
    seen: dict[str, int] = {}
    for i, r in enumerate(rows, start=2):
        for side in ("old_code", "new_code"):
            code = r[side]
            if not code.isdigit():
                raise RecodePairsError(f"{path.name} line {i}: {side} {code!r} is not a product code")
            if code in seen:
                raise RecodePairsError(f"{path.name} line {i}: code {code} already appears on line {seen[code]} "
                                       "(a code is merged at most once, and never chained)")
            seen[code] = i
        if r["old_code"] == r["new_code"]:
            raise RecodePairsError(f"{path.name} line {i}: a code cannot be merged into itself")
    return rows


@lru_cache(maxsize=1)
def pairs() -> tuple[dict, ...]:
    return read_pairs()


def code_pairs() -> tuple[tuple[str, str], ...]:
    """((old_code, new_code), ...) in file order."""
    return tuple((r["old_code"], r["new_code"]) for r in pairs())


def fingerprint(rows: tuple[tuple[str, str], ...] | None = None) -> str:
    """8 hex digits naming the SET of pairs (order-free): the same pairs always give the same name."""
    rows = code_pairs() if rows is None else rows
    text = "\n".join(f"{o}>{n}" for o, n in sorted(rows))
    return hashlib.sha256(text.encode()).hexdigest()[:8]


def label_suffix(rows: tuple[tuple[str, str], ...] | None = None) -> str:
    """What a backtest run label carries for the merged pairs: '' with none, else ', re-codes merged (<n> pairs, <hash>)'.
    Placed before a label's ', calendar-adjusted' / ', calendar factor not applied' ending (migration 0064's pattern and
    backend/marts.CALENDAR_ADJUSTED_SUFFIX read the ending)."""
    rows = code_pairs() if rows is None else rows
    return f", re-codes merged ({len(rows)} pairs, {fingerprint(rows)})" if rows else ""


def merged_from(new_code: str | None) -> dict | None:
    """The pair whose new code is `new_code` (its history includes the old code's), or None."""
    if new_code is None:
        return None
    return next((dict(r) for r in pairs() if r["new_code"] == str(new_code)), None)


def merged_into(old_code: str | None) -> dict | None:
    """The pair whose old code is `old_code` (its history is counted under the new code), or None."""
    if old_code is None:
        return None
    return next((dict(r) for r in pairs() if r["old_code"] == str(old_code)), None)
