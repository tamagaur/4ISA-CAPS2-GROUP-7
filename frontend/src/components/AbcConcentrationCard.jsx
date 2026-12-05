import React, { useId, useState } from 'react';
import { ArrowLeftRight, BarChart3, Box, ChartColumnIncreasing, Crown } from 'lucide-react';
import { CardLede, HowMeasured } from './ui/cardParts';
import { CardTitle } from './AbcCards';
import { parsePoints, straightPath } from '../utils/smoothPath';
import { localeOrDash } from '../utils/formatNumber';

// "How concentrated are sales?" (2026-11-28, Audrey: add the mockup's curve beside the stock check). The products
// ranked in this run, best seller first, against their running share of sales: the same served running shares as the
// table (GET /abc cumulative_share), so the curve and the table can't disagree. The marked points, the callouts and the
// three class cards are the served class summary, the same figures as the tiles. Nothing here is computed beyond placing
// the points and reading one point under the pointer.
//
// 2026-11-30, Kelvin: the card stays beside the stock check, drawn as his picture: an icon tile and a tag in the head,
// the curve over a soft fill, the cut points with callouts and coloured pills on their axes, the tail in words, a legend
// with class dots, and one card per class. In a card under 640px wide (beside the stock check on a laptop) Class A's
// callout sits under its point instead of above (there is no room above between A and B) and the class cards become
// three small tiles; at full width the callouts float above the curve as in the picture.
//
// The class colours (A orange, B violet, C blue) passed the palette validator's six checks on the light surface
// (dataviz scripts/validate_palette.js, 2026-11-30: worst adjacent pair ΔE 14.1 for deutan, 22.7 normal); text uses a
// darker step of each so it keeps its contrast.
//
// rows: [{ cumulativePct, cat }] for the products ranked in this run.
// aProductShare, aSalesShare / bProductShare, bSalesShare: Class A's and Class B's share of products and of sales (0-1).
// aCutoff, bCutoff: the run's running-share cut-offs for A and B (GET /abc rules, 0-1), named in "How this is measured".
const pct = (fraction, digits = 1) => `${Number((fraction * 100).toFixed(digits))}%`;
const round0 = (v) => `${Math.round(v)}%`;
const TICKS = [0, 25, 50, 75, 100];

const AbcConcentrationCard = ({
  rows = [], aProductShare = null, aSalesShare = null, bProductShare = null, bSalesShare = null,
  noun = 'products', windowText = null, title = null, info = null, aCutoff = null, bCutoff = null,
}) => {
  const [hover, setHover] = useState(null);   // the ranked row under the crosshair, or null
  const gradId = `abc-conc-fill-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const ranked = [...rows]
    .filter((r) => typeof r.cumulativePct === 'number' && Number.isFinite(r.cumulativePct))
    .sort((a, b) => a.cumulativePct - b.cumulativePct);
  const n = ranked.length;
  const head = title ? (
    <div className="abc-conc-head">
      <span className="abc-conc-icon" aria-hidden="true"><BarChart3 size={22} strokeWidth={2.4} /></span>
      <div className="abc-conc-titles">
        <CardTitle info={info} infoLabel="About the concentration curve">{title}</CardTitle>
        {n >= 2 && aProductShare != null && aSalesShare != null && (
          <CardLede num={pct(aProductShare, 0)}>
            of {noun} make <strong>{pct(aSalesShare, 0)}</strong> of sales (Class A)
          </CardLede>
        )}
      </div>
      <span className="abc-conc-tag"><ArrowLeftRight size={13} aria-hidden="true" />Share of {noun} vs. share of sales</span>
    </div>
  ) : null;
  if (n < 2) {
    return (
      <div className="ui-card abc-card abc-concentration">
        {head}
        <p className="ui-card-subtitle">Too few {noun} were ranked in this run to draw the curve.</p>
      </div>
    );
  }
  const x = (count) => (count / n) * 100;
  const line = ['0,100', ...ranked.map((r, i) => `${x(i + 1).toFixed(2)},${(100 - Math.min(100, r.cumulativePct)).toFixed(2)}`)].join(' ');
  const curve = straightPath(parsePoints(line));
  const nA = ranked.filter((r) => r.cat === 'A').length;
  const nB = ranked.filter((r) => r.cat === 'B').length;
  // Class A's own point: its share of the products and of the sales, the served class summary (the tiles' figures).
  // Under the Tier A rule (DEC-42) some newer products rank A on their last 3 months, so Class A is not just the first
  // rows of this 12-month order, and its point can sit just below the line. The curve's own value is not used.
  const ax = aProductShare != null ? Math.min(100, aProductShare * 100) : x(nA);
  const ay = aSalesShare != null ? Math.min(100, aSalesShare * 100) : null;
  // Where Class B ends: A and B together, from the same summary (else from the counts and the curve).
  const bx = bProductShare != null && aProductShare != null ? Math.min(100, (aProductShare + bProductShare) * 100) : x(nA + nB);
  const by = bSalesShare != null && aSalesShare != null
    ? Math.min(100, (aSalesShare + bSalesShare) * 100)
    : (ranked[Math.min(n - 1, nA + nB - 1)]?.cumulativePct ?? null);
  const showB = nB > 0 && by != null && bx < 100;
  // Class B on its own (2026-12-05, Audrey): the band between the 80% and 95% cut-offs of the running total
  // (analytics/classification/abc.py), the served class summary's own B shares. The point above is A and B together;
  // the tiles give each class on its own, so A, B and C add up to the whole.
  const bOwnProducts = bProductShare != null ? Math.min(100, bProductShare * 100) : bx - ax;
  const bOwnSales = bSalesShare != null ? Math.min(100, bSalesShare * 100) : (by != null && ay != null ? by - ay : null);
  const cProducts = 100 - bx;
  const cSales = by != null ? Math.max(0, 100 - by) : null;

  // The crosshair: the ranked row nearest the pointer (or moved by the arrow keys), read off the served running share.
  const at = hover != null ? { x: x(hover + 1), y: Math.min(100, ranked[hover].cumulativePct), count: hover + 1 } : null;
  const readout = at ? `The top ${localeOrDash(at.count)} ${noun} (${round0(at.x)} of all) make ${round0(at.y)} of sales` : null;
  const moveTo = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const f = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
    setHover(Math.min(n - 1, Math.max(0, Math.round(f * n) - 1)));
  };
  const onKey = (e) => {
    const step = Math.max(1, Math.round(n / 50));
    const start = hover ?? Math.max(0, nA - 1);
    const next = { ArrowRight: start + step, ArrowLeft: start - step, Home: 0, End: n - 1 }[e.key];
    if (next == null) return;
    e.preventDefault();
    setHover(Math.min(n - 1, Math.max(0, next)));
  };
  // Ticks a marked value would sit on are left out: its coloured pill takes the place.
  const yTicks = TICKS.filter((t) => ay == null || Math.abs(t - ay) >= 7 || t === 0);
  const xTicks = TICKS.filter((t) => Math.abs(t - ax) >= 6 && (!showB || Math.abs(t - bx) >= 6));
  // Class A's callout, placed by CSS from these: above the curve's highest point under it (the B point) in a wide card,
  // just under its own point in a narrow one.
  const lift = showB ? by : ay;
  const aPlace = ay == null ? {} : {
    '--a-left-wide': `max(0px, calc(${ax}% - 64px))`,
    '--a-max-wide': showB ? `calc(${bx}% - 28px - max(0px, calc(${ax}% - 64px)))` : '44%',
    '--a-bottom-wide': `calc(${lift}% + 12px)`,
    '--a-left-narrow': `calc(${ax}% + 12px)`,
    '--a-top-narrow': `calc(${100 - ay}% + 10px)`,
    '--a-max-narrow': `calc(${100 - ax}% - 20px)`,
  };
  // Class B's: above its point in a wide card, just under it in a narrow one.
  const bPlace = !showB ? {} : {
    '--b-left-wide': `calc(${bx}% - 16px)`,
    '--b-bottom-wide': `calc(${by}% + 14px)`,
    '--b-max-wide': `calc(${100 - bx}% + 10px)`,
    '--b-left-narrow': `calc(${bx}% + 12px)`,
    '--b-top-narrow': `calc(${100 - by}% + 8px)`,
    '--b-max-narrow': `calc(${100 - bx}% - 16px)`,
  };
  const one = noun === 'categories' ? 'category' : 'product';

  return (
    <div className="ui-card abc-card abc-concentration">
      {head}
      <div className="abc-conc-plot-wrap">
        <div
          className="abc-conc-plot"
          role="slider"
          tabIndex={0}
          aria-label={`Running share of sales against the share of ${noun}, best seller first. `
            + `${ay != null ? `Class A ends at ${round0(ax)} of ${noun}, with ${round0(ay)} of sales. ` : ''}`
            + 'Use the arrow keys to read the curve.'}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={at ? Math.round(at.x) : Math.round(ax)}
          aria-valuetext={readout || undefined}
          onPointerMove={moveTo}
          onPointerLeave={() => setHover(null)}
          onFocus={() => setHover((h) => h ?? Math.max(0, nA - 1))}
          onBlur={() => setHover(null)}
          onKeyDown={onKey}
        >
          {/* Hairline gridlines, solid and one shade off the surface. */}
          {[25, 50, 75, 100].map((t) => <span key={t} className="abc-conc-grid" style={{ top: `${100 - t}%` }} />)}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="abc-conc-svg" aria-hidden="true">
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#6366F1" stopOpacity="0.16" />
                <stop offset="1" stopColor="#6366F1" stopOpacity="0.03" />
              </linearGradient>
            </defs>
            <path d={`${curve} L100,100 L0,100 Z`} fill={`url(#${gradId})`} />
            <line x1="0" y1="100" x2="100" y2="0" className="abc-conc-equal" vectorEffect="non-scaling-stroke" />
            {/* Straight like every chart line (utils/smoothPath straightPath, 2026-12-03). */}
            <path d={curve} fill="none" className="abc-conc-line" vectorEffect="non-scaling-stroke" />
            {ay != null && (
              <>
                <line x1={ax} y1="100" x2={ax} y2={100 - ay} className="abc-conc-guide is-a" vectorEffect="non-scaling-stroke" />
                <line x1="0" y1={100 - ay} x2={ax} y2={100 - ay} className="abc-conc-guide is-a" vectorEffect="non-scaling-stroke" />
              </>
            )}
            {showB && <line x1={bx} y1="100" x2={bx} y2={100 - by} className="abc-conc-guide is-b" vectorEffect="non-scaling-stroke" />}
            {at && <line x1={at.x} y1="0" x2={at.x} y2="100" className="abc-conc-cross" vectorEffect="non-scaling-stroke" />}
          </svg>

          {/* The two cut points, each with its callout, in the class's colour. */}
          {ay != null && (
            <>
              <span className="abc-conc-dot is-a" style={{ left: `${ax}%`, top: `${100 - ay}%` }} />
              <span className="abc-conc-pointer is-a" style={{ left: `${ax}%`, bottom: `${ay}%`, height: `calc(${lift - ay}% + 12px)` }} />
              <span className="abc-conc-callout is-a" style={aPlace}>
                <b className="abc-conc-key-a">A:</b> <span className="abc-conc-wide-only">Top sellers: </span>{round0(ay)} of sales
                from <b className="abc-conc-key-a">{round0(ax)}</b><span className="abc-conc-wide-only"> of {noun}</span>
              </span>
            </>
          )}
          {showB && (
            <>
              <span className="abc-conc-dot is-b" style={{ left: `${bx}%`, top: `${100 - by}%` }} />
              <span className="abc-conc-pointer is-b" style={{ left: `${bx}%`, bottom: `${by}%`, height: '14px' }} />
              <span className="abc-conc-callout is-b" style={bPlace}>
                <b className="abc-conc-key-b">A + B<span className="abc-conc-wide-only"> together</span>:</b>{' '}
                <b className="abc-conc-key-b">{round0(by)}</b> of sales from<span className="abc-conc-wide-only"> the top</span>{' '}
                <b className="abc-conc-key-b">{round0(bx)}</b><span className="abc-conc-wide-only"> of {noun}</span>
              </span>
            </>
          )}
          {/* The flat tail, said where it is: most products, little of the sales. */}
          {cSales != null && cProducts >= 20 && (
            <span
              className="abc-conc-callout is-c"
              style={{ left: `${bx + cProducts * 0.3}%`, top: '52%', maxWidth: `${cProducts * 0.66}%` }}
            >
              <b className="abc-conc-key-c">C:</b> The other <b className="abc-conc-key-c">{round0(cProducts)}</b> of {noun} make
              only <b className="abc-conc-key-c">{round0(cSales)}</b> of sales
            </span>
          )}

          {/* The scale, with the marked values as coloured pills on their axes. */}
          {yTicks.map((t) => <span key={t} className="abc-conc-y" style={{ top: `${100 - t}%` }}>{t}%</span>)}
          {ay != null && <span className="abc-conc-pill is-a is-y" style={{ top: `${100 - ay}%` }}>{round0(ay)}</span>}
          {xTicks.map((t) => <span key={t} className={`abc-conc-xtick${t === 0 ? ' is-first' : t === 100 ? ' is-last' : ''}`} style={{ left: `${t}%` }}>{t}%</span>)}
          <span className="abc-conc-pill is-a is-x" style={{ left: `${ax}%` }}>{round0(ax)}</span>
          {showB && <span className="abc-conc-pill is-b is-x" style={{ left: `${bx}%` }}>{round0(bx)}</span>}

          {at && (
            <>
              <span className="abc-conc-dot is-hover" style={{ left: `${at.x}%`, top: `${100 - at.y}%` }} />
              <span className={`abc-conc-readout${at.x > 58 ? ' is-left' : ''}`} style={{ left: `${at.x}%` }} aria-hidden="true">
                <b>{round0(at.y)} of sales</b>
                <span>from the top {localeOrDash(at.count)} {noun} ({round0(at.x)} of all)</span>
              </span>
            </>
          )}
        </div>
        {/* Axis titles: each axis names what it counts (the Technical Adviser's rule, 2 Oct 2026). */}
        <span className="abc-conc-title-y" aria-hidden="true">Running share of sales (%)</span>
        <span className="abc-conc-x">Share of {noun}, best seller first</span>
      </div>

      {/* The key: the two lines and the three classes. */}
      <div className="abc-conc-legend">
        <span><i className="abc-conc-key is-line" />Running share of sales</span>
        <span><i className="abc-conc-key is-equal" />If every {one} sold the same</span>
        <span><i className="abc-conc-key is-dot is-a" />A</span>
        <span><i className="abc-conc-key is-dot is-b" />B</span>
        <span><i className="abc-conc-key is-dot is-c" />C</span>
      </div>

      {/* The same three facts as cards, one per class. */}
      {ay != null && by != null && (
        <div className="abc-conc-classes">
          <div className="abc-conc-class is-a">
            <Crown size={22} strokeWidth={2.2} aria-hidden="true" />
            <div>
              <b className="abc-conc-class-name">Class A</b>
              <span>Top {round0(ax)} of {noun} generate</span>
              <strong>{round0(ay)} <em>of sales.</em></strong>
            </div>
          </div>
          {showB && bOwnSales != null && (
            <div className="abc-conc-class is-b">
              <ChartColumnIncreasing size={22} strokeWidth={2.2} aria-hidden="true" />
              <div>
                <b className="abc-conc-class-name">Class B</b>
                <span>The next {round0(bOwnProducts)} of {noun} generate</span>
                <strong>{round0(bOwnSales)} <em>of sales.</em></strong>
              </div>
            </div>
          )}
          {cSales != null && (
            <div className="abc-conc-class is-c">
              <Box size={22} strokeWidth={2.2} aria-hidden="true" />
              <div>
                <b className="abc-conc-class-name">Class C</b>
                <span>The remaining {round0(cProducts)} of {noun} make only</span>
                <strong>{round0(cSales)} <em>of sales.</em></strong>
              </div>
            </div>
          )}
        </div>
      )}
      <HowMeasured>
        <p>
          The {localeOrDash(n)} {noun} sold{windowText ? ` in ${windowText}` : ''} are sorted by pesos sold, best first; the line
          adds up their share of sales, the running share in the table below. The diagonal is what equal sales would look like.
          Point at the curve, or focus it and use the arrow keys, to read any point.
        </p>
        <p>
          The marked points are the class summary&apos;s own figures: where Class A ends, and where Class B ends.
          {aCutoff != null && bCutoff != null
            ? ` A ${one} is Class A while the running share is within ${round0(aCutoff * 100)}, Class B while it is within ${round0(bCutoff * 100)}, and Class C after that, so`
            : ' So'}{' '}
          the second point counts A and B together (&ldquo;A + B&rdquo;). The tiles give each class on its own, so they add up
          to all the {noun} and all the sales. Newer products that rank A on their last 3 months sit lower in this 12-month
          order, so the A point can sit just below the line and Class A&apos;s share can pass its cut-off.
        </p>
      </HowMeasured>
    </div>
  );
};

export default AbcConcentrationCard;
