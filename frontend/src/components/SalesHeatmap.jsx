import React, { useId, useMemo, useRef, useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CardLede, HowMeasured } from './ui/cardParts';
import { GRID_PROPS } from './ChartZoom';
import { SOLID_LINE, lineHoverDot } from './ui/lineDesign';
import { CHART_COLORS } from '../theme/colors';
import { chartAnim } from '../theme/motion';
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
// Dec 7 #1.4 (Sir Catubag, Go Deeper, busiest month: "Can you put there also a drop down kung gusto niya na naka-line
// graph view or naka-heatmap view?"): the same monthly pesos as a line per year, January to December. Older years
// lighter, the latest year darkest; the same served figures as the heatmap, nothing new computed.
const VIEWS = [{ value: 'heatmap', label: 'Heatmap' }, { value: 'line', label: 'Line graph' }];
const YEAR_TONES = ['#C3CEDD', '#8FA3C4', '#5B7BB5', '#2F4F8F', '#0B5F6A'];
const yearTone = (i, n) => YEAR_TONES[Math.max(0, YEAR_TONES.length - n + i)];
const AXIS_TITLE = { fontSize: 11, fontWeight: 600, fill: CHART_COLORS.axisLabel };

// A month's figures under the line view: each year's pesos, a generated month said as such.
const YearLinesTip = ({ active, payload, label, years }) => {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="chart-tooltip">
      <strong>{MONTHS_LONG[MONTHS.indexOf(label)]}</strong>
      {years.filter((y) => row[y] != null).map((y) => (
        <div key={y}>{y}: {formatCompactPesos(row[y])}{row[`${y}_gen`] ? ' (generated: SSM has not sent this month)' : ''}</div>
      ))}
    </div>
  );
};

const SalesHeatmap = ({ points = [], loading = false, failed = false }) => {
  const stageRef = useRef(null);
  // The cell the pop-up is about: { period, x, y, below }, in the stage's pixels.
  const [focus, setFocus] = useState(null);
  const [view, setView] = useState('heatmap');
  const viewId = useId();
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
  else if (view === 'line') {
    // Dec 7 #1.4: one row per calendar month, one column per year; a month with no figure is a gap, never a zero.
    const rows = MONTHS.map((m, i) => {
      const row = { month: m };
      years.forEach((y) => {
        const p = byPeriod.get(`${y}-${String(i + 1).padStart(2, '0')}`);
        row[y] = p && typeof p.sales === 'number' ? p.sales : null;
        row[`${y}_gen`] = Boolean(p?.salesGenerated);
      });
      return row;
    });
    const genDot = (y, color) => ({ cx, cy, payload, index }) => (cx == null || cy == null || payload?.[y] == null ? null
      : payload[`${y}_gen`]
        ? <circle key={`g-${y}-${index}`} cx={cx} cy={cy} r={4.5} fill="#fff" stroke="#94A3B8" strokeWidth={2} strokeDasharray="2 2" />
        : <circle key={`d-${y}-${index}`} cx={cx} cy={cy} r={3.5} fill="#fff" stroke={color} strokeWidth={2} />);
    body = (
      <>
        <div className="heat-lines" style={{ width: '100%', height: 300 }}>
          <ResponsiveContainer width="99%" height="100%">
            <LineChart data={rows} margin={{ top: 10, right: 16, bottom: 4, left: 0 }}>
              <CartesianGrid {...GRID_PROPS} stroke="#E9EDF3" />
              <XAxis dataKey="month" tickLine={false} axisLine={{ stroke: '#E2E8F0' }} tick={{ fontSize: 11.5, fill: '#64748B' }} height={40}
                label={{ value: 'Month', position: 'insideBottom', offset: 0, ...AXIS_TITLE }} />
              <YAxis tickFormatter={(v) => formatCompactPesos(v)} tickLine={false} axisLine={false} width={72} tick={{ fontSize: 11.5, fill: '#8792A2' }}
                label={{ value: 'Sales (₱)', angle: -90, position: 'insideLeft', textAnchor: 'middle', ...AXIS_TITLE }} />
              <Tooltip content={<YearLinesTip years={years} />} cursor={{ stroke: '#CBD5E1', strokeWidth: 1 }} />
              {years.map((y, i) => {
                const color = yearTone(i, years.length);
                return (
                  <Line key={y} {...SOLID_LINE} strokeWidth={i === years.length - 1 ? 3 : 2.25} dataKey={y} name={y} stroke={color}
                    dot={genDot(y, color)} activeDot={lineHoverDot} connectNulls={false} {...chartAnim(i)} />
                );
              })}
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="legend pieces-legend heat-lines-legend">
          {years.map((y, i) => (
            <span key={y}><svg width="26" height="10" aria-hidden="true"><line x1="2" x2="24" y1="5" y2="5" stroke={yearTone(i, years.length)} strokeWidth="3" strokeLinecap="round" /></svg>{y}</span>
          ))}
          {generatedLabels.length > 0 && <span><svg width="12" height="12" aria-hidden="true"><circle cx="6" cy="6" r="4.5" fill="#fff" stroke="#94A3B8" strokeWidth="2" strokeDasharray="2 2" /></svg>Generated, SSM has not sent {generatedLabels.join(', ')}</span>}
        </div>
      </>
    );
  }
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
        {/* Dec 7 #1.4: the view switch, a labelled drop-down at the header's right, as the cards' View by. */}
        <span className="view-by">
          <label htmlFor={viewId} className="view-by-label">View</label>
          <select id={viewId} className="view-by-select" value={view} onChange={(e) => { setView(e.target.value); setFocus(null); }}>
            {VIEWS.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
          </select>
        </span>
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
