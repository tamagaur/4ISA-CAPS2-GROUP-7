"""scripts/recode_pairs_sync.py - make public.product_recode (migration 0083) equal to analytics/recode_pairs_confirmed.csv.

The file is the single source of the merged re-codes (Yuan's decision R1, 2026-12-02; analytics/recode_pairs.py). This is the only
writer of the table. The two `_Real` views and mart.refresh() read it, so once it is synced every reader counts an old code's sales and
stock counts under its new code; the derived results (ABC, forecast, review flags, backtests, plan, marts) follow when the chain is
re-run (scripts/apply_recode_merge.py runs both).

    python -m scripts.recode_pairs_sync                 dry run: what would be added and removed; writes nothing
    python -m scripts.recode_pairs_sync --write         apply, in one transaction, then re-read and check the table equals the file
    python -m scripts.recode_pairs_sync --check         read-only: exit 1 when the table differs from the file
A database other than this machine's (127.0.0.1 / localhost) is refused unless --target-public is given.

Un-merging a pair: delete its row from the file, then --write (the row leaves the table), then re-run the chain.
Exit codes: 0 done (or nothing to do / equal); 1 the table differs (--check) or the write did not verify; 2 refused.
"""
from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path
from urllib.parse import urlparse

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO))

import psycopg2  # noqa: E402

from analytics import recode_pairs  # noqa: E402

LOCAL_HOSTS = ("127.0.0.1", "localhost")


def file_label(rows=None) -> str:
    rows = recode_pairs.code_pairs() if rows is None else rows
    return f"{recode_pairs.PAIRS_FILE.name}@{recode_pairs.fingerprint(rows)}"


def resolve(cur, rows) -> tuple[dict[tuple[str, str], tuple[int, int]], list[str]]:
    """{(old_code, new_code): (old_key, new_key)} from product_dimension (Unilever SKU rows), and the problems found."""
    codes = sorted({c for pair in rows for c in pair})
    cur.execute("""SELECT sku_code, array_agg(product_key ORDER BY product_key) FROM product_dimension
                   WHERE principal = 'unilever' AND grain = 'sku' AND sku_code = ANY(%s) GROUP BY sku_code""", (codes,))
    keys = {code: ks for code, ks in cur.fetchall()}
    problems = [f"{c}: {'no' if c not in keys else len(keys[c])} Unilever SKU product row(s)" for c in codes if len(keys.get(c, [])) != 1]
    out = {(o, n): (keys[o][0], keys[n][0]) for o, n in rows if len(keys.get(o, [])) == 1 and len(keys.get(n, [])) == 1}
    return out, problems


def table_pairs(cur) -> set[tuple[int, int, str, str]]:
    cur.execute("SELECT old_product_key, new_product_key, old_sku_code, new_sku_code FROM product_recode")
    return {(int(a), int(b), c, d) for a, b, c, d in cur.fetchall()}


def wanted_pairs(resolved) -> set[tuple[int, int, str, str]]:
    return {(ok, nk, o, n) for (o, n), (ok, nk) in resolved.items()}


def diff(cur, rows=None) -> dict:
    """What syncing would do: {'add': [...], 'remove': [...], 'problems': [...]} (rows are (old_key, new_key, old_code, new_code))."""
    rows = recode_pairs.code_pairs() if rows is None else rows
    resolved, problems = resolve(cur, rows)
    want, have = wanted_pairs(resolved), table_pairs(cur)
    return {"add": sorted(want - have), "remove": sorted(have - want), "problems": problems, "pairs": len(rows)}


def apply(cur, plan: dict, label: str) -> None:
    """Remove first (a re-pointed pair may reuse a product), then add. Inside the caller's transaction."""
    for ok, nk, _o, _n in plan["remove"]:
        cur.execute("DELETE FROM product_recode WHERE old_product_key = %s AND new_product_key = %s", (ok, nk))
    for ok, nk, o, n in plan["add"]:
        cur.execute("""INSERT INTO product_recode (old_product_key, new_product_key, old_sku_code, new_sku_code, pairs_file)
                       VALUES (%s, %s, %s, %s, %s)""", (ok, nk, o, n, label))
    cur.execute("UPDATE product_recode SET pairs_file = %s, synced_at = now() WHERE pairs_file <> %s", (label, label))


def target_ok(url: str, target_public: bool) -> str | None:
    host = urlparse(url).hostname
    if host in LOCAL_HOSTS or target_public:
        return None
    return f"refusing: {host} is not this machine; pass --target-public to write the live table"


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    mode = ap.add_mutually_exclusive_group()
    mode.add_argument("--write", action="store_true")
    mode.add_argument("--check", action="store_true")
    ap.add_argument("--target-public", action="store_true")
    args = ap.parse_args(argv)
    url = os.environ.get("SUPABASE_DB_URL")
    if not url:
        print("SUPABASE_DB_URL is not set")
        return 2
    if args.write and (why := target_ok(url, args.target_public)):
        print(why)
        return 2
    rows = recode_pairs.code_pairs()
    label = file_label(rows)
    conn = psycopg2.connect(url)
    try:
        cur = conn.cursor()
        if not args.write:
            cur.execute("SET TRANSACTION READ ONLY")
        cur.execute("SELECT current_database(), to_regclass('product_recode') IS NOT NULL")
        db, has_table = cur.fetchone()
        if not has_table:
            print(f"{db}: product_recode does not exist (migration 0083 not applied)")
            return 2
        plan = diff(cur, rows)
        print(f"{db}: file {label} ({plan['pairs']} pairs); table: +{len(plan['add'])} to add, -{len(plan['remove'])} to remove")
        for r in plan["add"]:
            print(f"  add    {r[2]} -> {r[3]}")
        for r in plan["remove"]:
            print(f"  remove {r[2]} -> {r[3]}")
        if plan["problems"]:
            print("REFUSED: codes that do not name exactly one Unilever SKU product: " + "; ".join(plan["problems"]))
            return 2
        if args.check:
            return 1 if (plan["add"] or plan["remove"]) else 0
        if not args.write:
            print("dry run: nothing written (pass --write)")
            return 0
        apply(cur, plan, label)
        after = diff(cur, rows)
        if after["add"] or after["remove"]:
            conn.rollback()
            print(f"NOT WRITTEN: the table does not equal the file after the sync ({after})")
            return 1
        conn.commit()
        print(f"written: product_recode = the file's {plan['pairs']} pairs")
        return 0
    finally:
        conn.rollback()
        conn.close()


if __name__ == "__main__":
    sys.exit(main())
