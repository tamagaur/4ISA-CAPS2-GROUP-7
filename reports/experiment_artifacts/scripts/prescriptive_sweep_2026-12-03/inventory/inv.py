"""Inventory brief (2026-11-29, eighth brief). Offline: the FROZEN harness (../harness/simx.py, not edited) on this sweep's own
pickles, plus the 2026-11-17 full backup (parquet) for SSM's observed counts. No database connection.

Comparisons: the served plan (simx.dsd(win=8), case packs up, as served) against SSM's 3-week rule read two ways:
  EX-VAT (primary): month-end stock at cost = 3 weeks of sales at selling price without VAT, so k_i = 3 x (p_i/1.12)/c_i weeks of
                    pieces (p_i trailing 12-month recorded selling price per piece, VAT-inclusive; c_i last purchase price per piece).
  PIECES (beside):  k = 3 weeks of forecast pieces.
Population: Unilever, the 115 planned products of lp_run 10, product-months with a backtest row (run 21) and >= 6 earlier errors
(the bar population: TEST Sep 2025-Feb 2026, AUDIT Mar 2025-Feb 2026). Intervals: 95% product bootstrap, 10,000 resamples, one
resample matrix shared by every statistic (paired)."""
import os, sys, json, math, calendar
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, "..", "harness"))
from simx import *                                  # frozen harness
import simx
B = 10000; SEED = 20261129
OUT = {}
def say(*a):
    print(*a, flush=True)
# ------------------------------------------------------------------ policies
def xprice(k, t):
    p = price(k, t); return (p/1.12) if p else None
def rule_x(kw=3.0):
    def pol(t, act, S):
        out = {}
        for k in act:
            F = FD[k][t][0]; px = xprice(k, t); kk = kw*px/COST[k] if px else kw; out[k] = F + kk*F/WPM
        return out
    return pol
POL = {"served": dsd(win=8.0), "rule_x": rule_x(3.0), "rule_p": rule(3.0)}
RUNS = {n: run(p) for n, p in POL.items()}
RUNS_NR = {n: run(p, pack="none") for n, p in POL.items()}
NOPRICE = sum(1 for k in KEYS for t in MONTHS if t in FD.get(k, {}) and xprice(k, t) is None)
say("product-months with no trailing price (rule falls back to k=3, demand ex-VAT at cost):", NOPRICE)
OUT["noprice_rows"] = NOPRICE
# ------------------------------------------------------------------ row enrichment
def prev_month(t): return str(pd.Period(t, "M") - 1)
def enrich(df):
    d = df.copy()
    px = np.array([xprice(k, t) or np.nan for k, t in zip(d.pk, d.t)])
    d["px"] = np.where(np.isnan(px), d.c, px)                        # selling price ex VAT per piece (fallback: cost)
    d["kk_x"] = 3.0*d.px/d.c; d["kk_p"] = 3.0
    d["dim"] = [calendar.monthrange(int(t[:4]), int(t[5:]))[1] for t in d.t]
    d["so_days"] = np.where(d.D > d.A + 1e-9, (1 - np.clip(d.A, 0, None)/d.D.where(d.D > 0, 1))*d.dim, 0.0)
    for r in ("x", "p"):
        need = d.D*(1 + d[f"kk_{r}"]/WPM)
        d[f"exc_{r}"] = (d.A - need).clip(lower=0); d[f"short_{r}"] = (need - d.A).clip(lower=0)
        d[f"buf_{r}"] = d[f"kk_{r}"]*d.D/WPM
    prevD = np.array([SER[k].get(prev_month(t), np.nan) for k, t in zip(d.pk, d.t)])
    d["dead"] = ((d.S2 > 1e-6) & (d.D <= 0) & (prevD == 0)).astype(int)
    d["Dc"] = d.D*d.c; d["Dx"] = d.D*d.px; d["soldc"] = d.sold*d.c
    return d
EN = {n: enrich(df) for n, df in RUNS.items()}
ENNR = {n: enrich(df) for n, df in RUNS_NR.items()}
# per-product sums over a window
PCOLS = ["n", "D", "sold", "so", "so_days", "end_p", "end_q", "Dc", "Dx", "soldc", "lost_p", "buy_p",
         "exc_x", "exc_xp", "short_x", "short_xp", "buf_xp", "exc_p", "exc_pp", "short_p", "short_pp", "buf_pp", "dead", "dead_q", "dead_p"]
def prod_sums(d, w, elig=True):
    x = d[(d.t >= w[0]) & (d.t <= w[1])]
    if elig: x = x[x.elig]
    x = x.assign(n=1, end_q=x.S2, exc_xp=x.exc_x*x.c, short_xp=x.short_x*x.c, buf_xp=x.buf_x*x.c, exc_pp=x.exc_p*x.c,
                 short_pp=x.short_p*x.c, buf_pp=x.buf_p*x.c, dead_q=x.S2*x.dead, dead_p=x.S2*x.c*x.dead)
    return x.groupby("pk")[PCOLS].sum().reindex(KEYS).fillna(0.0)
def month_matrix(d, w, col, elig=True):
    x = d[(d.t >= w[0]) & (d.t <= w[1])]
    if elig: x = x[x.elig]
    ms = [str(m) for m in pd.period_range(w[0], w[1], freq="M")]
    return x.pivot_table(index="pk", columns="t", values=col, aggfunc="sum").reindex(index=KEYS, columns=ms).fillna(0.0).to_numpy()
n = len(KEYS); rng = np.random.default_rng(SEED)
W = rng.multinomial(n, np.full(n, 1.0/n), size=B).astype(float)        # B x n resample counts, shared by every statistic
W0 = np.ones(n)
def ci(pt, draws):
    d = np.asarray(draws, float); d = d[~np.isnan(d)]; lo, hi = np.percentile(d, [2.5, 97.5])
    p = max(2*min((d <= 0).mean(), (d >= 0).mean()), 1.0/len(d))
    return [float(pt), float(lo), float(hi), float(min(p, 1.0))]
def f3(v, u=""):
    return f"{v[0]:+.3f}{u} [{v[1]:+.3f}, {v[2]:+.3f}]"
WIN = {"TEST": TEST, "AUDIT": AUDIT}
# ------------------------------------------------------------------ reproduce the earlier figures (CONTEXT TO VERIFY)
say("\n=== REPRODUCE: audit basis (all product-months of the window, no rounding), served vs rule, stock at cost")
rep = {}
for r in ("rule_p", "rule_x"):
    a, b = summ(RUNS_NR["served"], AUDIT, False), summ(RUNS_NR[r], AUDIT, False)
    rep[r] = 100*(a["stock_M"]/b["stock_M"] - 1); say(f"  {r}: stock {rep[r]:+.1f}%  (earlier: pieces +3.7%, ex-VAT +5.1%)")
OUT["repro_audit_basis_stock_pct"] = rep
# ------------------------------------------------------------------ items 1-3 and 6: paired statistics
def stats_block(SA, RA, MA_S, MA_R, MQ_S, MQ_R, m, reading):
    """SA/RA: n x PCOLS arrays; MA_*: n x months stock pesos; MQ_*: n x months stock pieces. returns {name: fn(w) -> value}"""
    I = {c: i for i, c in enumerate(PCOLS)}
    def tot(A, w, c): return w @ A[:, I[c]]
    def f(w):
        s, r = (lambda c: tot(SA, w, c)), (lambda c: tot(RA, w, c))
        o = {}
        o["avg_stock_cost_M"] = ((s("end_p") - r("end_p"))/m/1e6, s("end_p")/m/1e6, r("end_p")/m/1e6)
        o["avg_stock_pct"] = (100*(s("end_p")/r("end_p") - 1),)
        o["avg_stock_pieces_k"] = ((s("end_q") - r("end_q"))/m/1e3, s("end_q")/m/1e3, r("end_q")/m/1e3)
        o["avg_stock_pieces_pct"] = (100*(s("end_q")/r("end_q") - 1),)
        ps, pr = (w @ MA_S).max(axis=-1), (w @ MA_R).max(axis=-1)
        o["peak_stock_cost_M"] = ((ps - pr)/1e6, ps/1e6, pr/1e6)
        qs, qr = (w @ MQ_S).max(axis=-1), (w @ MQ_R).max(axis=-1)
        o["peak_stock_pieces_k"] = ((qs - qr)/1e3, qs/1e3, qr/1e3)
        # weeks of cover: average month-end stock / average weekly sales (same months)
        wx_s, wx_r = s("end_p")/(s("Dx")/WPM), r("end_p")/(r("Dx")/WPM)
        o["weeks_cover_exVAT"] = (wx_s - wx_r, wx_s, wx_r)
        wq_s, wq_r = s("end_q")/(s("D")/WPM), r("end_q")/(r("D")/WPM)
        o["weeks_cover_pieces"] = (wq_s - wq_r, wq_s, wq_r)
        fs, fr = s("sold")/s("D"), r("sold")/r("D")
        o["fill_pp"] = (100*(fs - fr), 100*fs, 100*fr)
        fcs, fcr = s("soldc")/s("Dc"), r("soldc")/r("Dc")
        o["fill_cost_pp"] = (100*(fcs - fcr), 100*fcs, 100*fcr)
        o["stockout_pm"] = (s("so") - r("so"), s("so"), r("so"))
        o["stockout_share_pp"] = (100*(s("so")/s("n") - r("so")/r("n")), 100*s("so")/s("n"), 100*r("so")/r("n"))
        o["stockout_days"] = (s("so_days") - r("so_days"), s("so_days"), r("so_days"))
        o["lost_cost_M"] = ((s("lost_p") - r("lost_p"))/1e6, s("lost_p")/1e6, r("lost_p")/1e6)
        o["lost_cost_pct"] = (100*(s("lost_p")/r("lost_p") - 1),)
        rd = reading
        o[f"excess_pc_months_k"] = ((s(f"exc_{rd}") - r(f"exc_{rd}"))/1e3, s(f"exc_{rd}")/1e3, r(f"exc_{rd}")/1e3)
        o[f"excess_cost_M_per_month"] = ((s(f"exc_{rd}p") - r(f"exc_{rd}p"))/m/1e6, s(f"exc_{rd}p")/m/1e6, r(f"exc_{rd}p")/m/1e6)
        o[f"excess_share_of_stock_pct"] = (100*(s(f"exc_{rd}p")/s("end_p") - r(f"exc_{rd}p")/r("end_p")), 100*s(f"exc_{rd}p")/s("end_p"), 100*r(f"exc_{rd}p")/r("end_p"))
        o[f"below_need_cost_M_per_month"] = ((s(f"short_{rd}p") - r(f"short_{rd}p"))/m/1e6, s(f"short_{rd}p")/m/1e6, r(f"short_{rd}p")/m/1e6)
        o["dead_pm"] = (s("dead") - r("dead"), s("dead"), r("dead"))
        o["dead_pc_months_k"] = ((s("dead_q") - r("dead_q"))/1e3, s("dead_q")/1e3, r("dead_q")/1e3)
        o["dead_cost_M_per_month"] = ((s("dead_p") - r("dead_p"))/m/1e6, s("dead_p")/m/1e6, r("dead_p")/m/1e6)
        # turnover: annualised cost of goods sold / average stock at cost; days of inventory = 365 / turnover
        ts, tr = (s("soldc")/m*12)/(s("end_p")/m), (r("soldc")/m*12)/(r("end_p")/m)
        o["turnover_per_year"] = (ts - tr, ts, tr)
        o["days_inventory"] = (365/ts - 365/tr, 365/ts, 365/tr)
        return o
    return f
RES = {}
for rname, rd in (("rule_x", "x"), ("rule_p", "p")):
    for wn, w in WIN.items():
        m = nmonths(w)
        SA, RA = prod_sums(EN["served"], w).to_numpy(), prod_sums(EN[rname], w).to_numpy()
        MA_S, MA_R = month_matrix(EN["served"], w, "end_p"), month_matrix(EN[rname], w, "end_p")
        MQ_S, MQ_R = month_matrix(EN["served"], w, "S2"), month_matrix(EN[rname], w, "S2")
        fn = stats_block(SA, RA, MA_S, MA_R, MQ_S, MQ_R, m, rd)
        pt = fn(W0); dr = fn(W)
        res = {}
        for k, v in pt.items():
            diff = ci(v[0], dr[k][0])
            res[k] = {"diff": diff, "served": float(v[1]) if len(v) > 1 else None, "rule": float(v[2]) if len(v) > 2 else None}
        RES[(rname, wn)] = res
        say(f"\n=== served minus {rname} ({'ex-VAT reading' if rd == 'x' else 'pieces reading'}), {wn} {w}, bar population, "
            f"{int(SA[:, 0].sum())} product-months, {int((SA[:, 0] > 0).sum())} products")
        for k, v in res.items():
            sv = "" if v["served"] is None else f"   served {v['served']:.3f} | rule {v['rule']:.3f}"
            say(f"  {k:28s} {f3(v['diff'])}  p={v['diff'][3]:.4f}{sv}")
OUT["paired"] = {f"{a}|{b}": v for (a, b), v in RES.items()}
# ------------------------------------------------------------------ item 2: stockout days are modelled
# ------------------------------------------------------------------ item 4: where the stock sits
say("\n=== ITEM 4: where the stock sits (per product; mean month-end stock at cost vs mean need buffer at cost, need = the reading's own "
    "buffer on the month's actual demand)")
ABCP = ABC.copy(); ABCP["period"] = ABCP.period.astype(str)
def tier_at(pk, per):
    r = ABCP[(ABCP.product_key == pk) & (ABCP.period == per)]; return r.tier.iloc[0] if len(r) else "none"
def pre_mean(pk, w):
    s = SER[pk]; start = pd.Period(w[0], "M"); h = s[(s.index >= str(start - 12)) & (s.index < w[0])].dropna()
    return float(h.mean()) if len(h) else np.nan
ITEM4 = {}
for rname, rd in (("rule_x", "x"), ("rule_p", "p")):
    for wn, w in WIN.items():
        m = nmonths(w); I = {c: i for i, c in enumerate(PCOLS)}
        S_, R_ = prod_sums(EN["served"], w).to_numpy(), prod_sums(EN[rname], w).to_numpy()
        act = S_[:, I["n"]] > 0
        stS, stR = S_[:, I["end_p"]], R_[:, I["end_p"]]
        bufS, bufR = S_[:, I[f"buf_{rd}p"]], R_[:, I[f"buf_{rd}p"]]           # identical (same D, k): buffer depends on demand only
        overR = act & (stR > bufR); underR = act & (stR <= bufR)
        overS = act & (stS > bufS); underS = act & (stS <= bufS)
        tiers = np.array([tier_at(k, str(pd.Period(w[0], "M") - 1)) for k in KEYS])
        pm = np.array([pre_mean(k, w) for k in KEYS]); med = np.nanmedian(pm[act]); fast = pm >= med
        lostS, lostR = S_[:, I["lost_p"]], R_[:, I["lost_p"]]
        def grp_stats(wv, mask):
            ds = wv @ ((stS - stR)*mask)/m/1e6; dl = wv @ ((lostS - lostR)*mask)/1e6
            return ds, dl
        rows = {}
        for gname, mask in (("rule overstocked", overR), ("rule understocked", underR)):
            pt = grp_stats(W0, mask); dr = grp_stats(W, mask)
            rows[gname] = {"products": int(mask.sum()), "stock_diff_M_per_month": ci(pt[0], dr[0]), "lost_diff_M": ci(pt[1], dr[1]),
                           "rule_stock_M": float(stR[mask].sum()/m/1e6), "served_stock_M": float(stS[mask].sum()/m/1e6)}
        cnt = {}
        for pol, ov, un, st in (("served", overS, underS, stS), ("rule", overR, underR, stR)):
            exc = S_[:, I[f"exc_{rd}p"]] if pol == "served" else R_[:, I[f"exc_{rd}p"]]
            sh = S_[:, I[f"short_{rd}p"]] if pol == "served" else R_[:, I[f"short_{rd}p"]]
            c = {"overstocked_products": int(ov.sum()), "understocked_products": int(un.sum()),
                 "excess_M_per_month_over": float(exc[ov].sum()/m/1e6), "below_need_M_per_month_under": float(sh[un].sum()/m/1e6)}
            for t in sorted(set(tiers[act])):
                c[f"tier {t}: over/under"] = f"{int((ov & (tiers == t)).sum())}/{int((un & (tiers == t)).sum())}"
            for lab, msk in (("fast", fast), ("slow", ~fast)):
                c[f"{lab}: over/under"] = f"{int((ov & msk & act).sum())}/{int((un & msk & act).sum())}"
                c[f"{lab}: stock M/mo"] = round(float(st[msk & act].sum()/m/1e6), 3)
            cnt[pol] = c
        # transitions
        trans = {"over->over": int((overR & overS).sum()), "over->under": int((overR & underS).sum()),
                 "under->over": int((underR & overS).sum()), "under->under": int((underR & underS).sum())}
        # fast vs slow stock shift
        fs = {}
        for lab, msk in (("fast", fast & act), ("slow", ~fast & act)):
            pt = grp_stats(W0, msk); dr = grp_stats(W, msk)
            fs[lab] = {"products": int(msk.sum()), "stock_diff_M_per_month": ci(pt[0], dr[0]), "lost_diff_M": ci(pt[1], dr[1])}
        ITEM4[f"{rname}|{wn}"] = {"by_rule_class": rows, "counts": cnt, "transitions": trans, "fast_slow": fs,
                                  "fast_threshold_pieces_per_month": float(med), "tier_period": str(pd.Period(w[0], "M") - 1)}
        say(f"\n  -- served vs {rname}, {wn}: products active {int(act.sum())}; tiers as of {str(pd.Period(w[0], 'M') - 1)}; "
            f"fast = mean monthly pieces in the 12 months before the window >= {med:.0f}")
        for g, v in rows.items():
            say(f"   {g:18s} n={v['products']:3d}  rule {v['rule_stock_M']:.3f}M/mo -> served {v['served_stock_M']:.3f}; stock diff {f3(v['stock_diff_M_per_month'])} M/mo; lost diff {f3(v['lost_diff_M'])} M")
        for pol, c in cnt.items(): say(f"   {pol:6s} " + "; ".join(f"{k} {v}" for k, v in c.items()))
        say("   transitions (rule class -> served class): " + json.dumps(trans))
        for lab, v in fs.items(): say(f"   {lab}: n={v['products']} stock diff {f3(v['stock_diff_M_per_month'])} M/mo; lost diff {f3(v['lost_diff_M'])} M")
OUT["item4"] = ITEM4
# ------------------------------------------------------------------ item 5: equal service
say("\n=== ITEM 5: equal service (fill rate in pieces, bar population). Families: rule x k weeks (ex-VAT: k_i = k (p_i/1.12)/c_i; pieces: k); "
    "plan rule x m (simx.dsd(win=8, mult=m)).")
KX = np.round(np.arange(1.0, 8.01, 0.25), 2); KP = KX; MM = np.round(np.arange(0.3, 2.31, 0.05), 2)
FAM = {"rule_x": [(k, run(rule_x(k))) for k in KX], "rule_p": [(k, run(rule(k))) for k in KP], "plan": [(mm, run(dsd(win=8.0, mult=mm))) for mm in MM]}
say("families run:", {k: len(v) for k, v in FAM.items()})
def fam_arr(fam, w):
    return np.stack([per_product(df, w).to_numpy() for _, df in fam])     # runs x n x COLS (simx.COLS)
IC = {c: i for i, c in enumerate(simx.COLS)}
def curve(arr, wv, m):
    st = (arr[:, :, IC["end_p"]] @ wv.T)/m/1e6; so = arr[:, :, IC["sold"]] @ wv.T; dd = arr[:, :, IC["D"]] @ wv.T
    return st, so/dd                                                      # runs x B
def interp_rows(x, y, target):
    """per column b: y at x == target[b] along the curve (x sorted per column); nan outside the curve."""
    out = np.full(x.shape[1], np.nan); oob = 0
    for b in range(x.shape[1]):
        o = np.argsort(x[:, b]); xs, ys = x[o, b], y[o, b]
        if target[b] < xs[0] or target[b] > xs[-1]: oob += 1; continue
        out[b] = np.interp(target[b], xs, ys)
    return out, oob
ITEM5 = {}
for wn, w in WIN.items():
    m = nmonths(w)
    srvA = per_product(RUNS["served"], w).to_numpy()
    for rname in ("rule_x", "rule_p"):
        rA = per_product(RUNS[rname], w).to_numpy(); fr = FAM[rname]; fa = fam_arr(fr, w); pa = fam_arr(FAM["plan"], w)
        for lab, wv in (("pt", W0[None, :]), ("bs", W)):
            pass
        res = {}
        for lab, wv in (("pt", W0[None, :]), ("bs", W)):
            s_st = (wv @ srvA[:, IC["end_p"]])/m/1e6; s_fi = (wv @ srvA[:, IC["sold"]])/(wv @ srvA[:, IC["D"]])
            r_st = (wv @ rA[:, IC["end_p"]])/m/1e6; r_fi = (wv @ rA[:, IC["sold"]])/(wv @ rA[:, IC["D"]])
            fst, ffi = curve(fa, wv, m); pst, pfi = curve(pa, wv, m)
            # (a) served setting: the stock the rule family needs to reach the served plan's fill
            ra, oa = interp_rows(ffi, fst, s_fi)
            # (b) plan rule's curve at the rule's (k=3) fill
            pb, ob = interp_rows(pfi, pst, r_fi)
            # sensitivity: equal lost sales at cost instead of equal fill
            s_lo = (wv @ srvA[:, IC["lost_p"]])/1e6; r_lo = (wv @ rA[:, IC["lost_p"]])/1e6
            flo = (fa[:, :, IC["lost_p"]] @ wv.T)/1e6; plo = (pa[:, :, IC["lost_p"]] @ wv.T)/1e6
            ral, oal = interp_rows(-flo, fst, -s_lo); pbl, obl = interp_rows(-plo, pst, -r_lo)
            kneed, _ = interp_rows(ffi, np.repeat(np.array([k for k, _ in fr], float)[:, None], ffi.shape[1], axis=1), s_fi)
            res[lab] = dict(a=s_st - ra, a_pct=100*(s_st/ra - 1), b=pb - r_st, b_pct=100*(pb/r_st - 1), oa=oa, ob=ob,
                            s_fi=s_fi, r_fi=r_fi, s_st=s_st, r_st=r_st, ra=ra, pb=pb,
                            al=s_st - ral, bl=pbl - r_st, oal=oal, obl=obl, kneed=kneed)
        pt, bs = res["pt"], res["bs"]
        e = {"a_served_minus_rule_at_served_fill_M": ci(pt["a"][0], bs["a"]), "a_pct": ci(pt["a_pct"][0], bs["a_pct"]),
             "b_plan_curve_minus_rule_at_rule_fill_M": ci(pt["b"][0], bs["b"]), "b_pct": ci(pt["b_pct"][0], bs["b_pct"]),
             "resamples_off_curve_a": int(bs["oa"]), "resamples_off_curve_b": int(bs["ob"]),
             "served_fill": float(pt["s_fi"][0]), "rule_fill": float(pt["r_fi"][0]), "served_stock_M": float(pt["s_st"][0]),
             "rule_stock_M": float(pt["r_st"][0]), "rule_family_stock_at_served_fill_M": float(pt["ra"][0]),
             "plan_curve_stock_at_rule_fill_M": float(pt["pb"][0]),
             "a_equal_lost_M": ci(pt["al"][0], bs["al"]), "b_equal_lost_M": ci(pt["bl"][0], bs["bl"]),
             "off_curve_equal_lost": [int(bs["oal"]), int(bs["obl"])],
             "rule_weeks_needed_for_served_fill": ci(pt["kneed"][0], bs["kneed"]),
             "curve_rule": [(float(k), *[float(v) for v in summ(df, w).values()][:3]) for k, df in fr],
             "curve_plan": [(float(k), *[float(v) for v in summ(df, w).values()][:3]) for k, df in FAM["plan"]],
             "family_fill_range": [float(curve(fa, W0[None, :], m)[1].min()), float(curve(fa, W0[None, :], m)[1].max())],
             "plan_fill_range": [float(curve(pa, W0[None, :], m)[1].min()), float(curve(pa, W0[None, :], m)[1].max())]}
        ITEM5[f"{rname}|{wn}"] = e
        say(f"\n  -- {rname}, {wn}: served fill {100*e['served_fill']:.3f}% stock {e['served_stock_M']:.3f}M/mo | rule(k=3) fill {100*e['rule_fill']:.3f}% stock {e['rule_stock_M']:.3f}M/mo")
        say(f"   (a) served setting: rule family needs {e['rule_family_stock_at_served_fill_M']:.3f}M/mo for the served fill; served minus that "
            f"{f3(e['a_served_minus_rule_at_served_fill_M'])} M/mo ({f3(e['a_pct'], '%')}), p={e['a_served_minus_rule_at_served_fill_M'][3]:.4f}; off-curve resamples {e['resamples_off_curve_a']}")
        say(f"   (b) plan rule's curve at the rule's fill: {e['plan_curve_stock_at_rule_fill_M']:.3f}M/mo; minus rule {f3(e['b_plan_curve_minus_rule_at_rule_fill_M'])} M/mo "
            f"({f3(e['b_pct'], '%')}), p={e['b_plan_curve_minus_rule_at_rule_fill_M'][3]:.4f}; off-curve resamples {e['resamples_off_curve_b']}")
        say(f"   fill ranges: rule family {e['family_fill_range']}, plan family {e['plan_fill_range']}")
        say(f"   rule weeks needed for the served fill: {f3(e['rule_weeks_needed_for_served_fill'])}")
        say(f"   SENSITIVITY equal lost sales at cost: (a) served minus rule family at served's lost {f3(e['a_equal_lost_M'])} M/mo p={e['a_equal_lost_M'][3]:.4f}; "
            f"(b) plan curve at rule's lost minus rule {f3(e['b_equal_lost_M'])} M/mo p={e['b_equal_lost_M'][3]:.4f}; off-curve {e['off_curve_equal_lost']}")
        say("   rule curve (k, stock M/mo, fill, stockout share): " + "; ".join(f"{c[0]:.2f}:{c[1]:.2f}/{100*c[2]:.2f}" for c in e["curve_rule"][::2]))
OUT["item5"] = ITEM5
# ------------------------------------------------------------------ item 6: SSM's observed stock (NOT same basis)
say("\n=== ITEM 6: observed stock (SSM's real month-end counts; end of month t = the count dated in month t+1). NOT same basis.")
BK = os.environ["SWEEP_BK"] + "/public"
inv = pd.read_parquet(f"{BK}/inventory_fact.parquet", columns=["product_key", "snapshot_date", "principal", "is_demo", "quantity_on_hand", "quantity_pieces"])
inv = inv[(~inv.is_demo.astype(bool)) & (inv.principal == "unilever") & inv.product_key.isin(KEYS)].copy()
inv["t"] = (pd.to_datetime(inv.snapshot_date).dt.to_period("M") - 1).astype(str)
inv["q"] = pd.to_numeric(inv.quantity_on_hand, errors="coerce").astype(float)*inv.product_key.map(PACK).astype(float) + pd.to_numeric(inv.quantity_pieces, errors="coerce").fillna(0).astype(float)
OBS = inv.groupby(["product_key", "t"]).q.sum(min_count=1)
counted_months = set(inv.t.unique())
ITEM6 = {}
for wn, w in WIN.items():
    d = EN["served"]; d = d[(d.t >= w[0]) & (d.t <= w[1]) & d.elig].copy()
    d["obs"] = [OBS.get((k, t), np.nan) if t in counted_months else np.nan for k, t in zip(d.pk, d.t)]
    # a product absent from a count that exists = 0 on hand (the count lists what is on hand); a month with no count = unknown
    d.loc[d.obs.isna() & d.t.isin(counted_months), "obs"] = 0.0
    ok = d[d.obs.notna()]; m_ok = ok.t.nunique()
    obs_stock = (ok.obs*ok.c).sum()/m_ok; obs_cogs = (ok.D*ok.c).sum()/m_ok*12      # observed sales = actual demand (what SSM sold)
    to = obs_cogs/obs_stock
    wk = (ok.obs*ok.c).sum()/((ok.Dx).sum()/WPM); wkq = ok.obs.sum()/(ok.D.sum()/WPM)
    row = {"product_months": int(len(ok)), "months": int(m_ok), "absent_from_count_rows": int(((d.obs == 0)).sum()),
           "avg_stock_cost_M": float(obs_stock/1e6), "turnover_per_year": float(to), "days_inventory": float(365/to),
           "weeks_cover_exVAT": float(wk), "weeks_cover_pieces": float(wkq)}
    for nm in ("served", "rule_x", "rule_p"):
        e = EN[nm]; e = e[(e.t >= w[0]) & (e.t <= w[1]) & e.elig]; e = e.merge(ok[["pk", "t"]], on=["pk", "t"])
        st = (e.S2*e.c).sum()/m_ok; tt = ((e.sold*e.c).sum()/m_ok*12)/st
        row[nm] = {"avg_stock_cost_M": float(st/1e6), "turnover_per_year": float(tt), "days_inventory": float(365/tt)}
    ITEM6[wn] = row
    say(f"  {wn}: " + json.dumps(row))
OUT["item6"] = ITEM6
# ------------------------------------------------------------------ item 7: leftover stock, served vs rule (the SDG 12 recompute)
say("\n=== ITEM 7: leftover month-end stock (carried, from the simulation), served minus rule: see 'avg_stock_*' (piece-months = avg pieces x months)")
L7 = {}
for rname in ("rule_x", "rule_p"):
    for wn, w in WIN.items():
        m = nmonths(w); r = RES[(rname, wn)]
        L7[f"{rname}|{wn}"] = {"piece_months_diff": [v*m*1e3 if i < 3 else v for i, v in enumerate(r["avg_stock_pieces_k"]["diff"])],
                               "cost_M_diff_total": [v*m if i < 3 else v for i, v in enumerate(r["avg_stock_cost_M"]["diff"])],
                               "served_piece_months": r["avg_stock_pieces_k"]["served"]*m*1e3, "rule_piece_months": r["avg_stock_pieces_k"]["rule"]*m*1e3}
        say(f"  {rname} {wn}: piece-months served minus rule {L7[f'{rname}|{wn}']['piece_months_diff'][0]:+,.0f} "
            f"[{L7[f'{rname}|{wn}']['piece_months_diff'][1]:+,.0f}, {L7[f'{rname}|{wn}']['piece_months_diff'][2]:+,.0f}]; "
            f"PHP at cost (sum over the window) {f3(L7[f'{rname}|{wn}']['cost_M_diff_total'])} M")
OUT["item7"] = L7
json.dump(OUT, open(os.path.join(HERE, "inv.json"), "w"), indent=1, default=float)
say("\nwritten inv.json")
