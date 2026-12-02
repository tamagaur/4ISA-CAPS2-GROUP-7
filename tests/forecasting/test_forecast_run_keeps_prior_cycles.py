"""A forecast run writes its own cycle only (2026-10-30: it used to DELETE earlier cycles' rows for products
that had left Tier A; QA finding 4). Two consecutive cycles: the first cycle's rows must be intact.

Since 2026-12-02 (merged re-codes R1) a row of the run's OWN cycle whose product left Tier A is removed, unless an accepted or
dismissed plan row of that cycle rests on it, which keeps it, flagged retired. Earlier cycles are never touched."""
from __future__ import annotations

import datetime
import inspect
import json
import re

from scripts import run_baseline_forecast as rbf

C1, C2 = datetime.date(2026, 3, 1), datetime.date(2026, 4, 1)
META = {"written_at": "2026-10-30T00:00:00Z", "code_version": "test"}


class FakeCur:
    """forecast_result as a dict keyed (product_key, forecast_date), every product Unilever; `decided` = product keys with an
    accepted/dismissed plan row in the cycle. Understands only the helper's DELETE and UPDATE."""
    def __init__(self, rows, decided=()):
        self.rows, self.decided, self.rowcount, self.statements = rows, set(decided), 0, []

    def execute(self, sql, params):
        flat = " ".join(sql.split())
        self.statements.append(flat)
        assert re.match(r"(DELETE FROM|UPDATE) forecast_result", flat), flat
        assert "forecast_date = %s" in flat, "every statement is scoped to the run's own cycle"
        if flat.startswith("DELETE"):
            date, keep, _cycle = params
            gone = [k for k in self.rows if k[1] == date and k[0] not in set(keep) and k[0] not in self.decided]
            for k in gone:
                del self.rows[k]
            self.rowcount = len(gone)
        else:
            flag, date, keep = json.loads(params[0]), params[1], set(params[2])
            self.rowcount = 0
            for (pk, d), mp in self.rows.items():
                if d == date and pk not in keep:
                    mp.update(flag)
                    self.rowcount += 1


def test_second_cycle_leaves_first_cycle_rows_intact():
    rows = {(pk, C1): {"method": "ma3"} for pk in (1, 2, 3)}
    before = json.dumps({str(k): v for k, v in rows.items()}, sort_keys=True)
    cur = FakeCur(rows)
    # cycle 2's Tier A set drops product 3; its writes are upserts at C2 only
    assert rbf._flag_retired_own_cycle(cur, C2, [1, 2], META) == (0, 0)
    for pk in (1, 2):
        rows[(pk, C2)] = {"method": "ma3"}
    assert json.dumps({str(k): v for k, v in rows.items() if k[1] == C1}, sort_keys=True) == before
    assert len(rows) == 5


def test_same_cycle_stray_is_removed_and_earlier_cycle_kept():
    rows = {(1, C2): {"method": "ma3"}, (3, C2): {"method": "ma3"}, (3, C1): {"method": "ma3"}}
    assert rbf._flag_retired_own_cycle(FakeCur(rows), C2, [1], META) == (1, 0)
    assert (3, C2) not in rows and "retired" not in rows[(1, C2)] and rows[(3, C1)] == {"method": "ma3"}


def test_same_cycle_stray_under_a_decided_plan_row_is_flagged_not_removed():
    rows = {(1, C2): {"method": "ma3"}, (3, C2): {"method": "ma3"}}
    assert rbf._flag_retired_own_cycle(FakeCur(rows, decided={3}), C2, [1], META) == (0, 1)
    assert "retired" in rows[(3, C2)] and "retired" not in rows[(1, C2)]


def test_every_delete_on_forecast_result_is_scoped_to_the_own_cycle():
    src = " ".join(inspect.getsource(rbf).lower().split())
    deletes = [m.start() for m in re.finditer(r"delete from forecast_result", src)]
    assert len(deletes) == 1, "only _flag_retired_own_cycle deletes Forecast_Result rows"
    fn = " ".join(inspect.getsource(rbf._flag_retired_own_cycle).lower().split())
    assert "delete from forecast_result where {unilever_not_target}" in fn and "forecast_date = %s" in fn
