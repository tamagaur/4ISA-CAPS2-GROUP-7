// The Dashboard's cards in pieces (2026-11-30, the adviser's consultation of
// 2026-11-29 and the revised mockup, Dashboard-v2). Every figure is served by
// GET /dashboard (backend/dashboard_pieces.py, backend/forecast_breakdown.py);
// nothing here computes a business figure beyond reading two served numbers
// against each other for a ratio the card's own formula box states.
//
// D2b (the 3-week rule) and D3 ("More than needed") follow the mockup's
// defaults, decided by Kelvin on 2026-11-30 pending Audrey (STATE.md).
import React, { useState } from 'react';
import {
  Area, Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { CardLede, DivergingBars, HowMeasured } from './ui/cardParts';
import ViewBySelect, { VIEW_BY } from './ui/ViewBySelect';
// The one line design every graph in the app wears (ui/lineDesign.jsx, ChartZoom's GRID_PROPS), 2026-11-30.
import { COMPARISON_LINE, LineShade, SHADE_ONLY, SOLID_LINE, lineDots, lineHoverDot, useLineShadeId } from './ui/lineDesign';
import { GRID_PROPS } from './ChartZoom';
import { chartAnim } from '../theme/motion';
import { formatCompactPesos } from '../utils/formatters';
import { MODEL_TONE, MonthsTrack } from './ui/ModelTrack';
import { FORECAST_WEEKS_PER_MONTH, LABEL_FORECAST, LABEL_SALES, NO_SALES, coverWeeks, weeksInMonth, weeklyFromSales } from '../utils/threeWeekRule';
import './ui/viz.css';
import { localeOrDash } from '../utils/formatNumber';

const pcs = (v) => (v == null ? '—' : Math.round(v).toLocaleString());
const kPcs = (v) => (v == null ? '—' : `${(v / 1000).toFixed(v >= 100000 ? 0 : 1)}k`);
const shortMonth = (label) => (label ? label.split(' ')[0] : '');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthOf = (period) => (period ? `${MONTHS[Number(period.slice(5, 7)) - 1]} ${period.slice(0, 4)}` : '');
const shortRange = (start, end) => `${monthOf(start)} – ${monthOf(end)}`;
// Large totals read as millions ("1.15M"), smaller ones as thousands ("978k").
const qty = (v) => (v == null ? '—' : Math.abs(v) >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : kPcs(v));
const signedQty = (v) => (v == null ? '—' : `${v >= 0 ? '+' : '−'}${qty(Math.abs(v))}`);

const AXIS_TICK = { fontSize: 11.5, fill: '#8792A2' };
const SOLD = '#18A6B5';
const SOLD_BEFORE = '#A8DDE3';
const STOCK = '#3B5BA9';
// The 3-month average line sits on the same scale as the bars: .viz-hist-bar's max-height and .viz-hist's padding-bottom (ui/viz.css).
const HIST_BAR_MAX_SHARE = 0.82;
const HIST_BASELINE_PX = 18;
const RULE = '#0F172A';

// The kit's dots (a ringed dot on the line's last point and on a month with no neighbour), plus the dots that say
// something, as the kit allows: a count flagged unusual in grey, and (weeks of cover) a month under the rule in red.
const sayingDots = (color, { key, rule = null } = {}) => {
  const base = lineDots(color);
  return (props) => {
    const { cx, cy, payload, index } = props;
    if (cx == null || cy == null || payload?.[key] == null) return null;
    if (payload.unusual) return <circle key={`flag-${index}`} cx={cx} cy={cy} r={4.5} fill="#E2E8F0" stroke="#94A3B8" strokeWidth={2} />;
    if (rule != null && payload[key] < rule) return <circle key={`low-${index}`} cx={cx} cy={cy} r={4.5} fill="#fff" stroke="#C84040" strokeWidth={2} />;
    return base(props);
  };
};

const Card = ({ title, tag = null, controls = null, children, className = '' }) => (
  <div className={`chart-widget pieces-card ${className}`.trim()}>
    <div className="chart-header card-head">
      <div className="chart-title-area">
        <h4>{title} {tag && <span className="pieces-tag">{tag}</span>}</h4>
      </div>
      {controls}
    </div>
    {children}
  </div>
);

const Unavailable = ({ title, reason }) => (
  <Card title={title}><p className="dashboard-empty-note">{reason}</p></Card>
);

// ── Pieces sold and stock on hand, by month (adviser A2, A4, A7) ─────────────
export const PiecesStockCard = ({ series, caveat = null, pesosView = null }) => {
  const [view, setView] = useState(VIEW_BY.PIECES);
  const select = <ViewBySelect value={view} onChange={setView} piecesUnavailable={!series?.available} />;
  if (view === VIEW_BY.PESOS && pesosView) {
    // The pesos view is the existing Sales vs Inventory Value card: sales value and stock value, one unit.
    return <div className="pieces-pesos-view"><div className="pieces-view-bar">{select}</div>{pesosView}</div>;
  }
  if (!series?.available) {
    return (
      <Card title="Pieces sold and stock on hand, by month" controls={select}>
        <p className="dashboard-empty-note">{series?.reason || 'No pieces for this range.'}</p>
      </Card>
    );
  }
  const points = series.points.map((p) => ({ ...p, month: shortMonth(p.label) }));
  // The headline is the range's last month with sales (D1, Yuan 2026-12-02), flagged or not: a flagged count is the
  // headline with its flag, and one line gives the last unflagged month in the range.
  const head = [...points].reverse().find((p) => p.sold != null) || null;
  const last = head && head.stock != null && head.rule != null ? head : null;
  const clean = [...points].reverse().find((p) => p.stock != null && p.rule != null && !p.unusual) || null;
  const pctVs = (p) => (p && p.rule > 0 ? ((p.stock - p.rule) / p.rule) * 100 : null);
  const signedPctText = (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(Math.abs(v) < 10 ? 1 : 0)}%`;
  const vsRule = pctVs(last);
  const noSalesMonths = points.filter((p) => p.rule_reason);
  const recon = last?.outside_set?.products > 0 ? last.outside_set : null;
  const tip = ({ active, payload }) => {
    if (!active || !payload?.length) return null;
    const p = payload[0].payload;
    const cover = coverWeeks(p.stock, weeklyFromSales(p.sold, p.period));
    return (
      <div className="pieces-tip">
        <strong>{p.label}</strong>
        <span>Pieces sold <b>{pcs(p.sold)}</b></span>
        <span>A year earlier <b>{pcs(p.sold_year_earlier)}</b></span>
        <span>Stock on hand <b>{pcs(p.stock)}</b></span>
        <span>SSM&apos;s rule ({LABEL_SALES}) <b>{p.rule_reason ? NO_SALES : pcs(p.rule)}</b></span>
        {p.above_rule != null && <span>Above the rule <b>{pcs(p.above_rule)}</b> · below <b>{pcs(p.below_rule)}</b></span>}
        {cover != null && (
          <span>{cover.toFixed(1)} weeks of cover · {cover > series.policy_weeks ? 'above the rule: money tied up' : 'under the rule: could run out'}</span>
        )}
        {p.unusual && <span className="pieces-tip-warn">Count flagged: {p.unusual}</span>}
        {p.partial && <span className="pieces-tip-warn">{p.partial}</span>}
      </div>
    );
  };
  return (
    <Card title="Pieces sold and stock on hand, by month" controls={select}>
      {vsRule != null ? (
        <CardLede num={signedPctText(vsRule)}>
          {vsRule >= 0 ? 'more' : 'less'} stock than SSM&apos;s rule ({LABEL_SALES}) in {last.label} ·{' '}
          {pcs(last.stock)} on hand vs {pcs(last.rule)} pcs · +{kPcs(last.above_rule)} above the rule and −{kPcs(last.below_rule)} below, product by product
          {last.unusual ? ` · the ${last.label} count is flagged: ${last.unusual}` : ''}
        </CardLede>
      ) : head && (
        <p className="pieces-foot">{head.label}: {head.stock == null ? 'no stock count for this month' : NO_SALES}, so it has no comparison with the rule.</p>
      )}
      {last?.unusual && clean && clean.period !== last.period && (
        <p className="pieces-foot">Last unflagged month, {clean.label}: {signedPctText(pctVs(clean))} overall, yet +{kPcs(clean.above_rule)} above the rule and −{kPcs(clean.below_rule)} below.</p>
      )}
      <div className="pieces-read" aria-label="How to read the line">
        <div className="is-goal"><b>Close to the line: the goal</b><span>Stock matches about {series.policy_weeks} weeks of each product&apos;s sales.</span></div>
        <div className="is-above"><b>Above the line: money tied up</b><span>Not optimised, unless there is a reason: stocking up before December, or products that keep.</span></div>
        <div className="is-below"><b>Below the line: could run out</b><span>Less than {series.policy_weeks} weeks of sales on hand before the next delivery.</span></div>
      </div>
      <span className="pieces-axis">Pieces</span>{/* the ticks carry the "k" (thousands): said once, 2026-12-03 */}
      <div className="pieces-chart">
        <ResponsiveContainer width="100%" height={280}>
          <ComposedChart data={points} margin={{ top: 10, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid {...GRID_PROPS} />
            <XAxis dataKey="month" tickLine={false} axisLine={{ stroke: '#E2E8F0' }} tick={AXIS_TICK} />
            <YAxis tickFormatter={(v) => `${Math.round(v / 1000)}k`} tickLine={false} axisLine={false} width={48} tick={AXIS_TICK} />
            <Tooltip content={tip} cursor={{ fill: 'rgba(91,95,239,0.06)' }} />
            <Bar dataKey="sold_year_earlier" name="Pieces sold, a year earlier" fill={SOLD_BEFORE} radius={[4, 4, 0, 0]} maxBarSize={22} {...chartAnim(0)} />
            <Bar dataKey="sold" name="Pieces sold" fill={SOLD} radius={[4, 4, 0, 0]} maxBarSize={22} {...chartAnim(0)} />
            <Line {...SOLID_LINE} dataKey="stock" name="Stock on hand at month end" stroke={STOCK} dot={sayingDots(STOCK, { key: 'stock' })} activeDot={lineHoverDot} connectNulls={false} {...chartAnim(1)} />
            <Line {...COMPARISON_LINE} dataKey="rule" name={`SSM's rule (${LABEL_SALES})`} stroke={RULE} dot={false} activeDot={false} connectNulls={false} {...chartAnim(2)} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="pieces-strip">
        <span className="cell-label">Against SSM&apos;s rule ({LABEL_SALES}), counted product by product (thousand pieces)</span>
        <div className="pieces-strip-row is-above">{points.map((p) => <span key={p.period} title={p.rule_reason ? `${p.label}: ${NO_SALES}` : undefined}>{p.above_rule != null ? `+${kPcs(p.above_rule)}` : p.rule_reason ? 'n/s' : '—'}</span>)}</div>
        <div className="pieces-strip-row is-below">{points.map((p) => <span key={p.period} title={p.rule_reason ? `${p.label}: ${NO_SALES}` : undefined}>{p.below_rule != null ? `−${kPcs(p.below_rule)}` : p.rule_reason ? 'n/s' : '—'}</span>)}</div>
        <span className="pieces-strip-note">One product&apos;s extra stock never hides another&apos;s shortfall.
          {noSalesMonths.length > 0 && ` n/s: ${noSalesMonths.map((p) => p.label).join(', ')}: ${NO_SALES}, so there is no rule value (counted stock only).`}
          {recon && ` In ${last.label}, above minus below differs from stock minus the rule by ${recon.products} counted products outside this set: ${pcs(recon.pieces)} pcs.`}
        </span>
      </div>
      <div className="legend pieces-legend">
        <span><i style={{ background: SOLD }} />Pieces sold</span>
        <span><i style={{ background: SOLD_BEFORE }} />Pieces sold, a year earlier</span>
        <span><i style={{ background: STOCK, height: 3 }} />Stock on hand at month end</span>
        <span><i className="is-dash" />SSM&apos;s rule ({LABEL_SALES})</span>
      </div>
      <p className="pieces-foot">Products: {series.products_basis} ({localeOrDash(series.products)} products). Pieces = the selling unit SSM records; sizes differ by product.</p>
      {points.some((p) => p.partial) && (
        <p className="pieces-foot">Partial count: {points.filter((p) => p.partial).map((p) => `${p.label} (${p.partial.replace(/^Partial count: /, '')})`).join(' · ')}</p>
      )}
      <HowMeasured>
        <p>Pieces sold: each month&apos;s net pieces (sales minus returns), Unilever products. Stock on hand: the month-end count in pieces; a product missing from the count reads 0, as the plan reads it. A month with no count has no stock point.</p>
        <p>SSM&apos;s rule: {series.rule_basis} Products counted: {series.products_basis}.</p>
        {caveat && <p>Stock and sales come from different places: {caveat}.</p>}
      </HowMeasured>
    </Card>
  );
};

// ── How far off is each product? (adviser A1, A3, A7) ───────────────────────
// `countLabel`: the stock count the plan reads (its opening count), named on the card so it is never mistaken for
// the range-end count the Summary's "Could run out" tile reads.
export const HowFarOffCard = ({ gaps, policyWeeks = 3, caveat = null, countLabel = null }) => {
  const [against, setAgainst] = useState('plan');
  if (!gaps?.available) return <Unavailable title="How far off is each product?" reason="No order plan for this scope." />;
  const byPlan = against === 'plan';
  // The colour is read on the same baseline as the gap (Yuan, 2026-12-02): against the plan, above / below the required
  // on hand (forecast + target), red below safety stock; against the rule, above / below the rule. So a negative gap
  // never takes the "more than needed" colour.
  const STATUS_TONE = { more_than_needed: 'over', below_required: 'low', could_run_out: 'out' };
  const RULE_TONE = { above_rule: 'over', below_rule: 'low', at_rule: null };
  const rows = (byPlan ? gaps.by_plan : gaps.by_rule).map((r) => {
    const gap = byPlan ? r.gap_plan : r.gap_rule;
    const need = byPlan ? r.need : r.rule;
    return {
      key: r.sku_id, name: r.product_name || r.sku_id, value: gap, tag: r.class || null,
      tone: byPlan ? STATUS_TONE[r.status] : RULE_TONE[r.status_rule] ?? null,
      cells: [{ text: pcs(r.on_hand) }, { text: pcs(need) }, { text: `${gap >= 0 ? '+' : '−'}${pcs(Math.abs(gap))}`, on: true, tone: gap >= 0 ? 'up' : 'down' }],
    };
  });
  // The mockup's headline (2026-11-30): the figure large and bold, its sentence beside it.
  const ledeNum = `${pcs(byPlan ? gaps.more_than_needed.pieces : gaps.above_rule.pieces)} pcs`;
  const lede = byPlan
    ? <>above the required on hand in <strong>{gaps.more_than_needed.products} products</strong> · {gaps.could_run_out.products} products are {pcs(gaps.could_run_out.pieces_short)} pcs short of safety stock</>
    : <>more than SSM&apos;s rule asks in <strong>{gaps.above_rule.products} products</strong> · {gaps.below_rule.products} products hold {pcs(gaps.below_rule.pieces)} pcs less than it asks</>;
  return (
    <Card
      title="How far off is each product?"
      controls={(
        <span className="pieces-pills" role="group" aria-label="Measured against">
          <span className="view-by-label">Measured against</span>
          {[['plan', 'The plan’s need'], ['rule', `SSM’s ${policyWeeks}-week rule`]].map(([k, label]) => (
            <button key={k} type="button" className={`pieces-pill${against === k ? ' is-on' : ''}`} aria-pressed={against === k} onClick={() => setAgainst(k)}>{label}</button>
          ))}
        </span>
      )}
    >
      <CardLede num={ledeNum}>{lede}</CardLede>
      <p className="pieces-foot">Measured against: {byPlan ? gaps.baselines?.plan : gaps.baselines?.rule}</p>
      <p className="pieces-foot">Products: {gaps.product_set || `the ${gaps.products} products in the current plan.`} Mar 2026 plan · fixed: it does not follow the range.</p>
      {countLabel && <p className="pieces-foot">On hand: {countLabel}.</p>}
      <DivergingBars
        items={rows}
        format={(v) => `${v >= 0 ? '+' : '−'}${pcs(Math.abs(v))}`}
        columns={['On hand', byPlan ? 'Required on hand (forecast + target)' : `Rule (${LABEL_FORECAST})`, 'Gap']}
        columnsLead="Product"
        preview={10}
        upLabel="Above the rule"
        downLabel="Below the rule"
        legend={byPlan ? [
          { tone: 'over', label: 'More than needed (above forecast + target)' },
          { tone: 'low', label: 'Below the required on hand' },
          { tone: 'out', label: 'Could run out (below safety stock)' },
        ] : [
          { tone: 'over', label: `Above SSM's rule (${LABEL_FORECAST})` },
          { tone: 'low', label: "Below SSM's rule" },
        ]}
        ariaLabel={`Each product's stock against ${byPlan ? "the plan's need" : "SSM's rule"}, in pieces`}
      />
      <HowMeasured>
        <p>Required on hand is each product&apos;s own need in the current plan: this month&apos;s forecast plus its target stock (safety stock and the rest of the target). Each bar is on hand minus that. More than needed: above it. Could run out: below safety stock.</p>
        <p>Against SSM&apos;s rule, each bar is on hand minus {LABEL_FORECAST} for that product. Stock is the plan&apos;s own count; a product missing from the count reads 0.</p>
        <p>The letter beside each product is its ABC class (A: the top sellers), not a category.</p>
        <p>Colours follow the same baseline as the bar: against the plan, blue above the required on hand, amber below it, red below safety stock; against the rule, blue above the rule, amber below it.</p>
        <p>{gaps.basis}</p>
        {caveat && <p>Stock and sales come from different places: {caveat}.</p>}
      </HowMeasured>
    </Card>
  );
};

// ── How fast is stock moving? (adviser A2 option b, A6) ─────────────────────
export const HowFastCard = ({ series, caveat = null }) => {
  const shadeId = useLineShadeId();
  if (!series?.available) return null;
  const w = series.policy_weeks;
  // Months after the latest one with sales are not drawn (2026-11-30): a calendar year in progress would leave most of
  // this supporting chart empty. Missing months inside the range stay as gaps.
  const lastWithData = series.points.reduce((k, p, i) => (p.sold != null || p.stock != null ? i : k), -1);
  // The count before the range's first month (served), so the first month has an average stock too.
  const before = series.count_before_range || null;
  const points = series.points.slice(0, lastWithData + 1).map((p, i, all) => {
    const weekly = p.sold ? weeklyFromSales(p.sold, p.period) : null;
    const prevStock = i > 0 ? all[i - 1].stock : before?.stock ?? null;
    const prevLabel = i > 0 ? all[i - 1].label : before?.label ?? null;
    return {
      ...p, month: shortMonth(p.label), weekly, prevLabel,
      cover: coverWeeks(p.stock, weekly),
      avgStock: p.stock != null && prevStock != null ? (p.stock + prevStock) / 2 : null,
    };
  });
  // The headline is the range's last month with sales (D1), flagged or not; a flagged count says so and the last
  // unflagged month gets one line.
  const head = [...points].reverse().find((p) => p.sold != null) || null;
  const last = head && head.cover != null ? head : null;
  const clean = [...points].reverse().find((p) => p.cover != null && !p.unusual) || null;
  if (!head) return null;
  if (!last) {
    return (
      <Card title="How fast is stock moving?" tag="Supporting: speed, not amount">
        <p className="dashboard-empty-note">{head.label}: {head.stock == null ? 'no stock count for this month' : NO_SALES}, so weeks of cover cannot be worked out.</p>
      </Card>
    );
  }
  const turnover = last.avgStock ? last.sold / last.avgStock : null;
  const daysInMonth = Math.round(weeksInMonth(last.period) * 7);
  const daysOfStock = turnover ? daysInMonth / turnover : null;
  // The month before the headline month, named only when its count is truly missing.
  const prevMonthLabel = (() => {
    const y = Number(last.period.slice(0, 4)); const m = Number(last.period.slice(5, 7));
    const py = m === 1 ? y - 1 : y; const pm = m === 1 ? 12 : m - 1;
    return `${MONTHS[pm - 1]} ${py}`;
  })();
  const flagged = points.filter((p) => p.unusual && p.cover != null);
  return (
    <Card title="How fast is stock moving?" tag="Supporting: speed, not amount">
      <CardLede num={`${last.cover.toFixed(1)} weeks`}>
        of sales in stock in {last.label} · SSM&apos;s rule is <strong>{w} weeks</strong> ({LABEL_SALES})
        {turnover != null && <> · stock sold through <strong>{turnover.toFixed(2)} times</strong> that month, about {Math.round(daysOfStock)} days of stock</>}
        {last.unusual ? ` · the ${last.label} count is flagged: ${last.unusual}` : ''}
      </CardLede>
      {last.unusual && clean && clean.period !== last.period && (
        <p className="pieces-foot">Last unflagged month, {clean.label}: {clean.cover.toFixed(1)} weeks of sales in stock.</p>
      )}
      <div className="pieces-fast">
        <div className="pieces-fast-chart">
          <span className="pieces-axis">Weeks of cover</span>
          <ResponsiveContainer width="100%" height={180}>
            <ComposedChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
              <defs><LineShade id={shadeId} color={SOLD} /></defs>
              <CartesianGrid {...GRID_PROPS} />
              <XAxis dataKey="month" tickLine={false} axisLine={{ stroke: '#E2E8F0' }} tick={AXIS_TICK} />
              <YAxis tickFormatter={(v) => `${v} wk`} tickLine={false} axisLine={false} width={40} tick={AXIS_TICK} />
              <Tooltip formatter={(v, _n, item) => [`${Number(v).toFixed(1)} weeks${item?.payload?.unusual ? ' (count flagged unusual)' : ''}`, 'Weeks of cover']} />
              <ReferenceLine y={w} stroke={RULE} strokeWidth={1.5} strokeDasharray="5 4" label={{ value: `SSM's rule · ${w} weeks`, position: 'insideBottomRight', fontSize: 11, fontWeight: 700, fill: RULE }} />
              {/* A month under the rule gets a red ring (the mockup's): less than the rule's weeks were in stock. */}
              <Area {...SHADE_ONLY} dataKey="cover" fill={`url(#${shadeId})`} connectNulls={false} {...chartAnim(0)} />
              <Line {...SOLID_LINE} dataKey="cover" name="Weeks of cover" stroke={SOLD} dot={sayingDots(SOLD, { key: 'cover', rule: w })} activeDot={lineHoverDot} connectNulls={false} {...chartAnim(0)} />
            </ComposedChart>
          </ResponsiveContainer>
          <span className="pieces-axis pieces-axis-x">Month</span>
        </div>
        <div className="pieces-formulas">
          <div>
            <span className="cell-label">Weeks of cover</span>
            <code>stock on hand (pcs) ÷ pieces sold per week</code>
            <span>{last.label}: {pcs(last.stock)} ÷ {pcs(last.weekly)} = <b>{last.cover.toFixed(1)} weeks</b></span>
          </div>
          <div>
            <span className="cell-label">Turnover</span>
            <code>pieces sold ÷ average stock on hand</code>
            {turnover != null
              ? <span>{last.label}: {pcs(last.sold)} ÷ {pcs(last.avgStock)} = <b>{turnover.toFixed(2)} times</b> · {daysInMonth} days ÷ {turnover.toFixed(2)} = <b>{Math.round(daysOfStock)} days of stock</b></span>
              : <span className="pieces-formula-missing">No stock count for {last.prevLabel || prevMonthLabel}, the month before, so turnover cannot be worked out.</span>}
          </div>
          <span className="pieces-formula-note">Shown in weeks because SSM&apos;s rule is written in weeks: keep about {w === 3 ? 'three' : w} weeks of sales in stock.</span>
        </div>
      </div>
      {flagged.length > 0 && (
        <p className="pieces-foot">Grey point: the {flagged.map((p) => p.label).join(', ')} count is flagged unusual; it is shown with its flag.</p>
      )}
      <HowMeasured>
        <p>Both measures come from the same pieces as the chart above. Pieces sold per week: the month&apos;s pieces sold ÷ (days in that month ÷ 7), the rule&apos;s own definition ({LABEL_SALES}). Average stock on hand: the counts at the end of the month before and of this month. Days of stock: days in the month ÷ turnover. A point under the dashed line means less than {w} weeks of sales were in stock. Products: every product sold and every product counted.</p>
        {caveat && <p>Stock and sales come from different places: {caveat}.</p>}
      </HowMeasured>
    </Card>
  );
};

// ── Money tied up above the plan's need (adviser G1) ─────────────────────────
export const TiedUpCard = ({ gaps, countLabel = null }) => {
  const tied = gaps?.tied_up;
  if (!gaps?.available || tied?.total == null) {
    return <Unavailable title="Money tied up above the plan's need" reason="No priced stock above the plan's need for this scope." />;
  }
  const max = Math.max(...tied.top.map((r) => r.value), tied.others?.value || 0, 1);
  const rows = [...tied.top.map((r, i) => ({ key: r.sku_id, name: r.product_name || r.sku_id, pieces: r.pieces_above, value: r.value, rank: i + 1 })),
    ...(tied.others?.products ? [{ key: 'others', name: `Others (${tied.others.products} products)`, pieces: tied.others.pieces, value: tied.others.value, muted: true }] : [])];
  return (
    <Card title="Money tied up above the plan's need">
      <CardLede num={formatCompactPesos(tied.total)}>
        value of inventory in the {pcs(gaps.more_than_needed.pieces)} pcs held above the required on hand (forecast + target)
      </CardLede>
      <p className="pieces-foot">Products: the {gaps.more_than_needed.products} of the {gaps.products} plan products holding more than required. Mar 2026 plan · fixed.</p>
      <div className="pieces-table is-wrap">
        <span className="pieces-th">Product</span><span className="pieces-th is-num">Pieces above</span><span className="pieces-th is-num">Value of inventory</span>
        {rows.map((r) => (
          <React.Fragment key={r.key}>
            <span className="pieces-table-name">
              <span title={r.name}>{r.name}</span>
              <i style={{ width: `${(r.value / max) * 100}%` }} className={`chart-grow-x ${r.muted ? 'is-muted' : r.rank <= 3 ? 'is-top' : 'is-rest'}`} />
            </span>
            <span className="is-num">{pcs(r.pieces)}</span>
            <span className="is-num"><b>{formatCompactPesos(r.value)}</b></span>
          </React.Fragment>
        ))}
      </div>
      <p className="pieces-foot">Value of inventory: pieces × last purchase price in the plan&apos;s own stock count, an estimate (SSM has not confirmed a cost per piece).{countLabel ? ` On hand and price: ${countLabel}.` : ''}{tied.unpriced_products > 0 ? ` ${tied.unpriced_products} products have no price in that count and are not valued.` : ''}</p>
    </Card>
  );
};

// ── Stock with no sale (adviser G1: label it "value of inventory") ────────────
// GET /dashboard idle_stock: products in the range-end count that sold nothing in the window before it. The same
// table as Money tied up beside it, so the two read on one basis.
export const IdleStockTable = ({ idle, onOpenList = null, scope = null, blockedNote = null, top = 5 }) => {
  const title = `Stock with no sale in ${idle?.window_rule_months || 6} months`;
  if (!idle || idle.blocked_reason || !idle.items?.length) {
    return <Unavailable title={title} reason={blockedNote || idle?.blocked_reason || 'No unsold stock in this count.'} />;
  }
  const items = [...idle.items].sort((a, b) => (b.pesos ?? 0) - (a.pesos ?? 0));
  const shown = items.slice(0, top);
  const total = idle.products ?? items.length;
  const shownPesos = shown.reduce((t, r) => t + (r.pesos ?? 0), 0);
  const restProducts = total - shown.length;
  const restPesos = idle.pesos != null ? idle.pesos - shownPesos : null;
  // The rest's pieces only when every product is in the served list (otherwise the sum would leave some out).
  const restPieces = items.length === total ? items.slice(top).reduce((t, r) => t + (r.pieces ?? 0), 0) : null;
  const max = Math.max(...shown.map((r) => r.pesos ?? 0), restPesos || 0, 1);
  const rows = [
    ...shown.map((r, i) => ({ key: r.sku_id || r.product_key, name: r.product_name || r.sku_id, pieces: r.pieces, value: r.pesos, rank: i + 1 })),
    ...(restProducts > 0 ? [{ key: 'others', name: `Others (${restProducts} products)`, pieces: restPieces, value: restPesos, muted: true }] : []),
  ];
  return (
    <Card title={title}>
      <CardLede num={formatCompactPesos(idle.pesos)}>
        inventory value, last purchase price, in <strong>{localeOrDash(total)} products</strong> that sold nothing
        {idle.window_start && idle.window_end ? ` in ${shortRange(idle.window_start, idle.window_end)}` : ''}
      </CardLede>
      {scope && <p className="pieces-foot">{scope}</p>}
      {idle.unusual && <p className="pieces-foot">The count this list reads is flagged: {idle.unusual}</p>}
      <div className="pieces-table is-wrap">
        <span className="pieces-th">Product</span><span className="pieces-th is-num">Pieces on hand</span><span className="pieces-th is-num">Value of inventory</span>
        {rows.map((r) => (
          <React.Fragment key={r.key}>
            <span className="pieces-table-name">
              <span title={r.name}>{r.name}</span>
              <i style={{ width: `${((r.value ?? 0) / max) * 100}%` }} className={`chart-grow-x ${r.muted ? 'is-muted' : r.rank <= 3 ? 'is-top' : 'is-rest'}`} />
            </span>
            <span className="is-num">{pcs(r.pieces)}</span>
            <span className="is-num"><b>{r.value != null ? formatCompactPesos(r.value) : '—'}</b></span>
          </React.Fragment>
        ))}
      </div>
      <p className="pieces-foot">
        Value of inventory: at last purchase price, the same basis as the card beside it (an estimate).
        {idle.count_date ? ` Stock counted ${new Date(`${idle.count_date}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}.` : ''}
        {` Products: every product in that count (${(idle.products_in_count ?? total).toLocaleString()} listed here have no sale in the window).`}
        {idle.never_sold != null ? ` ${idle.never_sold} of these products never sold at all.` : ''}
      </p>
      {onOpenList && (
        <button type="button" className="pieces-pill" onClick={onOpenList}>See all {localeOrDash(total)} products</button>
      )}
    </Card>
  );
};

// ── Forecast: by product, and what moves the forecast (adviser D1, D2, I1) ──
export const ForecastDetails = ({ byProduct, movement, period }) => {
  const [open, setOpen] = useState(false);
  if (!byProduct?.available) return null;
  const steps = movement?.available ? [
    movement.latest_month ? { label: `${movement.latest_month.label}'s sales`, value: qty(movement.latest_month.pieces) } : null,
    { label: "Models' level", value: qty(movement.level) },
    { label: 'Calendar adjustment', value: signedQty(movement.calendar) },
    { label: 'Fading and succession rules', value: signedQty(movement.rules) },
    { label: `${period || 'Next month'}'s forecast`, value: qty(movement.forecast), strong: true },
  ].filter(Boolean) : [];
  return (
    <div className="pieces-forecast-details">
      {steps.length > 0 && (
        <div className="pieces-steps" aria-label="What moves the forecast">
          <span className="cell-label">What moves the forecast</span>
          <div className="pieces-steps-row">
            {steps.map((s, i) => (
              <React.Fragment key={s.label}>
                {i > 0 && <span className="pieces-step-arrow" aria-hidden="true">→</span>}
                <span className={`pieces-step${s.strong ? ' is-strong' : ''}`}>{s.label} <b>{s.value}</b></span>
              </React.Fragment>
            ))}
          </div>
        </div>
      )}
      <ModelMix mix={byProduct.model_mix} />
      <ForecastRecipe byProduct={byProduct} />
      <HowMeasured label="What the model reads, in words"><ForecastInputs /></HowMeasured>
      <button type="button" className="pieces-pill" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {open ? 'Hide' : 'By product'}: {byProduct.products} products
      </button>
      {open && (
        <div className="pieces-table is-forecast">
          <span className="cell-label">Product</span><span className="cell-label is-num">Forecast (pcs)</span>
          <span className="cell-label is-num">Share</span><span className="cell-label">Model</span>
          {byProduct.rows.map((r) => (
            <React.Fragment key={r.product_key}>
              <span className="pieces-table-name"><span title={r.product_name}>{r.product_name || r.sku_id}</span></span>
              <span className="is-num">{pcs(r.pieces)}</span>
              <span className="is-num">{r.share_pct != null ? `${r.share_pct}%` : '—'}</span>
              <span>{r.model || '—'}</span>
            </React.Fragment>
          ))}
          {byProduct.others && (
            <>
              <span className="pieces-table-name is-muted">Others ({byProduct.others.products} products)</span>
              <span className="is-num">{pcs(byProduct.others.pieces)}</span>
              <span className="is-num">{byProduct.others.share_pct != null ? `${byProduct.others.share_pct}%` : '—'}</span>
              <span />
            </>
          )}
          <span className="pieces-table-total">Total, the sum of {byProduct.products} products&apos; forecasts</span>
          <span className="is-num"><b>{pcs(byProduct.total)}</b></span><span /><span />
        </div>
      )}
    </div>
  );
};


// ── Could the extra stock spoil? (adviser 0:24:27 "risk, spoilage … anong produkto?", 0:26:14 "goods kung non-perishable")
// GET /dashboard shelf_life_risk: SSM sends no spoilage figure per product, so the risk is derived: the plan's products
// above SSM's rule, split by whether their goods expire (the team's grouping by category, stated on the card).
export const ShelfLifeCard = ({ risk }) => {
  if (!risk?.available) return null;
  const { expiring, keeping } = risk;
  const unknown = risk.unknown || null;
  return (
    <Card title="Could the extra stock spoil?" tag="Shelf life assumed from category">
      <CardLede num={expiring.value != null ? formatCompactPesos(expiring.value) : `${pcs(expiring.pieces)} pcs`}>
        of stock above SSM&apos;s rule ({LABEL_FORECAST}) is in <strong>{expiring.products} food products</strong>, which expire ·
        {' '}{keeping.products} household, personal-care and fabric products are over the rule too
        {keeping.value != null ? ` (${formatCompactPesos(keeping.value)})` : ''}, with a longer shelf life
      </CardLede>
      <p className="pieces-foot">Products: {risk.product_set} Mar 2026 plan · fixed.{unknown?.products > 0
        ? ` Unknown shelf life (${unknown.categories.join(', ') || 'Unclassified'}): ${unknown.products} products, ${unknown.value != null ? formatCompactPesos(unknown.value) : `${pcs(unknown.pieces)} pcs`} above the rule, not counted in either group.`
        : ' Unknown shelf life (Unclassified): no plan product above the rule.'}</p>
      <div className="pieces-shelf-split">
        <div className="is-expiring"><b>Expires: watch these first</b><span>Food: {risk.expiring_categories.join(', ')}. Holding much more than {risk.policy_weeks} weeks risks expiry.</span></div>
        <div className="is-keeping"><b>Longer shelf life: money tied up, little spoilage risk</b><span>{(risk.keeping_categories || []).join(', ') || 'Household, personal care and fabric'}. Over-cover here costs cash, not spoilage.</span></div>
      </div>
      {risk.at_risk.length > 0 && (
        <div className="pieces-table is-shelf">
          <span className="pieces-th">Food product</span><span className="pieces-th is-num">Weeks of cover</span>
          <span className="pieces-th is-num">Pieces above rule</span><span className="pieces-th is-num">Value</span>
          {risk.at_risk.map((r) => (
            <React.Fragment key={r.sku_id}>
              <span className="pieces-table-name"><span title={r.product_name}>{r.product_name}</span><small>{r.category}</small></span>
              <span className="is-num"><b>{r.weeks_of_cover != null ? `${Number(r.weeks_of_cover).toFixed(1)} wk` : '—'}</b></span>
              <span className="is-num">{pcs(r.pieces_above_rule)}</span>
              <span className="is-num">{r.value_above_rule != null ? formatCompactPesos(r.value_above_rule) : '—'}</span>
            </React.Fragment>
          ))}
        </div>
      )}
      {risk.at_risk_more > 0 && <p className="pieces-foot">Listed by value at risk, highest first. And {risk.at_risk_more} more food products above the rule, less value at risk.</p>}
      <HowMeasured>
        <p>Weeks of cover per product: {risk.cover_formula || `stock on hand ÷ (this month's forecast ÷ ${FORECAST_WEEKS_PER_MONTH.toFixed(6)} weeks)`}. This is the plan&apos;s definition of the rule ({LABEL_FORECAST}), not the monthly chart&apos;s (which uses each month&apos;s actual sales). Pieces above the rule: stock on hand minus {LABEL_FORECAST}. Value: those pieces at the last purchase price in the plan&apos;s own stock count (an estimate).</p>
        <p>{risk.basis}</p>
      </HowMeasured>
    </Card>
  );
};

// ── What goes into a forecast (adviser 0:52:35: the input variables, in plain words for non-technical panelists) ────
// A definition, from the code: analytics/forecasting/router.py (which model), global_model.py FEATURE_NAMES (XGBoost's
// inputs), calendar.py (the calendar factor), treatments.py (fading and succession). Change it only with those files.
export const ForecastInputs = () => (
  <div className="pieces-inputs">
    <span className="cell-label">What goes into a forecast</span>
    <ol>
      <li><b>The product&apos;s own sales history, in pieces:</b> its last 1 to 6 months and the same month last year.</li>
      <li><b>Its usual level and swing:</b> the 3-month and 12-month averages, and how much its sales move month to month.</li>
      <li><b>How steady it sells:</b> how many of its last 6 months had no sale, and how long it has been sold.</li>
      <li><b>The time of year:</b> the calendar month, then a calendar factor from how that month sold in earlier years.</li>
      <li><b>Team rules:</b> a product fading out or replaced by a new code is adjusted (fading and succession).</li>
    </ol>
    <span className="pieces-foot">The model is picked by months of sales (3–11: 3-month average · 12–23: TSB, for products that do not sell every month · 24+: the machine-learning model (XGBoost) and the 3-month average, averaged). Only products whose test error beat a naive guess (MASE under 1) go into the plan.</span>
  </div>
);

// ── What goes into the order plan (adviser 0:03:41: "what are the input variables leading towards a smart allocation?")
// A definition, from analytics/optimization/lp.py: the inputs and the order the plan fills them in.
export const OrderPlanInputs = ({ policyWeeks = 3 }) => (
  <div className="pieces-inputs">
    <span className="cell-label">What goes into the order plan</span>
    <ol>
      <li><b>This month&apos;s forecast</b> for each product, in pieces (the Forecast tab).</li>
      <li><b>Safety stock:</b> a buffer for a busy month, from how much the product&apos;s sales vary over the delivery lead time.</li>
      <li><b>Target stock:</b> the sales expected over the review period and the lead time, plus safety stock.</li>
      <li><b>Stock on hand</b> from the latest count; a product missing from the count reads 0.</li>
      <li><b>Limits:</b> the supplier allocation and the warehouse capacity (stated assumptions, not yet confirmed by SSM).</li>
      <li><b>SSM&apos;s {policyWeeks}-week rule</b> as a check on the whole plan&apos;s stock.</li>
    </ol>
    <span className="pieces-foot">Each product&apos;s need is filled in layers: this month&apos;s demand first, then safety stock, then the rest of the target. When the limits can&apos;t cover every order, three priorities (cost, the share of need met, storage) decide who comes up short.</span>
  </div>
);


// ── Visual explainers (2026-11-30, Kelvin: "those are just texts"). Each shows one real product's own figures, so the
// adviser's questions are answered by a picture: which model and why (0:55:54), what goes into a forecast (0:52:35),
// and what goes into an order (0:03:41). Every number is served; nothing is computed here but a bar's width.

// How many products each model serves: the selective modelling at a glance.
export const ModelMix = ({ mix = [] }) => {
  const total = mix.reduce((t, m) => t + m.products, 0);
  if (!total) return null;
  return (
    <div className="viz-block">
      <span className="viz-title">Selective modelling: which model each product uses</span>
      <div className="viz-mix" role="img" aria-label={mix.map((m) => `${m.model}: ${m.products} products`).join(', ')}>
        {mix.map((m) => (
          <span key={m.model} className="viz-mix-seg chart-grow-x" style={{ flex: `${m.products} 1 0`, background: MODEL_TONE[m.model] || '#94A3B8' }}>
            {m.products / total >= 0.12 ? m.products : ''}
          </span>
        ))}
      </div>
      <div className="viz-legend">
        {mix.map((m) => <span key={m.model}><i style={{ background: MODEL_TONE[m.model] || '#94A3B8' }} />{m.model} · <b>{m.products}</b> products</span>)}
      </div>
    </div>
  );
};

// One product's forecast, worked through with its own figures.
export const ForecastRecipe = ({ byProduct }) => {
  const options = (byProduct?.rows || []).filter((r) => byProduct.examples?.[r.product_key]);
  const [key, setKey] = useState(options[0]?.product_key ?? null);
  const row = options.find((r) => r.product_key === key) || options[0];
  if (!row) return null;
  const ex = byProduct.examples[row.product_key];
  const hist = ex.history || [];
  const maxH = Math.max(...hist.map((h) => h.pieces || 0), ex.parts.ma3 || 0, 1);
  const lastYear = hist[0]?.period;           // the same calendar month a year before the forecast month
  const parts = [
    ex.parts.xgb != null ? { label: 'XGBoost', value: ex.parts.xgb } : null,
    ex.parts.tsb != null && row.method === 'tsb' ? { label: 'TSB', value: ex.parts.tsb } : null,
    ex.parts.ma3 != null ? { label: '3-month average', value: ex.parts.ma3 } : null,
  ].filter(Boolean);
  const averaged = row.method === 'xgb_ma3_avg';
  // The factor shown so the figures multiply out: forecast / the figure before the factor, when no rule moved it after.
  const before = ex.value_before_calendar;
  const effective = before ? ex.forecast / before : null;
  const ruleMoved = effective != null && ex.calendar_factor != null && Math.abs(effective - ex.calendar_factor) > 0.0001;
  const shownFactor = ex.calendar_factor == null ? null
    : ruleMoved || effective == null ? ex.calendar_factor.toFixed(4) : effective.toFixed(5);
  const ruleStep = ruleMoved ? ex.forecast - before * ex.calendar_factor : null;
  return (
    <div className="viz-block">
      <div className="viz-head">
        <span className="viz-title">How one product&apos;s forecast is made</span>
        <label className="view-by"><span className="view-by-label">Product</span>
          <select className="view-by-select" value={row.product_key} onChange={(e) => setKey(Number(e.target.value))}>
            {options.map((o) => <option key={o.product_key} value={o.product_key}>{o.product_name}</option>)}
          </select>
        </label>
      </div>
      <span className="viz-step-label">1 · How long it has sold picks the model</span>
      <MonthsTrack months={ex.months_with_sales} />
      <span className="viz-step-label">2 · Its last 12 months, in pieces (the model&apos;s main input)</span>
      <div className="viz-hist" role="img" aria-label="Pieces sold in each of the last 12 months">
        {hist.map((h, i) => (
          <span key={h.period} className="viz-hist-col" title={`${h.period}: ${pcs(h.pieces)} pcs`}>
            <span className={`viz-hist-bar chart-grow-y${i >= hist.length - 3 ? ' is-recent' : ''}${h.period === lastYear ? ' is-lastyear' : ''}`} style={{ height: `${((h.pieces || 0) / maxH) * 100}%` }} />
            <span className="viz-hist-month">{monthOf(h.period).slice(0, 3)}</span>
          </span>
        ))}
        {ex.parts.ma3 != null && <span className="viz-hist-avg" style={{ bottom: `calc(${(ex.parts.ma3 / maxH) * 100}% * ${HIST_BAR_MAX_SHARE} + ${HIST_BASELINE_PX}px)` }}><em>3-month average {pcs(ex.parts.ma3)}</em></span>}
      </div>
      <div className="viz-legend">
        <span><i className="is-recent" />The last 3 months (the 3-month average)</span>
        <span><i className="is-lastyear" />Same month last year</span>
      </div>
      <span className="viz-step-label">3 · From the models&apos; numbers to the forecast</span>
      {/* The factor as forecast ÷ the figure before it, to 5 decimals, so the numbers on screen multiply out (2026-12-02:
          "123,697 × 1.05" did not give 129,865; the stored factor is rounded to 4 decimals). A rule that moved the
          forecast after the factor is its own step, never folded into the factor. */}
      <div className="pieces-steps-row viz-chain">
        {parts.map((p, i) => (
          <React.Fragment key={p.label}>
            {i > 0 && <span className="pieces-step-arrow" aria-hidden="true">{averaged ? '+' : '→'}</span>}
            <span className="pieces-step">{p.label} <b>{pcs(p.value)}</b></span>
          </React.Fragment>
        ))}
        {averaged && ex.value_before_calendar != null && (<><span className="pieces-step-arrow" aria-hidden="true">→</span><span className="pieces-step">Averaged <b>{pcs(ex.value_before_calendar)}</b></span></>)}
        {ex.calendar_factor != null && (<><span className="pieces-step-arrow" aria-hidden="true">→</span><span className="pieces-step">{monthOf(ex.forecast_period).slice(0, 3)} adjustment <b>× {shownFactor}</b></span></>)}
        {ruleStep != null && (<><span className="pieces-step-arrow" aria-hidden="true">→</span><span className="pieces-step">Fading and succession rules <b>{ruleStep >= 0 ? '+' : '−'}{pcs(Math.abs(ruleStep))}</b></span></>)}
        <span className="pieces-step-arrow" aria-hidden="true">→</span>
        <span className="pieces-step is-strong">Forecast <b>{pcs(ex.forecast)} pcs</b></span>
      </div>
    </div>
  );
};

// One product's order, built up in the plan's layers (lp.py: need = this month's demand + target stock; the order fills
// the gap above stock on hand). Rows from GET /dashboard reorder_preview, as the order table shows them.
export const OrderRecipe = ({ rows = [] }) => {
  const options = rows.filter((r) => r.forecast != null && r.target != null && r.safetyStock != null);
  const [sku, setSku] = useState(options[0]?.sku ?? null);
  const r = options.find((o) => o.sku === sku) || options[0];
  if (!r) return null;
  const onHand = r.notInCount ? 0 : (r.stock ?? 0);
  const demand = r.forecast;
  const ss = r.safetyStock;
  const rest = Math.max(0, r.target - ss);
  const need = demand + ss + rest;
  const order = r.orderQty ?? 0;
  const short = Math.max(0, need - onHand - order);
  const scale = Math.max(need, onHand + order, 1);
  const w = (v) => `${(v / scale) * 100}%`;
  return (
    <div className="viz-block">
      <div className="viz-head">
        <span className="viz-title">How one product&apos;s order is worked out</span>
        <label className="view-by"><span className="view-by-label">Product</span>
          <select className="view-by-select" value={r.sku} onChange={(e) => setSku(e.target.value)}>
            {options.map((o) => <option key={o.sku} value={o.sku}>{o.product || o.sku}</option>)}
          </select>
        </label>
      </div>
      <span className="viz-step-label">What it needs this month</span>
      <div className="viz-layers">
        <span className="viz-layer is-demand chart-grow-x" style={{ width: w(demand) }}>{demand / scale > 0.14 ? `This month's demand ${pcs(demand)}` : ''}</span>
        <span className="viz-layer is-ss chart-grow-x" style={{ width: w(ss) }}>{ss / scale > 0.14 ? `Safety stock ${pcs(ss)}` : ''}</span>
        <span className="viz-layer is-rest chart-grow-x" style={{ width: w(rest) }}>{rest / scale > 0.14 ? `Rest of target ${pcs(rest)}` : ''}</span>
      </div>
      <span className="viz-step-label">What covers it</span>
      <div className="viz-layers">
        <span className="viz-layer is-onhand chart-grow-x" style={{ width: w(onHand) }}>{onHand / scale > 0.14 ? `On hand ${pcs(onHand)}` : ''}</span>
        <span className="viz-layer is-order chart-grow-x" style={{ width: w(order) }}>{order / scale > 0.14 ? `Order ${pcs(order)}` : ''}</span>
        {short > 0 && <span className="viz-layer is-short chart-grow-x" style={{ width: w(short) }}>{short / scale > 0.14 ? `Short ${pcs(short)}` : ''}</span>}
      </div>
      <div className="viz-legend">
        <span><i className="is-demand" />Demand <b>{pcs(demand)}</b></span>
        <span><i className="is-ss" />Safety stock <b>{pcs(ss)}</b></span>
        <span><i className="is-rest" />Rest of target <b>{pcs(rest)}</b></span>
        <span><i className="is-onhand" />On hand <b>{r.notInCount ? '0 (not in the count)' : pcs(onHand)}</b></span>
        <span><i className="is-order" />Order <b>{pcs(order)}</b></span>
        {short > 0 && <span><i className="is-short" />Still short <b>{pcs(short)}</b> (supplier limit)</span>}
      </div>
    </div>
  );
};

// The order card's explainer: the picture first, the words folded under it.
export const OrderPlanExplainer = ({ rows = [], policyWeeks = 3 }) => (
  <>
    <OrderRecipe rows={rows} />
    <HowMeasured label="What goes into the order plan, in words"><OrderPlanInputs policyWeeks={policyWeeks} /></HowMeasured>
  </>
);
