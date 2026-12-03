// Pieces the pages beside the Dashboard share (2026-11-30: the adviser's consultation of 2026-11-29 and the revised
// mockup boards Reorder-v2, ABC-v2 and Forecast-v2). Every figure is served: GET /recommendations, GET /abc, GET /sku,
// GET /forecast/{sku} (the stored row's model_params) and GET /dashboard/accuracy (the tested months). What is worked
// out here is arithmetic whose rule the card states beside it: a test error over the months shown, and "repeat last
// month" (last month's sales used as the forecast).
//
// The status words and rules are backend/stock_status.py's; D3 ("More than needed" = stock above this month's demand +
// target stock) follows the mockup's default, decided by Kelvin on 2026-11-30 pending Audrey (STATE.md).
import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar, CartesianGrid, Cell, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { COULD_RUN_OUT, RUNNING_LOW, STOCK_STATUS_LABEL } from '../labels';
import { MORE_THAN_NEEDED, STOCK_RULE } from '../utils/statusRules';
import { getSKUs } from '../api/sku';
import { CardLede, HowMeasured } from './ui/cardParts';
import LocationCaveat from './ui/LocationCaveat';
import { MODEL_TONE, MonthsTrack } from './ui/ModelTrack';
import { COMPARISON_LINE, FORECAST_LINE, SOLID_LINE, lineDots, lineHoverDot } from './ui/lineDesign';
import { GRID_PROPS } from './ChartZoom';
import { chartAnim } from '../theme/motion';
import { OTHER_MODELS_DEFAULT_LABEL, lineNote, otherModelLines, scoreText } from '../utils/otherModels';
import './ui/viz.css';
import './PagePieces.css';

const pcs = (v) => (v == null ? '—' : Math.round(v).toLocaleString());
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthOf = (period) => (period ? `${MONTHS[Number(period.slice(5, 7)) - 1]} ${period.slice(0, 4)}` : '');
const shortMonthOf = (period) => (period ? `${MONTHS[Number(period.slice(5, 7)) - 1]} ’${period.slice(2, 4)}` : '');
const pct1 = (v) => (v == null ? '—' : `${(v * 100).toFixed(1)}%`);
const prevPeriod = (period) => {
  const [y, m] = period.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
};
const AXIS_TICK = { fontSize: 11.5, fill: '#8792A2' };
const SOLD = '#18A6B5';
const FORECAST = '#5B5FEF';
const NAIVE = '#94A3B8';
const ABOVE = '#E8A33D';   // forecast above sales: stock left over
const BELOW = '#C84040';   // forecast below sales: could run short

// ── The stock-status rule, drawn (adviser 1:01:28, "what does critical mean?"); its words: utils/statusRules.js ──
const toneOf = (onHand, ss, target) => (onHand < ss ? 'out' : onHand < target ? 'low' : 'over');

const RULE_CELLS = {
  // Reorder-v2: the badge, its plain words beside it, the rule, what it means for the order.
  reorder: [
    { tone: 'out', tag: 'Critical', name: COULD_RUN_OUT, rule: 'on hand < safety stock', what: 'Order this cycle, first.' },
    { tone: 'low', tag: 'Urgent', name: RUNNING_LOW, rule: 'safety stock ≤ on hand < target stock', what: 'This month’s order tops it up to target.' },
    { tone: 'over', tag: 'Planned', name: 'At or above target', rule: 'on hand ≥ target stock', what: 'Orders at most this month’s demand.', more: true },
    { tone: 'out', tag: 'Not in stock count', rule: 'missing from the count → 0 on hand', what: 'Then graded by the same rules.' },
  ],
  // ABC-v2: the label as its coloured tag, the rule, what it means. The page's own words (labels.js).
  abc: [
    { tone: 'out', tag: COULD_RUN_OUT, rule: STOCK_RULE.CRITICAL, what: 'May run out before the next delivery arrives.' },
    { tone: 'low', tag: RUNNING_LOW, rule: STOCK_RULE.LOW, what: 'This month’s order tops it up to target.' },
    { tone: 'over', tag: STOCK_STATUS_LABEL['IN STOCK'], rule: STOCK_RULE['IN STOCK'], what: 'Enough until the next order.', more: true },
    { tone: 'out', tag: STOCK_STATUS_LABEL['NO DATA'], rule: 'missing from the latest count', what: 'Not graded until it is counted; the order plan reads it as 0 on hand.' },
  ],
};

// One product's stock against its own two levels: three zones, its stock on hand marked. Without a product the zones
// are drawn in proportion only, with no figures.
export const StatusScale = ({ example = null, overLabel }) => {
  const real = example != null;
  const max = real ? Math.max(example.target * 1.3, example.onHand * 1.08, 1) : 100;
  const a = real ? (example.safetyStock / max) * 100 : 30;
  const b = real ? ((example.target - example.safetyStock) / max) * 100 : 40;
  const at = real ? Math.min((example.onHand / max) * 100, 100) : null;
  const close = b < 22;   // the two tick labels would touch: the target's goes on a second line
  return (
    <div className="status-scale">
      <span className="status-scale-axis">Stock on hand, pieces · {real ? example.name : 'one product'}</span>
      <div
        className="status-scale-bar"
        role="img"
        aria-label={real
          ? `${example.name}: ${pcs(example.onHand)} on hand; safety stock ${pcs(example.safetyStock)}; target stock ${pcs(example.target)}`
          : `Below safety stock: ${COULD_RUN_OUT}. From safety stock to target stock: ${RUNNING_LOW}. At or above target stock: ${overLabel}.`}
      >
        <span className="status-scale-zone is-out" style={{ flex: `${a} 1 0` }}>{COULD_RUN_OUT}</span>
        <span className="status-scale-zone is-low" style={{ flex: `${b} 1 0` }}>{RUNNING_LOW}</span>
        <span className="status-scale-zone is-over" style={{ flex: `${Math.max(100 - a - b, 0)} 1 0` }}>{overLabel}</span>
        {at != null && (
          <span className={`status-scale-marker${at > 68 ? ' is-flip' : ''}`} style={{ left: `${at}%` }}>
            <b>{pcs(example.onHand)} on hand</b>
          </span>
        )}
      </div>
      <div className={`status-scale-ticks${close ? ' is-two-rows' : ''}`} aria-hidden="true">
        <span style={{ left: 0 }}>0</span>
        <span style={{ left: `${a}%` }}>▲ Safety stock{real ? ` ${pcs(example.safetyStock)}` : ''}</span>
        <span className="is-target" style={{ left: `${a + b}%` }}>▲ Target stock{real ? ` ${pcs(example.target)}` : ''}</span>
      </div>
    </div>
  );
};

// The rule cells both boards draw: a coloured tag (and on Reorder the plain words beside it), the rule as code, what
// it means. The tone above target carries the proposed "More than needed" (D3, pending Audrey) as a second line.
const RuleCells = ({ cells }) => (
  <div className="status-rules-grid">
    {cells.map((c) => (
      <div key={c.tag} className={`status-rule is-${c.tone}`}>
        <span className="status-rule-top">
          <span className={`status-rule-tag is-${c.tone}`}>{c.tag}</span>
          {c.name && <b className="status-rule-name">{c.name}</b>}
        </span>
        <code className="status-rule-code">{c.rule}</code>
        <span className="status-rule-what">{c.what}</span>
        {c.more && (
          <span className="status-rule-more">
            Above this month&apos;s demand + target stock: <b>{MORE_THAN_NEEDED}</b>{' '}
            <span className="status-proposed" title="The team's proposed label, not yet confirmed">Proposed</span>, money tied up.
          </span>
        )}
      </div>
    ))}
  </div>
);

// "What the stock labels mean" (ABC-v2): "3 rules", the three zones of one product's stock, the rule cells, and one
// product of this run worked through with its own figures. example: { name, onHand, safetyStock, target } or null.
const StockLabelsCard = ({ title, example, caveat, className }) => {
  const cells = RULE_CELLS.abc;
  const overLabel = STOCK_STATUS_LABEL['IN STOCK'];
  const ex = example && example.onHand != null && example.safetyStock != null && example.target != null && example.target > 0
    ? example : null;
  const tone = ex ? toneOf(ex.onHand, ex.safetyStock, ex.target) : null;
  const label = ex ? cells.find((c) => c.tone === tone)?.tag : null;
  const sum = !ex ? null : tone === 'out'
    ? `${pcs(ex.onHand)} < ${pcs(ex.safetyStock)}`
    : tone === 'low' ? `${pcs(ex.safetyStock)} ≤ ${pcs(ex.onHand)} < ${pcs(ex.target)}` : `${pcs(ex.onHand)} ≥ ${pcs(ex.target)}`;
  return (
    <section className={`ui-card status-rules is-abc ${className}`.trim()} aria-label={title}>
      <h3 className="status-rules-title">{title}</h3>
      <CardLede num="3 rules">
        decide every label: each compares a product&apos;s stock on hand with its own safety stock and target stock
      </CardLede>
      <div className="status-zones">
        <span className="status-scale-axis">Stock on hand, pieces (one product)</span>
        <div
          className="status-zones-bar"
          role="img"
          aria-label={`Below safety stock: ${COULD_RUN_OUT}. From safety stock to target stock: ${RUNNING_LOW}. At or above target stock: ${overLabel}.`}
        >
          <span className="is-out">{COULD_RUN_OUT}</span>
          <span className="is-low">{RUNNING_LOW}</span>
          <span className="is-over">{overLabel}</span>
        </div>
        <div className="status-zones-ticks" aria-hidden="true">
          <span style={{ left: 0 }}>0</span>
          <span className="is-mark" style={{ left: '30%' }}>▲ Safety stock</span>
          <span className="is-mark" style={{ left: '75%' }}>▲ Target stock</span>
        </div>
      </div>
      <RuleCells cells={cells} />
      {ex ? (
        <div className="status-example">
          <span className="status-example-label">Example: why this product reads &ldquo;{label}&rdquo;</span>
          <div className="status-example-line">
            <b>{ex.name}</b>
            <span>On hand <b>{pcs(ex.onHand)}</b></span>
            <span>Safety stock <b>{pcs(ex.safetyStock)}</b></span>
            <span>Target stock <b>{pcs(ex.target)}</b></span>
            <span className={`status-example-verdict is-${tone}`}>{sum} → {label}</span>
          </div>
          <div className="status-example-track" aria-hidden="true">
            <span className={`status-example-fill is-${tone}`} style={{ width: `${Math.min(ex.onHand / ex.target, 1) * 100}%` }} />
            <span className="status-example-mark" style={{ left: `${Math.min(ex.safetyStock / ex.target, 1) * 100}%` }} />
            <span className="status-example-mark is-end" />
          </div>
          <span className="status-example-note">
            The rule shows next to the label wherever it appears: here in the table, on Reorder, and on the Dashboard. Reorder
            keeps its badges and shows the same words beside them: Critical = {COULD_RUN_OUT}, Urgent = {RUNNING_LOW}.
          </span>
          <LocationCaveat text={caveat} />
        </div>
      ) : <LocationCaveat text={caveat} />}
    </section>
  );
};

// "What each status means" (Reorder-v2): the four rule cells under one line, then where stock and sales come from.
// "What the stock labels mean" (ABC-v2): StockLabelsCard above.
export const StatusRulesCard = ({ variant = 'reorder', title, example = null, caveat = null, className = '' }) => {
  if (variant === 'abc') return <StockLabelsCard title={title} example={example} caveat={caveat} className={className} />;
  return (
    <section className={`ui-card status-rules is-reorder ${className}`.trim()} aria-label={title}>
      <h3 className="status-rules-title">{title}</h3>
      <p className="status-rules-sub">
        Each rule compares a product&apos;s stock on hand with its own safety stock and target stock. The same words and
        rules are on the ABC stock check and the Dashboard.
      </p>
      <RuleCells cells={RULE_CELLS.reorder} />
      <LocationCaveat text={caveat} />
    </section>
  );
};

// Where the stock and the sales come from (GET /sku location_caveat, backend/data_notes.COVER_CAVEATS). GET /sku is
// cached (api/cache.js) and already asked for by useBrandLookup, so this adds no request.
export const useLocationCaveat = (principal) => {
  const [state, setState] = useState({ principal: undefined, text: null });
  useEffect(() => {
    let cancelled = false;
    getSKUs({ principal })
      .then((res) => { if (!cancelled) setState({ principal, text: res.location_caveat || null }); })
      .catch(() => { if (!cancelled) setState({ principal, text: null }); });
    return () => { cancelled = true; };
  }, [principal]);
  return state.principal === principal ? state.text : null;
};

// ── SKU Forecast: how this product's forecast was made (adviser T111/T138) ──────────────────────────────────────
const METHOD_LABEL = { ma3: '3-month average', tsb: 'TSB', xgb_ma3_avg: 'XGBoost + 3-month average' };
const TREATMENT_LABEL = { fading: 'Fading rule applied', succession: 'Succession rule applied' };

// params: the stored row's model_params; forecast: its forecast_value; period: its month ('YYYY-MM').
export const ProductForecastRecipe = ({ params, forecast, period, id }) => {
  if (!params || forecast == null || !params.method) return null;
  const months = params.months_with_sales ?? null;
  const parts = params.components || {};
  const ma3 = parts.ma3 ?? params.ma3_value ?? null;
  const averaged = params.method === 'xgb_ma3_avg';
  const steps = [
    averaged && parts.xgb != null ? { label: 'XGBoost', value: parts.xgb } : null,
    params.method === 'tsb' && parts.tsb != null ? { label: 'TSB', value: parts.tsb } : null,
    (averaged || params.method === 'ma3') && ma3 != null ? { label: '3-month average', value: ma3 } : null,
  ].filter(Boolean);
  const model = METHOD_LABEL[params.method] || params.method;
  const treatment = params.treatment ? TREATMENT_LABEL[params.treatment] || params.treatment : null;
  return (
    <section className="ui-card pp-card" id={id} aria-label="How this product's forecast was made">
      <h3 className="ui-card-title">How this product&apos;s forecast was made</h3>
      <CardLede num={`${pcs(forecast)} pcs`}>
        forecast for {monthOf(period)}
        {months != null && <> · this product has <strong>{months} months of sales</strong>, so it uses <strong>{model}</strong></>}
      </CardLede>
      <span className="viz-step-label">1 · Which model, by months of sales</span>
      {months != null && <MonthsTrack months={months} />}
      <span className="pp-note">Fewer than 3 months of sales: no model yet; a provisional average is shown.</span>
      <span className="viz-step-label">2 · From the model&apos;s number to the forecast</span>
      <div className="pieces-steps-row viz-chain">
        {steps.map((s, i) => (
          <React.Fragment key={s.label}>
            {i > 0 && <span className="pieces-step-arrow" aria-hidden="true">+</span>}
            <span className="pieces-step">{s.label} <b>{pcs(s.value)}</b></span>
          </React.Fragment>
        ))}
        {averaged && params.value_before_calendar != null && (
          <><span className="pieces-step-arrow" aria-hidden="true">→</span><span className="pieces-step">Averaged <b>{pcs(params.value_before_calendar)}</b></span></>
        )}
        {params.calendar_factor != null && (
          <><span className="pieces-step-arrow" aria-hidden="true">→</span><span className="pieces-step">{monthOf(period).slice(0, 3)} adjustment <b>× {Number(params.calendar_factor).toFixed(2)}</b></span></>
        )}
        <span className="pieces-step-arrow" aria-hidden="true">→</span>
        <span className={`pieces-step${treatment ? ' is-flag' : ' is-muted'}`}>{treatment || 'Fading or succession rule not applied'}</span>
        <span className="pieces-step-arrow" aria-hidden="true">→</span>
        <span className="pieces-step is-strong">Forecast <b>{pcs(forecast)} pcs</b></span>
      </div>
      {params.backup_fired && (
        <p className="pp-note is-flag">
          The chosen model&apos;s number was set aside ({String(params.backup_reason || 'no number').split(':')[0].replaceAll('_', ' ')}),
          so the 3-month average is used.
        </p>
      )}
      <HowMeasured>
        <p>
          The model depends only on how many months of sales the product has when the forecast is made: 3 to 11, the
          3-month average; 12 to 23, TSB (a method for products that do not sell every month); 24 or more, the average of the machine-learning model (XGBoost) and the 3-month average. If the chosen model
          gives no number, one above the product&apos;s highest month on record, or one below zero, the 3-month average is
          used instead. The calendar adjustment is the product&apos;s own for that month. The fading and succession rules
          are team rules for a product whose sales are fading or moving to another code.
        </p>
      </HowMeasured>
    </section>
  );
};

// ── SKU Forecast: forecast against what sold in the tested months (adviser T115) ────────────────────────────────
// rows: this product's GET /dashboard/accuracy rows (month, forecast_pieces, actual_pieces, forecast_source), oldest
// first; actuals: GET /forecast's actual points ({ period, quantity }), for the month before each one.
// otherModels: GET /forecast's other_models block (backend/other_models.py, stored by scripts/store_other_models.py): each
// model's own stored one-step forecast over the same tested months, with its WAPE and MASE. Shown only on the switch.
const OTHER_MODEL_TONE = { ma3: '#2E9E5B', tsb: '#B45309', xgb_ma3_avg: '#DB2777' };
export const ForecastVsActualCard = ({ rows = [], actuals = [], id, otherModels = null }) => {
  const [showNaive, setShowNaive] = useState(false);
  const [showOthers, setShowOthers] = useState(false);
  const others = useMemo(() => otherModelLines(otherModels), [otherModels]);
  const data = useMemo(() => {
    const sold = new Map((actuals || []).map((p) => [p.period, p.quantity]));
    rows.forEach((r) => sold.set(r.month, r.actual_pieces));
    return rows.map((r) => {
      const before = sold.get(prevPeriod(r.month));
      return {
        month: r.month, label: shortMonthOf(r.month),
        actual: r.actual_pieces, forecast: r.forecast_pieces, miss: r.forecast_pieces - r.actual_pieces,
        naive: before == null ? null : before,
        ...Object.fromEntries(others.map((l) => [`m_${l.model}`, (l.points || []).find((p) => p.month === r.month)?.value ?? null])),
      };
    });
  }, [rows, actuals, others]);
  if (data.length === 0) return null;
  // WAPE as the error card pools it (backend/marts.py POOLED_WAPE_RULE): a month with net returns counts as 0 sold.
  const wapeOf = (list, key) => {
    const soldSum = list.reduce((t, d) => t + Math.max(d.actual, 0), 0);
    return soldSum > 0 ? list.reduce((t, d) => t + Math.abs(d[key] - Math.max(d.actual, 0)), 0) / soldSum : null;
  };
  const wape = wapeOf(data, 'forecast');
  const withNaive = data.filter((d) => d.naive != null);
  const naiveWape = withNaive.length ? wapeOf(withNaive, 'naive') : null;
  const sameMonths = withNaive.length === data.length;
  const above = data.filter((d) => d.miss > 0).length;
  const source = rows[0]?.forecast_source === 'backtest_recreated' ? 'forecasts as made at the time, rebuilt by backtest' : 'the stored forecast runs';
  const range = `${monthOf(data[0].month)} – ${monthOf(data[data.length - 1].month)}`;
  return (
    <section className="ui-card pp-card" id={id} aria-label="Forecast vs actual, the tested months">
      <div className="pp-card-head">
        <h3 className="ui-card-title">Forecast vs actual, the {data.length} tested months</h3>
        <label className="pp-toggle">
          <input type="checkbox" checked={showNaive} onChange={(e) => setShowNaive(e.target.checked)} />
          Show &ldquo;repeat last month&rdquo;
        </label>
        {otherModels && (
          <label className="pp-toggle">
            <input type="checkbox" checked={showOthers} onChange={(e) => setShowOthers(e.target.checked)} />
            Show the other models
          </label>
        )}
      </div>
      {otherModels?.overall_line && <p className="range-note pp-other-models-overall">{otherModels.overall_line}</p>}
      {otherModels?.overall_note && <p className="range-note pp-other-models-overall">{otherModels.overall_note}</p>}
      {wape != null && (
        <CardLede num={pct1(wape)}>
          test error (WAPE) · forecast above sales in <strong>{above} of {data.length}</strong> months
          {naiveWape != null && (
            <> · repeating last month would have missed by <strong>{pct1(naiveWape)}</strong>{sameMonths ? '' : ` (over the ${withNaive.length} months with a month before)`}</>
          )}
        </CardLede>
      )}
      <span className="pieces-axis">Pieces sold</span>
      <ResponsiveContainer width="100%" height={210}>
        <ComposedChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid {...GRID_PROPS} />
          <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: '#E2E8F0' }} tick={AXIS_TICK} />
          <YAxis tickFormatter={(v) => (Math.abs(v) >= 1000 ? `${Math.round(v / 1000)}k` : v)} tickLine={false} axisLine={false} width={44} tick={AXIS_TICK} />
          <Tooltip formatter={(v, name) => [`${pcs(v)} pcs`, name]} />
          <Line {...SOLID_LINE} dataKey="actual" name="Actual sales" stroke={SOLD} dot={lineDots(SOLD)} activeDot={lineHoverDot} {...chartAnim(0)} />
          <Line {...FORECAST_LINE} dataKey="forecast" name={otherModels ? OTHER_MODELS_DEFAULT_LABEL : 'Forecast, made before each month'} stroke={FORECAST} dot={false} activeDot={lineHoverDot} {...chartAnim(1)} />
          {showOthers && others.map((l, i) => (
            <Line key={l.model} {...COMPARISON_LINE} dataKey={`m_${l.model}`} name={l.label} stroke={OTHER_MODEL_TONE[l.model]} dot={false} activeDot={lineHoverDot} connectNulls={false} {...chartAnim(2 + i)} />
          ))}
          {showNaive && (
            <Line {...COMPARISON_LINE} dataKey="naive" name="Repeat last month" stroke={NAIVE} dot={false} activeDot={lineHoverDot} connectNulls={false} {...chartAnim(2)} />
          )}
        </ComposedChart>
      </ResponsiveContainer>
      <span className="pieces-axis">Forecast minus actual, pieces</span>
      <ResponsiveContainer width="100%" height={110}>
        <ComposedChart data={data} margin={{ top: 4, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid {...GRID_PROPS} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={false} height={4} />
          <YAxis tickFormatter={(v) => (Math.abs(v) >= 1000 ? `${Math.round(v / 1000)}k` : v)} tickLine={false} axisLine={false} width={44} tick={AXIS_TICK} />
          <Tooltip formatter={(v) => [`${v > 0 ? '+' : ''}${pcs(v)} pcs`, v > 0 ? 'Forecast above sales' : 'Forecast below sales']} />
          <ReferenceLine y={0} stroke="#94A3B8" />
          <Bar dataKey="miss" radius={[3, 3, 3, 3]} maxBarSize={26} {...chartAnim(1)}>
            {data.map((d) => <Cell key={d.month} fill={d.miss > 0 ? ABOVE : BELOW} />)}
          </Bar>
        </ComposedChart>
      </ResponsiveContainer>
      <div className="viz-legend">
        <span><i style={{ background: SOLD }} />Actual sales</span>
        <span><i style={{ background: FORECAST }} />{otherModels ? OTHER_MODELS_DEFAULT_LABEL : 'Forecast, made before each month'}
          {showOthers && otherModels?.served ? ` (${scoreText(otherModels.served, otherModels.mase_scale)})` : ''}</span>
        {showNaive && <span><i style={{ background: NAIVE }} />Repeat last month</span>}
        {showOthers && others.map((l) => (
          <span key={l.model}><i style={{ background: OTHER_MODEL_TONE[l.model] }} />{l.label} ({scoreText(l, otherModels.mase_scale)})</span>
        ))}
        <span><i style={{ background: ABOVE }} />Forecast above sales</span>
        <span><i style={{ background: BELOW }} />Forecast below sales</span>
      </div>
      {showOthers && <OtherModelsNotes block={otherModels} />}
      <HowMeasured>
        <p>
          {range}, {source}. Each month&apos;s forecast was made using only the months before it, so these months were
          never seen by the model. Miss: forecast minus actual, in pieces. WAPE: the sum of the misses, ignoring
          direction, divided by the pieces sold (a month with net returns counts as 0 sold). Repeat last month: last
          month&apos;s sales used as the forecast, the simple guess the test error is compared with.
        </p>
      </HowMeasured>
    </section>
  );
};

// Under the chart when the switch is on: every model's scores and why a line is short or missing. Never a silently missing line.
const OtherModelsNotes = ({ block }) => {
  if (!block) return null;
  if (!block.available) return <p className="range-note">{block.reason}</p>;
  return (
    <div className="pp-other-models">
      <p className="range-note">
        This product: {block.sales_months != null ? `${block.sales_months} months of sales` : 'months of sales not recorded'}
        {block.band_text ? ` (the band of ${block.band_text})` : ''}, so the model chosen by history length is {block.chosen_label || '—'}
        {block.fallback ? '; this month the 3-month average was served instead, as a fallback' : ''}.
        {block.tested_note ? ` ${block.tested_note}` : ''}
      </p>
      <ul className="pp-other-models-list">
        {(block.lines || []).map((l) => (
          <li key={l.model}>
            <strong>{l.label}</strong>{l.chosen_by_history ? ' (chosen by history length)' : ''}: {scoreText(l, block.mase_scale)}
            {l.months_scored != null ? `, ${l.months_scored} months scored` : ''}
            {lineNote(l) ? ` — ${lineNote(l)}` : ''}
          </li>
        ))}
      </ul>
      {block.note && <p className="range-note">{block.note}</p>}
      <p className="range-note">{block.basis}</p>
    </div>
  );
};

// ── SKU Forecast: the model used against the 3-month average, on this product (adviser T113-T116) ─────────────
// The run's own stored scores (model_params.holdout_metrics_served: wape and ma3_wape): the same tested months and the
// same test, each month forecast from the months before it (scripts/run_baseline_forecast.py, rolling one month
// ahead). holdout_metrics_all_methods is not set beside them: it scores a single forecast made at the split, a
// different test, so its figures would not compare.
export const ModelCompareCard = ({ params, period, id }) => {
  const served = params?.holdout_metrics_served;
  if (!served || served.wape == null || served.ma3_wape == null) return null;
  const usedLabel = METHOD_LABEL[params.method] || params.method;
  const isMa3 = params.method === 'ma3';
  const bars = isMa3
    ? [{ key: 'ma3', label: '3-month average (used)', value: served.wape, tone: MODEL_TONE['3-month average'], used: true }]
    : [
        { key: 'served', label: `${usedLabel} (used)`, value: served.wape, tone: MODEL_TONE[usedLabel] || FORECAST, used: true },
        { key: 'ma3', label: '3-month average', value: served.ma3_wape, tone: '#9ADBE2' },
      ];
  const max = Math.max(...bars.map((b) => b.value), 0.01);
  const months = served.months ?? null;
  return (
    <section className="ui-card pp-card" id={id} aria-label="How the model compares on this product">
      <h3 className="ui-card-title">How the model compares on this product</h3>
      <CardLede num={pct1(served.wape)}>
        test error (WAPE) of the {isMa3 ? '3-month average, the model it uses,' : <strong>{usedLabel}</strong>} in
        {months != null ? ` its ${months}` : ' its'} tested months
        {!isMa3 && <> · the 3-month average alone: <strong>{pct1(served.ma3_wape)}</strong></>}
      </CardLede>
      <span className="pieces-axis">Test error (WAPE) · lower is better</span>
      <div className="pp-compare" role="list">
        {bars.map((b) => (
          <div key={b.key} className={`pp-compare-row${b.used ? ' is-used' : ''}`} role="listitem">
            <span className="pp-compare-name">{b.label}</span>
            <span className="pp-compare-track">
              <span className="pp-compare-bar chart-grow-x" style={{ width: `${(b.value / max) * 100}%`, background: b.tone }} />
            </span>
            <b className="pp-compare-value">{pct1(b.value)}</b>
          </div>
        ))}
      </div>
      <p className="pp-note">
        The model is picked by months of sales, not by this score. Across the top sellers, the team&apos;s half-year tests
        found neither TSB nor the XGBoost average scoring measurably lower than the 3-month average; they are used for
        products with 12 months or more because they use the product&apos;s full history.
      </p>
      <HowMeasured>
        <p>
          The run that made the {period ? monthOf(period) : 'latest'} forecast held back the last fifth of this
          product&apos;s months and forecast each of them from the months before it, with the model used and with the
          3-month average. WAPE: the sum of the misses, ignoring direction, divided by the pieces sold in those months.
          Both figures are stored with the forecast; nothing here is recomputed.
        </p>
      </HowMeasured>
    </section>
  );
};
