// The Dashboard's cards in pieces (2026-11-30, the adviser's consultation of
// 2026-11-29 and the revised mockup, Dashboard-v2). Every figure is served by
// GET /dashboard (backend/dashboard_pieces.py, backend/forecast_breakdown.py);
// nothing here computes a business figure beyond reading two served numbers
// against each other for a ratio the card's own formula box states.
//
// D2b (the 3-week rule) and D3 ("More than needed") follow the mockup's
// defaults, decided by Kelvin on 2026-11-30 pending Audrey (STATE.md).
import React, { useId, useState } from 'react';
import { Maximize2, X } from 'lucide-react';
import {
  Bar, CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import InfoTip from './InfoTip';
import MonthTick, { MONTH_TICK_EXTRA_HEIGHT, monthName } from './MonthTick';
import { CHART_COLORS } from '../theme/colors';
import { CardLede, DivergingBars, HowMeasured, NeedsDataCard } from './ui/cardParts';
import StatusBadge from './ui/StatusBadge';
import ViewBySelect, { VIEW_BY } from './ui/ViewBySelect';
// The one line design every graph in the app wears (ui/lineDesign.jsx, ChartZoom's GRID_PROPS), 2026-11-30.
import { COMPARISON_LINE, SOLID_LINE, ZONE_Z_INDEX, lineDots, lineHoverDot } from './ui/lineDesign';
import { GRID_PROPS } from './ChartZoom';
import { chartAnim } from '../theme/motion';
import { formatCompactPesos } from '../utils/formatters';
import { ProductListModal } from './RangeCards';
import Modal from './Modal';
import { MODEL_TONE, MonthsTrack } from './ui/ModelTrack';
import { FORECAST_WEEKS_PER_MONTH, LABEL_FORECAST, LABEL_SALES, NO_SALES, coverWeeks, weeksInMonth, weeklyFromSales } from '../utils/threeWeekRule';
import { CHANGE_WORDS, coverChange, coverStatus, monthsBack, weeksFromRule } from '../utils/coverVerdict';
import { partialCountText } from '../utils/partialCount';
import './ui/viz.css';
import './StockWorthCards.css';
import './StockBridgeChart.css';
import { localeOrDash } from '../utils/formatNumber';
import { UNCATEGORISED_NAME, isUncategorised } from '../utils/categoryNames';

// GET /dashboard sends the category title-cased; the group with none gets its name (2026-12-05).
const categoryName = (c) => (c != null && isUncategorised(c) ? UNCATEGORISED_NAME : c);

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
// Dec 7 #1.1: one axis width for the How fast card's two stacked charts, so their month slots line up.
const FAST_AXIS_WIDTH = 64;
const SOLD = '#18A6B5';
const SOLD_BEFORE = '#A8DDE3';
const STOCK = '#3B5BA9';

// The pieces axis in Category Trends' style (2026-12-03, Kelvin): round steps from 0 (1, 2, 2.5 or 5 x a power of ten)
// giving about five gridlines, so a tick reads "1M" or "250k", never "2550k". From the served values only.
const pieceTicks = (values) => {
  const present = values.filter((v) => typeof v === 'number' && Number.isFinite(v) && v > 0);
  if (!present.length) return null;
  const top = Math.max(...present);
  const magnitude = 10 ** Math.floor(Math.log10(top / 5));
  const step = ([1, 2, 2.5, 5, 10].find((f) => f * magnitude >= top / 5) || 10) * magnitude;
  return Array.from({ length: Math.ceil(top / step) + 1 }, (_, i) => i * step);
};
const pieceTick = (v) => (v === 0 ? '0' : v >= 1e6 ? `${+(v / 1e6).toFixed(2)}M` : `${+(v / 1000).toFixed(1)}k`);
// The 3-month average line sits on the same scale as the bars: .viz-hist-bar's max-height and .viz-hist's padding-bottom (ui/viz.css).
const HIST_BAR_MAX_SHARE = 0.82;
const HIST_BASELINE_PX = 18;
const RULE = '#0F172A';

// The kit's dots (a ringed dot on the line's last point and on a month with no neighbour), plus the dots that say
// something, as the kit allows: a count flagged unusual in grey, and (weeks of cover) a month under the rule in red.
// `every`: a white dot with the line's colour on every month (2026-12-03, Kelvin: lines told apart by their markers), as
// the Sales vs Inventory Value chart draws its selected months' line.
const sayingDots = (color, { key, rule = null, every = false } = {}) => {
  const base = lineDots(color);
  return (props) => {
    const { cx, cy, payload, index } = props;
    if (cx == null || cy == null || payload?.[key] == null) return null;
    if (payload.unusual) return <circle key={`flag-${index}`} cx={cx} cy={cy} r={4.5} fill="#E2E8F0" stroke="#94A3B8" strokeWidth={2} />;
    if (rule != null && payload[key] < rule) return <circle key={`low-${index}`} cx={cx} cy={cy} r={4.5} fill="#fff" stroke="#C84040" strokeWidth={2} />;
    if (every) return <circle key={`m-${index}`} cx={cx} cy={cy} r={4} fill="#fff" stroke={color} strokeWidth={2} />;
    return base(props);
  };
};

// A solid dot on every month of a dashed line (SSM's rule), the other marker of the pair.
const solidDots = (color, key) => ({ cx, cy, payload, index }) => (
  cx == null || cy == null || payload?.[key] == null
    ? null
    : <circle key={`s-${index}`} cx={cx} cy={cy} r={4} fill={color} stroke="#fff" strokeWidth={1.5} />
);

// A line's key in the legend, with the marker the plot draws on it.
const LineKey = ({ color, dash = false, marker = null }) => (
  <svg className="pieces-line-key" width="26" height="10" aria-hidden="true">
    <line x1="2" x2="24" y1="5" y2="5" stroke={color} strokeWidth={dash ? 2 : 3} strokeLinecap="round" strokeDasharray={dash ? '5 4' : undefined} />
    {marker === 'ring' && <circle cx="13" cy="5" r="3.5" fill="#fff" stroke={color} strokeWidth="2" />}
    {marker === 'solid' && <circle cx="13" cy="5" r="3.5" fill={color} stroke="#fff" strokeWidth="1.5" />}
  </svg>
);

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
// `latestPeriod`: 'YYYY-MM', the principal's latest month with data (the layout's coverage, the same month the Pesos
// view shades after). Months after it are "not yet loaded" (option B, Kelvin 2026-12-03).
// `initialView`: the view the card opens on. Summary opens on pieces; the Sales & stock tab on pesos, its own chart, with
// the same View by to switch (2026-12-03, Kelvin: the drop-down was missing there).
export const PiecesStockCard = ({ series, caveat = null, pesosView = null, latestPeriod = null, initialView = VIEW_BY.PIECES }) => {
  const [view, setView] = useState(initialView);
  // The two views are two cards, so a switch puts a new card in the old one's place, and every card fades in when it
  // appears (Charts.css .chart-widget, chart-card-enter): the card vanished and came back. After the first switch the
  // card that comes in skips that fade (`is-view-switched`, StockWorthCards.css): the frame stays, its content redraws
  // (2026-12-03, Kelvin: "the card to stay on the page and just make the content refresh"). The first load still fades.
  const [switched, setSwitched] = useState(false);
  const frame = switched ? 'is-view-switched' : '';
  const select = <ViewBySelect value={view} onChange={(next) => { setView(next); setSwitched(true); }} piecesUnavailable={!series?.available} />;
  if (view === VIEW_BY.PESOS && pesosView) {
    // The pesos view is the existing Sales vs Inventory Value card: sales value and stock value, one unit. Its "View by"
    // sits in its own header, where this view has it (2026-12-03, Kelvin: the two views look the same).
    return React.isValidElement(pesosView) ? React.cloneElement(pesosView, { extraControls: select, className: frame }) : pesosView;
  }
  if (!series?.available) {
    return (
      <Card title="Pieces sold and stock on hand, by month" controls={select} className={frame}>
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
  const vsRule = pctVs(last);
  // Option B (2026-12-03, Kelvin): a range running past the latest month with data (a calendar year in progress) keeps
  // every month on the axis. Months after it are shaded "not yet loaded" and draw only the year-earlier bar, SSM's real
  // sales of a year before; this year's bar, the stock and the rule start again as months are loaded. Never zero.
  const notLoaded = (p) => Boolean(latestPeriod) && p.period > latestPeriod;
  const plotted = points.map((p) => (notLoaded(p)
    ? { ...p, notLoaded: true, sold: null, stock: null, rule: null }
    : p));
  const ahead = plotted.filter((p) => p.notLoaded);
  const noSalesMonths = points.filter((p) => p.rule_reason && !notLoaded(p));
  const recon = last?.outside_set?.products > 0 ? last.outside_set : null;
  // A range with no sales a year earlier (2023, the first year of data) draws and lists no year-earlier line.
  const hasYearEarlier = points.some((p) => p.sold_year_earlier != null);
  const yTicks = pieceTicks(plotted.flatMap((p) => [p.sold, p.sold_year_earlier, p.stock, p.rule]));
  const tip = ({ active, payload }) => {
    if (!active || !payload?.length) return null;
    const p = payload[0].payload;
    if (p.notLoaded) {
      return (
        <div className="pieces-tip">
          <strong>{p.label}</strong>
          <p className="pieces-tip-note">Not yet loaded: this month&apos;s sales and stock count are not in the system yet.</p>
          <span>A year earlier <b>{pcs(p.sold_year_earlier)}</b></span>
        </div>
      );
    }
    const cover = coverWeeks(p.stock, weeklyFromSales(p.sold, p.period));
    // One figure per row, its label on the left and the figure on the right; sentences wrap underneath in a fixed width
    // (2026-12-03, Kelvin: a long flagged-count reason had stretched the box and pulled "above · below" apart).
    return (
      <div className="pieces-tip">
        <strong>{p.label}</strong>
        <span>Pieces sold <b>{pcs(p.sold)}</b></span>
        <span>A year earlier <b>{pcs(p.sold_year_earlier)}</b></span>
        <span>Stock on hand <b>{pcs(p.stock)}</b></span>
        <span>SSM&apos;s rule ({LABEL_SALES}) <b>{p.rule_reason ? NO_SALES : pcs(p.rule)}</b></span>
        {p.above_rule != null && <span>Above the rule, product by product <b>{pcs(p.above_rule)}</b></span>}
        {p.below_rule != null && <span>Below the rule, product by product <b>{pcs(p.below_rule)}</b></span>}
        {cover != null && (
          <p className="pieces-tip-note">{cover.toFixed(1)} weeks of cover · {cover > series.policy_weeks ? `above SSM's ${series.policy_weeks}-week rule: cash held in stock` : `below SSM's ${series.policy_weeks}-week rule: may run short`}</p>
        )}
        {p.unusual && <p className="pieces-tip-note pieces-tip-warn">Count flagged: {p.unusual}</p>}
        {p.partial && <p className="pieces-tip-note pieces-tip-warn">{p.partial}</p>}
      </div>
    );
  };
  return (
    <Card title="Pieces sold and stock on hand, by month" controls={select} className={frame}>
      {/* One short line beside the figure (2026-12-03, Kelvin, the mockup: "not too wordy, not too technical"). The pieces
          on hand vs the rule are in each month's tooltip, above / below product by product in the strip under the chart,
          and a flagged count's reason in the tooltip and on the Stock on hand card's "i". */}
      {/* In pieces, the unit the View by names (2026-12-03, Kelvin: "the toggle is by quantity why is it in percentage";
          adviser A1, lead with quantity, and principle 3, "of what?"). Above and below the rule, each in its own right,
          never one net figure (2026-12-04; adviser A3: distance from the line is bad both ways, and the strip under the
          chart says one product's extra never hides another's shortfall). The whole stock against the whole rule stays
          in each month's tooltip. */}
      {last && last.above_rule != null && last.below_rule != null ? (
        <CardLede num={`+${qty(last.above_rule)} pcs`}>
          above SSM&apos;s {series.policy_weeks}-week rule (cash held in stock) and <strong>−{qty(last.below_rule)} pcs</strong> below it (may run short) in {last.label}, counted product by product{last.unusual ? ' · count flagged' : ''}
        </CardLede>
      ) : vsRule != null ? (
        <CardLede num={`${qty(last.stock)} pcs`}>
          on hand in {last.label} against {qty(last.rule)} for SSM&apos;s {series.policy_weeks}-week rule{last.unusual ? ' · count flagged' : ''}
        </CardLede>
      ) : head && (
        <p className="pieces-foot">{head.label}: {head.stock == null ? 'no stock count for this month' : NO_SALES}, so it has no comparison with the rule.</p>
      )}
      {last?.unusual && clean && clean.period !== last.period && (
        <p className="pieces-foot">Last unflagged month, {clean.label}: {clean.above_rule != null && clean.below_rule != null
          ? `+${qty(clean.above_rule)} pcs above the rule and −${qty(clean.below_rule)} pcs below it.`
          : `${qty(clean.stock)} pcs on hand against ${qty(clean.rule)} for the rule.`}</p>
      )}
      {/* Bars for pieces sold and the year before, lines for stock and SSM's rule (the approved mockup), on Category
          Trends' axes (2026-12-03, Kelvin): axis titles (Sir Catubag, 2 Oct 2026), month over year on the ticks, round
          steps on the pieces axis. Same served points. */}
      <div className="pieces-chart">
        <ResponsiveContainer width="100%" height={300}>
          <ComposedChart data={plotted} margin={{ top: 10, right: 16, bottom: 4, left: 0 }}>
            <CartesianGrid {...GRID_PROPS} stroke="#E9EDF3" />
            {/* The months not yet loaded, as the Pesos view shades them: behind the bars, named, never drawn as zero. */}
            {ahead.length > 0 && (
              <ReferenceArea
                x1={ahead[0].period}
                x2={ahead[ahead.length - 1].period}
                fill="#F1F5F9"
                fillOpacity={0.9}
                stroke="none"
                zIndex={ZONE_Z_INDEX}
                label={{
                  value: ahead.length > 2 ? 'NOT YET LOADED · SALES ARE LOADED MONTHLY' : 'NOT LOADED',
                  position: 'insideTop', offset: 8, fontSize: 10.5, fontWeight: 700, fill: '#64748B',
                }}
              />
            )}
            {/* scale="band": the shaded months cover whole month slots, as on the Pesos view. */}
            <XAxis
              dataKey="period"
              scale="band"
              axisLine={false}
              tickLine={false}
              tickFormatter={monthName}
              minTickGap={24}
              tick={<MonthTick fill="#64748B" fontSize={11.5} />}
              height={40 + MONTH_TICK_EXTRA_HEIGHT}
              label={{ value: 'Month', position: 'insideBottom', offset: 0, fontSize: 11, fontWeight: 600, fill: CHART_COLORS.axisLabel }}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              ticks={yTicks || undefined}
              domain={yTicks ? [0, yTicks[yTicks.length - 1]] : [0, 'auto']}
              tickFormatter={pieceTick}
              tick={{ fill: '#8792A2', fontSize: 11.5 }}
              width={64}
              label={{ value: 'Pieces', angle: -90, position: 'insideLeft', textAnchor: 'middle', fontSize: 11, fontWeight: 600, fill: CHART_COLORS.axisLabel }}
            />
            <Tooltip content={tip} cursor={{ fill: 'rgba(91,95,239,0.06)' }} />
            {hasYearEarlier && (
              <Bar dataKey="sold_year_earlier" name="Pieces sold, a year earlier" fill={SOLD_BEFORE} radius={[4, 4, 0, 0]} maxBarSize={22} {...chartAnim(0)} />
            )}
            <Bar dataKey="sold" name="Pieces sold" fill={SOLD} radius={[4, 4, 0, 0]} maxBarSize={22} {...chartAnim(0)} />
            <Line {...SOLID_LINE} dataKey="stock" name="Stock on hand at month end" stroke={STOCK} dot={sayingDots(STOCK, { key: 'stock', every: true })} activeDot={lineHoverDot} connectNulls={false} {...chartAnim(1)} />
            <Line {...COMPARISON_LINE} dataKey="rule" name={`SSM's rule (${LABEL_SALES})`} stroke={RULE} dot={solidDots(RULE, 'rule')} activeDot={false} connectNulls={false} {...chartAnim(2)} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="pieces-strip">
        <span className="cell-label">Against SSM&apos;s rule ({LABEL_SALES}), counted product by product (pieces: k = thousand, M = million)</span>
        {/* A month not yet loaded has an empty cell, not "n/s": nothing was recorded because nothing is loaded yet. */}
        <div className="pieces-strip-row is-above">{points.map((p) => <span key={p.period} title={notLoaded(p) ? `${p.label}: not yet loaded` : p.rule_reason ? `${p.label}: ${NO_SALES}` : undefined}>{notLoaded(p) ? '' : p.above_rule != null ? `+${qty(p.above_rule)}` : p.rule_reason ? 'n/s' : '—'}</span>)}</div>
        <div className="pieces-strip-row is-below">{points.map((p) => <span key={p.period} title={notLoaded(p) ? `${p.label}: not yet loaded` : p.rule_reason ? `${p.label}: ${NO_SALES}` : undefined}>{notLoaded(p) ? '' : p.below_rule != null ? `−${qty(p.below_rule)}` : p.rule_reason ? 'n/s' : '—'}</span>)}</div>
        <span className="pieces-strip-note">One product&apos;s extra stock never hides another&apos;s shortfall.
          {noSalesMonths.length > 0 && ` n/s: ${noSalesMonths.map((p) => p.label).join(', ')}: ${NO_SALES}, so there is no rule value (counted stock only).`}
          {recon && ` In ${last.label}, above minus below differs from stock minus the rule by ${recon.products} counted products outside this set: ${pcs(recon.pieces)} pcs.`}
        </span>
      </div>
      <div className="legend pieces-legend">
        <span><i style={{ background: SOLD }} />Pieces sold</span>
        {hasYearEarlier && <span><i style={{ background: SOLD_BEFORE }} />Pieces sold, a year earlier</span>}
        <span><LineKey color={STOCK} marker="ring" />Stock on hand at month end</span>
        {/* Adviser A3 ("near the line is the goal"), kept here since the three read-the-line boxes went (2026-12-03). */}
        <span><LineKey color={RULE} dash marker="solid" />SSM&apos;s {series.policy_weeks}-week rule (aim: stock near this line)</span>
        {ahead.length > 0 && <span><i style={{ background: '#F1F5F9', boxShadow: 'inset 0 0 0 1px #CBD5E1' }} />Not yet loaded</span>}
      </div>
      {points.some((p) => p.partial) && (
        <p className="pieces-foot">Partial count: {points.filter((p) => p.partial).map((p) => partialCountText(p.label, p.partial)).join(' · ')}.</p>
      )}
      <HowMeasured>
        <p>Pieces sold: each month&apos;s net pieces (sales minus returns), Unilever products. Stock on hand: the month-end count in pieces; a product missing from the count reads 0, as the plan reads it. A month with no count has no stock point.</p>
        <p>SSM&apos;s rule: {series.rule_basis} Products counted: {series.products_basis} ({series.products?.toLocaleString()} products).</p>
        <p>Pieces = the selling unit SSM records; sizes differ by product. Above the line is cash held in stock (unless there is a reason, such as stocking up before December); below it, less than {series.policy_weeks} weeks of sales on hand. This line is SSM&apos;s rule on each month&apos;s own sales. The Could run out tile measures against safety stock and the More than needed tile against the plan&apos;s need, so a product can be below this line without being below its safety stock.</p>
        {caveat && <p>Stock and sales come from different places: {caveat}.</p>}
      </HowMeasured>
    </Card>
  );
};

// ── How far off is each product? (adviser A1, A3, A7) ───────────────────────
// `countLabel`: the stock count the plan reads (its opening count), named on the card so it is never mistaken for
// the range-end count the Summary's "Could run out" tile reads. `planLabel` ('Mar 2026', from the plan's own cycle) and
// `countOn` (the day, or the month, of that count) and `countFlag` make the one line over the bars (2026-12-03).
// The sort words of the mockup, in place of the Changes card's "Rises / Drops" (2026-12-03, adviser principle 3:
// nothing on this card rises or drops over time).
const GAP_SORTS = [
  { key: 'size', label: 'Biggest gap first' },
  { key: 'up', label: 'Most above' },
  { key: 'down', label: 'Most short' },
];
// The bars' own three orders, so the "See all" list opens in the order the card shows.
const GAP_ORDER = {
  size: (a, b) => Math.abs(b) - Math.abs(a),
  up: (a, b) => b - a,
  down: (a, b) => a - b,
};
const signedGapPcs = (v) => (v == null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${pcs(Math.abs(v))} pcs`);
// "See all" (2026-12-04, Audrey's screenshot; adviser 2026-10-02: the products behind a figure one click away): every
// product of the view in one table, its words matching the card's view. Status, in the screenshot's words.
// Each status as a shared badge (Maica, 2026-12-04, HOW FAR OFF STATUS TAGS), on the rows and in the list.
const GAP_STATUS = {
  plan: {
    more_than_needed: { label: 'Above requirement', tone: 'info' },
    below_required: { label: 'Below requirement', tone: 'warning' },
    could_run_out: { label: 'Below safety stock', tone: 'critical' },
  },
  rule: {
    above_rule: { label: 'Above the rule', tone: 'info' },
    below_rule: { label: 'Below the rule', tone: 'warning' },
    at_rule: { label: 'At the rule', tone: 'neutral' },
  },
};
const gapStatus = (row, byPlan) => GAP_STATUS[byPlan ? 'plan' : 'rule'][byPlan ? row.status : row.status_rule] || null;
// Fixed column shares (the product column takes the rest), the class centred and the status read from the left, so the
// figures line up down every page (2026-12-04, Audrey: "everything aligned and even").
// The rule's name with its weeks from the API (policy_weeks); without them, no number is written in (2026-12-05, audit UI-1).
const ruleWords = (weeks) => (weeks != null ? `SSM’s ${weeks}-week rule` : 'SSM’s weeks-of-stock rule');
const gapColumns = (byPlan, policyWeeks) => [
  { key: 'class', label: 'ABC class', width: '10%', align: 'center', render: (r) => (r.class ? `Class ${r.class}` : '—') },
  {
    key: 'on_hand',
    label: 'On hand',
    width: '12%',
    // Adviser F6 (2026-11-09): a product missing from the count is marked, in red, where its 0 is shown; on its own
    // line under the 0, so the figure stays in line with the others.
    render: (r) => (r.in_count === false
      ? <>{pcs(r.on_hand)} pcs<span className="at-risk-cell-note">not in count</span></>
      : `${pcs(r.on_hand)} pcs`),
  },
  byPlan
    ? { key: 'need', label: 'Required on hand', sub: 'forecast + target', width: '15%', render: (r) => `${pcs(r.need)} pcs` }
    : { key: 'rule', label: ruleWords(policyWeeks), sub: LABEL_FORECAST, width: '15%', render: (r) => `${pcs(r.rule)} pcs` },
  { key: 'gap', label: 'Difference', width: '12%', render: (r) => signedGapPcs(byPlan ? r.gap_plan : r.gap_rule) },
  {
    key: 'status', label: 'Status', width: '15%', align: 'left',
    render: (r) => {
      const status = gapStatus(r, byPlan);
      return status ? <StatusBadge tone={status.tone}>{status.label}</StatusBadge> : '—';
    },
  },
];
export const HowFarOffCard = ({ gaps, policyWeeks = null, caveat = null, countLabel = null, planLabel = null, countOn = null, countFlag = null }) => {
  const [against, setAgainst] = useState('plan');
  // Held here, not in the bars, so the "See all" list follows the sort on screen.
  const [sort, setSort] = useState('size');
  const [listOpen, setListOpen] = useState(false);
  if (!gaps?.available) return <Unavailable title="How far off is each product?" reason="No order plan for this scope." />;
  const byPlan = against === 'plan';
  // The colour is read on the same baseline as the gap (Yuan, 2026-12-02): against the plan, above / below the required
  // on hand (forecast + target), red below safety stock; against the rule, above / below the rule. So a negative gap
  // never takes the "more than needed" colour.
  const STATUS_TONE = { more_than_needed: 'over', below_required: 'low', could_run_out: 'out' };
  const RULE_TONE = { above_rule: 'over', below_rule: 'low', at_rule: null };
  const viewRows = byPlan ? gaps.by_plan : gaps.by_rule;
  const rows = viewRows.map((r) => {
    const gap = byPlan ? r.gap_plan : r.gap_rule;
    const need = byPlan ? r.need : r.rule;
    const tone = byPlan ? STATUS_TONE[r.status] : RULE_TONE[r.status_rule] ?? null;
    const cls = r.class && ['A', 'B', 'C'].includes(r.class) ? r.class : null;
    const status = gapStatus(r, byPlan);
    return {
      // The mockup's rows (2026-12-03): the ABC class as a coloured badge before the name; on hand and the baseline
      // on a second line under it, each figure labelled (adviser principle 3, "of what?"); the gap alone on the
      // right, in its bar's colour. The words stay the card's own: "required", not the mockup's undefined "need".
      key: r.sku_id, name: r.product_name || r.sku_id, value: gap, tone,
      tag: r.class || null, tagTone: cls ? `abc-${cls.toLowerCase()}` : null, tagTitle: r.class ? `Class ${r.class}` : null,
      detail: (
        <>
          {status && <><StatusBadge tone={status.tone}>{status.label}</StatusBadge>{' '}</>}
          on hand {pcs(r.on_hand)} · {byPlan ? 'required' : 'rule'} {pcs(need)}
          {/* Adviser F6 (2026-11-09): a product missing from the count is marked, in red, where its 0 is shown. */}
          {r.in_count === false && <span className="diverging-detail-alert"> · not in the count · read as 0</span>}
        </>
      ),
    };
  });
  // The mockup's headline (2026-11-30): the figure large and bold, its sentence beside it. "N of M products" names
  // what the count is out of (2026-12-03, adviser principle 3: "of what?").
  const ledeNum = `${pcs(byPlan ? gaps.more_than_needed.pieces : gaps.above_rule.pieces)} pcs`;
  const lede = byPlan
    ? <>above the required on hand in <strong>{gaps.more_than_needed.products} of {viewRows.length} products</strong> · {gaps.could_run_out.products} products are {pcs(gaps.could_run_out.pieces_short)} pcs short of safety stock</>
    : <>more than SSM&apos;s rule ({LABEL_FORECAST}) asks in <strong>{gaps.above_rule.products} of {viewRows.length} products</strong> · {gaps.below_rule.products} products hold {pcs(gaps.below_rule.pieces)} pcs less than it asks</>;
  // One line over the bars (2026-12-03, adviser principle 2, narrative first): which plan, that it is fixed, which count.
  const planLine = [`${planLabel ? `${planLabel} plan` : 'Current plan'} · fixed, does not follow the range`,
    countOn ? `on the ${countOn} count` : null, countOn && countFlag ? countFlag : null].filter(Boolean).join(' · ');
  return (
    <Card
      title="How far off is each product?"
      controls={(
        <span className="pieces-pills" role="group" aria-label="Measured against">
          <span className="view-by-label">Measured against</span>
          {[['plan', 'The plan’s need'], ['rule', ruleWords(policyWeeks)]].map(([k, label]) => (
            <button key={k} type="button" className={`pieces-pill${against === k ? ' is-on' : ''}`} aria-pressed={against === k} onClick={() => setAgainst(k)}>{label}</button>
          ))}
        </span>
      )}
    >
      <CardLede num={ledeNum}>{lede}</CardLede>
      <p className="pieces-foot">{planLine}</p>
      <DivergingBars
        items={rows}
        format={(v) => `${v >= 0 ? '+' : '−'}${pcs(Math.abs(v))}`}
        stacked
        // 0 where the rows on screen put it, one scale for both sides (2026-12-03, Kelvin: "the graphs look too short",
        // "so much white space"): the pieces above the line far exceed the pieces short, so a centred 0, or one scale
        // for all 108 rows, left most of the track empty and made the shortages unreadable in "Most short". Each view's
        // scale is labelled under the bars (adviser principles 1 and 3).
        zeroAt="data"
        scaleTo="shown"
        sorts={GAP_SORTS}
        sortLabel="Show"
        sort={sort}
        onSortChange={setSort}
        onSeeAll={() => setListOpen(true)}
        // Bars grow out from 0 on every sort and plan / rule switch (2026-12-03, Kelvin); short, and off for reduced motion.
        animate
        animateKey={against}
        // The unit and the baseline's definition on the chart itself (adviser principles 1 and 3); one word for each
        // baseline across the headline, rows, axis and legend: "required on hand" and "SSM's rule".
        axisLabel={byPlan ? 'Pieces against required on hand (forecast + target)' : `Pieces against ${ruleWords(policyWeeks)} (${LABEL_FORECAST})`}
        preview={10}
        // "Below the required on hand", not the mockup's "Running low (below target)": elsewhere Running low means
        // below target stock (Reference Guide, Reorder), and this bar's baseline is forecast + target (adviser H2).
        legend={byPlan ? [
          { tone: 'over', label: 'More than needed (above forecast + target)' },
          { tone: 'low', label: 'Below the required on hand' },
          { tone: 'out', label: 'Could run out (below safety stock)' },
        ] : [
          // The headline's own words, so the legend and the headline say the same thing.
          { tone: 'over', label: `More than SSM’s rule (${LABEL_FORECAST}) asks` },
          { tone: 'low', label: `Less than SSM’s rule (${LABEL_FORECAST}) asks` },
        ]}
        ariaLabel={`Each product's stock against ${byPlan ? "the plan's need" : "SSM's rule"}, in pieces`}
      />
      <HowMeasured>
        <p>Required on hand is each product&apos;s own need in the current plan: this month&apos;s forecast plus its target stock (safety stock and the rest of the target). Each bar is on hand minus that. More than needed: above it. Could run out: below safety stock.</p>
        <p>Against SSM&apos;s rule, each bar is on hand minus {LABEL_FORECAST} for that product. Stock is the plan&apos;s own count; a product missing from the count reads 0.</p>
        <p>The coloured letter before each product is its ABC class (A: the top sellers), not a category. Under each product: its stock on hand and the line it is measured against, in pieces.</p>
        <p>Colours follow the same baseline as the bar: against the plan, blue above the required on hand, amber below it, red below safety stock; against the rule, blue above the rule, amber below it. The gap figure takes its bar&apos;s colour.</p>
        <p>Products: {gaps.product_set || `the ${gaps.products} products in the current plan.`}</p>
        {countLabel && <p>On hand: {countLabel}.</p>}
        <p>{gaps.basis}</p>
        {caveat && <p>Stock and sales come from different places: {caveat}.</p>}
      </HowMeasured>
      <ProductListModal
        isOpen={listOpen}
        onClose={() => setListOpen(false)}
        title={`All ${viewRows.length.toLocaleString()} products`}
        subtitle={planLine}
        columns={gapColumns(byPlan, policyWeeks)}
        rows={[...viewRows].sort((a, b) => GAP_ORDER[sort](byPlan ? a.gap_plan : a.gap_rule, byPlan ? b.gap_plan : b.gap_rule))}
        pageSize={10}
        footnote={byPlan
          ? 'Difference = on hand − required on hand (this month’s forecast + target). Products missing from the count are treated as having 0 stock.'
          : `Difference = on hand − ${ruleWords(policyWeeks)} (${LABEL_FORECAST}). Products missing from the count are treated as having 0 stock.`}
      />
    </Card>
  );
};

// ── How fast is stock moving? (adviser A2 option b, A3, A5, A6) ─────────────
// Compact summary values come from the served series; question-mark tips retain the formulas, caveats, count reasons,
// and comparison context. The chart keeps its labelled bands, flagged-month markers, and existing range behavior.
// Title and tag restored 2026-12-05 night (Audrey): the adviser asked for weeks of cover as a separate speed measure
// beside the pieces story (A2 option b, A7); 3176d22 had renamed the card "Weeks of cover" and dropped the tag.
const COVER_MISSING = {
  not_loaded: 'not in this view (a "Compare with" that includes year-over-year shows it)',
  no_count: 'no stock count that month',
  no_sales: NO_SALES,
};
const signedWeeks = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`;

// The two sides of SSM's rule as shaded, labelled bands (2026-12-03, Kelvin, replacing an up / down triangle on each
// month: ▲ reads as "went up", while above the rule is the side A3 calls not optimized). A month's side is read from
// its place in a band, the band's words and its colour together, never colour alone. The words match How far off.
const COVER_BANDS = {
  // Not the tiles' names (2026-12-05 night, audit AN-1): "Could run out" is below safety stock and "Money tied up" is above
  // the plan's need; against SSM's 3-week rule the same two ideas read "may run short" and "cash held in stock".
  above: { label: 'More than SSM’s rule asks: cash held in stock', fill: '#EEF3FA', ink: '#1E4E8C' },
  below: { label: 'Less than SSM’s rule asks: may run short', fill: '#FDF1F0', ink: '#B42318' },
};
// The grey dot sayingDots draws on a month whose count is flagged unusual, for the legend.
const FlagKey = () => (
  <svg className="pieces-line-key" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
    <circle cx="7" cy="7" r="4.5" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="2" />
  </svg>
);

// `heading`: off inside the weeks-of-cover toggle, whose label already names the chart and its month.
export const ProductCoverDistribution = ({ detail, loading = false, error = null, heading = true }) => {
  if (loading) return <p className="pieces-foot" role="status">Loading product weeks of cover…</p>;
  if (error) return <p className="pieces-foot pieces-formula-missing" role="alert">Could not load product weeks of cover: {error}</p>;
  const reason = detail?.blocked_reason || detail?.cover_blocked_reason;
  if (reason) return <p className="pieces-foot">{reason}</p>;

  const policyWeeks = detail?.policy_weeks;
  const items = Array.isArray(detail?.items) ? detail.items : [];
  const usable = items.filter((item) => typeof item.weeks_of_cover === 'number'
    && Number.isFinite(item.weeks_of_cover) && item.weeks_of_cover >= 0);
  if (!(typeof policyWeeks === 'number' && Number.isFinite(policyWeeks) && policyWeeks > 0) || usable.length === 0) {
    return <p className="pieces-foot">No products have measurable weeks of cover for this stock count.</p>;
  }

  const step = policyWeeks / 3;
  const formatWeeks = (value) => Number.isInteger(value) ? String(value) : value.toFixed(1);
  const bins = Array.from({ length: 6 }, (_, index) => {
    const lower = index * step;
    const upper = (index + 1) * step;
    const count = usable.filter((item) => item.weeks_of_cover >= lower
      && (index === 5 || item.weeks_of_cover < upper)).length;
    return {
      label: index === 5 ? `≥${formatWeeks(lower)}` : `${formatWeeks(lower)}–<${formatWeeks(upper)}`,
      count,
      // Both sides of the rule carry meaning (adviser 2026-11-29, A3): below it could run out, above it ties up money.
      // The bins split exactly at the rule (step = rule ÷ 3), so every bin is on one side; colours are COVER_BANDS'.
      side: lower >= policyWeeks ? 'above' : 'below',
    };
  });
  const maxCount = Math.max(1, ...bins.map((bin) => bin.count));
  const unusableItems = items.filter((item) => !usable.includes(item));
  const noSale = unusableItems.filter((item) => item.no_sale_in_window).length;
  const noPieces = unusableItems.length - noSale;
  const periodLabel = detail.count_period ? monthOf(detail.count_period) : 'selected count';
  const binDescription = bins.map((bin) => `${bin.label} weeks: ${bin.count} products`).join('; ');
  const generatedSales = detail.generated_sales_month || detail.rests_on_generated_sales
    || detail.practice_copy?.generated_months?.includes(detail.count_period);
  const salesStatusUnknown = detail.practice_copy?.generated_months === null;

  return (
    <section
      className={`fast-cover-distribution${heading ? '' : ' is-bare'}`}
      {...(heading ? { 'aria-labelledby': 'product-cover-distribution-title' } : { 'aria-label': `Weeks of cover across products, ${periodLabel}` })}
    >
      {(heading || generatedSales || salesStatusUnknown) && (
        <div className="fast-cover-heading">
          {heading && <h3 id="product-cover-distribution-title">Weeks of cover across products</h3>}
          {heading && <span>{periodLabel}</span>}
          {generatedSales && <StatusBadge tone="warning">Sample data</StatusBadge>}
          {!generatedSales && salesStatusUnknown && <StatusBadge tone="warning">Data status unknown</StatusBadge>}
        </div>
      )}
      <div
        className="fast-cover-chart"
        role="img"
        aria-label={`Weeks of cover for ${usable.length} products in ${periodLabel}; dashed line marks SSM's ${policyWeeks}-week rule; ${binDescription}.`}
      >
        {/* Axis titles on both axes, naming the unit (2026-12-04; adviser 2026-11-29 principle 1, 2026-10-02 axis rule). */}
        <span className="fast-cover-axis-y" aria-hidden="true">Products</span>
        <div className="fast-cover-rule" aria-hidden="true">
          <span>SSM&apos;s {policyWeeks}-week rule</span>
        </div>
        <div className="fast-cover-bars" aria-hidden="true">
          {bins.map((bin) => (
            <div className="fast-cover-column" key={bin.label} title={`${bin.label} weeks: ${bin.count} products`}>
              <span className="fast-cover-count" style={{ bottom: `${(bin.count / maxCount) * 100}%` }}>{bin.count}</span>
              <i
                className={`fast-cover-bar is-${bin.side}${bin.count === 0 ? ' is-empty' : ''}`}
                style={{ height: `${(bin.count / maxCount) * 100}%`, background: COVER_BANDS[bin.side].ink }}
              />
            </div>
          ))}
        </div>
        <div className="fast-cover-labels" aria-hidden="true">
          {bins.map((bin) => <span key={bin.label}>{bin.label}</span>)}
        </div>
      </div>
      <p className="fast-cover-axis-x" aria-hidden="true">Weeks of cover (stock on hand ÷ pieces sold per week)</p>
      <div className="fast-cover-legend">
        {['below', 'above'].map((side) => (
          <span key={side}><i style={{ background: COVER_BANDS[side].ink }} aria-hidden="true" />{COVER_BANDS[side].label}</span>
        ))}
      </div>
      <p className="pieces-foot">
        {usable.length} of {items.length} counted products have usable cover.
        {noSale > 0 ? ` ${noSale} ${noSale === 1 ? 'product' : 'products'} sold nothing in ${periodLabel}, so ${noSale === 1 ? 'its' : 'their'} weeks of cover cannot be worked out.` : ''}
        {noPieces > 0 ? ` ${noPieces} ${noPieces === 1 ? 'product has' : 'products have'} no pieces recorded in the count.` : ''}
      </p>
    </section>
  );
};

export const HowFastCard = ({
  series, caveat = null, earlier = [], productDetail = null, productDetailLoading = false, productDetailError = null,
}) => {
  // Dec 7 #1.1: the two stacked charts share hover (called before any early return, as hooks must be).
  const syncId = useId();
  if (!series?.available) return null;
  const w = series.policy_weeks;
  // The count before the range's first month (served), so the first month has an average stock too.
  const before = series.count_before_range || null;
  const all = series.points.map((p, i, arr) => {
    const weekly = p.sold ? weeklyFromSales(p.sold, p.period) : null;
    const previousCount = i > 0 ? arr[i - 1] : before;
    const prevStock = previousCount?.stock ?? null;
    const prevLabel = previousCount?.label ?? null;
    const flaggedCounts = [
      p.unusual || p.partial ? { label: p.label, reason: p.unusual || p.partial } : null,
      previousCount?.unusual || previousCount?.partial
        ? { label: previousCount.label, reason: previousCount.unusual || previousCount.partial } : null,
    ].filter(Boolean);
    const cover = coverWeeks(p.stock, weekly);
    return {
      ...p, weekly, prevLabel, cover, status: coverStatus(cover, w),
      prevStock,
      avgStock: p.stock != null && prevStock != null && flaggedCounts.length === 0
        ? (p.stock + prevStock) / 2 : null,
      turnoverFlaggedCounts: flaggedCounts,
    };
  });
  // Drawn up to the last month with a value: a later month with only a count, or only sales, stretched the axis over
  // nothing (an empty Mar 2026 on 2026-12-03). Missing months inside the range stay as gaps.
  const lastDrawn = all.reduce((k, p, i) => (p.cover != null ? i : k), -1);
  const points = all.slice(0, lastDrawn + 1);
  // The headline is the range's last month with sales (D1), flagged or not.
  const head = [...all].reverse().find((p) => p.sold != null) || null;
  const last = head && head.cover != null ? head : null;
  if (!head) return null;
  if (!last) {
    return (
      <Card title="How fast is stock moving?" tag="Supporting: speed, not amount">
        <p className="dashboard-empty-note">{head.label}: {head.stock == null ? 'no stock count for this month' : NO_SALES}, so weeks of cover cannot be worked out.</p>
      </Card>
    );
  }
  // Turnover (A6: times, and days to sell out) for one month, from its two counts; null when either is missing or flagged.
  const turnoverAt = (p) => {
    if (!p?.avgStock || !p.sold) return null;
    const t = p.sold / p.avgStock;
    const text = t.toFixed(2);
    const days = Math.round(weeksInMonth(p.period) * 7);
    return { label: p.label, sold: p.sold, avgStock: p.avgStock, text, times: text === '1.00' ? 'time' : 'times', days, daysOfStock: days / t };
  };
  const turnover = turnoverAt(last);
  const flagged = points.filter((p) => (p.unusual || p.partial) && p.cover != null);
  const turnoverBlockedBy = last.turnoverFlaggedCounts || [];
  // Keep the reason available in the nearby tooltip without repeating it in the compact card face.
  const reasonOf = (text) => String(text).replace(/\.\s*$/, '');
  const flagNote = last.unusual || last.partial ? reasonOf(last.unusual || last.partial) : null;
  const turnoverMissingReason = turnoverBlockedBy.length
    ? `Not worked out for ${last.label}: turnover averages two counts, and ${turnoverBlockedBy.map((count) => (count.label === last.label && flagNote
      ? `the ${count.label} count is flagged (why: above)`
      : `the ${count.label} count is flagged: ${reasonOf(count.reason)}`)).join('; ')}.`
    : last.stock == null || last.prevStock == null
      ? `No stock count for ${last.prevLabel || monthOf(monthsBack(last.period, 1))}, the month before, so turnover cannot be worked out.`
      : 'Average stock is zero, so turnover cannot be worked out.';
  const cleanTurnover = turnover ? null
    : turnoverAt([...all].reverse().find((p) => p.period < last.period && turnoverAt(p)));
  const ruleDays = Math.round(w * 7);

  // The comparisons use the existing series and, for the year-ago month, the comparison request.
  const known = new Map();
  (earlier || []).forEach((p) => { if (p?.period) known.set(p.period, p); });
  series.points.forEach((p) => known.set(p.period, p));
  const coverAt = (period) => {
    const p = known.get(period);
    const label = p?.label || monthOf(period);
    if (!p) return { period, label, missing: 'not_loaded' };
    if (p.stock == null) return { period, label, missing: 'no_count' };
    const cover = coverWeeks(p.stock, p.sold ? weeklyFromSales(p.sold, period) : null);
    if (cover == null) return { period, label, missing: 'no_sales' };
    return { period, label, cover, unusual: p.unusual || null, partial: p.partial || null };
  };
  const lastReliable = [...points].reverse().find((p) => (
    p.period < last.period && p.cover != null && !p.unusual && !p.partial
  )) || null;
  const yearAgo = coverAt(monthsBack(last.period, 12));
  const lastReliableChange = lastReliable ? coverChange(last.cover, lastReliable.cover, w) : null;
  const yearAgoChange = yearAgo.cover == null ? null : coverChange(last.cover, yearAgo.cover, w);
  const summaryStatus = (p) => {
    if (!p) return 'No earlier reliable month';
    if (p.cover == null) return 'Unavailable';
    if (p.unusual || p.partial) return 'Count flagged';
    const status = p.status || coverStatus(p.cover, w);
    return status === 'on' ? 'On the rule' : `${weeksFromRule(p.cover, w).toFixed(1)} wk ${status}`;
  };
  const statusWords = (p) => (p.status === 'on' ? `on the rule (${w} weeks)` : `${weeksFromRule(p.cover, w).toFixed(1)} weeks ${p.status} the rule`);
  const changeText = (change, label) => {
    if (!change) return null;
    if (change.delta === 0) return `No change vs ${label}`;
    return `${signedWeeks(change.delta)} wk vs ${label}`;
  };
  const displayTurnover = turnover || cleanTurnover;
  const turnoverIsOlder = displayTurnover && displayTurnover.label !== last.label;

  // The rule's label sits on the side of the line away from the last month's marker, so the two never overlap.
  const lastPoint = points[points.length - 1];
  const rulePosition = lastPoint?.status === 'above' ? 'insideBottomRight' : 'insideTopRight';
  // The axis top, worked out here so the band above the rule can reach it (a band with no upper edge runs to 0).
  const axisTop = Math.max(Math.ceil(Math.max(0, ...points.map((p) => p.cover ?? 0))), w + 1);
  const tip = ({ active, payload }) => {
    if (!active || !payload?.length) return null;
    const p = payload[0].payload;
    if (p.cover == null) {
      return (
        <div className="pieces-tip">
          <strong>{p.label}</strong>
          <p className="pieces-tip-note">{p.stock == null ? 'No stock count this month' : `${NO_SALES[0].toUpperCase()}${NO_SALES.slice(1)}`}, so no weeks of cover.</p>
        </div>
      );
    }
    return (
      <div className="pieces-tip">
        <strong>{p.label}</strong>
        <span>Weeks of cover <b>{p.cover.toFixed(1)} weeks</b></span>
        <span>Stock on hand <b>{pcs(p.stock)} pcs</b></span>
        <span>Pieces sold per week <b>{pcs(p.weekly)}</b></span>
        <p className="pieces-tip-note">
          {p.status === 'above' && `${statusWords(p)}: cash held in stock`}
          {p.status === 'below' && `${statusWords(p)}: may run short`}
          {p.status === 'on' && `On the rule (${w} weeks)`}
        </p>
        {(p.unusual || p.partial) && <p className="pieces-tip-note pieces-tip-warn">Count flagged: {p.unusual || p.partial}</p>}
      </div>
    );
  };

  const summaryCards = [
    {
      key: 'latest',
      label: `${last.label} · latest`,
      value: last.cover.toFixed(1),
      unit: 'wk',
      status: summaryStatus(last),
      note: lastReliableChange
        ? changeText(lastReliableChange, lastReliable.label)
        : 'No earlier reliable month',
      flagged: Boolean(last.unusual || last.partial),
      tipLabel: `Weeks of cover for ${last.label}`,
      detail: (
        <>
          {flagNote && <span className="chart-tip-line">Count flagged: {flagNote}. Treat this month&apos;s cover as provisional.</span>}
          {lastReliableChange && <span className="chart-tip-line">{flagNote ? 'If the latest flagged count is right: ' : ''}Compared with {lastReliable.label}: {CHANGE_WORDS[lastReliableChange.direction]}.</span>}
          <span className="chart-tip-line">Near the SSM rule is the goal; a higher cover figure is not automatically better.</span>
          <span className="chart-tip-line">Whole-principal totals: one product&apos;s extra stock can offset another&apos;s shortfall.</span>
        </>
      ),
    },
    {
      key: 'reliable',
      label: lastReliable ? `${lastReliable.label} · last reliable` : 'Last reliable month',
      value: lastReliable ? lastReliable.cover.toFixed(1) : '—',
      unit: lastReliable ? 'wk' : '',
      status: summaryStatus(lastReliable),
      note: lastReliable ? 'Latest earlier unflagged month' : null,
      tipLabel: 'Last reliable month',
      detail: <span className="chart-tip-line">The most recent earlier month with a usable count and no unusual or partial-count flag.</span>,
    },
    {
      key: 'year-ago',
      label: `${yearAgo.label} · a year ago`,
      value: yearAgo.cover == null ? '—' : yearAgo.cover.toFixed(1),
      unit: yearAgo.cover == null ? '' : 'wk',
      status: yearAgo.cover == null ? 'Not in this view' : summaryStatus(yearAgo),
      note: yearAgoChange ? changeText(yearAgoChange, 'last year') : null,
      flagged: Boolean(yearAgo.unusual || yearAgo.partial),
      tipLabel: `Same month last year · ${yearAgo.label}`,
      detail: (
        <span className="chart-tip-line">
          {yearAgo.cover == null
            ? `Same month last year ${yearAgo.label}: ${COVER_MISSING[yearAgo.missing] || 'not in this view'}.`
            : `${flagNote || yearAgo.unusual || yearAgo.partial ? 'Comparison uses a flagged count. ' : ''}Compared with ${yearAgo.label}, the same calendar month one year earlier${yearAgoChange ? `: ${CHANGE_WORDS[yearAgoChange.direction]}.` : '.'}`}
        </span>
      ),
    },
    {
      key: 'rule',
      label: 'SSM rule',
      value: `${w}`,
      unit: 'wk',
      status: 'Aim: stock near this line',
      note: `${ruleDays} days`,
      tipLabel: 'SSM stock rule',
      detail: <span className="chart-tip-line">SSM&apos;s rule is to keep about {w} weeks of sales in stock. The dashed line marks that level.</span>,
    },
  ];
  // Dec 7 #1.1: the reality panel's pieces axis (round steps, from the served stock and the computed weekly sales) and tip.
  const realityTicks = pieceTicks(points.flatMap((p) => [p.stock, p.weekly]));
  const realityTip = ({ active, payload }) => {
    if (!active || !payload?.length) return null;
    const p = payload[0].payload;
    return (
      <div className="pieces-tip">
        <strong>{p.label}</strong>
        <span>Stock on hand <b>{p.stock == null ? 'no count' : `${pcs(p.stock)} pcs`}</b></span>
        <span>Pieces sold per week <b>{p.weekly == null ? '—' : `${pcs(p.weekly)} pcs`}</b></span>
        {p.sold != null && <p className="pieces-tip-note">{pcs(p.sold)} pcs sold in {p.label} ÷ {(weeksInMonth(p.period)).toFixed(2)} weeks</p>}
        {(p.unusual || p.partial) && <p className="pieces-tip-note pieces-tip-warn">Count flagged: {p.unusual || p.partial}</p>}
      </div>
    );
  };
  const realitySummary = `Stock on hand at month end and pieces sold per week (each month's average), by month, ${points[0].label} to ${lastPoint.label}.`;
  const chartSummary = `Weeks of cover by month, ${points[0].label} to ${lastPoint.label}, against SSM's ${w}-week rule. `
    + `Shaded above the rule: ${COVER_BANDS.above.label}. Shaded below it: ${COVER_BANDS.below.label}.`;
  return (
    <Card title="How fast is stock moving?" tag="Supporting: speed, not amount" className="is-fast">
      <p className="fast-subtitle">How long current stock lasts at the current sales pace</p>
      <div className="fast-summary-grid">
        {summaryCards.map((item) => (
          <div className="fast-summary-card" key={item.key}>
            <div className="fast-summary-label">
              <span>{item.label}</span>
              <InfoTip label={item.tipLabel} size={13}>{item.detail}</InfoTip>
            </div>
            <div className="fast-summary-value">
              {item.value}{item.unit && <small>{item.unit}</small>}
            </div>
            <div className={`fast-summary-status${item.flagged ? ' is-flagged' : ''}`}>{item.status}</div>
            {item.note && <div className="fast-summary-note">{item.note}</div>}
          </div>
        ))}
      </div>
      <div className="fast-layout">
        <div className="fast-chart">
          {/* Dec 7 #1.1 (Sir Catubag): "Pakita nyo doon sa taas muna yung reality, meaning ito ang stocks on hand… And
              then this is the weekly sales… hindi overlay… pagpatungin ninyo sa ilalim ito". The reality first: stock on
              hand and pieces sold per week, the two inputs of the weeks below; then the outcome, weeks of cover, stacked
              under it on the same month slots (scale="band", same axis width), hovered together (syncId). Weekly sales
              is each month's pieces ÷ (days in the month ÷ 7): sales are recorded by month, so it is that month's
              average per week, not a week-by-week count. */}
          <span className="pieces-axis">Stock on hand and pieces sold per week · {shortRange(points[0].period, lastPoint.period)}</span>
          <p className="visually-hidden">{realitySummary}</p>
          <div className="fast-reality-plot">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={points} syncId={syncId} margin={{ top: 12, right: 12, bottom: 4, left: 0 }}>
                <CartesianGrid {...GRID_PROPS} stroke="#E9EDF3" />
                <XAxis dataKey="period" scale="band" hide padding={{ left: 14, right: 14 }} />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  ticks={realityTicks || undefined}
                  domain={realityTicks ? [0, realityTicks[realityTicks.length - 1]] : [0, 'auto']}
                  tickFormatter={pieceTick}
                  tick={AXIS_TICK}
                  width={FAST_AXIS_WIDTH}
                  label={{ value: 'Pieces', angle: -90, position: 'insideLeft', textAnchor: 'middle', fontSize: 11, fontWeight: 600, fill: CHART_COLORS.axisLabel }}
                />
                <Tooltip content={realityTip} cursor={{ fill: 'rgba(91,95,239,0.06)' }} />
                <Bar dataKey="weekly" name="Pieces sold per week" fill={SOLD} radius={[4, 4, 0, 0]} maxBarSize={22} {...chartAnim(0)} />
                <Line {...SOLID_LINE} dataKey="stock" name="Stock on hand at month end" stroke={STOCK} dot={sayingDots(STOCK, { key: 'stock', every: true })} activeDot={lineHoverDot} connectNulls={false} {...chartAnim(1)} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="legend pieces-legend">
            <span><i style={{ background: SOLD }} />Pieces sold per week (the month&apos;s average)</span>
            <span><LineKey color={STOCK} marker="ring" />Stock on hand at month end</span>
          </div>
          <span className="pieces-axis fast-outcome-title">Weeks of cover · {shortRange(points[0].period, lastPoint.period)}</span>
          <p className="visually-hidden">{chartSummary}</p>
          <div className="fast-chart-plot">
            <div className="fast-chart-fill">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={points} syncId={syncId} margin={{ top: 12, right: 12, bottom: 4, left: 0 }}>
                  <CartesianGrid {...GRID_PROPS} stroke="#E9EDF3" />
                  <XAxis
                    dataKey="period"
                    scale="band"
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                    tickFormatter={monthName}
                    minTickGap={16}
                    padding={{ left: 14, right: 14 }}
                    tick={<MonthTick fill="#64748B" fontSize={11.5} />}
                    height={40 + MONTH_TICK_EXTRA_HEIGHT}
                    label={{ value: 'Month', position: 'insideBottom', offset: 0, fontSize: 11, fontWeight: 600, fill: CHART_COLORS.axisLabel }}
                  />
                  <YAxis
                    tickFormatter={(v) => `${v} wk`}
                    tickLine={false}
                    axisLine={false}
                    width={FAST_AXIS_WIDTH}
                    tick={AXIS_TICK}
                    allowDecimals={false}
                    domain={[0, axisTop]}
                    label={{ value: 'Weeks', angle: -90, position: 'insideLeft', textAnchor: 'middle', fontSize: 11, fontWeight: 600, fill: CHART_COLORS.axisLabel }}
                  />
                  <Tooltip content={tip} cursor={{ stroke: '#CBD5E1', strokeWidth: 1 }} />
                  {/* Above the rule to the top of the axis, and 0 to the rule; each labelled on the left, away from the
                      rule's own label on the right (rulePosition). */}
                  {[['above', w, axisTop, 'insideTopLeft'], ['below', 0, w, 'insideBottomLeft']].map(([side, y1, y2, position]) => (
                    <ReferenceArea
                      key={side}
                      y1={y1}
                      y2={y2}
                      fill={COVER_BANDS[side].fill}
                      fillOpacity={1}
                      stroke="none"
                      zIndex={ZONE_Z_INDEX}
                      ifOverflow="hidden"
                      label={{ value: COVER_BANDS[side].label.toUpperCase(), position, offset: 6, fontSize: 10.5, fontWeight: 700, letterSpacing: 0.8, fill: COVER_BANDS[side].ink }}
                    />
                  ))}
                  <ReferenceLine y={w} stroke={RULE} strokeWidth={1.5} strokeDasharray="5 4" label={{ value: `SSM's rule · ${w} weeks`, position: rulePosition, fontSize: 11, fontWeight: 700, fill: RULE }} />
                  {/* The line's dots as on Category Trends (its last month, a month standing alone), grey on a flagged count. */}
                  <Line {...SOLID_LINE} dataKey="cover" name="Weeks of cover" stroke={SOLD} dot={sayingDots(SOLD, { key: 'cover' })} activeDot={lineHoverDot} connectNulls={false} {...chartAnim(0)} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="legend pieces-legend">
            <span><LineKey color={SOLD} />Weeks of cover</span>
            {flagged.length > 0 && <span><FlagKey />Count flagged ({flagged.map((p) => p.label).join(', ')})</span>}
            <span><LineKey color={RULE} dash />SSM&apos;s {w}-week rule (aim: stock near this line)</span>
          </div>
        </div>
        <div className="pieces-formulas fast-formulas">
          <div>
            <div className="fast-formula-heading">
              <span className="cell-label">How it&apos;s worked out</span>
              <InfoTip label="How weeks of cover are calculated" size={13}>
                <span className="chart-tip-line">Weeks of cover = stock on hand at month end ÷ pieces sold per week. Weekly sales = monthly sales ÷ (days in that month ÷ 7).</span>
                {caveat && <span className="chart-tip-line">Stock and sales come from different places: {caveat}.</span>}
              </InfoTip>
            </div>
            <code>Stock on hand ÷ weekly sales</code>
            <span>{last.label}: {pcs(last.stock)} ÷ {pcs(last.weekly)} = <b>{last.cover.toFixed(1)} wk</b></span>
          </div>
          <div>
            <div className="fast-formula-heading">
              <span className="cell-label">Days of stock{displayTurnover ? ` · ${displayTurnover.label}${turnoverIsOlder ? ' · last reliable' : ''}` : ''}</span>
              <InfoTip label="How days of stock are calculated" size={13}>
                <span className="chart-tip-line">Turnover = monthly pieces sold ÷ the average of this month&apos;s and the prior month&apos;s closing stock. Days of stock = days in that month ÷ turnover.</span>
                {displayTurnover && (
                  <span className="chart-tip-line">
                    {displayTurnover.label}: {pcs(displayTurnover.sold)} ÷ {pcs(displayTurnover.avgStock)} = {displayTurnover.text} {displayTurnover.times}; {displayTurnover.days} days ÷ {displayTurnover.text} = {Math.round(displayTurnover.daysOfStock)} days.
                  </span>
                )}
                {!turnover && <span className="chart-tip-line">{turnoverMissingReason}</span>}
              </InfoTip>
            </div>
            <strong className="fast-days-value">
              {displayTurnover ? `${Math.round(displayTurnover.daysOfStock)} days` : '—'}
            </strong>
            <span className="fast-formula-context">
              {displayTurnover
                ? `SSM rule: ${ruleDays} days${turnoverIsOlder ? ` · ${last.label} not used` : ''}`
                : 'No reliable count pair'}
            </span>
          </div>
        </div>
      </div>
      <HowMeasured label={`Weeks of cover across products${productDetail?.count_period ? ` · ${monthOf(productDetail.count_period)}` : ''}`}>
        <ProductCoverDistribution detail={productDetail} loading={productDetailLoading} error={productDetailError} heading={false} />
      </HowMeasured>
    </Card>
  );
};

const signedPcs = (value) => (value == null ? '—' : `${value > 0 ? '+' : ''}${pcs(value)} pcs`);

const StockBridgeWaterfall = ({
  bridge, title, generated = false, onPreview = null, onPreviewEnd = null, onExpand = null,
}) => {
  const opening = bridge.opening_stock;
  const receipts = bridge.implied_receipts;
  const sold = bridge.pieces_sold;
  const closing = bridge.closing_stock;
  const afterReceipts = opening + receipts;
  const afterSales = afterReceipts - sold;
  const maxValue = Math.max(opening, afterReceipts, afterSales, closing, 1) * 1.12;
  const top = 24;
  const bottom = 158;
  const plotHeight = bottom - top;
  const y = (value) => bottom - (value / maxValue) * plotHeight;
  const x = [92, 224, 356, 488];
  const barWidth = 52;
  const bars = [
    { key: 'opening', label: 'Opening stock', base: 0, end: opening, color: '#3478B8', amount: opening },
    // Worked out, not recorded (closing − opening + sold): drawn pale and dashed so it never reads as a measured bar.
    {
      key: 'receipts', label: 'Receipts (worked out)', base: Math.min(opening, afterReceipts), end: Math.max(opening, afterReceipts),
      color: receipts >= 0 ? '#3A8D68' : '#C45151', amount: receipts, workedOut: true,
    },
    {
      key: 'sold', label: 'Pieces sold', base: Math.min(afterReceipts, afterSales), end: Math.max(afterReceipts, afterSales),
      color: sold >= 0 ? '#C45151' : '#3A8D68', amount: -sold,
    },
    { key: 'closing', label: 'Closing stock', base: 0, end: closing, color: '#3478B8', amount: closing },
  ];
  const running = [opening, afterReceipts, afterSales];
  const hatchId = `stock-bridge-hatch-${useId().replace(/:/g, '')}`;

  return (
    <div className={`stock-bridge-waterfall${onExpand ? ' is-expandable' : ''}`}>
      {onExpand && (
        <button
          type="button"
          className="stock-bridge-expand"
          onMouseEnter={onPreview}
          onMouseLeave={onPreviewEnd}
          onFocus={onPreview}
          onBlur={onPreviewEnd}
          onClick={onExpand}
          aria-label={`Preview full view (click to keep open): ${title}`}
          title="Hover to preview; click to keep open"
        >
          <Maximize2 size={14} aria-hidden="true" />
        </button>
      )}
      <div className="stock-bridge-waterfall-plot">
        <svg viewBox="0 0 620 208" role="img" aria-label={title}>
          <title>{title}</title>
          <defs>
            <pattern id={hatchId} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="7" height="7" fill="#FFFFFF" fillOpacity="0.24" />
              <rect width="2" height="7" fill="#27364B" fillOpacity="0.55" />
            </pattern>
          </defs>
          {[0, 0.5, 1].map((fraction) => {
            const value = maxValue * fraction;
            const yAt = y(value);
            return (
              <g key={fraction}>
                <line x1="62" x2="568" y1={yAt} y2={yAt} className="stock-bridge-gridline" />
                <text x="54" y={yAt + 4} textAnchor="end" className="stock-bridge-tick">{pcs(value)}</text>
              </g>
            );
          })}
          <text x="8" y="17" className="stock-bridge-axis-title">Pieces</text>
          {running.map((value, index) => (
            <line
              key={`connector-${index}`}
              x1={x[index] + barWidth}
              x2={x[index + 1]}
              y1={y(value)}
              y2={y(value)}
              className="stock-bridge-connector"
            />
          ))}
          {bars.map((bar, index) => {
            const barY = y(bar.end);
            const barBottom = y(bar.base);
            const height = Math.max(0, barBottom - barY);
            return (
              <g key={bar.key}>
                {height > 0 && (
                  <>
                    <rect
                      x={x[index]} y={barY} width={barWidth} height={height} rx="3" fill={bar.color}
                      {...(bar.workedOut ? { fillOpacity: 0.22, stroke: bar.color, strokeWidth: 1.5, strokeDasharray: '4 3' } : {})}
                    />
                    {generated && <rect x={x[index]} y={barY} width={barWidth} height={height} rx="3" fill={`url(#${hatchId})`} />}
                  </>
                )}
                <text x={x[index] + barWidth / 2} y={Math.max(14, barY - 5)} textAnchor="middle" className="stock-bridge-value">
                  {signedPcs(bar.amount)}
                </text>
                <text x={x[index] + barWidth / 2} y="180" textAnchor="middle" className="stock-bridge-label">{bar.label}</text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

// Audit AN-3 (2026-12-05): the two receipts figures count different products. The bridge adds every product sold that
// month, counted or not (backend/stock_bridge.py); the count check's estimate covers counted products only
// (derived_receipt_fact). Reading the count check from the bridge was tried the same night and undone: on the local copy
// it left 29 of 38 months blank (a sales row with a blank quantity blanks the bridge's month), against 37 with a figure.
const BRIDGE_VS_COUNT_CHECK = 'Pieces sold is every Unilever product sold that month, counted or not, so a product missing '
  + 'from the counts adds its sales to the receipts bar. The count check’s estimated receipts cover counted products only, '
  + 'so the two can differ.';

const StockBridgeFullView = ({ item, data }) => (
  <>
    {item.generated && (
      <p className="stock-bridge-sample-note">Sample-data sales are included for {item.sampleLabel}; the bars are hatched.</p>
    )}
    <StockBridgeWaterfall bridge={item.bridge} title={item.title} generated={item.generated} />
    <div className="stock-bridge-legend" aria-label="Chart legend">
      <span><i className="stock-bridge-key is-stock" />Opening and closing stock (counted)</span>
      <span><i className="stock-bridge-key is-receipt" />{data?.receipts_label || 'Receipts, worked out'}: closing − opening + sold</span>
      <span><i className="stock-bridge-key is-sales" />Pieces sold (recorded)</span>
      {item.generated && <span><i className="stock-bridge-key is-sample" />Generated sample sales</span>}
    </div>
    {data?.receipts_note && <p className="stock-bridge-note">{data.receipts_note}</p>}
    <p className="stock-bridge-note">{BRIDGE_VS_COUNT_CHECK}</p>
  </>
);

// ── Dec 7 #1.2 (Sir Catubag, Part 1 04:53–06:36): "Can we supplement it dun sa taas lang nito before the stock bridge?…
// wag yung ilagay yung top five, papiliin yung sila ng produkto… an entire year or six month period that has two
// overlapping lines. The one is the items in inventory. Tapos the another line is number of items sold per month…
// Kapag kinlick nila yung January, magbabago yung graph sa baba." One product at a time (Kelvin's drop-down, Class A
// first), its stock on hand and pieces sold per month as two lines over 6 or 12 months, and a click on a month opens that
// month's stock bridge below (#1.3). Every figure is Kelvin's GET /product-trend/products and /product-trend/{sku}
// (backend/product_trend.py); "All Unilever products" draws GET /dashboard/stock-bridge's own monthly totals. ──────
const PRODUCT_WINDOWS = [{ value: 12, label: 'Last 12 months' }, { value: 6, label: 'Last 6 months' }];
export const ALL_PRODUCTS = 'total';

const CLASS_GROUPS = [['A', 'Class A (top sellers)'], ['B', 'Class B'], ['C', 'Class C'], [null, 'Not classified']];

export const ProductStockMonthsCard = ({
  list = null, listError = null, trend = null, trendError = null, total = null, sku = null, onSku,
  windowMonths = 12, onWindowMonths, selectedPeriod = null, onSelectPeriod,
}) => {
  const productId = useId();
  const windowId = useId();
  if (list && !list.available) return null;
  const isTotal = sku === ALL_PRODUCTS;
  // A product with neither sales nor a stock count has nothing to draw, so it is not offered.
  const products = (list?.products || []).filter((o) => o.has_sales || o.has_stock);
  const reasons = trend?.reasons || {};
  const source = isTotal
    ? (total?.months || []).slice(-windowMonths).map((m) => ({ period: m.period, label: m.label, stock: m.closing_stock, pieces_sold: m.pieces_sold, generated_sales_month: m.generated_sales_month }))
    : (trend?.available ? trend.points : []).map((p) => ({
      period: p.month, label: p.label, stock: p.stock_pieces, pieces_sold: p.sold_pieces,
      stockWhy: p.stock_reason ? reasons[p.stock_reason] || p.stock_reason : null,
      soldWhy: p.sold_reason ? reasons[p.sold_reason] || p.sold_reason : null,
      notInCount: p.stock_reason === 'not_in_count', countDate: p.count_date,
    }));
  const shown = source;
  const name = isTotal ? 'All Unilever products' : trend?.product_name || trend?.sku_id || 'Product';
  const picked = shown.find((m) => m.period === selectedPeriod) ? selectedPeriod : null;
  const ticks = pieceTicks(shown.flatMap((m) => [m.stock, m.pieces_sold]));
  const loading = isTotal ? !total : (!trend && !trendError);
  const error = isTotal ? null : trendError || listError;
  const tip = ({ active, payload }) => {
    if (!active || !payload?.length) return null;
    const m = payload[0].payload;
    return (
      <div className="pieces-tip">
        <strong>{m.label}</strong>
        <span>Stock on hand <b>{m.stock == null ? 'no figure' : `${pcs(m.stock)} pcs`}</b></span>
        {m.stockWhy && <p className="pieces-tip-note">{m.stockWhy}</p>}
        <span>Pieces sold in the month <b>{m.pieces_sold == null ? 'no figure' : `${pcs(m.pieces_sold)} pcs`}</b></span>
        {m.soldWhy && <p className="pieces-tip-note">{m.soldWhy}</p>}
        {m.generated_sales_month && <p className="pieces-tip-note pieces-tip-warn">Generated sales: SSM has not sent this month.</p>}
        <p className="pieces-tip-note">Click to see {m.label}&apos;s stock bridge below.</p>
      </div>
    );
  };
  const pick = (state) => {
    const period = state?.activeLabel ?? state?.activePayload?.[0]?.payload?.period;
    if (period) onSelectPeriod?.(period);
  };
  const controls = (
    <div className="product-months-controls">
      <span className="view-by">
        <label htmlFor={productId} className="view-by-label">Product</label>
        <select id={productId} className="view-by-select product-months-select" value={sku ?? ''}
          onChange={(e) => onSku?.(e.target.value)}>
          <option value={ALL_PRODUCTS}>All Unilever products (total)</option>
          {CLASS_GROUPS.map(([cls, label]) => {
            const group = products.filter((o) => (o.abc_class ?? null) === cls);
            return group.length ? (
              <optgroup key={label} label={label}>
                {group.map((o) => <option key={o.sku_id} value={o.sku_id}>{o.product_name || o.sku_id}</option>)}
              </optgroup>
            ) : null;
          })}
        </select>
      </span>
      <span className="view-by">
        <label htmlFor={windowId} className="view-by-label">Period</label>
        <select id={windowId} className="view-by-select" value={windowMonths} onChange={(e) => onWindowMonths?.(Number(e.target.value))}>
          {PRODUCT_WINDOWS.map((w) => <option key={w.value} value={w.value}>{w.label}</option>)}
        </select>
      </span>
    </div>
  );
  return (
    <Card title="Stock on hand and pieces sold, by product" tag="Unilever · pieces" controls={controls} className="product-months-card">
      {loading && <p className="dashboard-empty-note" role="status">Loading the product&apos;s monthly stock and sales…</p>}
      {!loading && error && <p className="stock-bridge-error" role="alert">Could not load the monthly stock and sales: {error}</p>}
      {!loading && !error && !isTotal && trend && !trend.available && (
        <p className="dashboard-empty-note">{trend.reason || 'No stock count or sales for this product in these months.'}</p>
      )}
      {!loading && !error && shown.length > 0 && (
        <>
          <span className="pieces-axis">{name} · {shortRange(shown[0].period, shown[shown.length - 1].period)}{trend?.short_history && !isTotal ? ' · under 6 months of sales history' : ''}</span>
          <p className="visually-hidden">{`${name}: stock on hand and pieces sold per month, ${shown[0].label} to ${shown[shown.length - 1].label}. Click a month to show its stock bridge below.`}</p>
          <div className="product-months-plot">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={shown} margin={{ top: 12, right: 16, bottom: 4, left: 0 }} onClick={pick} style={{ cursor: 'pointer' }}>
                <CartesianGrid {...GRID_PROPS} stroke="#E9EDF3" />
                {picked && (
                  <ReferenceArea x1={picked} x2={picked} fill="#E8EEF9" fillOpacity={1} stroke="#94A3B8" strokeDasharray="3 3" zIndex={ZONE_Z_INDEX}
                    label={{ value: 'IN THE BRIDGE BELOW', position: 'insideTop', offset: 6, fontSize: 10, fontWeight: 700, letterSpacing: 0.6, fill: '#475569' }} />
                )}
                <XAxis dataKey="period" scale="band" axisLine={{ stroke: '#E2E8F0' }} tickLine={false} tickFormatter={monthName} minTickGap={12}
                  tick={<MonthTick fill="#64748B" fontSize={11.5} />} height={40 + MONTH_TICK_EXTRA_HEIGHT}
                  label={{ value: 'Month', position: 'insideBottom', offset: 0, fontSize: 11, fontWeight: 600, fill: CHART_COLORS.axisLabel }} />
                <YAxis axisLine={false} tickLine={false} ticks={ticks || undefined} domain={ticks ? [0, ticks[ticks.length - 1]] : [0, 'auto']}
                  tickFormatter={pieceTick} tick={AXIS_TICK} width={64}
                  label={{ value: 'Pieces', angle: -90, position: 'insideLeft', textAnchor: 'middle', fontSize: 11, fontWeight: 600, fill: CHART_COLORS.axisLabel }} />
                <Tooltip content={tip} cursor={{ fill: 'rgba(91,95,239,0.06)' }} />
                <Line {...SOLID_LINE} dataKey="stock" name="Stock on hand" stroke={STOCK} dot={sayingDots(STOCK, { key: 'stock', every: true })} activeDot={lineHoverDot} connectNulls={false} {...chartAnim(0)} />
                <Line {...SOLID_LINE} dataKey="pieces_sold" name="Pieces sold per month" stroke={SOLD} dot={sayingDots(SOLD, { key: 'pieces_sold', every: true })} activeDot={lineHoverDot} connectNulls={false} {...chartAnim(1)} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="legend pieces-legend">
            <span><LineKey color={STOCK} marker="ring" />Stock on hand</span>
            <span><LineKey color={SOLD} marker="ring" />Pieces sold per month</span>
            <span className="product-months-hint">Click a month to see its stock bridge below{picked ? ` (showing ${monthOf(picked)})` : ''}.</span>
          </div>
          {!isTotal && trend?.stock_basis && <p className="pieces-foot">{trend.stock_basis} {trend.sold_basis}</p>}
          {!isTotal && trend?.gap_note && <p className="pieces-foot">{trend.gap_note}</p>}
          {!isTotal && list?.abc?.period && <p className="pieces-foot">Products listed Class A first, by the ABC run of {monthOf(list.abc.period)}, then B, C and not classified.</p>}
        </>
      )}
    </Card>
  );
};

export const StockBridgeCard = ({
  data = null, loading = false, error = null,
  // Dec 7 #1.3: the month picked on the card above (ProductStockMonthsCard); without it the card keeps its own month.
  selectedPeriod: pickedPeriod = undefined, onSelectPeriod = null,
}) => {
  const months = data?.months || [];
  const [ownPeriod, setOwnPeriod] = useState(null);
  const selectedPeriod = pickedPeriod !== undefined ? pickedPeriod : ownPeriod;
  const setSelectedPeriod = onSelectPeriod || setOwnPeriod;
  // Dec 7 #1.3: a picked product's own bridge ("this will explain what's the movement for that specific month"): Kelvin's
  // GET /dashboard/stock-bridge?sku= answer carries `product`; without it the whole-principal bridge and its top products.
  const productView = data?.product || null;
  const [previewBridge, setPreviewBridge] = useState(null);
  const [expandedBridge, setExpandedBridge] = useState(null);
  const bridgeMonths = months;
  const selected = bridgeMonths.find((month) => month.period === selectedPeriod)
    || [...bridgeMonths].reverse().find((month) => month.available)
    || bridgeMonths[bridgeMonths.length - 1]
    || null;
  const productName = productView ? (productView.product_name || productView.sku_id) : null;
  const makeBridgeView = (bridge, title) => ({
    bridge,
    title,
    generated: selected?.generated_sales_month,
    sampleLabel: selected?.label,
  });
  const pinBridge = (item) => {
    setPreviewBridge(null);
    setExpandedBridge(item);
  };
  const selectedBridgeView = selected
    ? makeBridgeView(selected, `${selected.label} stock bridge${productName ? ` · ${productName}` : ''}`)
    : null;
  const controls = months.length > 0 ? (
    <label className="stock-bridge-month-select">
      <span>Month</span>
      <select value={selected?.period || ''} onChange={(event) => setSelectedPeriod(event.target.value)} aria-label="Stock bridge month">
        {bridgeMonths.map((month) => (
          <option key={month.period} value={month.period}>
            {month.label}{month.generated_sales_month ? ' · sample data' : ''}{!month.available ? ' · no bridge' : ''}
          </option>
        ))}
      </select>
    </label>
  ) : null;

  if (!loading && !error && data && !data.available) {
    return (
      <NeedsDataCard
        title="Stock bridge"
        shows="Each month's opening count, the receipts worked out from the counts and sales, the pieces sold and the closing count."
        reason={data.reason || 'The range has no month with both counts and sales.'}
      />
    );
  }

  return (
    <Card title="Stock bridge" tag={productName ? `${productName} · pieces` : 'Unilever · pieces'} controls={controls} className="stock-bridge-card">
      {loading && <p className="dashboard-empty-note" role="status">Loading monthly stock bridge…</p>}
      {!loading && error && <p className="stock-bridge-error" role="alert">Could not load stock bridge: {error}</p>}
      {!loading && !error && data?.available && selected && (
        <>
          {!selected.available ? (
            <p className="dashboard-empty-note" role="status">{selected.reason}</p>
          ) : (
            <>
              {selected.generated_sales_month && (
                <p className="stock-bridge-sample-note">Sample-data sales are included for {selected.label}; the bars are hatched.</p>
              )}
              <StockBridgeWaterfall
                bridge={selected}
                title={selectedBridgeView.title}
                generated={selected.generated_sales_month}
                onPreview={() => setPreviewBridge(selectedBridgeView)}
                onPreviewEnd={() => setPreviewBridge(null)}
                onExpand={() => pinBridge(selectedBridgeView)}
              />
              <div className="stock-bridge-legend" aria-label="Chart legend">
                <span><i className="stock-bridge-key is-stock" />Opening and closing stock (counted)</span>
                <span><i className="stock-bridge-key is-receipt" />{data.receipts_label || 'Receipts, worked out'}: closing − opening + sold</span>
                <span><i className="stock-bridge-key is-sales" />Pieces sold (recorded)</span>
                {selected.generated_sales_month && <span><i className="stock-bridge-key is-sample" />Generated sample sales</span>}
              </div>
              <p className="stock-bridge-note">{data.receipts_note}</p>
              {!productView && <p className="stock-bridge-note">{BRIDGE_VS_COUNT_CHECK}</p>}
              {productView && (selected.opening_not_in_count || selected.closing_not_in_count) && (
                <p className="stock-bridge-note">
                  {selected.opening_not_in_count && selected.closing_not_in_count
                    ? 'Neither the opening nor the closing count listed this product, so it reads 0 on hand at both, as the plan reads it.'
                    : `The ${selected.opening_not_in_count ? 'opening' : 'closing'} count did not list this product, so it reads 0 on hand there, as the plan reads it.`}
                </p>
              )}
              {!productView && (
              <section className="stock-bridge-products" aria-labelledby="stock-bridge-products-title">
                <div className="stock-bridge-products-heading">
                  <h5 id="stock-bridge-products-title">Top products by stock change</h5>
                  <p>{data.product_ranking_basis}</p>
                </div>
                {selected.top_products?.length ? (
                  <div className="stock-bridge-product-grid">
                    {selected.top_products.map((product) => {
                      const title = `${product.sku_id || 'Product'} ${selected.label} stock bridge`;
                      const item = makeBridgeView(product, title);
                      return (
                        <article key={product.product_key} className="stock-bridge-product">
                          <h6>{product.sku_id || 'Product'}{product.product_name ? ` · ${product.product_name}` : ''}</h6>
                          <p className="stock-bridge-change">Stock change: {signedPcs(product.stock_change)}</p>
                          <StockBridgeWaterfall
                            bridge={product}
                            title={title}
                            generated={selected.generated_sales_month}
                            onPreview={() => setPreviewBridge(item)}
                            onPreviewEnd={() => setPreviewBridge(null)}
                            onExpand={() => pinBridge(item)}
                          />
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <p className="dashboard-empty-note">No products have both counts and a usable sales quantity for this month.</p>
                )}
              </section>
              )}
            </>
          )}
        </>
      )}
      {previewBridge && !expandedBridge && (
        <div className="stock-bridge-hover-preview" aria-hidden="true">
          <h3>{previewBridge.title}</h3>
          <StockBridgeFullView item={previewBridge} data={data} />
        </div>
      )}
      <Modal
        isOpen={Boolean(expandedBridge)}
        onClose={() => setExpandedBridge(null)}
        labelledBy="stock-bridge-expanded-title"
        overlayClassName="stock-bridge-modal-overlay"
        containerClassName="stock-bridge-modal"
      >
        {expandedBridge && (
          <>
            <header className="stock-bridge-modal-header">
              <div>
                <h2 id="stock-bridge-expanded-title">{expandedBridge.title}</h2>
                <p>Unilever · pieces</p>
              </div>
              <button type="button" className="stock-bridge-modal-close" onClick={() => setExpandedBridge(null)} aria-label="Close full view">
                <X size={18} aria-hidden="true" />
              </button>
            </header>
            <StockBridgeFullView item={expandedBridge} data={data} />
          </>
        )}
      </Modal>
    </Card>
  );
};

// ── "In pesos · What is that stock worth?": Money tied up, Stock with no sale ──
// The two cards read the same way (2026-12-03, Kelvin, on the adviser's comments of 2026-11-29 and 2 Oct): the value of
// inventory leads, so labelled (G1), with its pieces and products beside it (B2: pesos and quantity together;
// principle 3: "of what?"); one line names the period and the count; one table, the product's name first and its SKU
// code under it (2 Oct), pieces beside value; one line of method; the rest, the count's flag included, under How this
// is measured (principle 2, the story first; Audrey 2026-11-25: no long text under the graphs); "See all" on both (F1).
const WorthTable = ({ piecesLabel, rows }) => {
  const max = Math.max(...rows.map((r) => r.value ?? 0), 1);
  return (
    // is-wrap: product names wrap instead of being cut at 1366 px (the team's fix of 2026-12-03, carried into this table).
    <div className="pieces-table is-worth is-wrap">
      <span className="pieces-th">Product</span><span className="pieces-th is-num">{piecesLabel}</span><span className="pieces-th is-num">Value of inventory</span>
      {rows.map((r) => (
        <React.Fragment key={r.key}>
          <span className="pieces-table-name">
            <span title={r.name}>{r.name}</span>
            {r.detail && <small title={r.detail}>{r.detail}</small>}
            <i style={{ width: `${((r.value ?? 0) / max) * 100}%` }} className={`chart-grow-x ${r.muted ? 'is-muted' : r.rank <= 3 ? 'is-top' : 'is-rest'}`} />
          </span>
          <span className="is-num">{pcs(r.pieces)}</span>
          <span className="is-num"><b>{r.value != null ? formatCompactPesos(r.value) : '—'}</b></span>
        </React.Fragment>
      ))}
    </div>
  );
};

const VALUE_ESTIMATE = 'an estimate (SSM has not confirmed a cost per piece)';

// The list behind Money tied up's "See all": every valued product above its need (GET /dashboard plan_gaps.tied_up.items).
const TIED_COLUMNS = [
  { key: 'above', label: 'Pieces above', sub: 'on hand − the plan’s need', render: (r) => pcs(r.pieces_above) },
  { key: 'value', label: 'Value of inventory (₱)', sub: 'at last purchase price', render: (r) => (r.value == null ? '—' : formatCompactPesos(r.value)) },
  { key: 'on_hand', label: 'On hand (pcs)', render: (r) => pcs(r.on_hand) },
  { key: 'need', label: 'Plan’s need (pcs)', sub: 'forecast + target', render: (r) => pcs(r.need) },
];

// `planLabel` ("Mar 2026", from the plan's cycle), `countOn` (the count's day) and `countFlag` come from the Dashboard,
// the same three as How far off is each product?, so the two plan cards name one plan and one count.
export const TiedUpCard = ({ gaps, countLabel = null, planLabel = null, countOn = null, countFlag = null }) => {
  const [listOpen, setListOpen] = useState(false);
  const tied = gaps?.tied_up;
  if (!gaps?.available || tied?.total == null) {
    return <Unavailable title="Money tied up above the plan's need" reason="No priced stock above the plan's need for this scope." />;
  }
  const over = gaps.more_than_needed;
  const topPieceRows = [...(gaps.rows_all || [])]
    .filter((row) => row.gap_plan > 0)
    .sort((a, b) => b.gap_plan - a.gap_plan)
    .slice(0, 5);
  const topValueRows = (Array.isArray(tied.items) ? tied.items : tied.top || []).slice(0, 5);
  const pieceShare = over.pieces > 0 && topPieceRows.length > 0
    ? topPieceRows.reduce((total, row) => total + row.gap_plan, 0) / over.pieces * 100
    : null;
  const valueShare = tied.total > 0 && topValueRows.length > 0
    ? topValueRows.reduce((total, row) => total + row.value, 0) / tied.total * 100
    : null;
  const rows = [
    ...tied.top.map((r, i) => ({ key: r.sku_id, name: r.product_name || r.sku_id, detail: r.product_name ? r.sku_id : null, pieces: r.pieces_above, value: r.value, rank: i + 1 })),
    ...(tied.others?.products ? [{ key: 'others', name: `Others (${tied.others.products} products)`, pieces: tied.others.pieces, value: tied.others.value, muted: true }] : []),
  ];
  const plan = planLabel ? `${planLabel} plan` : 'Current plan';
  // The need's definition sits on this line, so the headline stays one line beside the other card's (tables level).
  const line = [`${plan} (need = forecast + target), does not follow the range`, countOn ? `on the ${countOn} count${countFlag ? ' (flagged)' : ''}` : null]
    .filter(Boolean).join(' · ');
  // Older backends serve the first five only; the list then stays off.
  const list = Array.isArray(tied.items) && tied.items.length > 0 ? tied.items : null;
  const unpriced = tied.unpriced_products > 0 ? ` ${tied.unpriced_products} products have no price in the count and are not valued.` : '';
  return (
    <Card title="Money tied up above the plan's need" className="is-worth">
      <CardLede num={formatCompactPesos(tied.total)}>
        value of inventory in <strong>{pcs(over.pieces)} pcs</strong> above the plan&apos;s need in{' '}
        <strong>{over.products} of {gaps.products} products</strong>
      </CardLede>
      <p className="pieces-foot">{line}</p>
      {(pieceShare != null || valueShare != null) && (
        <p className="stock-concentration-callout">
          {pieceShare != null && <>Top {topPieceRows.length} by pieces hold <strong>{pieceShare.toFixed(0)}%</strong> of excess pieces. </>}
          {valueShare != null && <>Top {topValueRows.length} by priced value hold <strong>{valueShare.toFixed(0)}%</strong> of valued excess.</>}
          {tied.unpriced_products > 0 && ` Value share excludes ${tied.unpriced_products} unpriced product${tied.unpriced_products === 1 ? '' : 's'}.`}
        </p>
      )}
      <WorthTable piecesLabel="Pieces above" rows={rows} />
      <p className="pieces-foot is-method">Value of inventory: pieces above × last purchase price, {VALUE_ESTIMATE}.{unpriced}</p>
      {list && (
        <button type="button" className="pieces-pill" onClick={() => setListOpen(true)}>See all {list.length.toLocaleString()} products</button>
      )}
      <HowMeasured>
        <p>The plan&apos;s need is each product&apos;s required on hand in the plan, as on How far off is each product?: this month&apos;s forecast plus its target stock (safety stock and the rest of the target). Pieces above = on hand − that need, for each product holding more; products holding less are not netted against them.</p>
        <p>Value of inventory = pieces above × the product&apos;s last purchase price in the same stock count, {VALUE_ESTIMATE}.</p>
        <p>Is it bad? Stock above the plan&apos;s need is money the plan would not use this month, even after the forecast sales and the target stock: capital tied up, unless a reason such as December demand or goods that keep justifies holding it.</p>
        <p>Products: the {over.products} of the {gaps.products} plan products holding more than their need.{unpriced} The plan is fixed for its month, so the range picker does not change this card.</p>
        {countLabel && <p>On hand and price: {countLabel}.</p>}
      </HowMeasured>
      {list && (
        <ProductListModal
          isOpen={listOpen}
          onClose={() => setListOpen(false)}
          title={`Money tied up above the plan's need: ${formatCompactPesos(tied.total)} in ${list.length.toLocaleString()} products`}
          lede="Value of inventory above each product's need"
          subtitle={`${line} · value at last purchase price, an estimate`}
          columns={TIED_COLUMNS}
          rows={list}
          footnote={`Most value first. Pieces above = on hand − the plan's need (this month's forecast + target stock).${unpriced}`}
        />
      )}
    </Card>
  );
};

// GET /dashboard idle_stock: products in the range-end count that sold nothing in the window before it.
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
  // Pieces in total, and the rest's, only when every product is in the served list with its pieces (otherwise the sum
  // would leave some out).
  const allListed = items.length === total;
  const totalPieces = allListed && items.every((r) => r.pieces != null) ? items.reduce((t, r) => t + r.pieces, 0) : null;
  const restPieces = allListed ? items.slice(top).reduce((t, r) => t + (r.pieces ?? 0), 0) : null;
  // Under the code, why it sits (principle 3, "why?"): it never sold, or the month it last sold.
  const why = (r) => (r.never_sold ? 'never sold' : r.last_sale_period ? `last sold ${monthOf(r.last_sale_period)}` : null);
  const rows = [
    ...shown.map((r, i) => ({
      key: r.sku_id || r.product_key, name: r.product_name || r.sku_id, pieces: r.pieces, value: r.pesos, rank: i + 1,
      detail: [r.product_name ? r.sku_id : null, why(r)].filter(Boolean).join(' · ') || null,
    })),
    ...(restProducts > 0 ? [{ key: 'others', name: `Others (${restProducts} products)`, pieces: restPieces, value: restPesos, muted: true }] : []),
  ];
  const windowText = idle.window_start && idle.window_end ? shortRange(idle.window_start, idle.window_end) : null;
  const countDay = idle.count_date
    ? new Date(`${idle.count_date}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : null;
  const countName = countDay ? `the ${countDay} count` : idle.count_period ? `the ${monthOf(idle.count_period)} count` : null;
  const line = [
    idle.never_sold > 0 ? `${idle.never_sold.toLocaleString()} of the ${total.toLocaleString()} never sold in the sales on record` : null,
    countName ? `on ${countName}${idle.unusual ? ' (flagged)' : ''}` : null,
  ].filter(Boolean).join(' · ');
  return (
    <Card title={title} className="is-worth">
      <CardLede num={formatCompactPesos(idle.pesos)}>
        {/* Its basis named in the headline (2026-12-03, adviser G1: "label it explicitly" as value of inventory, cost). */}
        value of inventory at last purchase price, in {totalPieces != null && <><strong>{pcs(totalPieces)} pcs</strong> of </>}
        <strong>{localeOrDash(total)} products</strong> that sold nothing{windowText ? ` in ${windowText}` : ''}
      </CardLede>
      {line && <p className="pieces-foot">{line}</p>}
      {scope && <p className="pieces-foot">{scope}</p>}
      <WorthTable piecesLabel="Pieces on hand" rows={rows} />
      <p className="pieces-foot is-method">Value of inventory: pieces on hand × last purchase price, the same basis as the card beside it, {VALUE_ESTIMATE}.</p>
      {onOpenList && (
        <button type="button" className="pieces-pill" onClick={onOpenList}>See all {localeOrDash(total)} products</button>
      )}
      <HowMeasured>
        <p>Products: every product in {countName || 'the stock count'} with no sale in the {idle.window_rule_months || 6} months before it{windowText ? ` (${windowText})` : ''}. Pieces on hand and value of inventory are that count&apos;s.</p>
        <p>Under each product: its SKU code, then &quot;never sold&quot; when no month of the sales on record has a sale of it, or the month it last sold.</p>
        <p>Is it bad? Stock that sold nothing in {idle.window_rule_months || 6} months is money that is not turning over.</p>
        {idle.unusual && <p>The count is flagged: {idle.unusual}</p>}
      </HowMeasured>
    </Card>
  );
};

// ── Forecast: each product's forecast (adviser D1, I1) ──────────────────────────────────────────────────────────────
// The table the card's "By product" button opens, under its headline (2026-12-03, Kelvin, from the mockup: the button
// moved from the foot of the details to the card's header). The served first rows, the rest as "Others", and the total.
export const ForecastByProductTable = ({ byProduct }) => {
  if (!byProduct?.available) return null;
  return (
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
  );
};

// ── Forecast: what moves the forecast (adviser D2) ────────────────────────────────────────────────────────────────
// The steps from the latest month's sales to the forecast, named by month (2026-12-03, Kelvin, from the mockup), the
// models' level with its change from those sales, and one line that says what drives the change (D2: "be ready to
// explain what drives the forecasted increase"). The three steps add up to the forecast (forecast_breakdown.movement);
// the changes are differences of those served figures.
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const fullMonth = (period) => (period ? MONTH_NAMES[Number(String(period).slice(5, 7)) - 1] || '' : '');
const signedStep = (v) => (v == null ? '—' : Math.round(v) === 0 ? '0' : signedQty(v));
export const ForecastDetails = ({ byProduct, movement, forecastPeriod = null, comparison = null }) => {
  if (!byProduct?.available) return null;
  const from = movement?.available ? movement.latest_month || null : null;
  const fromName = from ? fullMonth(from.period) || from.label : '';
  // The served label (PracticeBodyLabel: generated_sales_month) says when that month's sales are generated (2026-12-04).
  const fromGenerated = Boolean(from?.generated_sales_month);
  const toName = fullMonth(forecastPeriod);
  const levelChange = from?.pieces != null && movement.level != null ? movement.level - from.pieces : null;
  const totalChange = from?.pieces != null && movement.forecast != null ? movement.forecast - from.pieces : null;
  const steps = movement?.available ? [
    from ? { label: `${fromName}'s sales${fromGenerated ? ' (generated)' : ''}`, value: qty(from.pieces) } : null,
    { label: toName ? `Models' level for ${toName}` : "Models' level", value: qty(movement.level), change: levelChange },
    { label: 'Calendar adjustment', value: signedStep(movement.calendar) },
    { label: 'Fading and succession rules', value: signedStep(movement.rules) },
    { label: toName ? `${toName} forecast` : "Next month's forecast", value: qty(movement.forecast), strong: true },
  ].filter(Boolean) : [];
  const driver = totalChange != null && levelChange != null
    ? `From ${fromName}'s sales to ${toName ? `${toName}'s` : 'the'} forecast: ${signedStep(totalChange)} pieces `
      + `(${signedStep(levelChange)} from the models' level, ${signedStep(movement.calendar)} from the calendar adjustment, `
      + `${signedStep(movement.rules)} from fading and succession).`
      + (fromGenerated ? ` ${fromName}'s sales are generated: SSM has not sent that month.` : '')
    : null;
  return (
    <div className="pieces-forecast-details">
      {steps.length > 0 && (
        <div className="pieces-steps" aria-label="What moves the forecast">
          <span className="cell-label">What moves {toName ? `${toName}'s` : 'the'} forecast</span>
          <div className="pieces-steps-row">
            {steps.map((s, i) => (
              <React.Fragment key={s.label}>
                {i > 0 && <span className="pieces-step-arrow" aria-hidden="true">→</span>}
                <span className={`pieces-step${s.strong ? ' is-strong' : ''}`}>
                  {s.label} <b>{s.value}</b>
                  {s.change != null && <span className="pieces-step-change"> ({signedStep(s.change)})</span>}
                </span>
              </React.Fragment>
            ))}
          </div>
          {driver && <p className="pieces-foot pieces-steps-why">{driver}</p>}
        </div>
      )}
      <ModelMix mix={byProduct.model_mix} />
      <ModelComparison comparison={comparison} />
      <ForecastRecipe byProduct={byProduct} />
      <HowMeasured label="What the model reads, in words"><ForecastInputs /></HowMeasured>
    </div>
  );
};


// ── Could the extra stock spoil? (adviser 0:24:27 "risk, spoilage … anong produkto?", 0:26:14 "goods kung non-perishable")
// GET /dashboard shelf_life_risk: SSM sends no spoilage figure per product, so the risk is derived: the plan's products
// above SSM's rule, split by whether their goods expire (the team's grouping by category, stated on the card).
// `planLabel` is the plan's own cycle month (Dashboard lpCycleLabel), as the cards above it read it; the month was
// written into this line before (2026-12-04) and went stale when the next plan was run.
export const ShelfLifeCard = ({ risk, planLabel = null }) => {
  if (!risk?.available) return null;
  const { expiring, keeping } = risk;
  const unknown = risk.unknown || null;
  const visibleProducts = (risk.at_risk || []).slice(0, 5);
  const additionalProducts = Math.max(0, risk.at_risk_more || 0) + Math.max(0, (risk.at_risk || []).length - visibleProducts.length);
  return (
    <Card title="Could the extra stock spoil?" tag="Shelf life assumed from category">
      {/* Pieces first, pesos second (2026-12-04, adviser A1 and the mockup's card): the pieces above the rule, then their
          value at the last purchase price. */}
      <CardLede num={`${pcs(expiring.pieces)} pcs`}>
        above SSM&apos;s rule ({LABEL_FORECAST}) in <strong>{expiring.products} food products</strong>, which expire
        {expiring.value != null ? ` (${formatCompactPesos(expiring.value)} at the last purchase price)` : ''} ·
        {' '}{keeping.products} household, personal-care and fabric products are over the rule too
        ({pcs(keeping.pieces)} pcs{keeping.value != null ? `, ${formatCompactPesos(keeping.value)}` : ''}), with a longer shelf life
      </CardLede>
      <p className="pieces-foot">Products: {risk.product_set} {planLabel ? `${planLabel} plan` : 'Current plan'} · fixed.{unknown?.products > 0
        ? ` Unknown shelf life: ${unknown.products} products, ${unknown.value != null ? formatCompactPesos(unknown.value) : `${pcs(unknown.pieces)} pcs`} above the rule, not counted in either group.`
        : ' Unknown shelf life (not yet categorised): no plan product above the rule.'}</p>
      <InfoTip label="Shelf-life category assumptions" trigger="View category assumptions">
        <span className="chart-tip-line">
          Food, these goods expire: {risk.expiring_categories.join(', ') || 'none listed'}.
        </span>
        <span className="chart-tip-line">
          {/* The served list only, as for food above (2026-12-05, audit): no typed-in fallback. */}
          Longer shelf life: {(risk.keeping_categories || []).join(', ') || 'none listed'}. Stock above SSM&apos;s rule ({LABEL_FORECAST}) here is cash held in stock.
        </span>
        {unknown?.categories?.length > 0 && (
          <span className="chart-tip-line">Unknown shelf life: {unknown.categories.map(categoryName).join(', ')}.</span>
        )}
      </InfoTip>
      {visibleProducts.length > 0 && (
        <div className="pieces-table is-shelf">
          <span className="pieces-th">Food product</span><span className="pieces-th is-num">Weeks of cover</span>
          <span className="pieces-th is-num">Pieces above rule</span><span className="pieces-th is-num">Value</span>
          {visibleProducts.map((r) => (
            <React.Fragment key={r.sku_id}>
              <span className="pieces-table-name"><span title={r.product_name}>{r.product_name}</span><small>{categoryName(r.category)}</small></span>
              <span className="is-num"><b>{r.weeks_of_cover != null ? `${Number(r.weeks_of_cover).toFixed(1)} wk` : '—'}</b></span>
              <span className="is-num">{pcs(r.pieces_above_rule)}</span>
              <span className="is-num">{r.value_above_rule != null ? formatCompactPesos(r.value_above_rule) : '—'}</span>
            </React.Fragment>
          ))}
        </div>
      )}
      {additionalProducts > 0 && <p className="pieces-foot">Listed by value at risk, highest first. And {additionalProducts} more food products above the rule, with less value at risk.</p>}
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
export const OrderPlanInputs = ({ policyWeeks = null }) => (
  <div className="pieces-inputs">
    <span className="cell-label">What goes into the order plan</span>
    <ol>
      <li><b>This month&apos;s forecast</b> for each product, in pieces (the Forecast tab).</li>
      <li><b>Safety stock:</b> a buffer for a busy month, from how much the product&apos;s sales vary over the delivery lead time.</li>
      <li><b>Target stock:</b> the sales expected over the review period and the lead time, plus safety stock.</li>
      <li><b>Stock on hand</b> from the latest count; a product missing from the count reads 0.</li>
      <li><b>Limits:</b> the supplier allocation and the warehouse capacity (stated assumptions, not yet confirmed by SSM).</li>
      <li><b>{ruleWords(policyWeeks)}</b> as a check on the whole plan&apos;s stock.</li>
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

// ── How each model does against the 3-month average (adviser E3, decided 2026-12-03) ─────────────────────────────
// GET /dashboard portfolio_forecast.model_comparison: the pinned per-route table of docs/ACCURACY_AS_SERVED.md, served
// with its date (backend/model_comparison.py); nothing is computed here and it does not follow the date range. The
// 1 Sep 2026 bake-off of 17 models stays in Chapter 4 (figure g), not on this screen.
const METHOD_NAME = { ma3: '3-month average', tsb: 'TSB', xgb_ma3_avg: 'XGBoost + 3-month average' };
const ROUTE_NAME = { short: 'Short history', medium: 'Medium history', long: 'Long history' };
const MA3_ALONE = '#9ADBE2';
const pct2 = (v) => (v == null ? '—' : `${v.toFixed(2)}%`);
const dayOf = (iso) => (iso ? `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}, ${iso.slice(0, 4)}` : '');
export const ModelComparison = ({ comparison }) => {
  if (!comparison) return null;
  const title = <span className="viz-title">How each model does against the 3-month average</span>;
  if (!comparison.available) return <div className="viz-block">{title}<p className="pieces-foot">{comparison.blocked_reason}</p></div>;
  // The all-products figures (comparison.all) are on the card's Test error box above (2026-12-03, Kelvin, from the
  // mockup), so this block opens with the routes and does not say them twice.
  const { routes, whole_window: w } = comparison;
  const max = Math.max(...routes.flatMap((r) => [r.miss_used_pct, r.miss_ma3_pct]), 1);
  return (
    <div className="viz-block">
      {title}
      <span className="pieces-axis">Miss, % of pieces sold · lower is better</span>
      <div className="viz-compare" role="list">
        {routes.map((r) => {
          const ma3Only = r.models.length === 1 && r.models[0].method === 'ma3';
          const used = r.models.map((m) => METHOD_NAME[m.method] || m.method).join(', ');
          // Both labels say whether the calendar factor is in (2026-12-04): the model used is scored as the live forecast
          // runs it, with the factor; the 3-month average without it (docs/ACCURACY_AS_SERVED.md, the per-route table's
          // own note), so each gap holds the factor's effect too, and the labels must not credit it to the model.
          const bars = [
            { key: 'used', label: ma3Only ? '3-month average + calendar factor (used)' : `${used} + calendar factor (used)`, value: r.miss_used_pct,
              tone: MODEL_TONE[used] || '#5B5FEF', used: true },
            { key: 'ma3', label: '3-month average alone, no calendar factor', value: r.miss_ma3_pct, tone: MA3_ALONE },
          ];
          return (
            <div key={r.route} className="viz-compare-group" role="listitem">
              <span className="viz-compare-head"><b>{ROUTE_NAME[r.route] || r.route}</b> · {r.months_of_sales} months of sales · {r.products} products</span>
              {bars.map((b) => (
                <div key={b.key} className={`viz-compare-row${b.used ? ' is-used' : ''}`}>
                  <span className="viz-compare-name">{b.label}</span>
                  <span className="viz-compare-track"><span className="viz-compare-bar chart-grow-x" style={{ width: `${(b.value / max) * 100}%`, background: b.tone }} /></span>
                  <b className="viz-compare-value">{pct2(b.value)}</b>
                </div>
              ))}
              <span className="viz-compare-note">
                Passed the accuracy test (MASE under 1) in these tested months: {r.passes_used} of {r.products} with the model used · {r.passes_ma3} of {r.products} with the 3-month average
              </span>
            </div>
          );
        })}
      </div>
      {/* What the bars do not show (2026-12-04, adviser E3: the comparison as it is, not as it looks): part of each gap
          is the calendar factor, and the longer-history models are not served for a lower score
          (analytics/forecasting/router.py docstring: they tie with MA3 and are served because they use the full history). */}
      <p className="pieces-foot">
        Part of each gap is the calendar factor: the model used is scored with it, as the live forecast runs, and the 3-month average without it
        {w ? ' (the typical-product figures below also give the model used without it)' : ''}.
        {' '}TSB and the XGBoost + 3-month average are used for longer histories because they learn from each product&apos;s full history, not because they score lower.
      </p>
      {w && (
        <p className="pieces-foot">
          Over every month from {monthOf(w.start_period)} to {monthOf(w.end_period)} ({w.products} products, {w.product_months.toLocaleString()} product-months),
          the typical product&apos;s miss: <b>{pct2(w.median_miss_used_calendar_pct)}</b> with the model used as the live forecast runs it
          (calendar factor on), {pct2(w.median_miss_used_pct)} without the calendar factor, <b>{pct2(w.median_miss_ma3_pct)}</b> with the 3-month average.
        </p>
      )}
      <p className="pieces-foot">
        Computed {dayOf(comparison.computed_on)} on sales through {monthOf(comparison.sales_through)}, for that month&apos;s top sellers; it does not follow the date range.
        {' '}The forecast card&apos;s &quot;passed the accuracy check&quot; count is the same test run for the current plan, on its later sales and its own top sellers, so the two counts differ.
      </p>
      <HowMeasured>
        {comparison.source && <p>Source: {comparison.source}{comparison.code_version ? `, code version ${comparison.code_version}` : ''}.</p>}
        <p>Tested months: each product&apos;s last fifth of months was held back and forecast one month at a time, with the model it uses (calendar factor on, as the live forecast runs) and with the plain 3-month average on the same months.</p>
        <p>Miss (WAPE): the misses added up, ignoring direction, divided by the pieces sold in those months, over all of the group&apos;s products.</p>
        <p>Accuracy test (MASE): a product&apos;s average miss divided by its average month-to-month change in the months before the tested ones; under 1 passes. It is the plan&apos;s entry test.</p>
        <p>The model is picked by months of sales, not by this score: 3 to 11 months the 3-month average, 12 to 23 months TSB, 24 months or more the XGBoost + 3-month average.</p>
        {w && <p>The typical product over the whole window: every month from {monthOf(w.start_period)} to {monthOf(w.end_period)}, for the products that were top sellers (Tier A) the month before each one; the median of each product&apos;s own miss.</p>}
      </HowMeasured>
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
        <span className="viz-layer is-demand chart-grow-x" style={{ width: w(demand) }} />
        <span className="viz-layer is-ss chart-grow-x" style={{ width: w(ss) }} />
        <span className="viz-layer is-rest chart-grow-x" style={{ width: w(rest) }} />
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
export const OrderPlanExplainer = ({ rows = [], policyWeeks = null }) => (
  <>
    <OrderRecipe rows={rows} />
    <HowMeasured label="What goes into the order plan, in words"><OrderPlanInputs policyWeeks={policyWeeks} /></HowMeasured>
  </>
);
