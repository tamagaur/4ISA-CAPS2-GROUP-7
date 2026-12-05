import React, { useMemo, useRef, useState } from 'react';
import { CardLede, HowMeasured } from './ui/cardParts';
import { formatCompactPesos } from '../utils/formatters';
import { gapLabel } from '../utils/gapReasons';

// Sales by month and year (2026-11-25 redesign): one row per calendar year,
// one cell per month, darker for more pesos. The figures are GET /dashboard's
// own monthly sales (sales_vs_stock) for SSM's whole record, fetched by the
// Dashboard for the range Jan of the first data year to the latest month.
// A month with no real figure is an empty cell with its served reason, never
// a zero; a month counted from sample data is hatched and says so.
// Hovering or focusing a cell opens a small window beside it with that
// month's figures (Audrey, 2026-11-25: noticeable, not a line under the card).

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// The mockup's teal, light to dark (Audrey, 2026-11-25: keep the mockup's
// colours). Shared with the legend (HEAT_STOPS). While a month is hovered the
// others fade toward white, not grey (cardParts.css .heat-grid.is-focusing).
const HEAT_STOPS = ['#E3F4F6', '#0B5F6A'];
const RGB = HEAT_STOPS.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
const mix = (t) => {
  const x = Math.max(0, Math.min(1, t)) * (RGB.length - 1);
  const i = Math.min(Math.floor(x), RGB.length - 2);
  const f = x - i;
  return `rgb(${RGB[i].map((c, k) => Math.round(c + (RGB[i + 1][k] - c) * f)).join(',')})`;
};
const POP_HALF = 120; // half the pop-up's width, to keep it inside the card

const SalesHeatmap = ({ points = [], loading = false, failed = false }) => {
  const stageRef = useRef(null);
  // The cell the pop-up is about: { period, x, y, below }, in the stage's pixels.
  const [focus, setFocus] = useState(null);
  const { years, byPeriod, lo, hi, busiest, quietest } = useMemo(() => {
    const map = new Map(points.map((p) => [p.period, p]));
    const real = points.filter((p) => typeof p.sales === 'number');
    const ys = [...new Set(points.map((p) => p.period.slice(0, 4)))].sort();
    const vals = real.map((p) => p.sales);
    // Busiest and quietest month of the year: the calendar month with the
    // highest (lowest) average over the years that have it at least twice.
    const sums = Array(12).fill(0);
    const counts = Array(12).fill(0);
    // A generated month (salesGenerated) is shaded on the same scale but is not SSM's figure, so it does not count
    // toward the busiest or quietest month.
    real.filter((p) => !p.salesGenerated).forEach((p) => {
      const m = Number(p.period.slice(5, 7)) - 1;
      sums[m] += p.sales;
      counts[m] += 1;
    });
    const avgs = sums.map((s, i) => (counts[i] >= 2 ? s / counts[i] : null));
    const ranked = avgs.map((v, i) => ({ v, i })).filter((x) => x.v != null).sort((a, b) => b.v - a.v);
    return {
      years: ys,
      byPeriod: map,
      lo: vals.length ? Math.min(...vals) : 0,
      hi: vals.length ? Math.max(...vals) : 0,
      busiest: ranked.length ? MONTHS[ranked[0].i] : null,
      quietest: ranked.length > 1 ? MONTHS[ranked[ranked.length - 1].i] : null,
    };
  }, [points]);
  const generatedLabels = points.filter((p) => p.salesGenerated && typeof p.sales === 'number')
    .map((p) => `${MONTHS_LONG[Number(p.period.slice(5, 7)) - 1]} ${p.period.slice(0, 4)}`);

  // What the pop-up and a cell's label say about one month.
  const details = (period) => {
    const p = byPeriod.get(period);
    const year = Number(period.slice(0, 4));
    const m = Number(period.slice(5, 7)) - 1;
    const title = `${MONTHS_LONG[m]} ${year}`;
    if (!p || typeof p.sales !== 'number') {
      return { title, value: null, note: p?.salesReason ? (gapLabel(p.salesReason) || p.salesReason) : 'No sales figure on record' };
    }
    const prior = byPeriod.get(`${year - 1}${period.slice(4)}`);
    const change = prior && typeof prior.sales === 'number' && prior.sales > 0
      ? { pct: ((p.sales - prior.sales) / prior.sales) * 100, label: `${MONTHS[m]} ${year - 1}`, then: prior.sales }
      : null;
    return { title, value: p.sales, change, sample: Boolean(p.salesSynthetic), generated: Boolean(p.salesGenerated) };
  };

  const open = (period, rowIndex) => (e) => {
    const stage = stageRef.current;
    if (!stage) return;
    const s = stage.getBoundingClientRect();
    const r = e.currentTarget.getBoundingClientRect();
    const rawX = r.left - s.left + r.width / 2;
    const x = Math.min(Math.max(rawX, POP_HALF), Math.max(POP_HALF, s.width - POP_HALF));
    const below = rowIndex < Math.ceil(years.length / 2);
    setFocus({ period, x, y: below ? r.bottom - s.top + 8 : r.top - s.top - 8, below });
  };
  const close = () => setFocus(null);

  let body;
  // While loading: the grid's own shape, three years of twelve months (2026-12-03, Kelvin: a skeleton, not a white box).
  if (loading) {
    body = (
      <>
        <p className="visually-hidden">Loading every month on record…</p>
        <div className="heat-skeleton" aria-hidden="true">
          {Array.from({ length: 36 }, (_, k) => <span className="skeleton-line" key={k} />)}
        </div>
      </>
    );
  }
  else if (failed) body = <p className="dashboard-empty-note">The monthly sales for every year could not be loaded. The rest of the page is unaffected.</p>;
  else if (years.length === 0) body = <p className="dashboard-empty-note">No monthly sales on record for this principal.</p>;
  else {
    const pop = focus ? details(focus.period) : null;
    body = (
      <>
        <div className="heat-stage" ref={stageRef} onMouseLeave={close}>
          <div className="heat-wrap">
            <div className={`heat-grid${focus ? ' is-focusing' : ''}`} role="group" aria-label="Sales by month and year, in pesos">
              {/* Axis titles (the adviser: axis titles always; 2026-12-05, audit UI-2): Month over the columns, Year over the rows. */}
              <span aria-hidden="true" />
              <span className="heat-axis-title heat-axis-month" aria-hidden="true">Month</span>
              <span className="heat-axis-title" aria-hidden="true">Year</span>
              {MONTHS.map((m) => <span key={m} className="heat-col" aria-hidden="true">{m}</span>)}
              {years.map((y, rowIndex) => (
                <React.Fragment key={y}>
                  <span className="heat-year">{y}</span>
                  {MONTHS.map((m, i) => {
                    const period = `${y}-${String(i + 1).padStart(2, '0')}`;
                    const p = byPeriod.get(period);
                    const has = p && typeof p.sales === 'number';
                    const t = has && hi > lo ? (p.sales - lo) / (hi - lo) : 0;
                    const d = details(period);
                    const label = d.value != null
                      ? `${d.title}: ${formatCompactPesos(d.value)}${d.change ? `, ${d.change.pct >= 0 ? 'up' : 'down'} ${Math.abs(d.change.pct).toFixed(1)}% on ${d.change.label}` : ''}${d.sample ? ', counts sample-data sales' : ''}${d.generated ? ', generated: SSM has not sent this month' : ''}`
                      : `${d.title}: ${d.note}`;
                    return (
                      <button
                        key={period}
                        type="button"
                        className={`heat-cell${has ? '' : ' is-empty'}${has && (p.salesSynthetic || p.salesGenerated) ? ' is-sample' : ''}${focus?.period === period ? ' is-on' : ''}`}
                        style={has ? { backgroundColor: mix(t), color: t > 0.5 ? '#FFFFFF' : '#0F3D44' } : undefined}
                        aria-label={label}
                        onMouseEnter={open(period, rowIndex)}
                        onFocus={open(period, rowIndex)}
                        onBlur={close}
                      >
                        {has ? formatCompactPesos(p.sales).replace('₱', '') : '·'}
                      </button>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
          </div>
          {pop && (
            <div
              className={`heat-pop${focus.below ? ' is-below' : ' is-above'}`}
              style={{ left: focus.x, top: focus.y }}
              role="tooltip"
              aria-hidden="true"
            >
              <span className="heat-pop-title">{pop.title}</span>
              {pop.value != null ? (
                <>
                  <span className="heat-pop-value">{formatCompactPesos(pop.value)}</span>
                  <span className="heat-pop-line">sales in the month</span>
                  {pop.change && (
                    <span className={`heat-pop-change ${pop.change.pct >= 0 ? 'is-up' : 'is-down'}`}>
                      {pop.change.pct >= 0 ? '▲' : '▼'} {Math.abs(pop.change.pct).toFixed(1)}% vs {pop.change.label}
                      <span className="heat-pop-then"> ({formatCompactPesos(pop.change.then)})</span>
                    </span>
                  )}
                  {pop.sample && <span className="heat-pop-sample">Counts sample-data sales</span>}
                  {pop.generated && <span className="heat-pop-sample">Generated: SSM has not sent this month</span>}
                </>
              ) : (
                <span className="heat-pop-line">{pop.note}</span>
              )}
            </div>
          )}
        </div>
        <div className="heat-foot">
          <span className="heat-info">
            Hover or tab to a month for its figures.
            {generatedLabels.length > 0 && ` Striped: generated, SSM has not sent ${generatedLabels.join(', ')}.`}
          </span>
          <span className="heat-scale">Quieter <span className="heat-scale-bar" aria-hidden="true" style={{ background: `linear-gradient(90deg, ${HEAT_STOPS.join(', ')})` }} /> Busier · pesos</span>
        </div>
      </>
    );
  }

  return (
    <div className="chart-widget heat-card">
      <div className="chart-header">
        <div className="chart-title-area">
          {/* The unit in the title (2026-11-30, adviser A4): this card stays in pesos. */}
          <h4>Sales by month and year (₱)</h4>
        </div>
      </div>
      {!loading && !failed && busiest && (
        <CardLede num={busiest}>
          is the busiest month on average across the years on record{quietest ? <> · <strong>{quietest}</strong> the quietest</> : null}
        </CardLede>
      )}
      {body}
      <HowMeasured>
        <p>Each cell is one month&apos;s sales in pesos, the same monthly figures as the Sales vs Inventory chart, for every month SSM has on record (records start January 2023). Darker means more sales.</p>
        <p>An empty cell has no sales figure; its window says why. A hatched cell counts sample-data sales. Busiest and quietest compare each calendar month&apos;s average over the years that have it at least twice.</p>
      </HowMeasured>
    </div>
  );
};

export default SalesHeatmap;
