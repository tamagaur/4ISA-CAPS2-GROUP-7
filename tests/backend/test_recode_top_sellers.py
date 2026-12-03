"""The top-seller review of 2026-12-03 (docs/RECODE_CANDIDATES.md, "Top-seller review"): the two missed code changes the Dashboard's
"Changes in the top sellers" showed, and their look-alikes, are flagged as possible code changes and never merged. No database."""
from __future__ import annotations

from analytics import recode_pairs
from backend import recode_candidates as rc
from backend.routers.dashboard_range import _recode_flag

FILE = tuple(recode_pairs.code_pairs())
LOW = {(c[0], c[2]) for c in rc.CANDIDATES if c[5] == "LOW"}


def test_the_two_named_pairs_are_flagged_and_unconfirmed():
    assert ("68562304", "64824382") in LOW                     # REXONA DLN POWDER DRY BRGHT 360X3ML -> REX WMN DLN ...
    assert ("67462921", "64356034") in LOW and ("64356034", "64900598") in LOW   # CREAM SILK TRI-KERATIN 10ML -> 15ML -> 14ML
    for old in ("68562304", "67462921"):
        flag = _recode_flag(old, FILE)
        assert flag["text"].startswith("possible code change to") and not flag.get("merged") and flag["status"] == "unconfirmed"
    assert _recode_flag("64900598", FILE)["text"] == "possible code change from 64356034"


def test_the_review_adds_nineteen_low_pairs_and_merges_none():
    assert len(LOW) == 19
    assert not LOW & set(FILE)
    assert all(c[6] == "unconfirmed" for c in rc.CANDIDATES if c[5] == "LOW")


def test_every_code_is_in_at_most_one_pair_per_side():
    olds = [c[0] for c in rc.CANDIDATES]
    news = [c[2] for c in rc.CANDIDATES]
    assert len(olds) == len(set(olds)) and len(news) == len(set(news))


def test_a_merged_new_code_that_was_re_coded_again_is_flagged_with_its_merge_kept():
    flag = _recode_flag("64817204", FILE)       # merged from 68852387; then 288X24ML -> 288X22ML (64926066)
    assert flag["text"] == "possible code change to 64926066" and flag["merged_from"] == "68852387" and not flag.get("merged")
    merged_only = _recode_flag("65247609", FILE)    # merged from 64957373, no later candidate
    assert merged_only["merged"] is True and merged_only["text"] == "merged from 64957373"
