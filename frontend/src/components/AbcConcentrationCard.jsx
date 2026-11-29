import React from 'react';
import { CardLede, HowMeasured } from './ui/cardParts';

// "How concentrated are sales?" (2026-11-28, Audrey: add the mockup's curve
// beside the stock check). The products ranked in this run, best seller
// first, against their running share of sales: the same served running
// shares as the table (GET /abc cumulative_share), so the curve and the
// table can't disagree. Class A and B are shaded under it; the point where
// Class A ends is marked. The headline is the served class summary, the same
// figures as the tiles. Nothing here is computed beyond placing the points.
//
// rows: [{ cumulativePct, cat }] for the products ranked in this run.
// aProductShare, aSalesShare: Class A's share of products and of sales (0–1).
const pct = (fraction, digits = 1) => `${Number((fraction * 100).toFixed(digits))}%`;

const AbcConcentrationCard = ({ rows = [], aProductShare = null, aSalesShare = null, noun = 'products', windowText = null }) => {
  const ranked = [...rows]
    .filter((r) => typeof r.cumulativePct === 'number' && Number.isFinite(r.cumulativePct))
    .sort((a, b) => a.cumulativePct - b.cumulativePct);
  const n = ranked.length;
  if (n < 2) {
    return (
      <div className="ui-card abc-concentration">
        <p className="ui-card-subtitle">Too few {noun} were ranked in this run to draw the curve.</p>
      </div>
    );
  }
  const x = (count) => (count / n) * 100;
  const line = ['0,100', ...ranked.map((r, i) => `${x(i + 1).toFixed(2)},${(100 - Math.min(100, r.cumulativePct)).toFixed(2)}`)].join(' ');
  const nA = ranked.filter((r) => r.cat === 'A').length;
  const nB = ranked.filter((r) => r.cat === 'B').length;
  // Class A's own point: its share of the products and of the sales, the
  // served class summary (the tiles' and the headline's figures). Under the
  // Tier A rule (DEC-42) some newer products rank A on their last 3 months,
  // so Class A is not just the first rows of this 12-month order, and its
  // point can sit just below the line. The curve's own value is not used.
  const ax = aProductShare != null ? Math.min(100, aProductShare * 100) : x(nA);
  const ay = aSalesShare != null ? Math.min(100, aSalesShare * 100) : null;
  const bx = x(nA + nB);
  return (
    <div className="ui-card abc-concentration">
      {aProductShare != null && aSalesShare != null && (
        <CardLede num={pct(aProductShare, 0)}>
          of {noun} make <strong>{pct(aSalesShare, 0)}</strong> of sales (Class A)
        </CardLede>
      )}
      <div className="abc-conc-plot-wrap">
        <div
          className="abc-conc-plot"
          role="img"
          aria-label={`Running share of sales against the share of ${noun}, best seller first. `
            + `${ay != null ? `Class A ends at ${pct(ax / 100, 0)} of ${noun}, with ${Math.round(ay)}% of sales.` : ''}`}
        >
          <span className="abc-conc-zone is-a" style={{ width: `${ax}%` }} />
          <span className="abc-conc-zone is-b" style={{ left: `${ax}%`, width: `${Math.max(0, bx - ax)}%` }} />
          <span className="abc-conc-zone-label is-a" style={{ left: 4 }}>A</span>
          {nB > 0 && <span className="abc-conc-zone-label is-b" style={{ left: `calc(${ax}% + 4px)` }}>B</span>}
          {bx < 100 && <span className="abc-conc-zone-label is-c" style={{ left: `calc(${bx}% + 4px)` }}>C</span>}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="abc-conc-svg" aria-hidden="true">
            <line x1="0" y1="100" x2="100" y2="0" className="abc-conc-equal" vectorEffect="non-scaling-stroke" />
            <polyline points={line} className="abc-conc-line" vectorEffect="non-scaling-stroke" />
            {ay != null && (
              <>
                <line x1={ax} y1="100" x2={ax} y2={100 - ay} className="abc-conc-guide" vectorEffect="non-scaling-stroke" />
                <line x1="0" y1={100 - ay} x2={ax} y2={100 - ay} className="abc-conc-guide" vectorEffect="non-scaling-stroke" />
              </>
            )}
          </svg>
          {ay != null && (
            <>
              <span className="abc-conc-dot" style={{ left: `${ax}%`, top: `${100 - ay}%` }} />
              <span className="abc-conc-note" style={{ left: `calc(${ax}% + 10px)`, top: `calc(${100 - ay}% + 6px)` }}>
                Class A: {pct(ay / 100, 0)} of sales at {pct(ax / 100, 0)} of {noun}
              </span>
              <span className="abc-conc-y is-mark" style={{ top: `${100 - ay}%` }}>{pct(ay / 100, 0)}</span>
            </>
          )}
          <span className="abc-conc-y" style={{ top: 0 }}>100%</span>
        </div>
        {/* Axis titles: each axis names what it counts (the Technical
            Adviser's rule, 2 Oct 2026; restored by Audrey 2026-11-30). */}
        <span className="abc-conc-title-y" aria-hidden="true">Running share of sales (%)</span>
        <span className="abc-conc-x">Share of {noun}, best seller first</span>
      </div>
      <HowMeasured>
        <p>
          The {n.toLocaleString()} {noun} sold{windowText ? ` in ${windowText}` : ''} are sorted by pesos sold, best first; the line
          adds up their share of sales, the running share in the table below. The shaded parts are Class A and Class B; the dashed
          diagonal is what equal sales would look like.
        </p>
        <p>
          The marked point is Class A&apos;s own share of the {noun} and of the sales. Newer products that rank A on their last 3 months
          sit lower in this 12-month order, so the point can sit just below the line.
        </p>
      </HowMeasured>
    </div>
  );
};

export default AbcConcentrationCard;
