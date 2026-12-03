import React from 'react';
import { ChevronRight } from 'lucide-react';
import { CHART_COLORS } from '../theme/colors';
import { straightPath } from '../utils/smoothPath';
import './DashboardHighlights.css';

// The Summary tab's section highlights (2026-11-28, Audrey chose them over the
// original detail cards: "i want it to have content other than the KPIs").
// One card per section, each with that section's headline and a small
// picture of it, and the whole card opens the section. Every figure is the
// caller's, read from GET /dashboard (the same figures the section itself
// shows); a card with no figure says why instead of showing a stand-in.
//
// items: [{ key, eyebrow, section, num, text, note, visual, reason, onOpen }]
export const SectionHighlights = ({ items = [] }) => (
  <div className="dash-hl-grid">
    {items.map((it) => (
      <article key={it.key} className="dash-hl" aria-labelledby={`dash-hl-${it.key}`}>
        <span className="dash-hl-eyebrow">{it.eyebrow}</span>
        <h3 className="dash-hl-title" id={`dash-hl-${it.key}`}>{it.section}</h3>
        {it.num != null ? (
          <p className="dash-hl-lede">
            <span className="dash-hl-num">{it.num}</span>
            {it.text && <span className="dash-hl-text">{it.text}</span>}
          </p>
        ) : (
          <p className="dash-hl-reason">{it.reason || 'No figure for this range.'}</p>
        )}
        {it.num != null && it.visual && <div className="dash-hl-visual">{it.visual}</div>}
        {it.num != null && it.note && <p className="dash-hl-note">{it.note}</p>}
        {/* The button's area covers the whole card (.dash-hl-open::after). */}
        <button type="button" className="dash-hl-open" onClick={it.onOpen}>
          Open {it.section} <ChevronRight size={13} aria-hidden="true" />
        </button>
      </article>
    ))}
  </div>
);

// Monthly bars: one per month in `values` ({ key, value }), the `strong` month
// in the full teal and the rest pale. A month with no figure is a gap.
const BARS_W = 240;
const BARS_H = 44;
export const MiniBars = ({ values = [], strong = null, label }) => {
  const max = Math.max(0, ...values.map((v) => (typeof v.value === 'number' ? v.value : 0)));
  if (!(max > 0) || values.length === 0) return null;
  const slot = BARS_W / values.length;
  const width = Math.max(3, Math.min(16, slot * 0.6));
  return (
    <svg className="dash-hl-svg" width={BARS_W} height={BARS_H} viewBox={`0 0 ${BARS_W} ${BARS_H}`} role="img" aria-label={label}>
      <line x1="0" x2={BARS_W} y1={BARS_H - 0.5} y2={BARS_H - 0.5} stroke="#E7EBF0" />
      {values.map((v, i) => (typeof v.value === 'number' && v.value > 0 ? (
        <rect
          key={v.key}
          x={slot * i + (slot - width) / 2}
          y={BARS_H - (v.value / max) * (BARS_H - 2)}
          width={width}
          height={(v.value / max) * (BARS_H - 2)}
          rx="2.5"
          fill={v.key === strong ? '#18A6B5' : '#A5DEE5'}
        />
      ) : null))}
    </svg>
  );
};

// One 100% bar of the classes' shares of sales (A, B, C), with its key.
const TIERS = ['A', 'B', 'C'];
const shareText = (v) => (v >= 10 ? `${Math.round(v)}%` : `${v.toFixed(1)}%`);
export const MiniShareBar = ({ mix = [], label }) => {
  const byTier = Object.fromEntries(mix.map((m) => [m.tier, m]));
  const shares = TIERS.map((t) => (byTier[t]?.sharePct != null ? Number(byTier[t].sharePct) : null));
  if (shares.some((v) => v == null)) return null;
  return (
    <div className="dash-hl-share">
      <span className="dash-hl-share-bar" role="img" aria-label={label}>
        {TIERS.map((t, i) => (shares[i] > 0 ? (
          <span key={t} style={{ flex: `${shares[i]} 1 0`, background: CHART_COLORS.abcRamp[i] }} />
        ) : null))}
      </span>
      <span className="dash-hl-share-key" aria-hidden="true">
        {TIERS.map((t, i) => (
          <span key={t}><i style={{ background: CHART_COLORS.abcRamp[i] }} />Class {t} {shareText(shares[i])}</span>
        ))}
      </span>
    </div>
  );
};

// Actual pieces as a teal line, then a dashed violet step to the next month's
// forecast and its dot, as the Forecast card draws them. `series` is the
// card's own ({ period, actual, forecast }).
const LINE_W = 240;
const LINE_H = 44;
export const MiniForecast = ({ series = [], label }) => {
  const actual = series.map((p, i) => ({ i, v: p.actual })).filter((p) => typeof p.v === 'number');
  const nextIdx = series.findIndex((p) => p.actual == null && typeof p.forecast === 'number');
  if (actual.length === 0 || nextIdx < 0) return null;
  const last = actual[actual.length - 1];
  const values = [...actual.map((p) => p.v), series[nextIdx].forecast];
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const n = Math.max(nextIdx, 1);
  const x = (i) => 6 + (i / n) * (LINE_W - 12);
  const y = (v) => LINE_H - 6 - ((v - min) / span) * (LINE_H - 12);
  // Straight like every chart line (utils/smoothPath straightPath, 2026-12-03), drawn in from the left.
  const line = straightPath(actual.map((p) => [x(p.i), y(p.v)]));
  return (
    <svg className="dash-hl-svg" width={LINE_W} height={LINE_H} viewBox={`0 0 ${LINE_W} ${LINE_H}`} role="img" aria-label={label}>
      {actual.length > 1 && <path d={line} pathLength="1" className="chart-draw-line" fill="none" stroke="#18A6B5" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />}
      {actual.length === 1 && <circle cx={x(last.i)} cy={y(last.v)} r="3.5" fill="#18A6B5" />}
      <line x1={x(last.i)} y1={y(last.v)} x2={x(nextIdx)} y2={y(series[nextIdx].forecast)} stroke="#8866E8" strokeWidth="2" strokeDasharray="5 4" />
      <circle cx={x(nextIdx)} cy={y(series[nextIdx].forecast)} r="5" fill="#8866E8" stroke="#fff" strokeWidth="2" />
    </svg>
  );
};

// The first few suggested orders: the product and its order in pieces, a red
// dot on the critical ones.
export const MiniOrderList = ({ rows = [] }) => (
  rows.length === 0 ? null : (
    <ol className="dash-hl-orders">
      {rows.map((r) => (
        <li key={r.sku || r.product}>
          <span className={`dash-hl-dot${r.urgency === 'CRITICAL' ? ' is-critical' : ''}`} aria-hidden="true" />
          <span className="dash-hl-order-name" title={r.product}>{r.product || r.sku}</span>
          <span className="dash-hl-order-qty">{r.orderQty != null ? `${Math.round(r.orderQty).toLocaleString()} pcs` : '—'}</span>
        </li>
      ))}
    </ol>
  )
);
