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
    rex, cream = _recode_flag("68562304", FILE), _recode_flag("67462921", FILE)
    assert rex["text"].startswith("possible code change to") and rex["kind"] == "code_change"
    # D-P2 (2026-12-03): a unit-size change (10ML -> 15ML -> 14ML) reads "Replaced by a new size", still flagged, never merged.
    assert cream["text"] == "replaced by a new size, 64356034" and cream["kind"] == "new_size"
    for flag in (rex, cream):
        assert not flag.get("merged") and flag["status"] == "unconfirmed"
    assert _recode_flag("64900598", FILE)["text"] == "a new size of 64356034"


def test_the_review_adds_twenty_four_low_pairs_and_merges_none():
    assert len(LOW) == 24      # 19 of the top-seller review + 4 of the UI sweep P2 (SURF FABCON LP/BF, CLOSEUP RED HOT x2) + F1 KNORR
    assert not LOW & set(FILE)
    assert all(c[6] == "unconfirmed" for c in rc.CANDIDATES if c[5] == "LOW")


def test_every_code_is_in_at_most_one_pair_per_side():
    olds = [c[0] for c in rc.CANDIDATES]
    news = [c[2] for c in rc.CANDIDATES]
    assert len(olds) == len(set(olds)) and len(news) == len(set(news))


def test_a_merged_new_code_that_was_re_coded_again_is_flagged_with_its_merge_kept():
    flag = _recode_flag("64817204", FILE)       # merged from 68852387; then 288X24ML -> 288X22ML (64926066)
    assert flag["text"] == "replaced by a new size, 64926066" and flag["merged_from"] == "68852387" and not flag.get("merged")
    merged_only = _recode_flag("65247609", FILE)    # merged from 64957373, no later candidate
    assert merged_only["merged"] is True and merged_only["text"] == "merged from 64957373"


def test_size_changes_are_read_from_the_names():
    assert rc.pair_kind("CREAM SILK TRI-KRTN SCD STRT 288X15ML", "CREAM SILK TRI-KRTN SCD STRT 288X14ML") == "new_size"
    assert rc.pair_kind("VITAKERATIN TMT BRZLN STRGHT R 288X24ML", "VITAKERATIN TMT BRZLN STRAIGHT 288X22ML") == "new_size"
    assert rc.pair_kind("ESKINOL CLSR CLASSIC GLOW 144X75ML", "ESKINOL CLSR CLASSIC GLOW 24X75ML") == "code_change"   # case count only
    assert rc.pair_kind("KNORR SINIGANG ORIG+KOPIKOTP 24(6+1)X22G", "KNORR SINIGANG ORIG+KOPIKOTP 24(6+1)22G") == "code_change"
    assert sum(rc.pair_kind(c[1], c[3]) == "new_size" for c in rc.CANDIDATES) == 11
