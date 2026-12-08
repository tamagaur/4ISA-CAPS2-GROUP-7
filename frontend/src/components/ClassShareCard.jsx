import React from 'react';
import { CardLede, HowMeasured } from './ui/cardParts';
import { CHART_COLORS } from '../theme/colors';
import './ui/cardParts.css';
import './ClassShareCard.css';
import { localeOrDash } from '../utils/formatNumber';

// Share by ABC class (2026-11-25 redesign, after the mockup; replaces the
// ring on the Dashboard): two 100% bars, the share of products and the share
// of sales in each class, from GET /dashboard's abc_mix (count per class and
// revenue_share_pct). Clicking a class filters "Changes in the top sellers"
// beside it (the ring's F5 filter, same state). Stock value by class is not
// served, so it is not drawn.

const TIERS = ['A', 'B', 'C'];
const FG = { A: '#FFFFFF', B: '#FFFFFF', C: '#4A1D3E' };
const NAME = { A: 'Class A · top sellers', B: 'Class B', C: 'Class C' };

const pctText = (v) => (v >= 10 ? `${Math.round(v)}%` : `${v.toFixed(1)}%`);
// What fits inside a segment (2026-11-25, Audrey: labels were cut to "5..."):
// the class and its share on a wide one; a narrower one is written just after
// the bar instead. Every share carries its class, inside or out ("B · 7%",
// 2026-12-03: a bare "7%" inside left the reader to count segments).
const WIDE_SEG = 14;
const shortPct = (v) => (v >= 1 ? `${Math.round(v)}%` : '<1%');
const isOutside = (v) => v > 0 && v < WIDE_SEG;
// Room for one "B · <1%" after the bar, swatch and gap included, in the label's own font (2026-12-03: 10 left a
// blank strip after the labels; two labels measured about 7ch each on screen, so 8 covers "<1%" too). In ch, so it
// scales with the font on every screen.
const OUT_CH_PER_CLASS = 8;

const ClassShareCard = ({
  mix = [], units = 'products', revenueLabel = null, coverage = null, planningNote = null, syntheticNote = null,
  filterTier = null, onFilterTier = null, onOpenClass = null,
  // GET /dashboard abc_pieces_shares (2026-11-30, adviser C1/C2): the same classes' share of pieces sold and of
  // stock pieces. Unilever only; null or unavailable leaves the card in pesos as before.
  piecesShares = null,
}) => {
  const byTier = Object.fromEntries(mix.map((m) => [m.tier, m]));
  const totalCount = mix.reduce((s, m) => s + (m.count || 0), 0);
  const hasData = totalCount > 0;
  const pcs = piecesShares?.available ? piecesShares.classes : null;
  const pcsRow = (field) => TIERS.map((t) => (pcs?.[t]?.[field] != null ? Number(pcs[t][field]) : null));
  const rows = hasData ? [
    { key: 'count', label: `Share of ${units}`, measure: units, values: TIERS.map((t) => ((byTier[t]?.count || 0) / totalCount) * 100) },
    pcs ? { key: 'pieces', label: 'Share of pieces sold', measure: 'pieces sold', values: pcsRow('pieces_sold_share_pct') } : null,
    {
      key: 'sales',
      label: pcs ? 'Share of pesos sold' : 'Share of sales',
      measure: pcs ? 'pesos sold' : 'sales',
      values: TIERS.map((t) => (byTier[t]?.sharePct != null ? Number(byTier[t].sharePct) : null)),
    },
    pcs ? {
      key: 'stock',
      label: `Share of stock on hand (pieces${piecesShares.count_label ? `, ${piecesShares.count_label} count` : ''}${piecesShares.count_unusual ? ', count flagged' : ''}${piecesShares.count_partial ? ', partial count' : ''})`,
      measure: 'stock pieces',
      values: pcsRow('stock_pieces_share_pct'),
    } : null,
  ].filter(Boolean) : [];
  // A row is drawn only when every class has its figure: never a bar with a missing class read as 0.
  const shownRows = rows.filter((r) => r.key === 'count' || r.values.every((v) => v != null));
  const a = byTier.A;
  const aCountPct = hasData && a ? ((a.count || 0) / totalCount) * 100 : null;
  const aPieces = pcs?.A?.pieces_sold_share_pct ?? null;
  const outSlots = Math.max(0, ...shownRows.map((r) => r.values.filter(isOutside).length));
  return (
    <div className="chart-widget class-share-card">
      <div className="chart-header">
        <div className="chart-title-area">
          <h4>Share by ABC class</h4>
          {/* Names the measure the classes are ranked on (adviser 2026-11-29 C1: "Class A = 16%" is by peso). */}
          {revenueLabel && <p className="keep-visible">Ranked on pesos sold in {revenueLabel}</p>}
          {coverage && <p className="chart-placeholder-note">{coverage}</p>}
        </div>
      </div>
      {!hasData ? (
        <p className="dashboard-empty-note">No ABC ranking for this range.</p>
      ) : (
        <>
          {aCountPct != null && a?.sharePct != null && (
            <CardLede num={pctText(aCountPct)}>
              {/* The lede names its measures (adviser C1), pieces first where served (adviser 29 Nov, pieces-first;
                  2026-12-05, audit UI-3). The ranking itself stays on pesos, as the line above says. */}
              {/* Dec 7 #1.6 (Sir Catubag: "16% make 91% of pieces and 80% of pesos. Ano yung ibig sabihin nun?"): his
                  wording, "16% of products account for 91% of pieces sold and 80% of peso sales". */}
              of {units} account for{' '}
              {aPieces != null && <><strong>{pctText(Number(aPieces))}</strong> of pieces sold and </>}
              <strong>{pctText(Number(a.sharePct))}</strong> of {pcs ? 'peso sales' : 'sales'} (Class A)
            </CardLede>
          )}
          <p className="range-note" style={{ margin: '0 0 6px' }}>
            {pcs ? 'Classes are ranked on pesos sold; each row shows the same classes’ share of a different measure. ' : ''}
            {onFilterTier ? 'Click a class to filter the list below it.' : ''}
          </p>
          <div className="share-rows">
            {shownRows.map((r) => (
              <div key={r.key}>
                <span className="share-row-label">{r.label}</span>
                <div className="share-bar-row">
                <div className="share-bar">
                  {TIERS.map((t, i) => {
                    const v = r.values[i];
                    if (!(v > 0)) return null;
                    const count = byTier[t]?.count ?? 0;
                    const aria = `Class ${t}: ${pctText(v)} of ${r.measure} (${localeOrDash(count)} ${units}).`
                      + (onFilterTier ? ` ${filterTier === t ? 'Clear the filter' : `Filter the list to Class ${t}`}.` : '');
                    return (
                      <button
                        key={t}
                        type="button"
                        className={`share-seg${filterTier && filterTier !== t ? ' is-dim' : ''}`}
                        // Grown in proportion from zero, so the 2px gaps come out of
                        // the bar's width instead of pushing the last class past its end.
                        style={{ flex: `${v} 1 0`, background: CHART_COLORS.abcRamp[i], color: FG[t] }}
                        aria-label={aria}
                        aria-pressed={filterTier === t}
                        title={aria}
                        onClick={onFilterTier ? () => onFilterTier(filterTier === t ? null : t) : undefined}
                        disabled={!onFilterTier}
                      >
                        {v >= WIDE_SEG ? `${t} · ${shortPct(v)}` : ''}
                      </button>
                    );
                  })}
                </div>
                {/* A class too thin to hold its label is named after the bar, in the same "B · 7%" form. Every row keeps
                    the same room there, empty or not, so all the 100% bars end at the same point and read row against row. */}
                {outSlots > 0 && (
                  <span className="share-out" style={{ minWidth: `${outSlots * OUT_CH_PER_CLASS}ch` }}>
                    {TIERS.map((t, i) => (isOutside(r.values[i]) ? (
                      <span key={t}><i style={{ background: CHART_COLORS.abcRamp[i] }} />{t} · {shortPct(r.values[i])}</span>
                    ) : null))}
                  </span>
                )}
                </div>
              </div>
            ))}
          </div>
          <div className="share-legend">
            {TIERS.map((t, i) => (
              <span key={t}><i style={{ background: CHART_COLORS.abcRamp[i] }} />{NAME[t]} · {(byTier[t]?.count ?? 0).toLocaleString()}</span>
            ))}
          </div>
          {onOpenClass && (
            <div className="share-links">
              {TIERS.filter((t) => (byTier[t]?.count ?? 0) > 0).map((t) => (
                <button key={t} type="button" className="share-link" onClick={() => onOpenClass(t)}>
                  See the Class {t} {units}
                </button>
              ))}
            </div>
          )}
          {syntheticNote && <p className="chart-insight chart-insight-synthetic">{syntheticNote}</p>}
        </>
      )}
      <HowMeasured>
        <p>
          The {units} sold in the range are ranked by pesos sold, best first, and split into classes: Class A carries
          most of the sales, then B, then C. Share of {units} counts each class; share of {pcs ? 'pesos sold' : 'sales'} is
          each class&apos;s part of the pesos sold.
        </p>
        {/* The pieces rows (backend/dashboard_pieces.class_shares): the same classes, never re-ranked by pieces. */}
        {pcs && (
          <p>
            {piecesShares.count_label
              ? <>Share of pieces sold and share of stock on hand keep the same classes, never re-ranked by pieces: each
                class&apos;s part of the pieces sold in the range, and of the ranked {units}&apos; pieces in
                the {piecesShares.count_label} stock count.</>
              : <>Share of pieces sold keeps the same classes, never re-ranked by pieces: each class&apos;s part of the
                pieces sold in the range. No stock count falls on the range&apos;s last month, so stock is not drawn.</>}
          </p>
        )}
        {/* Moved here from under the bars (2026-11-25, Audrey: no long text below the graphs). */}
        {planningNote && <p>{planningNote}</p>}
        <p>The Unilever Tier A rule is a team decision. Stock value by class is not served, so it is not drawn.</p>
      </HowMeasured>
    </div>
  );
};

export default ClassShareCard;
