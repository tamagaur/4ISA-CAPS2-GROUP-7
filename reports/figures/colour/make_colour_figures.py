"""
reports/figures/colour/make_colour_figures.py - Chapter 4 figures in colour, plus four new evidence figures (2026-11-29).

    python reports/figures/colour/make_colour_figures.py          # read-only on live; writes this folder only

What it does
  1. Figures a-q: calls scripts/manuscript_figures.py's own figure functions on its own live read (load(): in-process GETs
     and SQL inside SET TRANSACTION READ ONLY, rolled back), with the palette swapped for Okabe-Ito colours and the output
     sent here as 300 dpi PNG + SVG. Nothing in scripts/ is edited; the committed reports/figures/*.png, FIGURES.md and
     docs/MANUSCRIPT_TABLE_DATA_2026-10-30.md are untouched (manifest and tables go to this folder's own files). The
     functions' manuscript checks are recorded in held_checks_now.json, beside docs/MANUSCRIPT_HELD_CHECKS.json.
  2. New figures r-v from the git-ignored offline harness outputs in SWEEP (named per figure; every interval there is a
     95% product bootstrap) and docs/EVALUATION_METRICS.json (pinned, verified vs live). SWEEP is the re-run on the merged
     re-codes (Yuan's R1, 2026-12-03: local/recode_merge_2026-12-02/holm/sweep_m); the run of 2026-11-29 read
     local/prescriptive_sweep_2026-11-25/. Every population count on a chart or in a caption is read from those outputs
     (SWEEP/populations.json for the planned and scored products), never typed here.
     If a local file is absent (a clean clone), that figure is skipped and the run says so.

Colour: Okabe-Ito (colour-blind safe). Greyscale: the three fills step in lightness (blue L*~45, orange ~75, yellow ~89),
and every second series also differs by hatch, marker or line style, so nothing is told apart by colour alone.
"""
from __future__ import annotations

import datetime
import json
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
sys.path.insert(0, str(REPO))
import scripts.manuscript_figures as mf  # noqa: E402

SWEEP = REPO / "local" / "recode_merge_2026-12-02" / "holm" / "sweep_m"
SRC = SWEEP.relative_to(REPO).as_posix()
EVAL = REPO / "docs" / "EVALUATION_METRICS.json"
DPI = 300
OI = {"black": "#000000", "orange": "#E69F00", "sky": "#56B4E9", "green": "#009E73", "yellow": "#F0E442",
      "blue": "#0072B2", "vermillion": "#D55E00", "purple": "#CC79A7"}

# Palette swap: same lightness order as the slate originals (dark, mid, light).
mf.DARK, mf.MID, mf.LIGHT = OI["blue"], OI["orange"], OI["yellow"]
mf.FIG_DIR = HERE
mf.MANIFEST = HERE / "FIGURES_COLOUR_MANIFEST.md"
mf.TABLE_DOC = HERE / "TABLES_FROM_LIVE.md"
mf.DPI = DPI
written: list[Path] = []


def save(plt, fig, f, axis_room: float = 0.75, left: float | None = None, top: float = 0.93):
    if f.letter == "o":
        # scripts/manuscript_figures.py fig_o types the manuscript's "(+19.7%)" on the target bar; this copy writes the
        # live value its own check computed (pf lp_target_stock_units / rule_stock_units - 1).
        got = next(c[1] for c in f.checks if c[0] == "target vs rule (%)")
        for ax in fig.axes:
            for t in ax.texts:
                if "(+19.7%)" in t.get_text():
                    t.set_text(t.get_text().replace("(+19.7%)", f"({got:+.1f}%)"))
    if f.letter == "j":
        # the committed fig_j puts the legend at upper left, over the tallest bar's label; this copy sets it above the plot
        ax = fig.axes[0]
        handles, labels = ax.get_legend_handles_labels()
        ax.get_legend().remove()
        ax.legend(handles, labels, loc="lower center", bbox_to_anchor=(0.5, 1.01), ncol=2, frameon=False, fontsize=6.6,
                  handlelength=1.6, columnspacing=1.2)
        top = 0.90
    top = tidy(f.letter, fig, top)
    n = foot(fig, f.letter)
    h = fig.get_figheight()
    fig.subplots_adjust(bottom=(axis_room + 0.11 * n + 0.05) / h, top=top, **({"left": left} if left else {}))
    stem = HERE / Path(f.file).stem
    fig.savefig(stem.with_suffix(".png"), dpi=DPI, facecolor="white")
    fig.savefig(stem.with_suffix(".svg"), facecolor="white")
    plt.close(fig)
    written.extend([stem.with_suffix(".png"), stem.with_suffix(".svg")])
    return stem.with_suffix(".png")


WHITE = dict(boxstyle="square,pad=0.08", facecolor="white", edgecolor="none")


def tidy(letter: str, fig, top: float) -> float:
    """Layout-only fixes for overlaps seen in the rendered a-q (2026-11-30): positions, boxes and wording around numbers;
    no plotted value and no number in a label is changed."""
    from matplotlib.transforms import offset_copy
    axes = fig.axes
    if letter == "f":                                  # the 2-month gap label is wider than its two columns
        for t in axes[0].texts:
            if "(2 months)" in t.get_text():
                t.set_rotation(90)
            if "category list changed" in t.get_text():  # clear of the dashed break line
                x, y = t.get_position()
                t.set_position((x + 0.15, y))
    if letter == "g":                                  # value labels crossed by the MASE = 1 line
        for t in axes[0].texts:
            if "(n =" in t.get_text():
                t.set_bbox(WHITE)
                t.set_zorder(5)
    if letter == "i":
        ax = axes[0]
        last_x = max(t.get_position()[0] for t in ax.texts if t.get_text().endswith("%") and "Median" not in t.get_text())
        for t in ax.texts:
            s = t.get_text()
            if s.startswith("Median of the 12 monthly values: "):   # the May-June line ran through it
                t.set_text(s.replace("Median of the 12 monthly values: ", "Median of the\n12 months: "))
            elif s.endswith("%") and t.get_position()[0] == last_x:   # the Jan-Feb line ran through Feb's label
                x, y = t.get_position()
                t.set_position((x, y - 1.6 - 2.2))
                t.set_va("top")
            elif s.endswith("%") and t.get_position()[0] in (2, 5):  # May's and Aug's labels sat on the rising/falling line
                x, y = t.get_position()
                t.set_position((x - 0.22 if x == 2 else x + 0.12, y))
    if letter == "m":                                  # labels sat on the bar tops
        for ax in axes:
            for t in ax.texts:
                t.set_va("bottom")
                t.set_transform(offset_copy(t.get_transform(), fig=fig, y=2, units="points"))
    if letter == "o":                                  # the figure legend sat on the "Average stock" tick label
        lg = fig.legends[0]
        h, lab = lg.legend_handles, [x.get_text() for x in lg.get_texts()]
        lg.remove()
        fig.legend(h, lab, loc="upper center", bbox_to_anchor=(0.5, 0.995), ncol=2, fontsize=6.5, frameon=False)
        top = 0.86
    if letter == "q":                                  # the 80% dashed line ran through the 50% label
        for ax in axes:
            for t in ax.texts:
                if "reached by" in t.get_text():
                    t.set_bbox(WHITE)
                t.set_zorder(5)
    return top


mf.save = save


# ------------------------------------------------------------------------------------------------------------------
# Parsers for the offline harness outputs (text files the harness printed; nothing recomputed here)
# ------------------------------------------------------------------------------------------------------------------
NUM = r"([+-]?\d+(?:\.\d+)?)"


def inv_blocks() -> dict:
    """inventory/inv.out: {(reading, window): {measure: (diff, lo, hi, served, rule)}} and the equal-service lines."""
    out, eq, counts, key = {}, {}, {}, None
    for line in (SWEEP / "inventory" / "inv.out").read_text(encoding="utf-8").splitlines():
        m = re.match(r"=== served minus (rule_[xp]) .*?, (TEST|AUDIT) ", line)
        if m:
            key = (m.group(1), m.group(2)); out[key] = {}
            c = re.search(r"bar population, (\d+) product-months, (\d+) products", line)
            if c:
                counts[key] = (int(c.group(1)), int(c.group(2)))
            continue
        m = re.match(r"\s+-- (rule_[xp]), (TEST|AUDIT):", line)
        if m:
            key = ("eq", m.group(1), m.group(2)); continue
        m = re.match(rf"\s+(\w+)\s+{NUM} \[{NUM}, {NUM}\]\s+p=\S+(?:\s+served {NUM} \| rule {NUM})?", line)
        if m and key and key[0] != "eq":
            out[key][m.group(1)] = tuple(float(x) if x else None for x in m.groups()[1:])
            continue
        m = re.match(rf"\s+\(a\) served setting: rule family needs {NUM}M/mo .*?minus that {NUM} \[{NUM}, {NUM}\]", line)
        if m and key and key[0] == "eq":
            eq[key[1:]] = tuple(float(x) for x in m.groups())
    return {"blocks": out, "equal_service_a": eq, "counts": counts}


def pops() -> dict:
    """SWEEP/populations.json (written by the sweep's pops.py from its own inputs): planned = the plan's products of the
    latest cycle, scored_card = products with a positive actual in the card window."""
    return json.loads((SWEEP / "populations.json").read_text(encoding="utf-8"))


def f1_cells() -> list[dict]:
    """f1_supply/results_f1.out: per cell the reference LP and each challenger's TEST values and paired differences."""
    cells, cur, cand = [], None, None
    for line in (SWEEP / "f1_supply" / "results_f1.out").read_text(encoding="utf-8").splitlines():
        m = re.match(r"######## CELL alloc (\d+)% R=(\d+)", line)
        if m:
            cur = {"alloc": int(m.group(1)), "R": int(m.group(2)), "cands": {}}; cells.append(cur); continue
        m = re.match(rf"\s+reference production staged LP\s+stock\s+{NUM}M/mo.*?lost\s+{NUM}M", line)
        if m and cur is not None:
            cur["ref_stock"], cur["ref_lost"] = float(m.group(1)), float(m.group(2)); continue
        m = re.match(r"--- alloc \d+% R=\d+ \| (.+?)  \(vs production LP", line)
        if m:
            cand = m.group(1); cur["cands"][cand] = {}; continue
        m = re.match(rf"\s+TEST\s+Sep 2025-Feb 2026 : candidate\s+stock\s+{NUM}M/mo.*?lost\s+{NUM}M", line)
        if m and cand:
            cur["cands"][cand].update(stock=float(m.group(1)), lost=float(m.group(2))); continue
        m = re.match(rf"\s+TEST\s+paired cand - ref : stock_M {NUM} \[{NUM},{NUM}\];.*?lost_M {NUM} \[{NUM},{NUM}\]", line)
        if m and cand:
            g = [float(x) for x in m.groups()]
            cur["cands"][cand].update(d_stock=tuple(g[0:3]), d_lost=tuple(g[3:6]))
    return cells


# ------------------------------------------------------------------------------------------------------------------
# New figures
# ------------------------------------------------------------------------------------------------------------------
# One plain footer line per figure: the SSM records used (in words, with the population) and the months. File paths,
# table names, run numbers and code names live in captions_new.json and FIGURES_COLOUR_MANIFEST.md, not on the chart.
UL = "SSM's Unilever sales records"
YR = "March 2025 to February 2026"
HO = "held out September 2025 to February 2026"
PLAIN = {
    "a": ("SSM's Unilever sales records and stock counts taken after each month", YR),
    "b": (f"{UL}, complete calendar years", "2023 to 2025"),
    "c": (f"{UL}, revenue by product category", YR),
    "d": (f"{UL}, revenue per product, classified as of February 2026", YR),
    "e": (f"{UL}, movement and revenue class per product", YR),
    "f": ("SSM's Del Monte sell-out records by category (uncollected months shown as gaps)", "January 2023 to December 2025"),
    "g": (f"{UL}, 89 Tier A products, each month forecast from the months before it", "September 2025 to February 2026"),
    "h": (f"{UL}, forecast products, each month forecast from the months before it", YR),
    "i": (f"{UL}, forecast products, each month forecast from the months before it", YR),
    "j": (f"{UL}, forecast products, misses valued at each product's average selling price", YR),
    "k": (f"{UL}, 175 Tier A products with a forecast score", "forecast for March 2026"),
    "l": (f"{UL}, Tier A products, each month forecast from the months before it", "five half-year blocks, October 2023 to February 2026"),
    "m": (f"{UL} and the stock count of 2 March 2026, Tier A products as of February 2026", "planning cycle March 2026"),
    "n": (f"{UL} and the stock count of 2 March 2026, planned products by category", "planning cycle March 2026"),
    "o": (f"{UL}, the stock count of 2 March 2026 and purchase prices", "planning cycle March 2026"),
    "p": (f"{UL}, 4,370 Tier A product-months, each forecast from the months before it", "January 2024 to February 2026"),
    "q": (f"{UL}, Tier A products, each month forecast from the months before it", "January 2024 to February 2026"),
    "r": ("SSM's Unilever sales and stock records, {simulated} simulated of the {planned} planned products", f"{YR}; {HO}"),
    "s": (f"{UL}, every scored product, each month forecast from the months before it", YR),
    "t": ("SSM's Unilever sales and stock records, {simulated} simulated of the {planned} planned products", HO),
    "u": (UL + ", {planned} planned and {scored_card} scored products, forecast ranges against actual sales", f"{YR}; {HO}"),
    "v": ("SSM's Unilever sales and stock records, {planned} planned or {scored_card} scored products, {n} alternatives tested",
          "settings chosen July 2024 to August 2025; tested September 2025 to February 2026"),
}


def foot(fig, letter: str) -> int:
    source, period = PLAIN[letter]
    if "{" in source:                                   # r-v: counts read from the sweep's outputs
        source = source.format(**pops(), **FOOT_EXTRA)
    line = f"Source: {source}. Period: {period}."
    size = 6.0
    t = fig.text(0.01, 0.008, line, fontsize=size, color="#555555", ha="left", va="bottom")
    fig.canvas.draw()                                   # shrink the font, never wrap, if the line is wider than the figure
    w = t.get_window_extent().width / fig.bbox.width
    if w > 0.98:
        t.set_fontsize(size * 0.98 / w)
    return 1


def finish(plt, fig, name: str, n_lines: int, axis_room=0.6, top=0.88, left=None):
    h = fig.get_figheight()
    fig.subplots_adjust(bottom=(axis_room + 0.11 * n_lines + 0.05) / h, top=top, **({"left": left} if left else {}))
    for ext in (".png", ".svg"):
        p = HERE / f"{name}{ext}"
        fig.savefig(p, dpi=DPI, facecolor="white")
        written.append(p)
    plt.close(fig)


CAPTIONS: dict[str, dict] = {}
FOOT_EXTRA: dict = {}


def fig_r(plt):
    """Plan vs SSM's 3-week rule: stock held, lost sales, and the stock the rule needs for the plan's fill rate."""
    inv = inv_blocks()
    b, eq = inv["blocks"], inv["equal_service_a"]
    FOOT_EXTRA["simulated"] = inv["counts"][("rule_x", "TEST")][1]      # products with simulated rows
    fig, axes = plt.subplots(1, 3, figsize=(6.5, 3.3))
    wins = [("AUDIT", "12 months"), ("TEST", "Held out,\n6 months")]      # months in the footer's Period
    panels = [("avg_stock_pct", "Stock held at cost\nplan minus rule, %", None),
              ("lost_cost_pct", "Lost sales at cost\nplan minus rule, %", None),
              ("eq", "Extra stock the rule needs\nfor the plan's fill rate, PHP M/month", None)]
    styles = [(OI["blue"], "o", "-"), (OI["vermillion"], "s", "--")]
    for ax, (meas, title, _) in zip(axes, panels):
        for j, ((w, wlabel), (col, mk, ls)) in enumerate(zip(wins, styles)):
            if meas == "eq":
                need, d, lo, hi = eq[("rule_x", w)]
                v, lo, hi = -d, -hi, -lo                         # the rule's extra stock = minus (served - rule-at-served-fill)
            else:
                v, lo, hi = b[("rule_x", w)][meas][:3]
            ax.errorbar([j], [v], yerr=[[v - lo], [hi - v]], fmt=mk, color=col, ecolor=col, elinewidth=1.4, capsize=4,
                        markersize=6, linestyle="none", markerfacecolor=col if j == 0 else "white", markeredgewidth=1.4)
            ax.annotate(f"{v:+.1f}" if meas != "eq" else f"{v:.2f}", (j, v), xytext=(7, 0), textcoords="offset points",
                        fontsize=7, va="center")
        ax.axhline(0, color="#555555", linewidth=0.7)
        ax.set_xticks([0, 1]); ax.set_xticklabels([wl for _, wl in wins], fontsize=6.6)
        ax.set_xlim(-0.6, 1.8); ax.set_title(title, fontsize=7.8)
        mf.ygrid(ax)
    fig.suptitle("Order plan against SSM's 3-week rule (ex-VAT reading), 95% product-bootstrap intervals", fontsize=8.5)
    fig.subplots_adjust(wspace=0.42)                     # keep the middle panel's tick labels off the left panel
    n = foot(fig, "r")
    finish(plt, fig, "fig_r_plan_vs_rule_stock_lost_sales", n, axis_room=0.55, top=0.80)
    CAPTIONS["fig_r_plan_vs_rule_stock_lost_sales"] = {
        "title": "Order Plan against SSM's Three-Week Rule: Stock Held, Lost Sales and the Stock the Rule Needs for Equal Service",
        "population": f"Unilever, {pops()['planned']} planned products (the March 2026 plan, Tier A as of 2026-02); product-months with a backtest row and at least six earlier errors: {inv['counts'][('rule_x', 'AUDIT')][1]} products / {inv['counts'][('rule_x', 'AUDIT')][0]:,} product-months (audit), {inv['counts'][('rule_x', 'TEST')][1]} / {inv['counts'][('rule_x', 'TEST')][0]:,} (held out)",
        "window": "Audit Mar 2025-Feb 2026; held out Sep 2025-Feb 2026",
        "interval": "95% product bootstrap, 10,000 resamples",
        "source": f"{SRC}/inventory/inv.out (results.md sections 1, 2, 5)",
        "values": {w: {"stock_pct": b[("rule_x", w)]["avg_stock_pct"][:3], "lost_pct": b[("rule_x", w)]["lost_cost_pct"][:3],
                       "rule_extra_stock_M": tuple(-x for x in (eq[("rule_x", w)][1], eq[("rule_x", w)][3], eq[("rule_x", w)][2]))}
                   for w, _ in wins}}


def fig_s(plt):
    """Final metric table as a chart: median MAPE with intervals, pooled WAPE, median MASE, by population (card window)."""
    ev = json.loads(EVAL.read_text(encoding="utf-8"))
    ci = json.loads((SWEEP / "h1_final" / "mape_ci.json").read_text(encoding="utf-8"))
    fv = json.loads((SWEEP / "h1_final" / "final_values.json").read_text(encoding="utf-8"))
    n_ = {k: ci[k][3] for k in ci}
    pops_ = [("all scored", f"All scored\n(MAPE: {n_['all scored']} products)", "all scored"),
             ("forecastable", f"Forecastable, hindsight\nrule ({n_['(a) card rule, hindsight']} products)", "(a) card rule, hindsight"),
             ("e4", f"Forecastable, decided\nin advance ({n_['(b) ex-ante E4']})", "(b) ex-ante E4"),
             ("order plan", f"Order plan\n({n_['order plan (a)']} of the {pops()['planned']})", "order plan (a)")]
    cells = _eval_cells(ev)
    e4 = _e4_cells(fv)
    fig, axes = plt.subplots(1, 3, figsize=(6.5, 3.6), sharey=True)
    y = list(range(len(pops_)))[::-1]
    cols = [OI["blue"], OI["vermillion"], OI["green"], OI["orange"]]
    marks = ["o", "s", "D", "^"]
    for i, (key, label, cikey) in enumerate(pops_):
        c = e4 if key == "e4" else cells[key]
        med, lo, hi, n = ci[cikey]
        axes[0].errorbar([med * 100], [y[i]], xerr=[[med * 100 - lo * 100], [hi * 100 - med * 100]], fmt=marks[i], color=cols[i],
                         capsize=3, markersize=5.5, elinewidth=1.3)
        axes[0].annotate(f"{med*100:.2f}%", (med * 100, y[i]), xytext=(0, 7), textcoords="offset points",
                         fontsize=6.6, ha="center", va="bottom")
        axes[1].barh(y[i], c["wape"], 0.55, color=cols[i], hatch=["", "////", "xxxx", "...."][i], edgecolor="#222222", linewidth=0.4)
        axes[1].annotate(f"{c['wape']:.2f}%", (c["wape"], y[i]), xytext=(3, 0), textcoords="offset points", fontsize=6.6, va="center")
        axes[2].barh(y[i], c["mase"], 0.55, color=cols[i], hatch=["", "////", "xxxx", "...."][i], edgecolor="#222222", linewidth=0.4)
        axes[2].annotate(f"{c['mase']:.3f}; {c['mase_lt1']:.0f}% < 1", (c["mase"], y[i]), xytext=(3, 0),
                         textcoords="offset points", fontsize=6.4, va="center", zorder=5,
                         bbox=dict(boxstyle="square,pad=0.1", facecolor="white", edgecolor="none"))   # over the 1.0 line
    axes[0].set_yticks(y); axes[0].set_yticklabels([p[1] for p in pops_], fontsize=7)
    axes[0].set_title("Median product MAPE, %\n(95% interval)", fontsize=7.8); axes[0].set_xlim(15, 50)
    axes[1].set_title("Pooled WAPE, %", fontsize=7.8); axes[1].set_xlim(0, 45)
    axes[2].set_title("Median MASE\n(share of products below 1)", fontsize=7.8); axes[2].set_xlim(0, 1.25)
    axes[2].axvline(1, color="#555555", linestyle=":", linewidth=0.9)
    for ax in axes:
        mf.ygrid(ax, "x")
    fig.suptitle("Forecast accuracy as served, one month ahead, by population", fontsize=8.5)
    n = foot(fig, "s")
    finish(plt, fig, "fig_s_accuracy_by_population", n, axis_room=0.45, top=0.82, left=0.23)
    CAPTIONS["fig_s_accuracy_by_population"] = {
        "title": "Forecast Accuracy as Served by Population: Median MAPE with Intervals, Pooled WAPE and Median MASE",
        "population": (f"Unilever; all scored {cells['all scored']['products']} products (MAPE {cells['all scored']['mape_products']}), "
                       f"forecastable {cells['forecastable']['products']}, forecastable decided in advance {e4['products']} (MAPE {e4['mape_products']}), "
                       f"order plan {cells['order plan']['products']}"),
        "window": "Mar 2025-Feb 2026, run 21 one-step backtest", "interval": "MAPE: 95% product bootstrap, 10,000 resamples; WAPE and MASE: point values",
        "source": f"docs/EVALUATION_METRICS.json; {SRC}/h1_final/final_values.json, mape_ci.json",
        "values": {"cells": cells, "e4": e4, "mape_ci": ci}}


def _cell(c: dict) -> dict:
    return {"wape": c["WAPE"] * 100, "mase": c["MASE"], "mase_lt1": c["MASE_share_below_1"] * 100, "mape": c["MAPE"] * 100,
            "products": c["products"], "mape_products": c["MAPE_products"], "mase_products": c["MASE_products"]}


def _eval_cells(ev) -> dict:
    """docs/EVALUATION_METRICS.json figures.card.<population> (pinned run 21, card window Mar 2025-Feb 2026)."""
    fc = ev["figures"]["card"]
    return {"all scored": _cell(fc["all_scored"]), "forecastable": _cell(fc["forecastable"]), "order plan": _cell(fc["order_plan"])}


def _e4_cells(fv) -> dict:
    """h1_final/final_values.json cells.card['forecastable (b) ex-ante E4'] (rule chosen on Jan 2024-Feb 2025)."""
    return _cell(fv["cells"]["card"]["forecastable (b) ex-ante E4"])


def fig_t(plt):
    """Shortage scenarios: lost sales and stock under a supplier ceiling, production LP against three rationing rules."""
    cells = [c for c in f1_cells() if c["R"] == 5]
    held = inv_blocks()["counts"][("rule_x", "TEST")]      # the same bar population (backtest row, >= 6 earlier errors)
    FOOT_EXTRA["simulated"] = held[1]
    names = [("production staged LP", None, OI["blue"], "o", "-"), ("proportional rationing", "proportional rationing", OI["orange"], "s", "--"),
             ("equal weeks of cover", "equal weeks of cover", OI["green"], "D", ":"),
             ("greedy lost-at-cost per piece", "greedy lost-at-cost per piece", OI["vermillion"], "^", "-.")]
    x = [c["alloc"] for c in cells]
    fig, (a1, a2) = plt.subplots(1, 2, figsize=(6.5, 3.4))
    for label, key, col, mk, ls in names:
        for ax, val, dkey in ((a1, "lost", "d_lost"), (a2, "stock", "d_stock")):
            if key is None:
                ys = [c["ref_" + val] for c in cells]
                ax.plot(x, ys, color=col, marker=mk, linestyle=ls, linewidth=1.5, markersize=5, label="Production staged LP (served)")
            else:
                ys = [c["cands"][key][val] for c in cells]
                lo = [c["ref_" + val] + c["cands"][key][dkey][1] for c in cells]
                hi = [c["ref_" + val] + c["cands"][key][dkey][2] for c in cells]
                ax.errorbar(x, ys, yerr=[[y - l for y, l in zip(ys, lo)], [h - y for y, h in zip(ys, hi)]], color=col, marker=mk,
                            linestyle=ls, linewidth=1.2, markersize=4.5, capsize=2.5, markerfacecolor="white", label=label.capitalize())
    a1.set_title("Lost sales at cost, PHP M over 6 months", fontsize=7.8)
    a2.set_title("Average stock at cost, PHP M per month", fontsize=7.8)
    for ax in (a1, a2):
        ax.set_xticks(x); ax.set_xticklabels([f"{v}%" for v in x]); ax.set_xlabel("Supplier ceiling, % of prior-year pieces / 12")
        mf.ygrid(ax)
    h_, l_ = a1.get_legend_handles_labels(); fig.legend(h_, l_, fontsize=6.3, loc="upper center", ncol=4, bbox_to_anchor=(0.5, 0.915), handlelength=2.6)
    fig.suptitle("Supply-shortage scenarios: the served LP against three rationing rules (review 5 days)", fontsize=8.5)
    n = foot(fig, "t")
    finish(plt, fig, "fig_t_shortage_scenarios", n, axis_room=0.75, top=0.76)
    CAPTIONS["fig_t_shortage_scenarios"] = {
        "title": "Supply-Shortage Scenarios: Lost Sales and Stock of the Served LP against Three Rationing Rules",
        "population": f"Unilever, {pops()['planned']} planned products; {held[0]:,} product-months ({held[1]} products) with a backtest row and at least six earlier errors",
        "window": "Held out Sep 2025-Feb 2026; ceilings 10/15/20/25% of the active products' prior-year pieces / 12; review 5 days (21 days gives the same LP values)",
        "interval": ("95% product bootstrap of the paired difference, 2,000 resamples. The served LP line has no interval "
                     "because it is the reference: each interval is a rule's difference from the served LP, drawn around the "
                     "rule's own value, so one that does not reach the served point is a difference the data can tell from "
                     "zero"),
        "source": f"{SRC}/f1_supply/results_f1.out",
        "values": cells}


def fig_u(plt):
    """Calibration of the stated forecast band: nominal against actual coverage."""
    rows = {}
    for line in (SWEEP / "g2_intervals" / "calib.csv").read_text(encoding="utf-8").splitlines()[1:]:
        p = line.split(",")
        if p[2] == "own" and p[3] == "v_stored" and p[5] == "all":
            rows[(p[0], p[1], int(p[4]))] = (float(p[8]), float(p[9]) if p[9] else None, float(p[10]) if p[10] else None, int(p[6]), int(p[7]))
    a90 = re.search(r"218 2025-03\.\.2026-02: stored-rule 90% band coverage ([\d.]+)% \[([\d.]+), ([\d.]+)\] of (\d+) product-months, (\d+) products",
                    (SWEEP / "g2_intervals" / "fig10.out").read_text(encoding="utf-8"))
    fig, ax = plt.subplots(figsize=(6.5, 3.6))
    ax.plot([45, 95], [45, 95], color="#555555", linestyle=":", linewidth=1, label="Perfect calibration")
    P = pops()
    pm = lambda popn, win: rows[(popn, win, 90)][3]       # product-months scored at that level (same at 50/80/90)
    series = [(("115", "TEST"), f"{P['planned']} planned products, held out ({pm('115', 'TEST'):,} p-m)", OI["blue"], "o", "-"),
              (("218", "TEST"), f"{P['scored_card']} scored products, held out ({pm('218', 'TEST'):,} p-m)", OI["vermillion"], "s", "--"),
              (("218", "AUDIT"), f"{P['scored_card']} scored products, Mar 2025-Feb 2026 ({pm('218', 'AUDIT'):,} p-m)", OI["green"], "D", "-.")]
    for (popn, win), label, col, mk, ls in series:
        lv = [50, 80, 90]
        ys = [rows[(popn, win, l)][0] for l in lv]
        lo = [rows[(popn, win, l)][1] for l in lv]
        hi = [rows[(popn, win, l)][2] for l in lv]
        if win == "AUDIT" and a90:
            lo = [None, None, float(a90.group(2))]; hi = [None, None, float(a90.group(3))]
        ax.plot(lv, ys, color=col, marker=mk, linestyle=ls, linewidth=1.3, markersize=5, label=label,
                markerfacecolor=col if popn == "115" else "white")
        for xv, yv, l, h in zip(lv, ys, lo, hi):
            if l is not None:
                ax.errorbar([xv], [yv], yerr=[[yv - l], [h - yv]], color=col, capsize=3, linewidth=1.1)
    ax.annotate(f"{float(a90.group(1)):.1f}% [{a90.group(2)}, {a90.group(3)}]" if a90 else "", (90, float(a90.group(1)) if a90 else 0),
                xytext=(8, -14), textcoords="offset points", fontsize=7, color=OI["green"])
    ax.set_xlabel("Stated coverage of the band, %"); ax.set_ylabel("Share of months with the actual inside, %")
    ax.set_xticks([50, 80, 90]); ax.set_xlim(45, 95); ax.set_ylim(45, 95)
    mf.ygrid(ax, "both")
    ax.legend(fontsize=6.6, loc="upper left")
    ax.set_title("Forecast band (F +/- z x holdout RMSE, one month ahead): stated against actual coverage", fontsize=8.5)
    n = foot(fig, "u")
    finish(plt, fig, "fig_u_band_coverage", n, axis_room=0.5, top=0.9)
    CAPTIONS["fig_u_band_coverage"] = {
        "title": "Calibration of the Forecast Range: Stated against Actual Coverage",
        "population": (f"Unilever; {P['planned']} planned products ({pm('115', 'TEST'):,} held-out product-months); the card's {P['scored_card']} scored products "
                       f"({pm('218', 'TEST'):,} held-out; {pm('218', 'AUDIT'):,} in Mar 2025-Feb 2026, {rows[('218', 'AUDIT', 90)][4]} products)"),
        "window": "Held out Sep 2025-Feb 2026; Mar 2025-Feb 2026", "interval": "95% product bootstrap",
        "source": f"{SRC}/g2_intervals/calib.csv, fig10.out, results.md section 10",
        "values": {f"{k[0]} {k[1]} {k[2]}": v for k, v in rows.items() if k[0] in ("115", "218") and k[1] in ("TEST", "AUDIT")}}


def fig_v(plt):
    """127 alternatives tested against the served method: p values against the Holm thresholds."""
    h = json.loads((SWEEP / "holm4.json").read_text(encoding="utf-8"))
    rows = sorted(h["rows"].items(), key=lambda kv: kv[1]["rank"])
    FOOT_EXTRA["n"] = h["n"]
    passes = sum(1 for _, r in rows if r["H1_pass"] or r["H2_pass"])
    fig, ax = plt.subplots(figsize=(6.5, 3.6))
    ranks = [r["rank"] for _, r in rows]
    ax.plot(ranks, [r["holm_threshold"] for _, r in rows], color="#333333", linestyle="--", linewidth=1, label="Holm threshold at rank")
    look = {"no win": (OI["blue"], "o", "No win (fails the bar)"), "WIN": (OI["vermillion"], "*", "Nominal win (not significant after Holm)"),
            "inert": (OI["orange"], "s", "Inert (identical to the served method)")}
    for verdict, (col, mk, label) in look.items():
        pts = [(r["rank"], max(r["p"], 1e-4)) for _, r in rows if r["verdict"] == verdict]
        if pts:
            ax.scatter([p[0] for p in pts], [p[1] for p in pts], color=col, marker=mk, s=40 if mk == "*" else 14,
                       edgecolor="#222222" if mk != "o" else "none", linewidth=0.4, label=label, zorder=3)
    rej = sum(1 for _, r in rows if r["holm_rejects_null"])
    ax.set_yscale("log"); ax.set_xlabel(f"Rank by p value ({h['n']} alternatives)"); ax.set_ylabel("Two-sided bootstrap p value")
    ax.axvline(rej + 0.5, color="#777777", linewidth=0.7, linestyle=":")
    # Not "all in the losing direction" (the 2026-11-29 text): greedy rationing's rejected cells lose less at cost and hold more
    # stock (a trade-off the bar scores as no win). holm4.json carries no direction, so the chart says only what it holds.
    ax.text(rej - 1.5, 3e-3, f"{rej} differ significantly\nafter Holm; none is\na win under the bar", fontsize=6.6, va="bottom", ha="right")
    ax.legend(fontsize=6.6, loc="upper left"); mf.ygrid(ax)
    ax.set_title("Every alternative forecast, policy and LP variant against the served method "
                 + ("(none passes)" if passes == 0 else f"({passes} pass)"), fontsize=8.5)
    n = foot(fig, "v")
    finish(plt, fig, "fig_v_holm_127_alternatives", n, axis_room=0.5, top=0.9)
    CAPTIONS["fig_v_holm_127_alternatives"] = {
        "title": "One Hundred Twenty-Seven Alternatives Tested against the Served Method, with Holm Thresholds",
        "population": f"Unilever; {pops()['planned']} planned products (policy, LP and shortage candidates) or the card's {pops()['scored_card']} scored products (forecast candidates)",
        "window": "Win test on held-out Sep 2025-Feb 2026; settings chosen on Jul 2024-Aug 2025", "interval": f"two-sided product-bootstrap p values, 10,000 resamples (2,000 for {sum(1 for _, r in rows if r['B'] == 2000)} candidates)",
        "source": f"{SRC}/holm4.json", "values": {"n": h["n"], "holm_rejections": rej,
        "wins_surviving_holm": sum(1 for _, r in rows if r["verdict"] == "WIN" and r["holm_rejects_null"]),
        "nominal_wins": [k for k, r in rows if r["verdict"] == "WIN"], "inert": sum(1 for _, r in rows if r["verdict"] == "inert")}}


STORED_NEW = {
    "fig_r_plan_vs_rule_stock_lost_sales": ["inventory/inv.out"],
    "fig_s_accuracy_by_population": ["docs/EVALUATION_METRICS.json", "h1_final/final_values.json", "h1_final/mape_ci.json"],
    "fig_t_shortage_scenarios": ["f1_supply/results_f1.out", "inventory/inv.out"],
    "fig_u_band_coverage": ["g2_intervals/calib.csv", "g2_intervals/fig10.out"],
    "fig_v_holm_127_alternatives": ["holm4.json"],
}


def stored_new(stem: str) -> str:
    """The files an r-v figure reads instead of live, each with its date."""
    out = []
    for name in STORED_NEW[stem]:
        path = REPO / name if name.startswith("docs/") else SWEEP / name
        out.append(f"{path.relative_to(REPO).as_posix()} (dated {mf.stored_date(path)})")
    return "; ".join(out)


def finish_manifest(figs: dict, d: dict) -> None:
    """The colour manifest: manuscript_figures' a-q part, then r-v, the run it all came from and where each chart's
    data came from."""
    text = mf.MANIFEST.read_text(encoding="utf-8")
    text = text.replace("`reports/figures/fig_", "`reports/figures/colour/fig_")
    text = text.replace("Generated by `python -m scripts.manuscript_figures`; do not edit by hand.",
                        "Generated by `python reports/figures/colour/make_colour_figures.py`; do not edit by hand.")
    commit = subprocess.run(["git", "-C", str(REPO), "rev-parse", "--short", "HEAD"], capture_output=True, text=True).stdout.strip()
    rec = d["api"]["recommendations"]
    plan = mf.plan_items(d)
    run = ["## This run", "",
           f"Run {datetime.datetime.now().astimezone():%Y-%m-%d %H:%M %z} from commit {commit} plus the working tree. Live "
           f"reads were read-only. Live plan read: cycle {rec['planning_cycle_date']}, lp_run {d['lp_run']}, {len(plan)} rows, "
           f"{round(plan.plan_q_i.sum()):,} pieces.", "",
           "## Where each chart's data came from", "", "| Chart | File | Data |", "|---|---|---|"]
    for f in figs.values():
        src = {"g": mf.BAKEOFF, "l": mf.CELLS}.get(f.letter)
        what = (f"**from stored output, not live**: {src.relative_to(REPO).as_posix()} (dated {mf.stored_date(src)})"
                if src else "read from live in this run")
        run.append(f"| {f.letter} | {f.file} | {what} |")
    for stem in CAPTIONS:
        run.append(f"| {stem.split('_')[1]} | {stem}.png | **from stored output, not live**: {stored_new(stem)} |")
    run.append("")
    text = text.replace("## Numbering scheme", "\n".join(run) + "\n## Numbering scheme", 1)
    tail = ["## Figures r to v (no number in the manuscript map; no manuscript check)", ""]
    for stem, c in CAPTIONS.items():
        tail += [f"### {c['title']}", "", f"File: `reports/figures/colour/{stem}.png`", "",
                 f"Caption: {c['title']}. Population: {c['population']}. Window: {c['window']}. Interval: {c['interval']}. "
                 f"From stored output, not live: {stored_new(stem)}.", ""]
    mf.MANIFEST.write_text(text.rstrip("\n") + "\n\n" + "\n".join(tail), encoding="utf-8")


def main() -> int:
    plt = mf.style()
    if "--new-only" in sys.argv[1:]:                 # redraw r-v only (no database); captions_new.json keeps a-q from the last full run
        for fn in (fig_r, fig_s, fig_t, fig_u, fig_v):
            fn(plt)
        cap = HERE / "captions_new.json"
        old = json.loads(cap.read_text(encoding="utf-8")) if cap.exists() else {"a_to_q": {}}
        cap.write_text(json.dumps({"a_to_q": old["a_to_q"], "r_to_v": CAPTIONS}, indent=1, ensure_ascii=False, default=str) + "\n",
                       encoding="utf-8")
        print(f"redrew r-v: {len(written)} files")
        return 0
    print("loading live (read-only) through scripts.manuscript_figures.load() ...")
    d = mf.load()
    # The two footers that count rows take the count from the data read here (2026-12-02: the merged re-codes moved 175 -> 167
    # products with a forecast score and 4,370 -> 4,260 Tier A product-months; literals would have gone stale).
    mm = d["mase"]
    shown = mf.block_models_shown(d["cells"])["all"]
    PLAIN["l"] = (f"{UL}, Tier A products; {len(shown)} of the {d['cells'].model.nunique()} tested versions drawn",
                  PLAIN["l"][1])
    conn, cur = mf.connect()
    try:
        d["lp_run"] = int(mf.sql(cur, "SELECT MAX(lp_run_key) AS k FROM lp_recommendation WHERE planning_cycle_date = %s",
                                 d["api"]["recommendations"]["planning_cycle_date"]).k.iloc[0])
    finally:
        conn.rollback()
        conn.close()
    PLAIN["k"] = (f"{UL}, {int(((mm.status == 'ok') & mm.mase.notna()).sum())} Tier A products with a forecast score", PLAIN["k"][1])
    PLAIN["p"] = (f"{UL}, {len(mf.tier_a_dec(d)):,} Tier A product-months, each forecast from the months before it", PLAIN["p"][1])
    figs, held, total = {}, [], 0
    for fn in mf.FIG_FUNCS:
        f = fn(plt, d)
        figs[f.letter] = f
        plt.close("all")
        total += len(f.checks)
        held += [{"figure": f.letter, "check": label, "live": mf._plain(got), "manuscript": mf._plain(exp), "basis": basis}
                 for label, got, exp, ok, basis in f.checks if not ok]
        print(f"  {f.letter}  {len(f.checks):3d} checks, {sum(1 for c in f.checks if not c[3])} disagree  {f.file}")
    mf.write_manifest(figs)
    mf.write_tables(d)
    pin = json.loads((REPO / "docs" / "MANUSCRIPT_HELD_CHECKS.json").read_text(encoding="utf-8"))
    key = lambda x: (x["figure"], x["check"])
    was, now = {key(x): x for x in pin["held"]}, {key(x): x for x in held}
    (HERE / "held_checks_now.json").write_text(json.dumps({
        "what": "Manuscript statements that disagree with live, recomputed by this run (read-only), beside the pinned list.",
        "checks_total": total, "held_now": len(held), "held_pinned": len(pin["held"]),
        "same_as_pinned": sum(1 for k in now if k in was and (was[k]["live"], was[k]["manuscript"]) == (now[k]["live"], now[k]["manuscript"])),
        "new": [now[k] for k in now if k not in was], "gone": [was[k] for k in was if k not in now], "held": held},
        indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"manuscript checks: {total}, disagree now {len(held)}, pinned {len(pin['held'])}")
    for fn in (fig_r, fig_s, fig_t, fig_u, fig_v):
        try:
            fn(plt)
            print(f"  {fn.__name__} written")
        except FileNotFoundError as e:
            print(f"  {fn.__name__} SKIPPED: {e.filename} absent (git-ignored harness output; clean clone)")
    finish_manifest(figs, d)
    old = {f.file: {"title": f.title, "source": f.source, "period": f.period, "not_shown": f.not_shown, "extra": f.extra}
           for f in figs.values()}
    for stem, c in CAPTIONS.items():
        c["stored_not_live"] = stored_new(stem)
    (HERE / "captions_new.json").write_text(json.dumps({"a_to_q": old, "r_to_v": CAPTIONS}, indent=1, ensure_ascii=False, default=str) + "\n",
                                            encoding="utf-8")
    print(f"wrote {len(written)} image files to {HERE.relative_to(REPO)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
