import React from 'react';
import { ArrowRight } from 'lucide-react';
import { SELECTABLE_PRINCIPALS } from '../principals';
import './DashboardSteps.css';

// The Dashboard's sections, the repo's original five chips (Audrey,
// 2026-11-26: "the original one from the repo"; the Summary chip was taken
// out and brought back the same day), still filtering the page as she asked
// on 2026-11-25: a chip shows only its section's cards. `kind` is the
// section's type of analytics: the Summary tiles show on Summary and the
// descriptive sections only (2026-11-26). `rows` are the anchors each section
// holds, so a link to one of them opens its section first.
export const DASH_STEPS = [
  { key: 'summary', kind: 'summary', label: 'Summary', hint: 'The headline numbers and stock context', rows: ['dash-summary', 'dash-stock-need', 'idle-stock'] },
  { key: 'sales', kind: 'descriptive', label: 'Sales & stock', hint: 'How sales and the value of stock changed over time', rows: ['dash-sales'] },
  { key: 'products', kind: 'descriptive', label: 'Top products', hint: 'The products that bring in most of the sales, and which joined or left them', rows: ['dash-abc'] },
  { key: 'forecast', kind: 'predictive', label: 'Forecast', hint: 'How much the top sellers will sell next', rows: ['dash-forecast'] },
  { key: 'order', kind: 'prescriptive', label: 'What to order', hint: 'What to order now, product by product, and the plan against SSM’s 3-week rule', rows: ['dash-order', 'dash-policy'] },
];
// The Dashboard opens on Summary (Kelvin, 2026-11-30): the tiles and the stock cards come first.
export const DEFAULT_STEP = 'summary';
export const stepOf = (id) => DASH_STEPS.find((s) => s.rows.includes(id))?.key ?? null;
export const showsSummary = (key) => ['summary', 'descriptive'].includes(DASH_STEPS.find((s) => s.key === key)?.kind);

// The original chips (ui.css .segmented, as in the repo); the open one filled.
export const DashSteps = ({ active, onPick, enabled }) => (
  <nav className="segmented dash-section-nav" aria-label="Dashboard sections">
    {DASH_STEPS.map((s) => {
      const current = enabled && active === s.key;
      return (
        <button
          key={s.key}
          id={`dash-tab-${s.key}`}
          type="button"
          className={`segmented-item${current ? ' is-active' : ''}`}
          aria-pressed={current}
          aria-controls="dash-tabpanel"
          title={s.hint}
          disabled={!enabled}
          onClick={() => onPick(s.key)}
        >
          {s.label}
        </button>
      );
    })}
  </nav>
);

// "Go deeper" at the end of Summary (2026-12-04). A reviewer's note on the block that used to close Summary ("Each
// section at a glance", taken out by Maica in 7d40695): it repeated the top cards, so either turn it into the way into
// the tabs, called "Go deeper", or delete it. This is the first option. It holds no figure, so it repeats nothing:
// one button per section after Summary, in the page's order (what happened, what will happen, what to order), each
// with the section's name and what it answers (DASH_STEPS' own hint, the same words as the chip's tooltip).
export const GoDeeper = ({ onPick }) => (
  <nav className="dash-deeper" aria-labelledby="dash-deeper-title">
    <div className="dash-subhead">
      <h3 id="dash-deeper-title">Go deeper</h3>
    </div>
    <ul className="dash-deeper-list">
      {DASH_STEPS.filter((s) => s.kind !== 'summary').map((s) => (
        <li key={s.key}>
          <button type="button" className="dash-deeper-item" onClick={() => onPick(s.key)}>
            <span className="dash-deeper-text">
              <strong>{s.label}</strong>
              <span>{s.hint}</span>
            </span>
            <ArrowRight size={16} strokeWidth={2.25} aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  </nav>
);

// The principal, in the Dashboard's controls row beside the date range
// (2026-11-25): the same choices and the same setting as the top bar's
// (DashboardLayout's principal), so every page still follows it.
export const PrincipalSwitch = ({ principal, setPrincipal }) => (
  <div className="dctl">
    <span className="dctl-label" id="dash-principal-label">Principal</span>
    <div className="dswitch" role="group" aria-labelledby="dash-principal-label">
      {SELECTABLE_PRINCIPALS.map((p) => (
        <button
          key={p.key}
          type="button"
          className={`dswitch-btn${principal === p.key ? ' is-on' : ''}`}
          aria-pressed={principal === p.key}
          onClick={() => setPrincipal(p.key)}
        >
          {p.label}
        </button>
      ))}
    </div>
  </div>
);
