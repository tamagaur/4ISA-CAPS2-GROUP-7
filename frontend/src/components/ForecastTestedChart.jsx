// The Dashboard Forecast card's tested months (2026-12-03, Audrey's option A): the forecast against what sold, summed over the
// card's current products that had a past forecast in the stored backtest each month (GET /dashboard portfolio_forecast.tested,
// backend/forecast_tested.py). Served figures only; no miss percentage, so nothing here sits beside the pinned figures.
import React from 'react';
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCompactQty } from '../utils/formatters';
import { coverageNote, monthName, testedRows, testedStrip } from '../utils/forecastTested';
import { GRID_PROPS } from './ChartZoom';
import { chartAnim } from '../theme/motion';
import { FORECAST_LINE, SOLID_LINE, lineHoverDot } from './ui/lineDesign';
import { CHART_COLORS } from '../theme/colors';
import './ForecastTestedChart.css';

const ACTUAL = '#18A6B5';
const FORECAST = '#8866E8';
const GAP = '#E8A33D';
const pcs = (v) => `${Math.round(v).toLocaleString('en-US')} pcs`;

const TestedTooltip = ({ active, payload }) => {
  const d = active && payload?.[0]?.payload;
  if (!d) return null;
  const note = coverageNote(d);
  return (
    <div className="chart-tooltip">
      <strong>{monthName(d.month)}</strong>
      <div>Forecast: {pcs(d.forecast_pieces)}</div>
      <div>Actual: {pcs(d.actual_pieces)}</div>
      <div>Miss: {d.net_miss_pieces > 0 ? '+' : ''}{pcs(d.net_miss_pieces)} ({d.direction === 'above' ? 'forecast above sales' : d.direction === 'below' ? 'forecast below sales' : 'equal'})</div>
      {note && <div>{note}</div>}
    </div>
  );
};

// Axis titles on the chart itself (the adviser: axis titles always; 2026-12-05, audit UI-2), in the other charts' style.
const AXIS_TITLE = { fontSize: 11, fontWeight: 600, fill: CHART_COLORS.axisLabel };

const ForecastTestedChart = ({ tested }) => {
  if (!tested) return null;
  if (!tested.available) return <p className="range-note pf-tested-note">{tested.reason}</p>;
  const rows = testedRows(tested);
  const partial = rows.filter((m) => m.products_scored < m.products_in_card);
  return (
    <div className="pf-tested" aria-label="Forecast against actual sales, the tested months">
      <h5 className="pf-tested-title">Forecast vs actual, the {rows.length} tested months</h5>
      <p className="range-note pf-tested-strip">{testedStrip(tested)}</p>
      <div style={{ width: '100%', height: 214 }}>
        <ResponsiveContainer width="99%" height="100%">
          <ComposedChart data={rows} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid {...GRID_PROPS} stroke="#E9EDF3" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#64748B' }} height={38}
              label={{ value: 'Month', position: 'insideBottom', offset: 0, ...AXIS_TITLE }} />
            <YAxis tickFormatter={(v) => formatCompactQty(v, 2)} tickLine={false} axisLine={false} width={64} tick={{ fontSize: 11, fill: '#8792A2' }}
              label={{ value: 'Pieces', angle: -90, position: 'insideLeft', textAnchor: 'middle', ...AXIS_TITLE }} />
            <Tooltip content={<TestedTooltip />} />
            <Area dataKey="gap" stroke="none" fill={GAP} fillOpacity={0.22} name="Gap" {...chartAnim(0)} />
            <Line {...SOLID_LINE} dataKey="actual_pieces" name="Actual sales" stroke={ACTUAL} dot={false} activeDot={lineHoverDot} {...chartAnim(1)} />
            <Line {...FORECAST_LINE} dataKey="forecast_pieces" name="Forecast, made before each month" stroke={FORECAST} dot={false} activeDot={lineHoverDot} {...chartAnim(2)} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <ul className="custom-legend pf-legend">
        <li className="legend-item"><span className="legend-line" style={{ borderTopColor: ACTUAL }} />Actual sales</li>
        <li className="legend-item"><span className="legend-line legend-line-dashed" style={{ borderTopColor: FORECAST }} />Forecast, made before each month</li>
        <li className="legend-item"><span className="legend-color" style={{ backgroundColor: GAP, opacity: 0.5 }} />The gap between them</li>
      </ul>
      <p className="range-note pf-tested-note">
        {tested.covered}
        {partial.length > 0 ? ` Fewer than all ${tested.products_in_card} in ${partial.length} of ${rows.length} months (hover a month for its count).` : ''}
        {tested.left_out_generated?.length ? ` Left out: ${tested.left_out_generated.map(monthName).join(', ')} (generated sales).` : ''}
        {tested.untested_months?.length ? ` No stored past forecast for ${tested.untested_months.map(monthName).join(', ')}.` : ''}
        {' '}Backtest: {tested.calendar_adjusted ? 'calendar-adjusted' : 'calendar factor not applied'}.
      </p>
    </div>
  );
};

export default ForecastTestedChart;
