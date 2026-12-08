// The Dashboard Forecast card's tested months (2026-12-03, Audrey's option A): the forecast against what sold, summed over the
// card's current products that had a past forecast in the stored backtest each month (GET /dashboard portfolio_forecast.tested,
// backend/forecast_tested.py). Served figures only; no miss percentage, so nothing here sits beside the pinned figures.
import React, { useEffect, useId, useState } from 'react';
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCompactPesos, formatCompactQty } from '../utils/formatters';
import { getForecastPesos } from '../api/dashboard';
import { coverageNote, monthName, pesosView, testedRows, testedShading, testedStrip, unitOf } from '../utils/forecastTested';
import { GRID_PROPS } from './ChartZoom';
import { chartAnim } from '../theme/motion';
import { FORECAST_LINE, SOLID_LINE, lineHoverDot } from './ui/lineDesign';
import { CHART_COLORS } from '../theme/colors';
import './ForecastTestedChart.css';

// Dec 7 #1.7 (Sir Catubag: "Make the lines neutral. Make the lines bolder… neutral dark… yung area doon sa shortage mo
// make it pink, very very light pink lang, tapos pag nasa baba light green"): both lines neutral dark and bolder, told
// apart by the dash; the gap very light pink where more sold than forecast (a potential shortage, only an indicator,
// not a confirmed stock-out) and light green where the forecast was above sales (a surplus). Was teal / violet / amber.
const ACTUAL = '#1E293B';
const FORECAST = '#64748B';
const SHORTAGE = '#F9C9D2';
const SURPLUS = '#BFE5C9';
const LINE_WIDTH = 3.5;
const TestedTooltip = ({ active, payload, unit }) => {
  const d = active && payload?.[0]?.payload;
  if (!d || d.crossing) return null;
  const { f, a, fmt } = unitOf(unit);
  const miss = d[f] - d[a];
  const note = coverageNote(d, unit);
  return (
    <div className="chart-tooltip">
      <strong>{monthName(d.month)}</strong>
      <div>Forecast: {fmt(d[f])}</div>
      <div>Actual: {fmt(d[a])}</div>
      {/* Dec 7 #1.7: "pwede yung sabihin dyan, potential shortage". */}
      <div>{miss < 0 ? 'Potential shortage' : miss > 0 ? 'Surplus' : 'Gap'}: {fmt(Math.abs(miss))} ({miss > 0 ? 'forecast above sales' : miss < 0 ? 'sold more than forecast' : 'equal'})</div>
      {note && <div>{note}</div>}
      {unit === 'pesos' && d.products_priced_from_an_earlier_month > 0 && (
        <div>{d.products_priced_from_an_earlier_month.toLocaleString('en-US')} priced from an earlier month (no sale this month)</div>
      )}
    </div>
  );
};

// Axis titles on the chart itself (the adviser: axis titles always; 2026-12-05, audit UI-2), in the other charts' style.
const AXIS_TITLE = { fontSize: 11, fontWeight: 600, fill: CHART_COLORS.axisLabel };

const ForecastTestedChart = ({ tested, pesosArgs = null }) => {
  const unitId = useId();
  const [picked, setPicked] = useState('pieces');
  // Dec 7 #1.7 (Sir Catubag: "Where's the peso?… para alam nila kung ilang pieces versus magkano kasi pwede magpapalit-palit
  // yan"): the same chart in pieces or in pesos. Pesos are asked of Kelvin's GET /forecast-pesos only once Pesos is picked,
  // for the card's own range (pesosArgs).
  const pesosKey = pesosArgs ? `${pesosArgs.principal}|${pesosArgs.startPeriod ?? ''}|${pesosArgs.period ?? ''}` : null;
  const [pesosState, setPesosState] = useState({ key: null, data: null, error: null });
  const wantPesos = picked === 'pesos' && pesosKey != null;
  useEffect(() => {
    if (!wantPesos) return undefined;
    let cancelled = false;
    getForecastPesos(pesosArgs)
      .then((res) => { if (!cancelled) setPesosState({ key: pesosKey, data: res, error: null }); })
      .catch((err) => { if (!cancelled) setPesosState({ key: pesosKey, data: null, error: err.message }); });
    return () => { cancelled = true; };
  }, [wantPesos, pesosKey]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!tested) return null;
  if (!tested.available) return <p className="range-note pf-tested-note">{tested.reason}</p>;
  const unit = wantPesos ? 'pesos' : 'pieces';
  const pesos = pesosState.key === pesosKey ? pesosState : { data: null, error: null };
  const source = unit === 'pesos' ? pesosView(pesos.data, tested) : tested;
  const { f, a, n } = unitOf(unit);
  const rows = testedRows(source, unit);
  const plotted = testedShading(rows, unit);
  const partial = rows.filter((m) => m[n] < m.products_in_card);
  return (
    <div className="pf-tested" aria-label="Forecast against actual sales, the tested months">
      <div className="pf-tested-head">
        <h5 className="pf-tested-title">Forecast vs actual, the {rows.length} tested months</h5>
        {pesosKey && (
          <span className="view-by">
            <label htmlFor={unitId} className="view-by-label">View in</label>
            <select id={unitId} className="view-by-select" value={unit} onChange={(e) => setPicked(e.target.value)}>
              <option value="pieces">Pieces</option>
              <option value="pesos">Pesos (₱)</option>
            </select>
          </span>
        )}
      </div>
      {unit === 'pesos' && !pesos.data && !pesos.error && <p className="range-note pf-tested-strip" role="status">Loading the forecast in pesos…</p>}
      {unit === 'pesos' && pesos.error && <p className="range-note pf-tested-strip" role="alert">Could not load the forecast in pesos: {pesos.error}</p>}
      {unit === 'pesos' && pesos.data && !pesos.data.available && <p className="range-note pf-tested-strip">{pesos.data.reason}</p>}
      <p className="range-note pf-tested-strip">{testedStrip(source, unit)}</p>
      <div style={{ width: '100%', height: 214 }}>
        <ResponsiveContainer width="99%" height="100%">
          <ComposedChart data={plotted} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid {...GRID_PROPS} stroke="#E9EDF3" />
            <XAxis dataKey="x" type="number" domain={[0, Math.max(0, rows.length - 1)]} ticks={rows.map((_, i) => i)}
              tickFormatter={(i) => rows[i]?.label ?? ''} padding={{ left: 8, right: 8 }} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#64748B' }} height={38}
              label={{ value: 'Month', position: 'insideBottom', offset: 0, ...AXIS_TITLE }} />
            <YAxis tickFormatter={(v) => (unit === 'pesos' ? formatCompactPesos(v) : formatCompactQty(v, 2))} tickLine={false} axisLine={false} width={64} tick={{ fontSize: 11, fill: '#8792A2' }}
              label={{ value: unit === 'pesos' ? 'Pesos (₱)' : 'Pieces', angle: -90, position: 'insideLeft', textAnchor: 'middle', ...AXIS_TITLE }} />
            <Tooltip content={<TestedTooltip unit={unit} />} />
            <Area dataKey="shortage" stroke="none" fill={SHORTAGE} fillOpacity={0.85} connectNulls={false} name="Potential shortage" activeDot={false} {...chartAnim(0)} />
            <Area dataKey="surplus" stroke="none" fill={SURPLUS} fillOpacity={0.85} connectNulls={false} name="Surplus" activeDot={false} {...chartAnim(0)} />
            <Line {...SOLID_LINE} strokeWidth={LINE_WIDTH} dataKey={a} name="Actual sales" stroke={ACTUAL} dot={false} activeDot={lineHoverDot} {...chartAnim(1)} />
            <Line {...FORECAST_LINE} strokeWidth={LINE_WIDTH} dataKey={f} name="Forecast, made before each month" stroke={FORECAST} dot={false} activeDot={lineHoverDot} {...chartAnim(2)} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <ul className="custom-legend pf-legend">
        <li className="legend-item"><span className="legend-line" style={{ borderTopColor: ACTUAL }} />Actual sales</li>
        <li className="legend-item"><span className="legend-line legend-line-dashed" style={{ borderTopColor: FORECAST }} />Forecast, made before each month</li>
        <li className="legend-item"><span className="legend-color" style={{ backgroundColor: SHORTAGE }} />Potential shortage: sold more than forecast</li>
        <li className="legend-item"><span className="legend-color" style={{ backgroundColor: SURPLUS }} />Surplus: forecast above sales</li>
      </ul>
      {unit === 'pesos' && pesos.data?.price_basis && (
        <p className="range-note pf-tested-note">Pesos at {pesos.data.price_basis.label}. {pesos.data.price_basis.rule}</p>
      )}
      <p className="range-note pf-tested-note">
        {tested.covered}
        {partial.length > 0 ? ` Fewer than all ${tested.products_in_card} in ${partial.length} of ${rows.length} months (hover a month for its count)${unit === 'pesos' ? ', counting products with a selling price' : ''}.` : ''}
        {tested.left_out_generated?.length ? ` Left out: ${tested.left_out_generated.map(monthName).join(', ')} (generated sales).` : ''}
        {tested.untested_months?.length ? ` No stored past forecast for ${tested.untested_months.map(monthName).join(', ')}.` : ''}
        {' '}Backtest: {tested.calendar_adjusted ? 'calendar-adjusted' : 'calendar factor not applied'}.
      </p>
    </div>
  );
};

export default ForecastTestedChart;
