import React, { useMemo, useState } from 'react';
import './cardParts.css';

// Shared card parts from the 2026-11-25 redesign mockup (SmartFlow-style
// presentation, DSD's own look). Each piece only lays out figures a caller
// already has from the API; none of them computes or invents a value.

// The card's answer, in large type under its title: a figure, then the words
// that say what it is. `num` null renders nothing, so a card without the
// figure falls back to its plain title rather than a blank headline.
export const CardLede = ({ num, children, tone = null }) => {
  if (num == null || num === '') return null;
  return (
    <p className="card-lede">
      <span className={`card-lede-num${tone ? ` is-${tone}` : ''}`}>{num}</span>
      {children && <span className="card-lede-text">{children}</span>}
    </p>
  );
};

// "How this is measured": the method, the period and the limits of a card's
// figures, on the card's face behind one fold (Technical Adviser F10: the
// boundary that qualifies a figure belongs on its card, not in a hover).
// A native <details>, so it opens by mouse, keyboard and screen reader alike.
export const HowMeasured = ({ children, label = 'How this is measured' }) => {
  if (!children) return null;
  return (
    <details className="how-measured">
      <summary>{label}</summary>
      <div className="how-measured-body">{children}</div>
    </details>
  );
};

// A numbered action: what the plan says to do, then a few labelled facts.
// cells: [{ label, value, tone? }]; a cell with no value is left out.
export const ActionCard = ({ number = 1, eyebrow, title, cells = [], action = null, tone = 'plan' }) => {
  const shown = cells.filter((c) => c && c.value != null && c.value !== '');
  return (
    <section className={`action-card is-${tone}`} aria-label={typeof title === 'string' ? title : eyebrow}>
      <span className="action-card-num" aria-hidden="true">{number}</span>
      <div className="action-card-body">
        {eyebrow && <span className="action-card-eyebrow">{eyebrow}</span>}
        <h4 className="action-card-title">{title}</h4>
        {shown.length > 0 && (
          <dl className="action-card-cells">
            {shown.map((c) => (
              <div key={c.label} className="action-card-cell">
                <dt>{c.label}</dt>
                <dd className={c.tone ? `is-${c.tone}` : undefined}>{c.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      {action && <div className="action-card-action">{action}</div>}
    </section>
  );
};

// A chart the design calls for whose data the API does not serve yet: its
// place, what it would show, why it is not drawn, and what would settle it.
// Never a placeholder figure.
export const NeedsDataCard = ({ title, shows, reason, settle = null }) => (
  <div className="chart-widget needs-data-card">
    <div className="chart-header">
      <div className="chart-title-area">
        <h4>{title}</h4>
      </div>
    </div>
    <span className="needs-data-tag">Needs data before it can be drawn</span>
    {shows && <p className="needs-data-line"><strong>Would show:</strong> {shows}</p>}
    <p className="needs-data-line"><strong>Why it is not drawn:</strong> {reason}</p>
    {settle && <p className="needs-data-line"><strong>What would settle it:</strong> {settle}</p>}
  </div>
);

// Bars that grow right (up) or left (down) from a zero line, one row each,
// with a sort switch. items: [{ key, name, value, tag?, onOpen? }]; value is
// the caller's own served figure (a change in pesos, a percent). Rows with no
// value are not drawn: a missing change is not a zero change.
const SORTS = [
  { key: 'size', label: 'Biggest first' },
  { key: 'up', label: 'Rises first' },
  { key: 'down', label: 'Drops first' },
];

export const DivergingBars = ({
  items = [], format = (v) => String(v), preview = 8, upLabel = 'Up', downLabel = 'Down', ariaLabel = 'Changes',
  // Optional: the caller holds the sort, so a headline above the bars can
  // follow it (the Dashboard's Changes card, 2026-11-25). Otherwise it is
  // kept here.
  sort: sortProp = null, onSortChange = null,
  // Optional columns: header labels, with each item's `cells` ([{ text, on, tone }]) drawn in their place.
  columns = null, columnsLead = null,
  // Optional status colours (2026-11-30, the mockup's How far off): an item's `tone` colours its bar, and `legend`
  // ([{ tone, label }]) replaces the up/down key. Without them a bar is coloured by its direction, as before.
  legend = null,
  // Where 0 sits (2026-11-30): 'middle' (the default) halves the track, each
  // side scaled to the largest change either way; 'data' puts 0 where the
  // rows' own range puts it (largest drop at the left edge, largest rise at
  // the right), one scale for both sides, so the bars use the whole track
  // (Category Trends, Audrey: "maximize the space").
  zeroAt = 'middle',
}) => {
  const [sortState, setSortState] = useState('size');
  const sort = sortProp ?? sortState;
  const setSort = onSortChange || setSortState;
  const [showAll, setShowAll] = useState(false);
  const rows = useMemo(() => {
    const valid = items.filter((it) => typeof it.value === 'number' && Number.isFinite(it.value));
    const cmp = {
      size: (a, b) => Math.abs(b.value) - Math.abs(a.value),
      up: (a, b) => b.value - a.value,
      down: (a, b) => a.value - b.value,
    }[sort];
    return [...valid].sort(cmp);
  }, [items, sort]);
  if (rows.length === 0) return null;
  const max = Math.max(...rows.map((r) => Math.abs(r.value))) || 1;
  const maxUp = Math.max(0, ...rows.map((r) => r.value));
  const maxDown = Math.max(0, ...rows.map((r) => -r.value));
  const span = maxUp + maxDown || 1;
  const zero = zeroAt === 'data' ? (maxDown / span) * 100 : 50;
  const widthOf = (v) => (zeroAt === 'data' ? (Math.abs(v) / span) * 100 : (Math.abs(v) / max) * 50);
  const shown = showAll ? rows : rows.slice(0, preview);
  return (
    <div className="diverging" aria-label={ariaLabel}>
      <div className="diverging-sorts" role="group" aria-label="Sort the rows">
        {/* The mockup's small "Sort" label before the pills (2026-11-27). */}
        <span className="diverging-sort-label" aria-hidden="true">Sort</span>
        {SORTS.map((s) => (
          <button key={s.key} type="button" className={`diverging-sort${sort === s.key ? ' is-on' : ''}`} aria-pressed={sort === s.key} onClick={() => setSort(s.key)}>
            {s.label}
          </button>
        ))}
      </div>
      <ul className={`diverging-rows${columns ? ' has-cells' : ''}`} style={columns ? { '--diverging-cells': columns.length } : undefined}>
        {/* Optional columns (2026-11-30, the mockup's Pieces · Pesos · Price/pc): one header row, then each row's
            `cells` on its own line in place of the single value, so a row stays one line high. */}
        {columns && (
          <li className="diverging-row diverging-head" aria-hidden="true">
            <span className="diverging-name">{columnsLead}</span>
            <span />
            {columns.map((c) => <span key={c} className="diverging-cell">{c}</span>)}
          </li>
        )}
        {shown.map((r) => {
          const w = widthOf(r.value);
          const up = r.value >= 0;
          return (
            <li key={r.key} className="diverging-row">
              <span className="diverging-name">
                {r.onOpen
                  ? <button type="button" className="diverging-open" onClick={r.onOpen} title={r.name}>{r.name}</button>
                  : <span title={r.name}>{r.name}</span>}
                {r.tag && <span className="diverging-tag">{r.tag}</span>}
                {/* Optional second line (2026-11-30): the row's other measures, e.g. pieces, pesos and price per piece. */}
                {r.detail && <span className="diverging-detail">{r.detail}</span>}
              </span>
              <span className="diverging-track" aria-hidden="true">
                <span className="diverging-zero" style={{ left: `${zero}%` }} />
                <span className={`diverging-bar ${r.tone ? `is-${r.tone}` : up ? 'is-up' : 'is-down'}`} style={{ left: `${up ? zero : zero - w}%`, width: `${w}%` }} />
              </span>
              {columns
                ? (r.cells || []).map((c, ci) => (
                  <span key={columns[ci] ?? ci} className={`diverging-cell${c.on ? ' is-on' : ''}${c.tone ? ` is-${c.tone}` : ''}`}>{c.text}</span>
                ))
                : <span className={`diverging-value ${up ? 'is-up' : 'is-down'}`}>{format(r.value)}</span>}
            </li>
          );
        })}
      </ul>
      <div className="diverging-foot">
        {legend ? legend.map((l) => (
          <span key={l.tone} className="diverging-legend"><span className={`diverging-sw is-${l.tone}`} />{l.label}</span>
        )) : (
          <>
            <span className="diverging-legend"><span className="diverging-sw is-up" />{upLabel}</span>
            <span className="diverging-legend"><span className="diverging-sw is-down" />{downLabel}</span>
          </>
        )}
        {rows.length > preview && (
          <button type="button" className="diverging-more" onClick={() => setShowAll((v) => !v)}>
            {showAll ? 'Show fewer' : `See all ${rows.length}`}
          </button>
        )}
      </div>
    </div>
  );
};
