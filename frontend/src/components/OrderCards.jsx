import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import InfoTip from './InfoTip';
import ProductName from './ProductName';
import { ProductListModal } from './RangeCards';
import { CardLede, HowMeasured } from './ui/cardParts';
import { GRID_PROPS } from './ChartZoom';
import { LP_PRIORITY_ROWS, LP_WEIGHTS_SOURCE_NOTE } from '../utils/lpPriorities';
import { CHART_COLORS, SEMANTIC } from '../theme/colors';
import { chartAnim } from '../theme/motion';
import { formatUnits } from '../utils/formatNumber';
import { formatCompactQty } from '../utils/formatters';
import { formatMonth } from '../utils/formatDate';
import { reviewReasonsSentence } from '../utils/reviewReasons';
import { LABEL_FORECAST } from '../utils/threeWeekRule';
import { OUT_OF_STOCK_NOT_COUNTED } from '../labels';
import {
  ORDER_STATUS, classLine, className, missingClassesNote, orderStatus, pctText, planVsRuleVerdict, ruleDirection, ruleSidesVerdict,
  sideLines, sideName,
} from '../utils/planVsRule';
import { stockDayText, stockDayWhy } from '../utils/orderStatusText';
import './OrderCards.css';

// The What to order tab's two cards (2026-12-04, Kelvin: the redesign mockup, "apply all of them and do what is best").
// Each choice is Sir Catubag's (29 Nov): the orders product by product, the total last (F1); the rule behind each status
// on the card, and each row's own figures to check it against (H2); the plan against SSM's rule in pieces, side by side
// (principle 1, A2), saying of what, and whether it is good or bad (principle 3, A3). Every figure is GET /dashboard's.

const pieces = (v) => `${formatUnits(v)} pieces`;
const productsWord = (n) => `${Number(n).toLocaleString()} ${Number(n) === 1 ? 'product' : 'products'}`;

// A row's class, as the Reorder page shows it: the product's class in the plan month's ABC run; a class from an earlier
// run is drawn grey with its month (carried forward, recommendations.py tier_is_current); none is a dash.
const ClassCell = ({ tier, period, current }) => {
  if (!tier) return <span className="order-class is-none" title="Not in any ABC run up to the plan's month">—</span>;
  const carried = current === false;
  return (
    <span
      className={`order-class${carried ? ' is-carried' : ''}`}
      title={carried ? `Last classified ${formatMonth(period)}; not in the plan month's run` : period ? `ABC run of ${formatMonth(period)}` : undefined}
    >
      {tier}
    </span>
  );
};

// Why the row has its status, in its own figures (H2: "what's the basis?").
const statusWhy = (r) => {
  if (r.notInCount) return 'Not in the count the plan opened on, so the plan reads 0 on hand. Check the shelf before ordering.';
  if (r.stock == null || r.safetyStock == null) return undefined;
  if (r.urgency === 'CRITICAL') return `${formatUnits(r.stock)} on hand is below its safety stock of ${formatUnits(r.safetyStock)}`;
  if (r.urgency === 'URGENT' && r.target != null) {
    return `${formatUnits(r.stock)} on hand: at or above its safety stock of ${formatUnits(r.safetyStock)}, below its target stock of ${formatUnits(r.target)}`;
  }
  return undefined;
};

// Orders for the plan's month, product by product: the most urgent first, the plan's total last. rows: Dashboard.jsx
// reorderRows (GET /dashboard reorder_preview.rows, already most urgent first: backend/act_now.act_now_sort_key).
export const PlanOrdersCard = ({
  // The counts beside each rule: the plan's, split so they add up (utils/kpiMath.urgencyParts: out-of-stock rows are
  // counted there only, not again under Could run out or Running low).
  rows = [], totalOrderQty = null, orderCount = null, planCount = null, criticalCount = null, urgentCount = null,
  outOfStockCount = null, cycleLabel = null, runLabel = null, weights = null, calendarNote = null, calendarSummary = null,
  inputsArePlaceholders = false, emptyReason = null, canReview = true,
  // The Reorder page's Act now sentence, from the served groups (utils/actNowSentence.js), so the two pages say one thing.
  actNowText = null,
  // The plan's products the Act now count leaves out, so the rules line and Act now add up on the face (2026-12-04):
  // { belowTarget, notCounted }, each a count of plan products already decided or ordering 0 pieces.
  actNowRest = null,
  // The not-counted rows inside Could run out / Running low (GET /dashboard reorder_preview.out_of_stock_by_urgency), so
  // Could run out also gives the total the Could run out tile shows, which counts them.
  notCountedBy = null,
  // Dec 7 #1.11: GET /stock-days's reasons (code to text), for the hover on each row's line.
  stockDayReasons = null,
}) => {
  const navigate = useNavigate();
  const has = rows.length > 0;
  const solverPct = useMemo(() => {
    const read = (key) => (typeof weights?.[key] === 'number' ? Math.round(weights[key] * 100) : null);
    return { cost: read('cost'), service_level: read('service_level'), storage: read('storage') };
  }, [weights]);
  // The ABC run the classes come from (rule: every reference to a class names its period).
  const classPeriod = rows.find((r) => r.tier && r.tierIsCurrent !== false)?.tierPeriod ?? null;
  const ofPlan = (n) => (n != null && planCount ? ` · ${n.toLocaleString()} of ${productsWord(planCount)}` : '');
  // "; N with the M not in the stock count, as on the Could run out tile": the same products counted the tile's way.
  const withNotCounted = (n, inside, tile) => (n != null && planCount && inside > 0
    ? `; ${(n + inside).toLocaleString()} with the ${inside.toLocaleString()} not in the stock count${tile ? `, as on the ${tile} tile` : ''}`
    : '');
  const restParts = actNowRest ? [
    actNowRest.belowTarget > 0 ? `${actNowRest.belowTarget.toLocaleString()} below target` : null,
    actNowRest.notCounted > 0 ? `${actNowRest.notCounted.toLocaleString()} not in the stock count` : null,
  ].filter(Boolean) : [];
  const title = `Orders for ${cycleLabel || 'this plan'}, product by product`;

  return (
    <div className={`chart-widget order-card${has ? '' : ' chart-widget-empty'}`}>
      <div className="chart-header order-card-head">
        <div className="chart-title-area">
          <h4>
            {title}
            {has && (
              <InfoTip label="How the order was worked out" className="order-card-tip">
                <span className="chart-tip-line">
                  Each product is ordered up to its need, in layers: this month&apos;s demand, then safety stock, then the
                  rest of the target (the sales expected before the next order arrives). When the supplier allocation
                  can&apos;t cover every order, SSM&apos;s 3-week rule decides next: if the planned stock, valued at cost,
                  would fall short of it, the plan keeps the products that hold the most value. Only when the rule is met
                  do the priorities below decide which products come up short.
                </span>
                {LP_PRIORITY_ROWS.map((p) => (
                  <span key={p.key} className="chart-tip-line">
                    <strong>{p.label} ({solverPct[p.key] == null ? '—' : `${solverPct[p.key]}%`}).</strong> {p.blurb}
                  </span>
                ))}
                <span className="chart-tip-line">The percentages are {LP_WEIGHTS_SOURCE_NOTE}.</span>
                {inputsArePlaceholders && <span className="chart-tip-line">Cost and capacity figures are assumptions the team set, not confirmed by SSM.</span>}
                {calendarNote && <span className="chart-tip-line">{calendarNote}</span>}
              </InfoTip>
            )}
          </h4>
        </div>
        {canReview && (
          <Link to="/reorder" className="order-review-link">Review in Reorder <ArrowRight size={12} aria-hidden="true" /></Link>
        )}
      </div>

      {!has ? (
        <p className="dashboard-empty-note">{emptyReason || 'No orders in this plan.'}</p>
      ) : (
        <>
          {actNowText && (
            <p className="order-act-now">
              <strong>Act now:</strong> {actNowText}
              {restParts.length > 0 && (
                <span className="order-act-now-rest">
                  . Not waiting: {restParts.join(' and ')}, in the plan but already decided or ordering 0 pieces.
                </span>
              )}
            </p>
          )}
          {/* The rule behind each status, before the rows (H2), with how many of the plan's products it holds. */}
          <p className="order-rules">
            {(outOfStockCount > 0 || (outOfStockCount == null && rows.some((r) => r.notInCount))) && (
              <span className="order-rule">
                <span className="order-status is-danger">{ORDER_STATUS.NOT_COUNTED.label}</span>
                {ORDER_STATUS.NOT_COUNTED.rule}{ofPlan(outOfStockCount)}
              </span>
            )}
            <span className="order-rule">
              <span className="order-status is-danger">{ORDER_STATUS.CRITICAL.label}</span>
              {ORDER_STATUS.CRITICAL.rule}{ofPlan(criticalCount)}{withNotCounted(criticalCount, notCountedBy?.critical ?? 0, ORDER_STATUS.CRITICAL.label)}
            </span>
            <span className="order-rule">
              <span className="order-status is-warn">{ORDER_STATUS.URGENT.label}</span>
              {ORDER_STATUS.URGENT.rule}{ofPlan(urgentCount)}{withNotCounted(urgentCount, notCountedBy?.urgent ?? 0, null)}
            </span>
          </p>
          <div className="order-table-wrap">
            <table className="order-table">
              <thead>
                <tr>
                  <th scope="col">Product</th>
                  <th scope="col" className="is-center">Class</th>
                  <th scope="col" className="is-num">On hand</th>
                  <th scope="col" className="is-num">Safety stock</th>
                  <th scope="col" className="is-num">Need<small>this month + target</small></th>
                  <th scope="col" className="is-num">Order (pcs)</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const st = orderStatus(r.urgency, r.notInCount);
                  const need = r.forecast != null && r.target != null ? r.forecast + r.target : null;
                  return (
                    <tr key={r.sku} className={st.tone ? `is-${st.tone}` : undefined}>
                      <td className="order-product">
                        <ProductName
                          name={r.product}
                          code={r.sku}
                          onOpen={() => navigate(`/reorder?sku=${encodeURIComponent(r.sku)}`)}
                          openLabel="Open the recommendation for"
                        />
                        {/* A product missing from the count says so in its Status, in red (out of stock outranks every
                            status: adviser feedback 2026-11-17; red: 9 Nov F6), and "not counted" on hand, never a bare 0. */}
                        {r.needsReview && (
                          <span className="order-chips">
                            <InfoTip label="Why it needs review" className="reorder-mini-review-tip" triggerClassName="reorder-mini-review" trigger="Needs review">
                              {reviewReasonsSentence(r.reviewReasons)}
                            </InfoTip>
                          </span>
                        )}
                      </td>
                      <td className="is-center"><ClassCell tier={r.tier} period={r.tierPeriod} current={r.tierIsCurrent} /></td>
                      <td className="is-num">
                        {r.notInCount ? <span className="order-nocount">not counted</span> : r.stock != null ? formatUnits(r.stock) : '—'}
                      </td>
                      <td className="is-num">{r.safetyStock != null ? formatUnits(r.safetyStock) : '—'}</td>
                      <td className="is-num">
                        {need != null ? (
                          <>{formatUnits(need)}<small>{formatUnits(r.forecast)} + {formatUnits(r.target)}</small></>
                        ) : r.target != null ? (
                          <>{formatUnits(r.target)}<small>target; no forecast</small></>
                        ) : '—'}
                      </td>
                      <td className="is-num order-qty">
                        <strong>{formatUnits(r.orderQty)}</strong>
                        {r.short > 0 && <small className="is-short">{formatUnits(r.short)} short</small>}
                      </td>
                      <td>
                        <span className={`order-status${st.tone ? ` is-${st.tone}` : ''}`} title={statusWhy(r)}>{st.label}</span>
                        {/* Dec 7 #1.11 (Sir Catubag: "Kung could run out siya, pwede nyo malagay ilang days… At dapat niyo
                            siyang ilagay"): Kelvin's GET /stock-days line for the row: days left under Could run out, the
                            last count with stock under Out of stock (no number of days: counts are monthly). */}
                        {stockDayText(r.stockDay) && (
                          <small className="order-days-left" title={stockDayWhy(r.stockDay, stockDayReasons)}>{stockDayText(r.stockDay)}</small>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {/* The total last (F1: never generalize across all products). */}
              {totalOrderQty != null && orderCount != null && (
                <tfoot>
                  <tr className="order-total">
                    <td colSpan={5}>Total, all {productsWord(orderCount)} ({rows.length.toLocaleString()} most urgent shown)</td>
                    <td className="is-num"><strong>{formatUnits(totalOrderQty)}</strong></td>
                    <td>{canReview && <Link to="/reorder" className="order-see-all">See all {orderCount.toLocaleString()}</Link>}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          <p className="order-foot">
            In pieces, from the {cycleLabel ? `${cycleLabel} plan` : 'current plan'}{runLabel ? ` (${runLabel})` : ''}.
            {' '}Class: each product&apos;s ABC class{classPeriod ? ` as of ${formatMonth(classPeriod)}` : ''}; grey when it comes from an earlier run.
          </p>
          <HowMeasured>
            <p>
              <strong>{ORDER_STATUS.CRITICAL.label}</strong>: {ORDER_STATUS.CRITICAL.rule}. <strong>{ORDER_STATUS.URGENT.label}</strong>:
              {' '}{ORDER_STATUS.URGENT.rule}. A product missing from the count the plan opened on is read as 0 on hand and
              marked {OUT_OF_STOCK_NOT_COUNTED}.
            </p>
            <p>
              <strong>Need</strong> is this month&apos;s forecast plus the target stock (safety stock and the sales expected
              before the next delivery). <strong>Order</strong> is the need less the stock on hand; when the supplier
              allocation can&apos;t cover every order, a product comes up short, and its order says by how much. SSM&apos;s
              3-week rule is a separate check on the whole plan&apos;s stock, valued at cost (the card below compares it in
              pieces).
              {inputsArePlaceholders ? ' Cost and capacity figures are assumptions the team set, not confirmed by SSM.' : ''}
            </p>
            {calendarSummary && <p>Forecast adjustment: {calendarSummary}</p>}
          </HowMeasured>
        </>
      )}
    </div>
  );
};

// A group's name and its lines under its pair of bars (principle 3: of what?).
const ClassTick = ({ x, y, payload, lines }) => {
  const extra = lines[payload?.value] || [];
  return (
    <g transform={`translate(${x},${y})`}>
      <text x={0} y={0} dy={14} textAnchor="middle" className="plan-rule-tick">{payload?.value}</text>
      {extra.map((line, i) => (
        <text key={line} x={0} y={0} dy={30 + i * 15} textAnchor="middle" className="plan-rule-tick-line">{line}</text>
      ))}
    </g>
  );
};

const PlanRuleTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  const safety = payload[0]?.payload?.safety;
  return (
    <div className="plan-rule-tooltip">
      <strong>{label}</strong>
      {payload.map((p) => <span key={p.dataKey}>{p.name}: {pieces(p.value)}</span>)}
      {safety != null && <span>of which safety stock: {pieces(safety)}</span>}
    </div>
  );
};

const RULE_FILL = '#CBD5E1';

const weeksText = (w) => (w == null ? '—' : `${Number(w).toFixed(1)} wks`);
const signedPieces = (v) => (v == null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${formatUnits(Math.abs(v))}`);

// The product list of one side of the rule (ProductListModal's columns: render reads one by_rule product).
const sideColumns = (weeks) => [
  { key: 'class', label: 'Class', render: (p) => className(p.class) },
  { key: 'forecast', label: 'Forecast', sub: 'this month, pcs', render: (p) => formatUnits(p.forecast_units) },
  { key: 'rule', label: `SSM's rule`, sub: `${weeks} weeks of forecast, pcs`, render: (p) => formatUnits(p.rule_stock_units) },
  { key: 'target', label: `Plan's target`, sub: 'pcs', render: (p) => formatUnits(p.lp_target_stock_units) },
  { key: 'safety', label: 'Of which safety stock', sub: 'pcs', render: (p) => formatUnits(p.lp_safety_stock_units) },
  { key: 'gap', label: 'Target vs rule', sub: 'pcs', render: (p) => signedPieces(p.gap_units) },
  { key: 'weeks', label: 'Target in weeks', sub: 'of forecast sales', render: (p) => weeksText(p.target_weeks) },
];

// Our plan vs SSM's 3-week rule, in pieces. comparison: GET /dashboard policy_comparison. Its groups, in order of
// preference: by_rule, the products whose target is above the rule and those at or below it, each with its product list
// and its safety stock's share of its target (2026-12-04, Kelvin: option 2 "with both"; the live plan is Class A only,
// so by class it is one bar); by_class when it holds more than one class; else the totals as one pair.
// Axis titles on the chart itself (the adviser: axis titles always; 2026-12-05, audit UI-2), in the other charts' style.
const PLAN_RULE_AXIS_TITLE = { fontSize: 11, fontWeight: 600, fill: CHART_COLORS.axisLabel };

export const PlanVsRuleCard = ({ comparison, emptyReason = null, canReview = true }) => {
  const navigate = useNavigate();
  const [listKey, setListKey] = useState(null);
  const c = comparison || {};
  const rule = c.rule_stock_units ?? c.rule_safety_stock_units;
  // The rule's weeks come from the API (rule_weeks); without them the card shows its empty note rather than a number
  // written in here (2026-12-05, audit UI-1).
  const weeks = c.rule_weeks ?? null;
  const has = c.lp_target_stock_units != null && rule != null && weeks != null;
  const dir = ruleDirection(c.target_vs_rule_pct);
  const sides = Array.isArray(c.by_rule) && c.by_rule.length > 0 ? c.by_rule : null;
  const byClass = Array.isArray(c.by_class) ? c.by_class : [];
  const groups = sides
    ? sides.map((g) => ({ name: sideName(g.key, weeks), lines: sideLines(g), rule: g.rule_stock_units, plan: g.lp_target_stock_units, safety: g.lp_safety_stock_units, side: g }))
    : (byClass.length > 1 ? byClass : [byClass[0] || { class: 'all', sku_count: c.sku_count, lp_target_stock_units: c.lp_target_stock_units, rule_stock_units: rule, target_vs_rule_pct: c.target_vs_rule_pct }])
      .map((g) => ({ name: g.class === 'all' ? 'All plan products' : className(g.class), lines: [classLine(g)], rule: g.rule_stock_units, plan: g.lp_target_stock_units }));
  const lines = Object.fromEntries(groups.map((d) => [d.name, d.lines]));
  const windowDays = c.window_business_days != null ? Number(c.window_business_days) : null;
  const cycleUnits = has && c.lp_safety_stock_units != null ? Math.max(c.lp_target_stock_units - c.lp_safety_stock_units, 0) : null;
  const classPeriod = c.class_periods ? Object.values(c.class_periods).filter(Boolean).sort().pop() : null;
  const verdict = sides
    ? ruleSidesVerdict({ pct: c.target_vs_rule_pct, sides, weeks })
    : planVsRuleVerdict({ pct: c.target_vs_rule_pct, above: c.skus_above_rule, count: c.sku_count, weeks });
  const classNote = missingClassesNote(byClass, classPeriod ? formatMonth(classPeriod) : null);
  const axisLabel = sides ? `Pieces · products grouped by their target against ${weeks} weeks of their own forecast`
    : groups.length > 1 || groups[0].name !== 'All plan products' ? 'Pieces, by class' : 'Pieces, all plan products';
  const open = sides && listKey ? sides.find((g) => g.key === listKey) : null;
  const plan = c.cycle_date ? `${formatMonth(c.cycle_date)} plan` : 'the plan';

  return (
    <div className={`chart-widget plan-rule-card${has ? '' : ' chart-widget-empty'}`}>
      <div className="chart-header">
        <div className="chart-title-area">
          <h4>{weeks != null ? `Our plan vs SSM's ${weeks}-week rule, in pieces` : "Our plan vs SSM's rule, in pieces"}</h4>
        </div>
      </div>
      {!has ? (
        <p className="dashboard-empty-note">{emptyReason || c.blocked_reason || 'The plan cannot be compared with the rule yet.'}</p>
      ) : (
        <>
          <CardLede
            num={dir == null ? null : dir === 'same' ? 'The same' : `${pctText(c.target_vs_rule_pct)} ${dir}`}
            tone={dir === 'more' ? 'watch' : null}
          >
            stock in the plan&apos;s targets than SSM&apos;s rule ({LABEL_FORECAST}) asks · {formatCompactQty(c.lp_target_stock_units)} vs{' '}
            {formatCompactQty(rule)} pcs, across {productsWord(c.sku_count ?? 0)}{c.cycle_date ? ` (${plan})` : ''}
          </CardLede>
          {verdict && <p className="plan-rule-verdict">{verdict}</p>}
          <div className="plan-rule-chart">
            <ResponsiveContainer width="100%" height={sides ? 312 : 296}>
              <BarChart data={groups} margin={{ top: 22, right: 8, bottom: 4, left: 0 }} barGap={6} barCategoryGap="28%">
                <CartesianGrid {...GRID_PROPS} />
                <XAxis dataKey="name" tickLine={false} axisLine={{ stroke: '#CBD5E1' }} interval={0} height={sides ? 76 : 60} tick={<ClassTick lines={lines} />}
                  label={{ value: sides ? 'Products, grouped by their target against the rule' : groups.length > 1 ? 'ABC class' : 'Plan products', position: 'insideBottom', offset: 0, ...PLAN_RULE_AXIS_TITLE }} />
                <YAxis tickFormatter={(v) => formatCompactQty(v)} tickLine={false} axisLine={false} width={60} tick={{ fontSize: 11, fill: '#64748B' }}
                  label={{ value: 'Pieces', angle: -90, position: 'insideLeft', textAnchor: 'middle', ...PLAN_RULE_AXIS_TITLE }} />
                <Tooltip cursor={{ fill: 'rgba(148,163,184,0.12)' }} content={<PlanRuleTooltip />} />
                <Bar dataKey="rule" name={`SSM's ${weeks}-week rule`} fill={RULE_FILL} radius={[3, 3, 0, 0]} maxBarSize={44} {...chartAnim()}>
                  <LabelList dataKey="rule" position="top" formatter={(v) => formatCompactQty(v)} className="plan-rule-bar-label" />
                </Bar>
                <Bar dataKey="plan" name="Plan's target stock" fill={SEMANTIC.recommendation} radius={[3, 3, 0, 0]} maxBarSize={44} {...chartAnim(1)}>
                  <LabelList dataKey="plan" position="top" formatter={(v) => formatCompactQty(v)} className="plan-rule-bar-label is-plan" />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          {sides && (
            <div className="plan-rule-lists" style={{ gridTemplateColumns: `repeat(${sides.length}, 1fr)` }}>
              {sides.map((g) => (
                <div key={g.key}>
                  <button type="button" className="plan-rule-list-btn" onClick={() => setListKey(g.key)}>
                    See the {productsWord(g.sku_count)}
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="plan-rule-key">
            <span className="plan-rule-axis">{axisLabel}</span>
            <span><i style={{ background: RULE_FILL }} />SSM&apos;s {weeks}-week rule</span>
            <span><i style={{ background: SEMANTIC.recommendation }} />Plan&apos;s target stock</span>
          </div>
          {classNote && <p className="plan-rule-foot">{classNote}</p>}
          <HowMeasured>
            <p>
              SSM&apos;s rule is {LABEL_FORECAST} for each product ({weeks} × the month&apos;s forecast ÷ 4.348214 weeks), from the
              same forecasts the plan used. The plan&apos;s target is the sales expected before the next delivery
              {cycleUnits != null ? ` (${windowDays != null ? `${windowDays.toFixed(0)} business days of forecast sales, ` : ''}${pieces(cycleUnits)})` : ''}
              {' '}plus safety stock{c.lp_safety_stock_units != null ? ` (${pieces(c.lp_safety_stock_units)})` : ''}, the buffer
              for demand above the forecast.
            </p>
            {sides ? (
              <p>
                Groups: a product is under More than {weeks} weeks when its target is above {weeks} weeks of its own forecast,
                otherwise under {weeks} weeks or less; the two add up to the totals. The groups are drawn by the rule, so they
                show where the plan holds more and where less, not why. The why is the safety stock: the same service factor
                for every product × how much the product&apos;s sales swing over the delivery window, so a larger share of
                the target means sales that swing more against what the product usually sells.
              </p>
            ) : (
              <p>
                {productsWord(c.sku_count ?? 0)} in the {c.cycle_date ? `${formatMonth(c.cycle_date)} ` : ''}plan with a forecast
                for that month. Class: each product&apos;s class in the plan month&apos;s ABC run
                {classPeriod ? ` (${formatMonth(classPeriod)})` : ''}; a product with no class in that run is under No class, so the
                classes add up to the totals.
              </p>
            )}
            {sides && (
              <p>
                {productsWord(c.sku_count ?? 0)} in the {c.cycle_date ? `${formatMonth(c.cycle_date)} ` : ''}plan with a forecast
                for that month. Class, in each list: the product&apos;s class in the plan month&apos;s ABC run
                {classPeriod ? ` (${formatMonth(classPeriod)})` : ''}.
              </p>
            )}
            <p>
              <strong>Assumption:</strong> the safety stock covers
              {windowDays != null ? ` ${windowDays.toFixed(0)} business days` : ' the review period plus lead time'} (SSM’s
              stated practice of weekly orders, delivered 2–3 days later, an assumption the system neither implements nor
              verifies), assuming demand is independent from one day to the next.
              {c.inputs_are_placeholders ? ' These inputs are assumptions the team set, not confirmed by SSM, and the headline is sensitive to them.' : ''}
            </p>
          </HowMeasured>
          {open && (
            <ProductListModal
              isOpen
              onClose={() => setListKey(null)}
              title={`${sideName(open.key, weeks)}: the ${productsWord(open.sku_count)} whose target is ${open.key === 'above' ? 'above' : 'at or below'} SSM's rule`}
              lede={open.key === 'above' ? 'Furthest above the rule first' : 'Furthest below the rule first'}
              subtitle={`${plan} · pieces · their target ${formatCompactQty(open.lp_target_stock_units)} vs the rule's ${formatCompactQty(open.rule_stock_units)}`
                + (open.safety_stock_share_pct != null ? ` · safety stock ${pctText(open.safety_stock_share_pct)} of their target` : '')}
              columns={sideColumns(weeks)}
              rows={open.products || []}
              onOpenProduct={canReview ? (sku) => navigate(`/reorder?sku=${encodeURIComponent(sku)}`) : undefined}
              openLabel="Open the recommendation for"
              footnote={`SSM's rule = ${weeks} × the month's forecast ÷ 4.348214 weeks. Plan's target = the sales expected before the next delivery + safety stock. Target in weeks = the target ÷ the forecast's weekly rate.`}
            />
          )}
        </>
      )}
    </div>
  );
};
