"""scripts/demo_revert.py: the gate that keeps it off live without a proof, and its static rules. The revert itself is proven on a restored
copy by scripts/demo_revert_proof.py (needs the throwaway server; its result is local/demo_revert_proof.json), not here."""
import json

import pytest

from scripts import demo_revert as dr


def test_the_throwaway_server_is_always_allowed(tmp_path):
    dr.require_write_allowed(True, False, tmp_path / "none.json")


def test_any_other_database_needs_the_flag(tmp_path):
    with pytest.raises(SystemExit, match="--target-public"):
        dr.require_write_allowed(False, False, tmp_path / "none.json")


def test_any_other_database_needs_a_passing_proof(tmp_path):
    proof = tmp_path / "proof.json"
    with pytest.raises(SystemExit, match="no passing revert proof"):
        dr.require_write_allowed(False, True, proof)
    proof.write_text(json.dumps({"passed": False}), encoding="utf-8")
    with pytest.raises(SystemExit, match="no passing revert proof"):
        dr.require_write_allowed(False, True, proof)
    proof.write_text(json.dumps({"passed": True}), encoding="utf-8")
    dr.require_write_allowed(False, True, proof)


@pytest.mark.parametrize("tag", ["", "A", "a-b", "a b", "x" * 31, "a;drop"])
def test_a_tag_cannot_carry_sql(tag):
    with pytest.raises(SystemExit):
        dr.snap_schema(tag)


ACCOUNTS = {"app.users", "app.user_session", "app.auth_token", "app.user_mfa", "app.user_permission_override", "public.lp_direct_apply_grant"}


def test_accounts_and_evidence_are_the_only_exclusions():
    # accounts since 2026-12-04: a rollback undoes a month, not who can sign in or what they may do
    assert dr.ACCOUNT_TABLES == ACCOUNTS
    assert dr.EXCLUDED_TABLES == ACCOUNTS | {"app.audit_log", "public.month_upload", "public.batch_run"}


class _Cursor:
    """Answers each execute() with the next prepared result."""

    def __init__(self, *results):
        self.results, self.rows = list(results), []

    def execute(self, sql, args=None):
        self.rows = self.results.pop(0)

    def fetchone(self):
        return self.rows[0] if self.rows else None

    def fetchall(self):
        return self.rows


def test_a_checkpoint_taken_before_the_exclusion_does_not_restore_accounts():
    cur = _Cursor([(1,)], [("app.users", 5, "a"), ("app.user_mfa", 2, "b"), ("public.lp_run", 11, "c")])
    assert set(dr.read_manifest(cur, "m202603")) == {"public.lp_run"}


def test_an_old_checkpoints_users_id_counter_is_not_wound_back():
    stored = [("app", "users_user_id_seq", 70, True), ("public", "lp_run_run_key_seq", 11, True)]
    cur = _Cursor([("app", "users_user_id_seq")], stored)      # first: the sequences excluded tables own
    assert dr.stored_sequences(cur, "demo_revert_m202603") == [("public", "lp_run_run_key_seq", 11, True)]


def test_the_schemas_covered_are_all_the_ones_the_app_writes():
    assert set(dr.SCHEMAS) == {"app", "public", "mart", "demo"}


def test_the_rollback_dialog_says_accounts_stay():
    # the dialog an admin confirms must say what the rollback does: until 2026-12-04 it said accounts and passwords go back
    from pathlib import Path

    text = (Path(__file__).resolve().parents[1] / "frontend/src/components/MonthlyBatchDialogs.jsx").read_text(encoding="utf-8")
    assert "Accounts, passwords, two-step sign-in, permissions and invitations stay as they are." in text
    assert "go back to how they were" not in text
