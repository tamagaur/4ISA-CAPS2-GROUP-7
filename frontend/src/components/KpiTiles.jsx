import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import InfoTip from './InfoTip';
import { prefersReducedMotion } from '../theme/motion';
import './ui/cardParts.css';
import { changeTone } from '../utils/changeVerdict';
import { straightPath } from '../utils/smoothPath';
import { sparkSegments } from '../utils/sparkSegments';
import { localeOrDash } from '../utils/formatNumber';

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
// pills: several pills (2026-11-30: one per comparison), e.g. ChangePill's
//   output; tone 'better' | 'worse' | 'same' comes from changeTone, so a
//   colour always follows the measure's own better direction.
// second: the line under the value (pesos under pieces, adviser A1).
// verdict: one short sentence saying which way is better ("Down on Jan 2026 (worse)").
// onOpen / to: the value opens its list (button) or its page (Link).
// link: { text, to } — a routed text link in the foot ("See each product →"), shown only when the caller passes a
//   route the user may open, so it never leads nowhere.
// compact: the Dashboard's trimmed face (2026-12-03, Kelvin: "remove the long texts" on the Dashboard's KPI cards):
//   the value, its one line (second), the pills and the link only; context and verdict move onto the label's "i",
//   so nothing is lost. Off by default: every other page keeps its context and verdict on the face (Reorder's
//   verdict is its status rule, adviser H2).
export const KpiTile = ({
  label, tooltip = null, Icon = null, iconTone = null, value, unit = null, valueTone = null,
  visual = null, pill = null, pills = null, second = null, verdict = null, context = null, reason = null,
  onOpen = null, to = null, accent = null, link = null, compact = false, qualityAction = null,
}) => {
  const shownPills = (pills || (pill ? [pill] : [])).filter((p) => p?.text);
  const tipExtra = compact ? [context, verdict].filter(Boolean) : [];
  const lines = [...(Array.isArray(tooltip) ? tooltip : [tooltip]).filter(Boolean), ...tipExtra];
  const QualityIcon = qualityAction?.Icon;
  // The label's last word and the "i" never part across a line break.
  const words = String(label).split(' ');
  const lastWord = words.pop();
  const labelWithInfo = (
    <>
      {words.length > 0 && `${words.join(' ')} `}
      <span className="kpi-tile-label-end">{lastWord}<i className="dash-info-i" aria-hidden="true">i</i></span>
    </>
  );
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
    <section className={`kpi-tile${accent ? ` is-${accent}` : ''}${compact ? ' is-compact' : ''}`} aria-label={label}>
      <header className="kpi-tile-head">
        <h3 className="kpi-tile-label">
          {lines.length > 0 ? (
            // The mockup's small circled "i" after the label says the label opens its explanation.
            <InfoTip
              label={`About ${label}`}
              trigger={labelWithInfo}
              triggerClassName="dash-tip-title"
              className="dash-tip-wrap"
            >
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
      {/* Its own block under the value (2026-11-30, the mockup: "268,400 pcs" over "₱3.3M in sales"). */}
      {hasValue && second && <div className="kpi-tile-second">{second}</div>}
      {hasValue && visual && <div className="kpi-tile-visual">{visual}</div>}
      <div className={`kpi-tile-foot${pills ? ' is-stacked' : ''}`}>
        {hasValue && shownPills.length > 0 && (
          // The mockup stacks a tile's comparisons, one pill per line (2026-11-30).
          <span className="kpi-tile-pills">
            {shownPills.map((p) => <span key={p.text} className={`kpi-tile-pill is-${p.tone || 'neutral'}`}>{p.text}</span>)}
          </span>
        )}
        {hasValue && qualityAction?.label && qualityAction?.onClick && (
          <button
            type="button"
            className="kpi-tile-quality"
            onClick={qualityAction.onClick}
            aria-haspopup="dialog"
          >
            {QualityIcon && <QualityIcon size={13} strokeWidth={2.2} aria-hidden="true" />}
            {qualityAction.label}
          </button>
        )}
        {hasValue && link?.to && link?.text && (
          <Link to={link.to} className="kpi-tile-link">
            {link.text}
            <ArrowRight size={14} strokeWidth={2.4} aria-hidden="true" />
          </Link>
        )}
        {hasValue ? !compact && context && <span className="kpi-tile-context">{context}</span>
          : <span className="kpi-tile-context">{reason || 'No figure for this range.'}</span>}
        {hasValue && !compact && verdict && <span className="kpi-tile-verdict">{verdict}</span>}
      </div>
    </section>
  );
};

// One comparison as a tile pill (2026-11-30): its text names the month compared
// with, and its tone comes from the change and the measure's better direction
// (utils/changeVerdict.changeTone), never from a fixed colour. Returns null when
// there is no change to show.
export const changePill = (text, change, better) => {
  if (!text || typeof change !== 'number' || !Number.isFinite(change)) return null;
  return { text, tone: changeTone(change, better) || 'neutral' };
};

// The trend under the value, drawn as the mockup draws it (2026-11-27, Audrey:
// match the mockup's KPI cards): one 2px line, 120 x 30, from the lowest
// month to the highest, no axes, no shade and no end dot. Each point is a
// served month; a month with no figure is not on the line.
// Placed by month, broken at a gap (2026-12-05, audit FE-5): the line used to drop the missing months and space the
// rest evenly, so Del Monte's uncollected months and months with no stock count vanished into one continuous line.
// points: [{ period: 'YYYY-MM', value }] (a null value or a month left out is a gap). Without a period, a point's
// place in the list is its slot, so a null still leaves its gap. A month alone between two gaps is a dot.
const SPARK_W = 120;
const SPARK_H = 30;
export const KpiSpark = ({ points, color }) => {
  const { known, segments } = sparkSegments(points);
  if (known.length < 2) return null;
  const values = known.map((p) => p.v);
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const x0 = known[0].x;
  const width = known[known.length - 1].x - x0 || 1;
  const at = (p) => [((p.x - x0) * SPARK_W) / width, SPARK_H - 2 - ((p.v - min) / span) * (SPARK_H - 4)];
  // Straight like every chart line (utils/smoothPath straightPath, 2026-12-03), and drawn in from the left with them.
  const d = segments.filter((s) => s.length > 1).map((s) => straightPath(s.map(at))).join('');
  const dots = segments.filter((s) => s.length === 1).map((s) => at(s[0]));
  return (
    <svg className="kpi-tile-spark" width={SPARK_W} height={SPARK_H} viewBox={`0 0 ${SPARK_W} ${SPARK_H}`} aria-hidden="true">
      {d && <path d={d} pathLength="1" className="chart-draw-line" fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
      {dots.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.75" fill={color} />)}
    </svg>
  );
};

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
            title={`${p.label}: ${localeOrDash(p.value)}`}
          />
        ))}
      </span>
      <span className="kpi-tile-split-key" aria-hidden="true">
        {shown.map((p) => (
          <span key={p.key}><i className={`is-${p.tone}`} />{localeOrDash(p.value)} {p.label}</span>
        ))}
      </span>
    </span>
  );
};
