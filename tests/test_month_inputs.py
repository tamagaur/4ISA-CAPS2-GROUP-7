"""One month's sales in several files (scripts/month_inputs.combine, 2026-11-30): parts uploaded separately, in any order, combine to the rows the
whole file holds, in the same order with the same values, so the load writes the same rows; files that disagree are refused with the reason."""
from __future__ import annotations

import csv
from pathlib import Path

from analytics.month_file import read_month_file
from scripts.month_inputs import combine

HEADER = ["sku_code", "calendar_month", "quantity_sold", "net_amount", "gsv", "region"]
# Made-up rows in the generated month file's shape (scripts/make_demo_sales_file.py): product-code order, a blank gsv, decimals that must survive.
ROWS = [["20000001", "2026-03", "22", "2008.06", "2023.97", "la_union"], ["20000002", "2026-03", "9", "1370.64", "", "la_union"],
        ["20000003", "2026-03", "1", "0.1", "0.3", ""], ["20000004", "2026-03", "40", "123456.78", "100000.01", "la_union"],
        ["20000005", "2026-03", "0", "0", "", "la_union"]]


def write(path: Path, rows, header=HEADER) -> Path:
    with open(path, "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(header)
        w.writerows(rows)
    return path


def test_parts_uploaded_in_any_order_combine_to_exactly_the_rows_of_the_whole_file(tmp_path):
    whole = read_month_file(write(tmp_path / "whole.csv", ROWS))
    a = write(tmp_path / "b_second_half.csv", ROWS[3:])
    b = write(tmp_path / "a_first_half.csv", ROWS[:3])
    out = tmp_path / "combined.csv"
    got = combine([a, b], out)
    assert got == {"ok": True, "period": "2026-03", "rows": 5, "files": ["b_second_half.csv", "a_first_half.csv"], "problems": []}
    combined = read_month_file(out)
    assert combined.ok and combined.period == whole.period and combined.rows == whole.rows      # same products, order, quantities, amounts, gsv, region


def test_interleaved_parts_combine_to_the_whole_file_too(tmp_path):
    out = tmp_path / "c.csv"
    assert combine([write(tmp_path / "odd.csv", ROWS[::2]), write(tmp_path / "even.csv", ROWS[1::2])], out)["ok"]
    assert read_month_file(out).rows == read_month_file(write(tmp_path / "whole.csv", ROWS)).rows


def test_a_product_in_two_files_is_refused_and_nothing_is_written(tmp_path):
    out = tmp_path / "c.csv"
    got = combine([write(tmp_path / "a.csv", ROWS[:3]), write(tmp_path / "b.csv", ROWS[2:])], out)
    assert not got["ok"] and got["problems"] == ["product 20000003 is in both a.csv and b.csv"] and not out.exists()


def test_files_for_different_months_are_refused(tmp_path):
    april = [[r[0], "2026-04", *r[2:]] for r in ROWS[3:]]
    got = combine([write(tmp_path / "march.csv", ROWS[:3]), write(tmp_path / "april.csv", april)], tmp_path / "c.csv")
    assert not got["ok"] and got["problems"][0].startswith("the files are for different months: 2026-03: march.csv; 2026-04: april.csv")


def test_a_file_that_cannot_be_read_is_refused_with_its_own_reason(tmp_path):
    bad = tmp_path / "bad.csv"
    bad.write_text("nothing,useful\n1,2\n", encoding="utf-8")
    got = combine([write(tmp_path / "a.csv", ROWS[:2]), bad], tmp_path / "c.csv")
    assert not got["ok"] and got["problems"][0].startswith("bad.csv: the file has no table with a product code")
