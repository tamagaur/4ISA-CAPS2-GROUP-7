"""scripts/month_inputs.py - one month's sales arriving as several files: check each, then put them together for the load (2026-11-30).

    python -m scripts.month_inputs check --file F [--json]                 # scripts/demo_session.check_file, plus the products the file holds. Read only.
    python -m scripts.month_inputs combine --out OUT F1 F2 ... [--json]    # one file the load reads, from several. Writes OUT only.

The Data Management page takes a month's sales in as many uploads as people like (backend/routers/monthly_batch.py). Each file is checked on its own,
exactly as a single file always was (scripts/demo_session.check_file: dated from its contents, for the month that is next, products known, a stock
count to plan from). Run analytics then needs ONE file, because the load (scripts/demo_session.py load) reads one:
  one file uploaded   -> that file, untouched: the load sees exactly what it saw before files could be split;
  several             -> COMBINE: every file read by analytics/month_file.read_month_file, the rows put together, written as one CSV with a
                         calendar_month column, sorted by product code.
COMBINE REFUSES (and writes nothing) when the files are not all for one month, when a product appears in two files (nothing says which row is
right: the same rule read_month_file applies inside a single file that carries only a month), or when any file cannot be read. Values are written
with Python's repr, which reads back to the same float, so the combined file loads the same numbers the parts held. Sorted by product code because
rows are inserted in file order and each takes the next key: the generated month file is in product-code order (scripts/make_demo_sales_file.py),
so its parts, uploaded in any order, combine to the same rows, keys included, as the whole file uploaded at once.
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO))

from analytics.month_file import read_month_file  # noqa: E402

HEADER = ["sku_code", "calendar_month", "quantity_sold", "net_amount", "gsv", "region"]


def _cell(value) -> str:
    if value is None:
        return ""
    return repr(float(value)) if isinstance(value, (int, float)) else str(value)


def combine(paths: list[Path], out: Path) -> dict:
    """{"ok", "period", "rows", "files", "problems"}. Writes `out` only when ok."""
    problems: list[str] = []
    periods: dict[str, list[str]] = {}
    owner: dict[str, str] = {}
    rows: list[dict] = []
    for path in paths:
        mf = read_month_file(path)
        if not mf.ok:
            problems.append(f"{path.name}: {mf.message()}")
            continue
        periods.setdefault(mf.period, []).append(path.name)
        for r in mf.rows:
            if r["sku_code"] in owner:
                problems.append(f"product {r['sku_code']} is in both {owner[r['sku_code']]} and {path.name}")
                continue
            owner[r["sku_code"]] = path.name
            rows.append(r)
    if len(periods) > 1:
        problems.append("the files are for different months: " + "; ".join(f"{p}: {', '.join(n)}" for p, n in sorted(periods.items())))
    if problems or not periods:
        return {"ok": False, "period": None, "rows": 0, "files": [p.name for p in paths], "problems": problems[:20] or ["no file to combine"]}
    period = next(iter(periods))
    rows.sort(key=lambda r: r["sku_code"])
    out.parent.mkdir(parents=True, exist_ok=True)
    with open(out, "w", newline="", encoding="utf-8") as fh:
        writer = csv.writer(fh)
        writer.writerow(HEADER)
        for r in rows:
            writer.writerow([r["sku_code"], period, _cell(r["quantity_sold"]), _cell(r["net_amount"]), _cell(r["gsv"]), r["region"] or ""])
    return {"ok": True, "period": period, "rows": len(rows), "files": [p.name for p in paths], "problems": []}


def check(path: Path) -> dict:
    """demo_session.check_file's answer for this file, plus "products": the product codes it holds (for the page's no-overlap rule)."""
    from scripts import demo_session
    conn, _ = demo_session.connect()
    try:
        out = demo_session.check_file(conn, path)
    finally:
        conn.close()
    rows = out.pop("_rows", None) or []
    out["products"] = sorted(r["sku_code"] for r in rows)
    return out


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("check")
    c.add_argument("--file", required=True)
    c.add_argument("--json", action="store_true")
    m = sub.add_parser("combine")
    m.add_argument("--out", required=True)
    m.add_argument("files", nargs="+")
    m.add_argument("--json", action="store_true")
    args = ap.parse_args(argv)
    result = check(Path(args.file)) if args.cmd == "check" else combine([Path(f) for f in args.files], Path(args.out))
    print(json.dumps(result, default=str))
    return 0


if __name__ == "__main__":
    sys.exit(main())
