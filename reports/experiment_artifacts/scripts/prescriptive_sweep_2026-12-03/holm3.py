"""Final correction (seventh brief, 2026-11-29): every candidate with a win test to date.
115 from holm2.json (p replaced by the 10,000-resample p where h3_rerun/p10k.json re-scored it), + item 2 (h2_forecast),
+ F1-F5 (h2_forecast), + F6a/F6b (h4_gbm), + 0 interval-into-plan tests (no interval method passed the interval bar) = 123.
With --with-addendum5: + F7-F10 (h5_more, addendum 5) = 127, written to holm4.json / holm4.md.
H1: Holm step-down as registered (bar.holm, two-sided p, alpha 0.05); a candidate passes H1 when its verdict is WIN and Holm keeps it.
H2: conservative reading (addendum 4): a WIN must have p <= 0.05 / N. H2 decides "passes"."""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, "harness"))
from bar import holm
H2J = json.load(open(os.path.join(HERE, "holm2.json"))); R10 = json.load(open(os.path.join(HERE, "h3_rerun", "p10k.json")))
rows = {}
for k, p in H2J["p"].items():
    r = R10.get(k)
    if r is not None and r["p10k"] is not None:
        rows[k] = {"p": min(1.0, r["p10k"]), "verdict": r["verdict10k"], "B": 10000, "source": "h3_rerun/p10k.json", "p2k": p,
                   "point_match": r["point_match"] or r["verdict10k"] == "inert"}
    else:
        rows[k] = {"p": min(1.0, p), "verdict": H2J["verdict"][k], "B": 2000, "source": "holm2.json (p >= 0.05, not re-scored)", "p2k": p}
WITH5 = "--with-addendum5" in sys.argv; TAG = "holm4" if WITH5 else "holm3"
SRC = [("h2_forecast/results.json", 10000), ("h4_gbm/results.json", 10000)] + ([("h5_more/results.json", 10000)] if WITH5 else [])
for f, B in SRC:
    for k, v in json.load(open(os.path.join(HERE, f))).items():
        if k.startswith("_"): continue
        rows[k] = {"p": min(1.0, v["p"]), "verdict": v["verdict"], "B": B, "source": f}
N = len(rows); assert N == (127 if WITH5 else 123), N
keep = holm({k: r["p"] for k, r in rows.items()})
order = sorted(rows, key=lambda k: rows[k]["p"])
for i, k in enumerate(order):
    r = rows[k]; r["rank"] = i + 1; r["holm_threshold"] = 0.05 / (N - i); r["holm_rejects_null"] = keep[k]
    r["H1_pass"] = r["verdict"] == "WIN" and keep[k]
    r["bonferroni_threshold"] = 0.05 / N; r["H2_pass"] = r["verdict"] == "WIN" and r["p"] <= 0.05 / N
wins = [k for k in order if rows[k]["verdict"] == "WIN"]
print(f"N = {N}; Bonferroni threshold {0.05/N:.6f}; Holm rejections (either direction): {sum(keep.values())}")
print("nominal WIN verdicts:", [(k, rows[k]["p"], round(rows[k]['holm_threshold'], 6)) for k in wins])
print("H1 pass:", [k for k in order if rows[k]["H1_pass"]], "| H2 pass:", [k for k in order if rows[k]["H2_pass"]])
nm = [k for k, r in rows.items() if r.get("point_match") is False]; print("point mismatches:", nm)
json.dump({"n": N, "bonferroni_threshold": 0.05 / N, "rows": {k: rows[k] for k in order}}, open(os.path.join(HERE, TAG + ".json"), "w"), indent=1)
L = ["| # | Candidate | verdict | p (B) | Holm threshold at rank | Holm rejects null | H1 pass | Bonferroni threshold | H2 pass |", "|---|---|---|---|---|---|---|---|---|"]
for k in order:
    r = rows[k]
    L.append(f"| {r['rank']} | {k} | {r['verdict']} | {r['p']:.4f} ({r['B']:,}) | {r['holm_threshold']:.6f} | {'yes' if r['holm_rejects_null'] else 'no'} | "
             f"{'PASS' if r['H1_pass'] else 'fail'} | {r['bonferroni_threshold']:.6f} | {'PASS' if r['H2_pass'] else 'fail'} |")
open(os.path.join(HERE, TAG + ".md"), "w", encoding="utf-8").write("\n".join(L) + "\n")
