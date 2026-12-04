"""Items 7-8: coverage, width, interval score, pinball loss per band method x level x window x population x group.
Reads panel.pkl (this folder's own output of build.py). Writes calib.csv and prints the tables."""
import os, pickle, numpy as np, pandas as pd
HERE = os.path.dirname(os.path.abspath(__file__))
P = pickle.load(open(f"{HERE}/panel.pkl", "rb"))["P"]   # own output, offline
METHODS = ["v_stored", "i_normal", "ii_empq", "iii_conf", "iv_grpconf"]
LEVELS = (50, 80, 90)
WIN = {"TRAIN": ("2024-07", "2025-08"), "TEST": ("2025-09", "2026-02"), "AUDIT": ("2025-03", "2026-02")}
POPS = {"115": P.in115, "218": P.in218}
rng = np.random.default_rng(20261129)

def metrics(d, m, lv):
    lo, hi, y = d[f"{m}_lo{lv}"].to_numpy(), d[f"{m}_hi{lv}"].to_numpy(), d.y.to_numpy()
    a = 1 - lv / 100
    cov = (y >= lo - 1e-9) & (y <= hi + 1e-9)
    w = hi - lo
    isc = w + 2 / a * np.maximum(lo - y, 0) + 2 / a * np.maximum(y - hi, 0)
    tl, th = a / 2, 1 - a / 2
    pin = 0.5 * (np.maximum(tl * (y - lo), (tl - 1) * (y - lo)) + np.maximum(th * (y - hi), (th - 1) * (y - hi)))
    relw = np.where(d.F.to_numpy() > 0, w / np.maximum(d.F.to_numpy(), 1e-9), np.nan)
    return cov, w, isc, pin, relw

def boot_cov(d, cov):
    pk = d.pk.to_numpy(); u = np.unique(pk); idx = {k: np.where(pk == k)[0] for k in u}
    sums = np.array([cov[idx[k]].sum() for k in u]); ns = np.array([len(idx[k]) for k in u])
    bs = []
    for _ in range(2000):
        s = rng.integers(0, len(u), len(u)); bs.append(sums[s].sum() / ns[s].sum())
    return np.percentile(bs, [2.5, 97.5]) * 100

rows = []
for pop, pmask in POPS.items():
    for wn, (a, b) in WIN.items():
        base = P[pmask & (P.t >= a) & (P.t <= b)]
        if base.empty: continue
        common = base.dropna(subset=[f"{m}_hi90" for m in METHODS])
        for setname, D in (("own", base), ("common", common)):
            for m in METHODS:
                for lv in LEVELS:
                    d = D.dropna(subset=[f"{m}_hi{lv}"])
                    if d.empty: continue
                    for g, dg in [("all", d)] + list(d.groupby("cgrp")):
                        cov, w, isc, pin, relw = metrics(dg, m, lv)
                        lo_ci, hi_ci = (boot_cov(dg, cov) if (g == "all" and wn == "TEST") else (np.nan, np.nan))
                        rows.append(dict(popn=pop, window=wn, set=setname, method=m, level=lv, group=g, n=len(dg),
                                         products=dg.pk.nunique(), coverage=100 * cov.mean(), cov_lo=lo_ci, cov_hi=hi_ci,
                                         below=100 * (dg.y.to_numpy() < dg[f"{m}_lo{lv}"].to_numpy() - 1e-9).mean(),
                                         above=100 * (dg.y.to_numpy() > dg[f"{m}_hi{lv}"].to_numpy() + 1e-9).mean(),
                                         mean_width=w.mean(), median_rel_width=np.nanmedian(relw), interval_score=isc.mean(),
                                         pinball=pin.mean()))
R = pd.DataFrame(rows); R.to_csv(f"{HERE}/calib.csv", index=False)
pd.set_option("display.width", 250); pd.set_option("display.max_rows", 500)
fmt = lambda x: x.round(1)
print("== ALL groups, own set (each method's own covered product-months)")
t = R[(R.group == "all") & (R.set == "own")][["popn", "window", "method", "level", "n", "products", "coverage", "cov_lo", "cov_hi", "below", "above", "mean_width", "median_rel_width", "interval_score", "pinball"]]
print(t.round(2).to_string(index=False))
print("\n== ALL groups, common set")
t = R[(R.group == "all") & (R.set == "common")][["popn", "window", "method", "level", "n", "coverage", "mean_width", "median_rel_width", "interval_score", "pinball"]]
print(t.round(2).to_string(index=False))
print("\n== by calibration group, TEST and TRAIN, own set, coverage (n)")
g = R[(R.group != "all") & (R.set == "own") & (R.window.isin(["TRAIN", "TEST"]))]
g = g.assign(cell=g.coverage.round(1).astype(str) + " (" + g.n.astype(str) + ")")
print(g.pivot_table(index=["popn", "window", "method", "group"], columns="level", values="cell", aggfunc="first").to_string())
# interval bar
print("\n== interval bar (TEST, own set): within 3 points at 50/80/90 on the 115 and the 218")
for m in METHODS:
    ok = True; parts = []
    for pop in ("115", "218"):
        for lv in LEVELS:
            c = R[(R.popn == pop) & (R.window == "TEST") & (R.set == "own") & (R.method == m) & (R.level == lv) & (R.group == "all")]
            if c.empty: ok = False; parts.append(f"{pop}/{lv}: none"); continue
            v = float(c.coverage.iloc[0]); parts.append(f"{pop}/{lv}: {v:.1f}"); ok &= abs(v - lv) <= 3
    print(f"{m:12s} {'PASS' if ok else 'fail'}  " + "  ".join(parts))
