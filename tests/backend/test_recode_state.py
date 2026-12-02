"""backend/recode_state: the pages describe the re-coded pairs the DATABASE merges, not the pairs file alone (2026-12-03).

The case this guards: a deploy of this code reaches live before live's merge (no migration 0083, so no public.product_recode). Then
nothing is merged in the data, so no product may read "merged", no old code may leave the product list, the error card must default to
the run that exists there (scored without the pairs), and the monthly batch must refuse to load a month."""
from __future__ import annotations

import pytest

from analytics import recode_pairs, run_labels
from backend import marts, recode_candidates, recode_state
from backend.routers import monthly_batch as mb

pytestmark = pytest.mark.real_recode_state

FILE = tuple(sorted(recode_pairs.code_pairs()))
OLD, NEW = FILE[0]


class _Result:
    def __init__(self, rows):
        self._rows = rows

    def mappings(self):
        return self

    def all(self):
        return self._rows

    def first(self):
        return self._rows[0] if self._rows else None

    def scalar(self):
        return next(iter(self._rows[0].values())) if self._rows else None


class FakeDB:
    """Answers the two queries recode_state issues: whether the table exists, and its rows."""

    def __init__(self, pairs):
        self.pairs = pairs          # None = no table (migration 0083 not applied)
        self.calls = 0

    def execute(self, stmt, params=None):
        sql = str(stmt)
        self.calls += 1
        if "to_regclass('public.product_recode')" in sql:
            return _Result([{"present": self.pairs is not None}])
        if "FROM public.product_recode" in sql:
            return _Result([{"old_sku_code": o, "new_sku_code": n} for o, n in self.pairs or ()])
        raise AssertionError(f"unexpected query: {sql[:80]}")


@pytest.fixture(autouse=True)
def _cold_cache():
    recode_state.clear_cache()
    yield
    recode_state.clear_cache()


def test_a_database_without_migration_0083_merges_nothing():
    assert recode_state.code_pairs_in_force(FakeDB(None)) == ()


def test_the_pairs_are_the_tables_rows_sorted():
    db = FakeDB(list(reversed(FILE)))
    assert recode_state.code_pairs_in_force(db) == FILE


def test_the_answer_is_cached_and_a_gate_reads_it_fresh():
    db = FakeDB(None)
    assert recode_state.code_pairs_in_force(db) == ()
    db.pairs = list(FILE)                                    # the live merge happens
    assert recode_state.code_pairs_in_force(db) == ()        # within the minute: the cached answer
    assert recode_state.code_pairs_in_force(db, fresh=True) == FILE
    assert recode_state.code_pairs_in_force(db) == FILE      # the fresh read refreshed the cache


def test_in_sync_compares_the_database_with_the_file():
    assert recode_state.in_sync(FakeDB(None)) == (False, 0, len(FILE))
    assert recode_state.in_sync(FakeDB(list(FILE))) == (True, len(FILE), len(FILE))
    assert recode_state.in_sync(FakeDB(list(FILE[1:])))[0] is False


def test_before_the_merge_a_file_pair_is_still_the_candidate_it_was():
    assert recode_candidates.merged_pair(OLD, ()) is None and recode_candidates.merged_pair(NEW, ()) is None
    old, new = recode_candidates.as_old_code(OLD, ()), recode_candidates.as_new_code(NEW, ())
    assert old["status"] == "unconfirmed" and old["new_code"] == NEW
    assert new["status"] == "unconfirmed" and new["old_code"] == OLD


def test_after_the_merge_the_pair_reads_merged_with_the_files_names():
    m = recode_candidates.merged_pair(NEW, FILE)
    row = recode_pairs.merged_into(OLD)
    assert m == {"old_code": OLD, "new_code": NEW, "old_name": row["old_name"], "new_name": row["new_name"],
                 "switch_month": row["switch_month"], "status": "merged", "role": "new"}
    assert recode_candidates.merged_pair(OLD, FILE)["role"] == "old"
    assert recode_candidates.as_old_code(OLD, FILE) is None and recode_candidates.as_new_code(NEW, FILE) is None


def test_without_in_force_the_files_pairs_are_used_as_before():
    assert recode_candidates.merged_pair(NEW) == recode_candidates.merged_pair(NEW, FILE)


def test_the_cards_default_run_is_the_one_the_database_holds():
    unmerged = marts.default_backtest_label(FakeDB(None))
    assert unmerged == run_labels.as_served_labels(())["as_served_calendar"]
    assert "re-codes merged" not in unmerged and unmerged.endswith(marts.CALENDAR_ADJUSTED_SUFFIX)
    recode_state.clear_cache()
    assert marts.default_backtest_label(FakeDB(list(FILE))) == marts.DEFAULT_BACKTEST_LABEL


def test_the_accuracy_query_carries_the_label_it_is_given():
    _, params = marts.accuracy_rows_query("2025-03", "2026-02", None, "some label")
    assert params["default_label"] == "some label"
    _, params = marts.accuracy_rows_query("2025-03", "2026-02")
    assert params["default_label"] == marts.DEFAULT_BACKTEST_LABEL


def test_the_monthly_batch_refuses_to_load_while_the_database_has_not_merged(monkeypatch):
    from backend.api_errors import ApiError
    monkeypatch.setattr(recode_state, "code_pairs_in_force", lambda db, fresh=False: ())
    with pytest.raises(ApiError) as e:
        mb._refuse_unsynced_recodes(object())
    assert e.value.status_code == 409 and e.value.code == "recode_pairs_not_synced"
    monkeypatch.setattr(recode_state, "code_pairs_in_force", lambda db, fresh=False: FILE)
    mb._refuse_unsynced_recodes(object())           # synced: no refusal


def test_the_run_route_asks_before_anything_starts(monkeypatch):
    """POST /batch/run reaches the refusal before it starts a job (the route's own code, not a copy)."""
    import inspect
    src = inspect.getsource(mb.run)
    assert src.index("_refuse_unsynced_recodes(db)") < src.index("JOB.start") and src.index("_refuse_unsynced_recodes(db)") < src.index("_run_live(")
