import React from 'react';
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
  { key: 'summary', kind: 'summary', label: 'Summary', hint: 'The headline numbers, and each section at a glance', rows: ['dash-summary', 'dash-stock-need', 'idle-stock', 'dash-glance'] },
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
