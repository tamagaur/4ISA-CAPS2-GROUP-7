import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import InfoTip from './InfoTip';
import { Sparkline } from './KPICard';
import { prefersReducedMotion } from '../theme/motion';
import './ui/cardParts.css';

// The tile's figure counts up to its served value once, in about 0.6s
// (2026-11-25, Audrey: animations across the system). Only the number
// inside the text moves ("₱47.5M": 0.0 → 47.5, keeping "₱" and "M", its
// decimals and its thousands commas), and the last frame is always the
// exact served text. No count-up under reduce-motion, or for text with no
// number. Screen readers get the final value straight away (KpiTile).
const NUMBER_IN_TEXT = /^([^0-9-]*)(-?[0-9][0-9,]*(?:\.[0-9]+)?)(.*)$/;
const COUNT_UP_MS = 650;
const useCountUp = (text) => {
  const [shown, setShown] = useState(text);
  useEffect(() => {
    const match = typeof text === 'string' ? text.match(NUMBER_IN_TEXT) : null;
    const target = match ? Number(match[2].replace(/,/g, '')) : NaN;
    if (!match || !Number.isFinite(target) || target === 0 || prefersReducedMotion()) {
      setShown(text);
      return undefined;
    }
    const [, before, digits, after] = match;
    const decimals = (digits.split('.')[1] || '').length;
    const grouped = digits.includes(',');
    const format = (v) => {
      const fixed = v.toFixed(decimals);
      if (!grouped) return fixed;
      const [whole, part] = fixed.split('.');
      return `${Number(whole).toLocaleString('en-US')}${part ? `.${part}` : ''}`;
    };
    let frame;
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / COUNT_UP_MS);
      if (t >= 1) {
        setShown(text);
        return;
      }
      const eased = 1 - (1 - t) ** 3;
      setShown(`${before}${format(target * eased)}${after}`);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [text]);
  return shown;
};

// The Dashboard's summary row, one design for every card (2026-11-25
// redesign, after the mockup): a small label with its "?", an icon chip, one
// large value, one visual (a sparkline or a bar), then one pill and one line
// of context. Every figure comes from the caller, read from GET /dashboard;
// a card with no figure shows "—" and the served reason, never a stand-in.
//
// tooltip: string or [string] — how the figure is formed, on the label's "?".
// visual: a node (KpiSpark / KpiBar / KpiSplit below), or null.
// pill: { text, tone: 'up' | 'down' | 'neutral' | 'danger' | 'plan' } or null.
// onOpen / to: the value opens its list (button) or its page (Link).
export const KpiTile = ({
  label, tooltip = null, Icon = null, iconTone = null, value, unit = null, valueTone = null,
  visual = null, pill = null, context = null, reason = null, onOpen = null, to = null, accent = null,
}) => {
  const lines = (Array.isArray(tooltip) ? tooltip : [tooltip]).filter(Boolean);
  const hasValue = value != null && value !== '' && value !== '—';
  const counted = useCountUp(hasValue ? String(value) : null);
  const valueNode = (
    <>
      <span className={`kpi-tile-value${valueTone ? ` is-${valueTone}` : ''}`}>
        {hasValue ? (
          <>
            <span aria-hidden="true">{counted}</span>
            <span className="visually-hidden">{value}</span>
          </>
        ) : '—'}
      </span>
      {hasValue && unit && <span className="kpi-tile-unit">{unit}</span>}
    </>
  );
  return (
    <section className={`kpi-tile${accent ? ` is-${accent}` : ''}`} aria-label={label}>
      <header className="kpi-tile-head">
        <h3 className="kpi-tile-label">
          {lines.length > 0 ? (
            <InfoTip label={`About ${label}`} trigger={label} triggerClassName="dash-tip-title" className="dash-tip-wrap">
              {lines.map((line) => <span key={line} className="hero-tip-line">{line}</span>)}
            </InfoTip>
          ) : label}
        </h3>
        {Icon && (
          <span className={`kpi-tile-icon${iconTone ? ` is-${iconTone}` : ''}`} aria-hidden="true">
            <Icon size={15} strokeWidth={2.2} />
          </span>
        )}
      </header>
      <div className="kpi-tile-main">
        {hasValue && onOpen ? (
          <button type="button" className="kpi-tile-open" onClick={onOpen}>{valueNode}</button>
        ) : hasValue && to ? (
          <Link to={to} className="kpi-tile-open">{valueNode}</Link>
        ) : <span className="kpi-tile-static">{valueNode}</span>}
      </div>
      {hasValue && visual && <div className="kpi-tile-visual">{visual}</div>}
      <div className="kpi-tile-foot">
        {hasValue && pill?.text && <span className={`kpi-tile-pill is-${pill.tone || 'neutral'}`}>{pill.text}</span>}
        {hasValue ? context && <span className="kpi-tile-context">{context}</span>
          : <span className="kpi-tile-context">{reason || 'No figure for this range.'}</span>}
      </div>
    </section>
  );
};

// A 12-point trend line under the value: the shared line design, no axes.
export const KpiSpark = ({ points, color }) => (
  points && points.length >= 2 ? <Sparkline points={points} color={color} /> : null
);

// A bar from 0 to `max` with a mark at `mark` (e.g. stock cover against SSM's
// rule). Both figures are the caller's; the bar draws nothing on a null.
export const KpiBar = ({ value, max, mark = null, tone = null, label }) => {
  if (value == null || !(max > 0)) return null;
  const pct = (v) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
  return (
    <span className="kpi-tile-bar" role="img" aria-label={label}>
      <span className={`kpi-tile-bar-fill${tone ? ` is-${tone}` : ''}`} style={{ width: pct(value) }} />
      {mark != null && <span className="kpi-tile-bar-mark" style={{ left: pct(mark) }} />}
    </span>
  );
};

// A stacked bar that splits the tile's own figure into its parts, with a
// one-line key under it (2026-11-25, Audrey: an order breakdown on "To order
// this cycle"). The caller passes served counts that add up to the figure the
// tile shows. A part of 0 draws nothing and stays out of the key.
// parts: [{ key, label, value, tone: 'danger' | 'plan' | 'muted' }]
export const KpiSplit = ({ parts, label }) => {
  const shown = (parts || []).filter((p) => p.value > 0);
  if (shown.length === 0) return null;
  return (
    <span className="kpi-tile-split">
      <span className="kpi-tile-split-bar" role="img" aria-label={label}>
        {shown.map((p) => (
          <span
            key={p.key}
            className={`kpi-tile-split-seg is-${p.tone}`}
            style={{ flex: `${p.value} 1 0` }}
            title={`${p.label}: ${p.value.toLocaleString()}`}
          />
        ))}
      </span>
      <span className="kpi-tile-split-key" aria-hidden="true">
        {shown.map((p) => (
          <span key={p.key}><i className={`is-${p.tone}`} />{p.value.toLocaleString()} {p.label}</span>
        ))}
      </span>
    </span>
  );
};
