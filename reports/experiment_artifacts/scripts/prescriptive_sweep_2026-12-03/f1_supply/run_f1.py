import time, collections, json, pickle
from policies import *
from bar import report, fmt_summary
t0 = time.time(); results = []
for R in (5.0, 21.0):
    for pct in (10, 15, 20, 25):
        C = alloc_ceiling(pct); cell = f"alloc {pct}% R={R:g}"
        ref = run(lp_policy(R, C, tag=cell), ceiling=C)
        print(f"\n######## CELL {cell}  (ceiling = {pct}% of the active products' prior-year pieces / 12; L = 3)")
        print("  reference " + fmt_summary("production staged LP", ref, TEST))
        for nm, mk in (("proportional rationing", proportional), ("greedy lost-at-cost per piece", greedy_lost), ("equal weeks of cover", equal_cover)):
            cand = run(mk(R, C), ceiling=C)
            v, p, txt = report(f"{cell} | {nm}", cand, ref=ref, primary="lost", ref_name="production LP")
            print(txt); results.append((cell, nm, v, p))
        print("  elapsed", round(time.time() - t0), flush=True)
json.dump(results, open("results_f1.json", "w"))
print("\nSUMMARY"); [print("  ", r) for r in results]
print("LP stage statuses:", dict(collections.Counter((s[2], s[3], s[4]) for s in STATUS)))
print("ceiling violations scaled by the harness:", len(VIOLATIONS))
