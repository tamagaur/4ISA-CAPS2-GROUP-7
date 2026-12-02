"""scripts/apply_recode_merge.py's live mode (Phase 3 of Yuan's R1, 2026-12-03): the refusals that need no database.
The rehearsal and the live run themselves were exercised end to end on a local stand-in for live (STATE.md, RECODE MERGE)."""
from __future__ import annotations

from pathlib import Path

from scripts import apply_recode_merge as arm


def test_every_file_the_attestation_hashes_exists():
    missing = [f for f in arm.FILES if not (arm.REPO / f).is_file()]
    assert not missing
    assert len(arm.files_hash()) == 64


def test_the_files_hash_moves_with_any_hashed_file(monkeypatch, tmp_path):
    a = arm.files_hash()
    copy = tmp_path / "repo"
    for f in arm.FILES:
        (copy / f).parent.mkdir(parents=True, exist_ok=True)
        (copy / f).write_bytes((arm.REPO / f).read_bytes())
    monkeypatch.setattr(arm, "REPO", copy)
    assert arm.files_hash() == a
    target = copy / "analytics" / "recode_pairs_confirmed.csv"
    target.write_bytes(target.read_bytes() + b"\n")
    assert arm.files_hash() != a


def test_live_refuses_without_a_rehearsal_attestation(monkeypatch, tmp_path):
    monkeypatch.setattr(arm, "ATTESTATION", tmp_path / "none.json")
    monkeypatch.setattr(arm, "REPO", Path(tmp_path))
    assert arm.main(["--target-public"]) == 2
    assert arm.main(["--check"]) == 2


def test_the_modes_are_exclusive_and_the_rehearsal_needs_a_backup(capsys):
    import pytest
    with pytest.raises(SystemExit):
        arm.main(["--local", "ssm_x", "--target-public"])
    with pytest.raises(SystemExit):
        arm.main(["--rehearse"])
    with pytest.raises(SystemExit):
        arm.main([])
    with pytest.raises(SystemExit):
        arm.main(["--check", "--target-public"])
    with pytest.raises(SystemExit):
        arm.main(["--rollback", "--check"])
    # the rollback and the drop write, so they refuse (before connecting) without --target-public
    assert arm.main(["--rollback"]) == 2
    assert arm.main(["--drop-rollback-point"]) == 2
    # the rollback point is never mistaken for a month-load checkpoint (demo_revert_m<yyyymm>)
    import re
    from analytics import demo_session as ds
    from scripts import demo_revert as dr
    assert not re.match(f"^{ds.CHECKPOINT_PREFIX}[0-9]{{6}}$", dr.snap_schema(arm.SNAP_TAG))


def test_the_live_preflight_starts_from_lp_run_10_with_0083_alone_pending():
    assert arm.START_PLAN == {"run_key": 10, "cycle": "2026-03-01", "rows": 115, "pieces": 330212}
    assert arm.PENDING == ("0083_product_recode_merge.sql",)
    on_disk = sorted(p.name for p in (arm.REPO / "analytics" / "db" / "migrations").glob("[0-9][0-9][0-9][0-9]_*.sql"))
    assert on_disk[-1] == arm.MIGRATION and on_disk[-2] == arm.LAST_APPLIED
