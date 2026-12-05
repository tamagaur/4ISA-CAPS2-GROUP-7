// Dashboard cards on the data marts' range answers (DEC-36, 2026-10-04/05):
// idle stock, the forecast's miss against sales, and the products that
// entered or left Class A. Each figure states its period and its basis, and
// the products behind it are one click away (Technical Adviser, 2 Oct 2026:
// detail behind every aggregate). The figures are GET /dashboard's (or the
// range route's) as served; nothing here recomputes one.
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import SectionLede from './ui/SectionLede';
import { CardLede, DivergingBars, HowMeasured } from './ui/cardParts';
import ViewBySelect, { VIEW_BY } from './ui/ViewBySelect';
import { AlertTriangle, ArrowDown, ArrowRight, ArrowUp, X } from 'lucide-react';
import {
  Area, Bar, CartesianGrid, Cell, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import Modal from './Modal';
import Pagination from './Pagination';
import ProductName from './ProductName';
import InfoTip from './InfoTip';
import { ClassBadge } from './ui/StatusBadge';
import MonthTick, { MONTH_TICK_EXTRA_HEIGHT, monthName } from './MonthTick';
import { ChartTable, ChartViewToggle } from './ChartTable';
import { GRID_PROPS } from './ChartZoom';
import { pesoTicks } from '../utils/pesoTicks';
import { categoryLabel } from '../utils/categoryLabel';
import { UNCATEGORISED_NAME, UNCATEGORISED_TIP, isUncategorisedRow } from '../utils/categoryNames';
import { changeCause, excludedAheadRows, moveTag, netPiecesText as netPcs, pesoPrice, pickLead, skippedRowsText } from '../utils/changeHeadline';
import { changeTone } from '../utils/changeVerdict';
import { MISS_STATUS_LABEL, missStatus } from '../utils/forecastHighlights';
import { BAR_FADE_FLOOR, Fade } from './ui/ChartParts';
import { FORECAST_LINE, LINE_TYPE, LineShade, SHADE_ONLY, SOLID_LINE, endDot, lineHoverDot, useLineShadeId } from './ui/lineDesign';
import { getForecastAccuracy } from '../api/dashboard';
import { generatedMonthsNote } from '../utils/generatedMonths';
import { CALENDAR_HISTORY_NOTE, CALENDAR_METHOD_FALLBACK, calendarSignoffText } from '../utils/calendarAdjustment';
import { CHART_COLORS, COLORS } from '../theme/colors';
import { chartAnim } from '../theme/motion';
import { formatCompactPesos, isMissing, NOT_COLLECTED } from '../utils/formatters';
import { formatUnits } from '../utils/formatNumber';
import { formatCount, missShare } from '../utils/missTotals';
import { formatDate, formatMonth } from '../utils/formatDate';
import './AtRiskProductsModal.css';
import './PendingCards.css';
import './RangeCards.css';
import { localeOrDash } from '../utils/formatNumber';

const pct = (share) => (share == null ? '—' : `${(share * 100).toFixed(1)}%`);
// A missing change (null) prints the not-collected marker, never ₱0 (audit FE-4).
const signedPesos = (value) => (isMissing(value) ? NOT_COLLECTED : `${value >= 0 ? '+' : '−'}${formatCompactPesos(Math.abs(value))}`);

// A product list behind a card's figure, in the at-risk list's frame.
// columns: [{ key, label, sub, render(row) }]; the first column is the product.
// `pageSize` (optional, 2026-12-04, How far off's list): the rows in pages under the shared Pagination bar, inside
// the table's frame, with a rows-per-page choice; without it every row is listed, as before.
const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];
export const ProductListModal = ({
  isOpen, onClose, title, lede, subtitle, columns, rows, loading, error, footnote, onOpenProduct, openLabel,
  firstColumnLabel = 'Product', pageSize = null,
}) => {
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(pageSize);
  // Each opening starts on the first page.
  useEffect(() => {
    if (isOpen) setPage(1);
  }, [isOpen]);
  if (!isOpen) return null;
  const paged = Boolean(size) && rows.length > 0;
  const totalPages = paged ? Math.max(1, Math.ceil(rows.length / size)) : 1;
  const current = Math.min(page, totalPages);
  const shown = paged ? rows.slice((current - 1) * size, current * size) : rows;
  // Optional per column (2026-12-04, How far off's list): `width` fixes the column's share of the table, so every page
  // of the list lines up the same (the product column takes the rest); `align` 'center' or 'left' (numbers stay right),
  // for the heading and the cells alike.
  const fixed = columns.some((col) => col.width);
  const alignClass = (col) => (col.align ? `is-${col.align}` : undefined);
  const table = (
    <div className="at-risk-table-wrap" tabIndex={0}>
      <table className={`at-risk-table${fixed ? ' is-fixed' : ''}`}>
        {fixed && (
          <colgroup>
            <col />
            {columns.map((col) => <col key={col.key} style={col.width ? { width: col.width } : undefined} />)}
          </colgroup>
        )}
        <thead>
          <tr>
            <th scope="col" className="at-risk-col-product">{firstColumnLabel}</th>
            {columns.map((col) => (
              <th scope="col" key={col.key} className={alignClass(col)}>
                {col.label}
                {col.sub && <span className="at-risk-th-sub">{col.sub}</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((row) => (
            <tr key={row.sku_id || row.product_key || row.product_name}>
              <td className="at-risk-col-product">
                <ProductName
                  name={row.product_name}
                  code={row.sku_id}
                  onOpen={row.sku_id && onOpenProduct ? () => onOpenProduct(row.sku_id) : undefined}
                  openLabel={openLabel}
                />
              </td>
              {columns.map((col) => <td key={col.key} className={alignClass(col)}>{col.render(row)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  // Drawn at the top of the page, not inside the card (2026-12-04, Audrey): a card's entrance animation makes it the
  // box a fixed overlay is placed in, so the grey covered only that card. On the page, it covers the whole window.
  // A server render (the card tests) has no document, so the pop-up stays in place there.
  const dialog = (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      labelledBy="range-list-title"
      overlayClassName="at-risk-overlay"
      containerClassName={`at-risk-card${fixed ? ' is-wide' : ''}`}
    >
      <div className="at-risk-header">
        <div>
          <h3 id="range-list-title" className="at-risk-title">{title}</h3>
          {lede && <SectionLede>{lede}</SectionLede>}
          {subtitle && <p className="at-risk-subtitle">{subtitle}</p>}
        </div>
        <button type="button" className="at-risk-close" onClick={onClose} aria-label="Close">
          <X size={18} />
        </button>
      </div>
      {loading && <p className="range-list-status">Loading the list…</p>}
      {error && <p className="range-list-status" role="alert">{error}</p>}
      {!loading && !error && (paged ? (
        <div className="at-risk-paged">
          {table}
          <Pagination
            currentPage={current}
            totalPages={totalPages}
            totalItems={rows.length}
            pageSize={size}
            onPageChange={setPage}
            onPageSizeChange={(n) => { setSize(n); setPage(1); }}
            pageSizeOptions={PAGE_SIZE_OPTIONS}
            idPrefix="product-list"
          />
        </div>
      ) : table)}
      <div className="at-risk-footer">
        {footnote && <p className="at-risk-footnote">{footnote}</p>}
        <div className="at-risk-actions">
          <button type="button" className="at-risk-btn" onClick={onClose}>Close</button>
        </div>
      </div>
    </Modal>
  );
  return typeof document === 'undefined' ? dialog : createPortal(dialog, document.body);
};

// scope: the principals a figure covers when narrower than the page's filter
// ("Unilever only" under All principals), from the payload's coverage.
// leadVisible: the lead states the card's periods or count date, so it stays
// on the plain dashboard (Dashboard.css .keep-visible; Technical Adviser,
// 2 Oct 2026: every number with its period).
// `controls`: the header's top-right control (2026-11-30: the View by drop-down, adviser B2).
const CardShell = ({ title, lede, lead, leadVisible = false, scope, children, blocked, className = '', controls = null }) => (
  <div className={`chart-widget${className ? ` ${className}` : ''}${blocked ? ' chart-widget-empty' : ''}`}>
    <div className="chart-header card-head">
      <div className="chart-title-area">
        <h4>{title}</h4>
        {lede && <SectionLede>{lede}</SectionLede>}
        {lead && <p className={leadVisible ? 'keep-visible' : undefined}>{lead}</p>}
        {scope && <p className="chart-placeholder-note">{scope}</p>}
      </div>
      {controls}
    </div>
    {children}
  </div>
);

// Idle stock (GET /dashboard idle_stock): products in the range-end count
// that sold nothing in the window before it. Del Monte sells by category, so
// the backend says why no product can be shown unsold.
// How many idle products the card draws as bars before "Others" and the full list.
const IDLE_BARS = 5;

export const IdleStockCard = ({ idle, scope, onOpenList, prior = null, blockedNote = null }) => {
  if (!idle) return null;
  // Named for what it is, in plain words (2026-10-15).
  const title = idle.window_rule_months
    ? <span>Stock with <span className="title-accent">no sale</span> in {idle.window_rule_months} months</span>
    : <span><span className="title-accent">Idle</span> stock</span>;
  // The same measure at the comparison period's count ("how long has this
  // been happening?", the Technical Adviser, 2 Oct 2026). `prior` is the
  // idle_stock block of GET /dashboard for the date bar's "Compare with"
  // period; left out when that count is missing or is this same count.
  const priorUsable = prior && !prior.blocked_reason && prior.products != null
    && (prior.count_date || prior.count_period)
    && (prior.count_date !== idle.count_date || prior.count_period !== idle.count_period);
  const priorChange = priorUsable ? idle.products - prior.products : 0;
  // Two parts of one sentence, the first set in bold on the card.
  const priorLead = priorUsable
    ? `At the earlier stock count (${prior.count_date ? formatDate(prior.count_date) : formatMonth(prior.count_period)}):`
    : null;
  const priorRest = priorUsable
    ? `${localeOrDash(prior.products)} products${prior.pesos != null ? ` worth ${formatCompactPesos(prior.pesos)}` : ''}, `
      + (priorChange === 0 ? 'the same number as now.'
        : `${Math.abs(priorChange).toLocaleString()} ${priorChange < 0 ? 'more' : 'fewer'} than now.`)
    : null;
  const window = idle.window_start && idle.window_end
    ? `${formatMonth(idle.window_start)} – ${formatMonth(idle.window_end)}`
    : `the last ${idle.window_rule_months} months`;
  if (idle.blocked_reason) {
    return (
      <CardShell title={title} blocked className="dash-action-card idle-card">
        <p className="range-blocked">{blockedNote || idle.blocked_reason}</p>
      </CardShell>
    );
  }
  return (
    <CardShell
      title={title}
      scope={scope}
      className="dash-action-card idle-card"
    >
      {/* The finding first (2026-10-19): most of these products have never
          sold at all, which is the question for SSM (why were they bought?).
          One line since 2026-11-05. A product without a price is a gap in
          the sum, so it stays on the line. */}
      <CardLede num={idle.pesos != null ? formatCompactPesos(idle.pesos) : null}>
        sits in <strong>{localeOrDash(idle.products)} products</strong> that sold nothing in {window}
      </CardLede>
      {/* What to do with it (Technical Adviser, 2 Oct 2026: what to order,
          and what to do with stock that stopped selling). 2026-10-22. */}
      {/* The largest few by value (the payload's items, already sorted
          largest first): which products the money is in, before the list.
          Ranked from 01; the name first, then its SKU code and when it last
          sold on one muted line, the value at the right. */}
      {/* Ranked bars (2026-11-25 redesign): the largest few by value, the
          top three darker, then the rest of the served total as one "Others"
          line. Others is the served total less the named rows, shown only
          when every named row has a price (otherwise the sum would not hold). */}
      {idle.items?.length > 0 && (() => {
        const named = idle.items.slice(0, IDLE_BARS);
        const priced = named.filter((r) => r.pesos != null);
        const maxPesos = Math.max(...priced.map((r) => r.pesos), 1);
        const namedSum = priced.reduce((s, r) => s + r.pesos, 0);
        const othersCount = idle.products - named.length;
        const othersPesos = idle.pesos != null && priced.length === named.length ? idle.pesos - namedSum : null;
        return (
          <>
            <p className="range-list-title">Largest by stock value</p>
            <ol className="idle-bars">
              {named.map((r, i) => (
                <li key={r.product_key ?? r.sku_id} className="idle-bar-row">
                  <span className="idle-bar-name" title={`${r.product_name || r.sku_id}${r.never_sold ? ' · never sold' : r.last_sale_period ? ` · last sold ${formatMonth(r.last_sale_period)}` : ''}`}>
                    {r.product_name || r.sku_id}
                  </span>
                  <span className="idle-bar-track" aria-hidden="true">
                    {r.pesos != null && <span className={`idle-bar-fill${i < 3 ? ' is-top' : ''}`} style={{ display: 'block', width: `${(r.pesos / maxPesos) * 100}%` }} />}
                  </span>
                  <span className={`idle-bar-value${r.pesos == null ? ' is-missing' : ''}`}>
                    {r.pesos == null ? 'No price' : formatCompactPesos(r.pesos)}
                  </span>
                </li>
              ))}
              {othersCount > 0 && (
                <li className="idle-bar-row">
                  <span className="idle-bar-name">Others ({localeOrDash(othersCount)})</span>
                  <span className="range-note" style={{ margin: 0 }}>the rest of the list</span>
                  <span className="idle-bar-value">{othersPesos != null ? formatCompactPesos(othersPesos) : '—'}</span>
                </li>
              )}
            </ol>
          </>
        );
      })()}
      <HowMeasured>
        <p>
          Products in the stock count at the range&apos;s end that have no sales row in {window}
          {idle.window_rule_months ? ` (the ${idle.window_rule_months}-month rule)` : ''}, valued {idle.pesos_basis || 'at the last purchase price'}.
        </p>
        <p>
          The five largest are drawn; Others is the rest of the list. A product without a price is listed but left out of
          the sum.
        </p>
      </HowMeasured>
      {idle.products > 0 && (
        <div className="dash-card-footer">
          <button type="button" className="range-card-action" onClick={onOpenList}>
            See all {localeOrDash(idle.products)} products <ArrowRight size={14} aria-hidden="true" />
          </button>
        </div>
      )}
    </CardShell>
  );
};

export const IDLE_COLUMNS = [
  { key: 'pieces', label: 'Stock (pieces)', render: (r) => (r.pieces == null ? '—' : formatUnits(r.pieces)) },
  { key: 'pesos', label: 'Stock value (₱)', sub: 'at last purchase price', render: (r) => (r.pesos == null ? '—' : formatCompactPesos(r.pesos)) },
  { key: 'last', label: 'Last sale', render: (r) => (r.never_sold ? 'Never sold' : r.last_sale_period ? formatMonth(r.last_sale_period) : '—') },
];

// The lists behind the stock cards (GET /dashboard/stock-detail, 2026-10-19).
// Weeks of cover is the product's stock over its own average weekly sales;
// a product that sold nothing in those 12 months has no cover figure.
const weeksText = (r) => (r.weeks_of_cover != null ? `${r.weeks_of_cover.toFixed(1)} wks`
  : r.no_sale_in_window ? 'No sale in 12 months' : '—');
const pesosText = (v) => (v == null ? '—' : formatCompactPesos(v));
export const STOCK_VALUE_COLUMNS = [
  { key: 'pieces', label: 'Stock (pieces)', render: (r) => (r.pieces == null ? '—' : formatUnits(r.pieces)) },
  { key: 'pesos', label: 'Stock value (₱)', sub: 'at last purchase price', render: (r) => pesosText(r.pesos) },
  { key: 'cover', label: 'Weeks of cover', sub: 'in pesos', render: weeksText },
];
export const STOCK_COVER_COLUMNS = [
  { key: 'cover', label: 'Weeks of cover', sub: 'in pesos', render: weeksText },
  { key: 'weekly', label: 'Weekly sales (₱)', sub: 'average, 12 months', render: (r) => pesosText(r.weekly_sales) },
  { key: 'pesos', label: 'Stock value (₱)', sub: 'at last purchase price', render: (r) => pesosText(r.pesos) },
];
// The list behind the Stock cover card's "Above SSM's 3-week rule"
// (Dashboard.jsx, 2026-10-22). `policyWeeks` is the response's own
// policy_weeks. Every column names its unit; the weeks here are stock pesos
// over sales pesos, so they say "in pesos" beside the card's pieces figure.
export const aboveRuleColumns = (policyWeeks) => [
  { key: 'above', label: 'Above the rule (₱)', sub: `beyond ${policyWeeks} weeks of its sales`, render: (r) => pesosText(r.above_rule_pesos) },
  { key: 'pesos', label: 'Stock value (₱)', sub: 'at last purchase price', render: (r) => pesosText(r.pesos) },
  { key: 'pieces', label: 'Stock (pieces)', render: (r) => (r.pieces == null ? '—' : formatUnits(r.pieces)) },
  { key: 'weekly', label: 'Weekly sales (₱)', sub: 'average, at selling price', render: (r) => pesosText(r.weekly_sales) },
  { key: 'cover', label: 'Weeks of cover', sub: 'in pesos', render: weeksText },
];
const UNCHECKABLE_REASON = {
  no_safety_stock: 'No safety stock in the plan',
  no_stock_count: 'No stock count',
  missing_both: 'Missing both',
};
export const UNCHECKABLE_COLUMNS = [
  { key: 'reason', label: 'Why it can’t be checked', render: (r) => UNCHECKABLE_REASON[r.reason] || r.reason },
  { key: 'stock', label: 'Stock (pieces)', render: (r) => (r.current_stock == null ? '—' : formatUnits(r.current_stock)) },
];

// Forecast against sales over the range (GET /dashboard forecast_accuracy),
// for a client reader (2026-10-08): one plain answer, the monthly chart as
// its evidence, where the misses went, and the products to review. Every
// figure is the payload's; the definitions sit behind the "?".
//   company_total.value            company-total WAPE: the miss on the company's monthly totals, pesos
//   typical_product_weighted.value pooled product WAPE: the miss product by product, pieces
//   entry_test                     MASE, the plan's entry test, on the latest forecast (not the range)
//   by_month[].actual_pesos        actual sales, pesos at selling price
//   by_month[].net_miss_pesos      forecast − actual (backend/marts.py), so
//                                  the forecast in pesos is actual + net miss
//   surplus_pesos / shortage_pesos the over- and under-forecast totals
const wholePct = (share) => `${Math.round(share * 100)}%`;
// Every percentage on the card's line (both WAPEs and every MAPE) has one decimal, so 32.4% and 31.8% stay distinct and
// a one- or two-month company total of 0.2% never reads as a perfect 0% (until 2026-11-17 the WAPEs were whole percents).
// Every figure on the card's two lines goes through one of these, so an empty value (a withheld answer sets a stored figure to
// null, backend/practice_copy._withhold_stored) prints — and never throws: until 2026-11-17 entry.median_mase.toFixed on the
// withheld MASE took the SKU Forecast page down (src/components/ForecastErrorSummaryCard.test.js).
const onePct = (share) => (isMissing(share) ? NOT_COLLECTED : `${(share * 100).toFixed(1)}%`);
const wholeCount = (v) => (isMissing(v) ? NOT_COLLECTED : Math.round(v).toLocaleString());
const decimals = (v, places) => (isMissing(v) ? NOT_COLLECTED : Number(v).toFixed(places));
const exactPesos = (v) => `₱${Math.round(v).toLocaleString('en-PH')}`;
// The MASE entry test as the card can show it: 'figures' (passed and scored present), 'withheld' (the answer withholds it:
// a newest forecast resting on generated sales; accuracy_withheld is the reason) or 'empty' (no figures and no reason).
export const entryTestState = (entry) => {
  if (!entry) return null;
  if (entry.accuracy_withheld) return 'withheld';
  return isMissing(entry.mase_passed) || isMissing(entry.mase_scored) ? 'empty' : 'figures';
};

// The chart's colours: actual sales in the card's teal, the forecast in the
// app's forecast violet (solid against dashed). The miss between them
// (2026-10-21, mockup pass): coral where the forecast was too high, teal
// where it was too low, the same two as the miss cards under the chart.
// Too low stays teal, not the mockup's blue: colors.js's hue-pair rule
// (measured) keeps blue and violet out of one chart, since red-blind viewers
// can't tell them apart. It is a deeper teal than the actual line
// (CHART_COLORS.missTooLow, 2026-10-24): the same teal made the legend's
// "Actual sales" and "Forecast too low" swatches one colour.
const FC_ACTUAL = CHART_COLORS.salesSeries;
const FC_FORECAST = COLORS.forecast;
const FC_TOO_HIGH = CHART_COLORS.missTooHigh;
const FC_TOO_LOW = CHART_COLORS.missTooLow;
const FC_AXIS_TITLE = { fontSize: 11, fontWeight: 600, fill: CHART_COLORS.axisLabel };

// The hover, in both chart views (2026-10-21, mockup pass): the month, its
// actual sales and forecast, the difference between them and which way it
// went (utils/forecastHighlights.missStatus: too high above zero, too low
// below, a match at exactly zero; nothing is called "accurate", since no
// threshold for that is on record). Compact pesos, the exact ones under them.
const FcSwatch = ({ color, dashed = false }) => (
  <span className={`fc-tip-swatch${dashed ? ' is-dashed' : ''}`} style={{ '--fc-swatch': color }} aria-hidden="true" />
);
const ForecastVsActualTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  const status = missStatus(row.variance);
  const share = row.actual > 0 && row.variance ? Math.abs((row.variance / row.actual) * 100).toFixed(1) : null;
  return (
    <div className="chart-tooltip fc-tooltip">
      <p className="fc-tooltip-month">{formatMonth(row.period)}</p>
      <dl className="fc-tooltip-rows">
        <div><dt><FcSwatch color={FC_ACTUAL} />Actual sales</dt><dd>{formatCompactPesos(row.actual)}</dd></div>
        <div><dt><FcSwatch color={FC_FORECAST} dashed />Forecast sales</dt><dd>{formatCompactPesos(row.forecast)}</dd></div>
        <div>
          <dt>Difference</dt>
          <dd>{formatCompactPesos(Math.abs(row.variance))}{share ? <span className="fc-tooltip-share"> · {share}% of sales</span> : null}</dd>
        </div>
        {status && (
          <div><dt>Status</dt><dd className={`fc-tooltip-status is-${status}`}>{MISS_STATUS_LABEL[status]}</dd></div>
        )}
      </dl>
      <p className="fc-tooltip-exact">Exact: {exactPesos(row.actual)} sold · {exactPesos(row.forecast)} forecast</p>
    </div>
  );
};

// The miss axis: the same step either side of zero, about two gridlines
// each way, so a month too high and a month too low read on one scale.
const missTicks = (values) => {
  const top = Math.max(...values.map((v) => Math.abs(v ?? 0)), 1);
  const magnitude = 10 ** Math.floor(Math.log10(top / 2));
  const step = ([1, 2, 2.5, 5, 10].find((f) => f * magnitude >= top / 2) || 10) * magnitude;
  const steps = Math.ceil(top / step);
  return Array.from({ length: 2 * steps + 1 }, (_, i) => (i - steps) * step);
};
const missTick = (v) => (v < 0 ? `−${formatCompactPesos(v)}` : formatCompactPesos(v));

// The chart's views: the two lines with the miss shaded between them, the
// miss alone as one bar per month, and the rows (2026-10-19).
const FC_VIEWS = [['lines', 'Lines'], ['bars', 'Monthly miss'], ['table', 'Table']];

// A miss total as a share of the range's sales, its sum one hover away.
const HoverShare = ({ value, sold, label }) => (
  <InfoTip label={`How "${label}" compares with sales`} trigger={<>{wholePct(value / sold)} of sales</>} triggerClassName="fc-miss-share-trigger">
    {formatCompactPesos(value)} ÷ {formatCompactPesos(sold)} sold over the range = {wholePct(value / sold)}. Both at the same
    selling-price basis.
  </InfoTip>
);


// The error card's two bases (2026-10-19): the run the card shows first —
// calendar-adjusted, as the live forecast is made — and the same backtest
// without the adjustment (GET /dashboard's forecast_accuracy.compare_run),
// so the adjustment's effect on the picked range is on the card.
const FC_BASES = [['adjusted', 'Calendar-adjusted'], ['before', 'Before the adjustment']];

// "closer" / "further off" / a mixed verdict, from the two headline misses
// of the adjusted and the unadjusted run over the same months.
const adjustmentVerdict = (adj, bef) => {
  const pairs = [[adj.company_total?.value, bef.company_total?.value], [adj.typical_product_weighted?.value, bef.typical_product_weighted?.value]]
    .filter(([a, b]) => a != null && b != null);
  if (!pairs.length) return null;
  const better = pairs.filter(([a, b]) => a < b).length;
  const worse = pairs.filter(([a, b]) => a > b).length;
  if (better === pairs.length) return 'The adjustment brought these months closer on both.';
  if (worse === pairs.length) return 'The adjustment left these months further off on both.';
  return 'Mixed: closer on one, further off on the other.';
};

export const ForecastErrorSummaryCard = ({
  // Said instead of the reason when the page already explains it (Dashboard.jsx's one note).
  blockedNote = null,
  accuracy: served, scope, onOpenList, onOpenCategories,
  // The page's principal, for fetching the unadjusted run; the forecast's
  // calendar_adjustment (signed_off, method), for the card's note.
  principal = null, calendar = null,
  // One line under the title: whose products the figures cover (the SKU Forecast page, where the card
  // moved on 2026-11-06; utils/forecastAccuracyScope).
  subtitle = null,
}) => {
  const shadeId = useLineShadeId();
  const [view, setView] = useState('lines');
  const [basis, setBasis] = useState('adjusted');
  const [twin, setTwin] = useState(null); // { key, data } — the unadjusted run, same months
  const twinRunId = served?.compare_run?.run_id ?? null;
  const twinStart = served?.start_period ?? null;
  const twinEnd = served?.end_period ?? null;
  const twinKey = twinRunId != null ? `${twinRunId}|${twinStart}|${twinEnd}|${principal}` : null;
  useEffect(() => {
    if (!twinKey) return undefined;
    let cancelled = false;
    getForecastAccuracy({ period: twinEnd, startPeriod: twinStart, principal, run_id: twinRunId })
      .then((data) => { if (!cancelled) setTwin({ key: twinKey, data }); })
      .catch(() => { if (!cancelled) setTwin({ key: twinKey, data: null }); });
    return () => { cancelled = true; };
  }, [twinKey, twinRunId, twinStart, twinEnd, principal]);
  const twinData = twin?.key === twinKey && twin.data && !twin.data.blocked_reason ? twin.data : null;
  const showingBefore = basis === 'before' && Boolean(twinData);
  const accuracy = showingBefore ? twinData : served;
  if (!accuracy) return null;
  if (accuracy.blocked_reason || !accuracy.products) {
    return (
      <CardShell title={<span>How <span className="title-accent">close</span> the forecasts were</span>} blocked>
        <p className="range-blocked">{blockedNote || accuracy.blocked_reason || 'No forecasts were checked against sales in this range.'}</p>
      </CardShell>
    );
  }
  const runs = accuracy.over_forecast_runs || {};
  const company = accuracy.company_total?.value;
  const typical = accuracy.typical_product_weighted?.value;
  // Chapter 3's MAPE (backend/marts.mape_summary): the headline sets no month apart; beside it the same measure leaving out the
  // stock-limited months (absent from the month-end count), which Chapter 3 does not mention.
  const mape = accuracy.mape?.value != null ? accuracy.mape : null;
  const mapeVariant = mape?.stock_limited_variant?.value != null ? mape.stock_limited_variant : null;
  const mapeAll = mape?.all_products?.value != null ? mape.all_products : null;
  const nearZero = mape?.near_zero_flag?.products > 0 ? mape.near_zero_flag : null;
  // The population the plan acts on (backend/marts.planned_products_block): the headline MAPE, same months and same near-zero
  // treatment, on the products with a row in the current cycle's plan. Where the plan's other products went is said beside it.
  const planned = mape?.planned_products?.value != null && mape.planned_products.planning_cycle_date ? mape.planned_products : null;
  const plannedApart = planned ? [
    [planned.near_zero_products, planned.near_zero_products === 1 ? 'has a near-zero month' : 'have a near-zero month'],
    [planned.no_percentage_products, 'sold nothing in this window'],
    [planned.not_scored_products, planned.not_scored_products === 1 ? 'has no scored month in this window' : 'have no scored month in this window'],
  ].filter(([n]) => n > 0) : [];
  // The plan's entry test on the latest forecast (GET /dashboard forecast_accuracy.entry_test): not this range's months.
  const entry = showingBefore ? null : served?.entry_test;
  const entryState = entryTestState(entry);
  const entryMonth = entry?.forecast_date ? formatMonth(String(entry.forecast_date).slice(0, 7)) : null;
  // The plan's products not in the MAPE above; null when either count is missing (never a count made from a missing one).
  const otherPlanned = planned && !isMissing(planned.plan_products) && !isMissing(planned.products)
    ? planned.plan_products - planned.products : null;
  const months = [...(accuracy.by_month || [])]
    .filter((m) => m.actual_pesos != null && m.net_miss_pesos != null)
    .sort((a, b) => (a.period < b.period ? -1 : 1))
    .map((m) => {
      const actual = m.actual_pesos;
      const forecast = m.actual_pesos + m.net_miss_pesos;
      return {
        period: m.period,
        actual,
        forecast,
        variance: m.net_miss_pesos,
        // The miss as a band between the two lines (a range area each way):
        // from sales up to the forecast where it was too high, from the
        // forecast up to sales where it was too low; flat (no band) otherwise.
        tooHigh: [actual, Math.max(forecast, actual)],
        tooLow: [Math.min(forecast, actual), actual],
      };
    });
  // The ₱ axis starts just under the lowest value (utils/pesoTicks, the
  // Sales vs Inventory Value chart's rule): from ₱0 both lines sat in the
  // top third of the plot and a ₱10M swing read as a wobble.
  // Which way the forecasts missed, on the card's face (F2, 2026-11-09): counted from the served months above
  // (net_miss_pesos = forecast − actual), never a new accuracy figure. A month that matched exactly counts as neither.
  const aboveMonths = months.filter((m) => m.variance > 0).length;
  const belowMonths = months.filter((m) => m.variance < 0).length;
  let aboveRun = 0;
  for (let i = months.length - 1; i >= 0 && months[i].variance > 0; i -= 1) aboveRun += 1;
  const directionText = months.length === 0 ? null
    : `The forecast was above actual sales in ${aboveMonths} of the ${months.length} months shown`
      + `${belowMonths > 0 ? ` and below in ${belowMonths}` : ''}`
      + `${aboveRun >= 2 ? `, including the last ${aboveRun} in a row` : ''}.`;
  const ticks = pesoTicks(months.flatMap((m) => [m.actual, m.forecast]));
  const varianceTicks = months.length ? missTicks(months.map((m) => m.variance)) : null;
  const lastIndex = months.length - 1;
  // The window the line's figures are taken over, from the months the card draws (never "today").
  const windowText = months.length
    ? (months.length === 1 ? formatMonth(months[0].period) : `${formatMonth(months[0].period)} – ${formatMonth(months[lastIndex].period)}`)
    : null;
  // null when the backend sent no total: shown as — with no share or bar, never ₱0 (utils/missTotals).
  const over = accuracy.surplus_pesos;
  const under = accuracy.shortage_pesos;
  // Each total as a share of what sold over the range (actual_pesos, the
  // same basis), so "₱60.4M" has a size: 20% of sales.
  const soldTotal = accuracy.actual_pesos > 0 ? accuracy.actual_pesos : null;
  const tableColumns = [
    { key: 'period', label: 'Month', align: 'left', format: (v) => formatMonth(v) },
    { key: 'actual', label: 'Actual sales (₱)', format: exactPesos },
    { key: 'forecast', label: 'Forecast (₱)', format: exactPesos },
    { key: 'variance', label: 'Forecast − actual (₱)', format: (v) => `${v >= 0 ? '+' : '−'}${exactPesos(Math.abs(v))}` },
  ];

  return (
    <div className="chart-widget fc-card">
      <div className="fc-head">
        <h4 className="fc-title"><span>How <span className="title-accent">close</span> the forecasts were</span></h4>
        <span className="fc-period">{accuracy.label}</span>
      </div>
      {subtitle && <p className="fc-subtitle">{subtitle}</p>}
      {scope && <p className="chart-placeholder-note">{scope}</p>}

      <p className="fc-answer">
        <InfoTip
          label="How these figures are measured"
          trigger={(
            <>
              {windowText && <>Tier A, {windowText}: </>}
              {company != null && (
                <>Company-total WAPE, all {formatCount(accuracy.products)} scored products (pesos): <strong>{onePct(company)}</strong></>
              )}
              {typical != null && (
                <>
                  {' '}· Pooled product WAPE, {company != null ? 'the same' : 'all'} {formatCount(accuracy.products)} scored products (pieces{nearZero ? ', near-zero ones included' : ''}): <strong>{onePct(typical)}</strong>
                </>
              )}
              {mape && (
                <>
                  {' '}· MAPE, {formatCount(mape.products)} Tier A products with no near-zero month (typical product): <strong>{onePct(mape.value)}</strong>
                  {mapeVariant && (
                    <>{' '}(<strong>{onePct(mapeVariant.value)}</strong> leaving out stock-limited months)</>
                  )}
                  {mapeAll && nearZero && (
                    <>{' '}· MAPE, all {formatCount(mapeAll.products)} Tier A products that sold in the window, the {formatCount(nearZero.products)} near-zero ones included: <strong>{onePct(mapeAll.value)}</strong></>
                  )}
                  {nearZero && (
                    <>{' '}· {formatCount(nearZero.products)} near-zero Tier A products scored in pieces instead (MAE <strong>{wholeCount(nearZero.mae_pieces)}</strong>, RMSE <strong>{wholeCount(nearZero.rmse_pieces)}</strong>, those {formatCount(nearZero.products)} only)</>
                  )}
                </>
              )}
              {entryState === 'figures' && (
                <>
                  {' '}· MASE, plan entry test on the latest forecast, not this range: <strong>{formatCount(entry.mase_passed)} of {formatCount(entry.mase_scored)}</strong> forecast products with a MASE under {entry.mase_gate}
                  {!isMissing(entry.median_mase) && <>{' '}(median {decimals(entry.median_mase, 2)})</>}
                </>
              )}
              {entryState === 'withheld' && (
                <>{' '}· MASE, plan entry test on the latest forecast, not this range: <strong>withheld</strong></>
              )}
              {entryState === 'empty' && (
                <>{' '}· MASE, plan entry test on the latest forecast, not this range: <strong>{NOT_COLLECTED}</strong></>
              )}
            </>
          )}
          triggerClassName="dash-tip-title"
          className="dash-tip-wrap"
        >
          <span className="fc-tip-line"><strong>Company-total WAPE ({company != null ? pct(company) : '—'}).</strong>{' '}
            {accuracy.company_total?.label} ({accuracy.company_total?.unit}).</span>
          <span className="fc-tip-line"><strong>Pooled product WAPE ({typical != null ? pct(typical) : '—'}).</strong>{' '}
            {accuracy.typical_product_weighted?.label} ({accuracy.typical_product_weighted?.unit}).</span>
          {mape && (
            <span className="fc-tip-line"><strong>MAPE ({pct(mape.value)}).</strong>{' '}{mape.label}{' '}
              {formatCount(mape.products)} products scored; {formatCount(mape.under_20_pct)} under 20%,
              {' '}{formatCount(mape.at_or_above_50_pct)} at 50% or more, {formatCount(mape.at_or_above_100_pct)} at 100% or more.
              {mapeAll && <>{' '}Mean over those products {pct(mape.mean)}; with the near-zero products included the typical product is {pct(mapeAll.value)} and the mean {pct(mapeAll.mean)}.</>}
              {mapeAll && !isMissing(mapeAll.products) && accuracy.products > mapeAll.products && (
                <>{' '}The two WAPEs cover {formatCount(accuracy.products)} products; {formatCount(accuracy.products - mapeAll.products)} of
                  them sold nothing in these months, so no percentage exists for them and the MAPE figures cover {formatCount(mapeAll.products)}.</>
              )}
              {mape.rule_ordered_products > 0 && (
                <>{' '}{formatCount(mape.rule_ordered_products)} products ({formatCount(mape.rule_ordered_product_months)} product-months)
                  {' '}were served an ordering rule, not a forecast, and are left out.</>
              )}</span>
          )}
          {nearZero && (
            <span className="fc-tip-line"><strong>Near-zero products ({formatCount(nearZero.products)}; {formatCount(nearZero.product_months)} product-months).</strong>{' '}{nearZero.label}
              {' '}MAE {wholeCount(nearZero.mae_pieces)} pieces, RMSE {wholeCount(nearZero.rmse_pieces)} pieces a product-month.</span>
          )}
          {mapeVariant && (
            <span className="fc-tip-line"><strong>MAPE leaving out stock-limited months ({pct(mapeVariant.value)}).</strong>{' '}{mapeVariant.label}{' '}
              {formatCount(mapeVariant.months_set_apart)} product-months are left out;
              {' '}{formatCount(mapeVariant.products)} products scored, {formatCount(mapeVariant.under_20_pct)} under 20%,
              {' '}{formatCount(mapeVariant.at_or_above_100_pct)} at 100% or more.</span>
          )}
          {entryState === 'figures' && (
            <span className="fc-tip-line"><strong>MASE ({formatCount(entry.mase_passed)} of {formatCount(entry.mase_scored)} under {entry.mase_gate}
              {!isMissing(entry.median_mase) && <>, median {decimals(entry.median_mase, 3)}</>}).</strong>{entry.measure && <>{' '}{entry.measure}</>}
              {entryMonth ? <>{' '}On the forecast of {entryMonth}, not on the months of this range.</> : <>{' '}Not on the months of this range.</>}</span>
          )}
          {entryState === 'withheld' && (
            <span className="fc-tip-line"><strong>MASE (withheld).</strong>{' '}{entry.accuracy_withheld}
              {entryMonth && <>{' '}It is the entry test on the forecast of {entryMonth}, not on the months of this range.</>}</span>
          )}
          {entryState === 'empty' && (
            <span className="fc-tip-line"><strong>MASE ({NOT_COLLECTED}).</strong>{' '}No entry test figures came with this answer
              {entryMonth && <> for the forecast of {entryMonth}</>}.</span>
          )}
          <span className="fc-tip-line">
            The two WAPEs (weighted absolute percentage error) are the size of the misses as a share of what actually sold.
            {' '}{formatCount(accuracy.products)} products, {formatCount(accuracy.product_months)} product-months;
            {' '}{accuracy.forecast_source === 'backtest_recreated' ? 'forecasts as made at the time (backtest)' : 'stored forecast runs'}
            {accuracy.run_labels?.length ? `: ${accuracy.run_labels.join('; ')}` : ''}.
          </span>
          {accuracy.possibly_stock_limited > 0 && (
            <span className="fc-tip-line">
              {formatCount(accuracy.possibly_stock_limited)} product-months may be stock-limited (the product was missing
              from the stock count taken at the end of that month, so stock may have run out): their sales may understate demand.
            </span>
          )}
        </InfoTip>
      </p>
      {/* What the figure is and which way it leans, in plain words on the face (F2, 2026-11-09), so the miss is
          not read as a missed sales target. */}
      {directionText && <p className="fc-direction">{directionText}</p>}
      <p className="fc-plain">
        &ldquo;Miss&rdquo; is how far the forecasts were off, too high or too low, as a share of what actually sold (WAPE).
        A forecast is an estimate of customer demand, not a sales target.
      </p>

      {planned && (
        <p className="fc-plan-line" title={planned.label}>
          Products in the order plan{windowText && <>, {windowText}</>}: MAPE, {formatCount(planned.products)} of
          the {formatCount(planned.plan_products)} products in the {formatMonth(String(planned.planning_cycle_date).slice(0, 7))} order plan
          {' '}with no near-zero month (typical product):{' '}
          <strong>{onePct(planned.value)}</strong>
          {mape && <>, against {onePct(mape.value)} for all {formatCount(mape.products)} above</>}.
          {otherPlanned > 0 && plannedApart.length > 0 && (
            <>{' '}Of the other {formatCount(otherPlanned)} planned products,{' '}
              {plannedApart.map(([n, text]) => `${formatCount(n)} ${text}`).join(', ')}.</>
          )}
          {planned.caveat && <>{' '}{planned.caveat}</>}
        </p>
      )}

      {served.calendar_adjusted && served.calendar_adjusted !== 'no' && (
        <div className="fc-read">
          <div className="fc-read-method">
            <div className="fc-read-method-row">
              {twinData && (
                <ChartViewToggle view={basis} onChange={setBasis} options={FC_BASES} label="Forecasts scored: calendar-adjusted or before the adjustment" />
              )}
              <p className="fc-read-status">
                {showingBefore
                  ? <strong>Before adjustment</strong>
                  : served.calendar_adjusted === 'partly'
                    ? <strong>Mixed: adjusted and unadjusted</strong>
                    : <strong>Calendar-adjusted</strong>}
                {!showingBefore && served.calendar_adjusted === 'yes'
                  && (calendarSignoffText(calendar?.signed_off) ? ' · team decision' : '')}
              </p>
            </div>
            <details className="fc-read-more">
              <summary>Method details</summary>
              {twinData && (
                <p className="fc-basis-compare">
                  Same months, company-total WAPE · pooled product WAPE: calendar-adjusted <strong>{pct(served.company_total?.value)}</strong> ·{' '}
                  <strong>{pct(served.typical_product_weighted?.value)}</strong>; before the adjustment{' '}
                  <strong>{pct(twinData.company_total?.value)}</strong> · <strong>{pct(twinData.typical_product_weighted?.value)}</strong>.
                  {' '}{adjustmentVerdict(served, twinData)}
                </p>
              )}
              <p>{calendar?.method || CALENDAR_METHOD_FALLBACK}</p>
              <p>{CALENDAR_HISTORY_NOTE}</p>
              {served.compare_run && (
                <p>Calendar-adjusted: {served.run_labels?.join('; ')}. Before the adjustment: {served.compare_run.label}.</p>
              )}
            </details>
          </div>
          </div>
        )}

      {/* 2. The evidence: forecast against actual, month by month. */}
      {months.length > 0 && (
        <div className="fc-chart-block">
          <div className="fc-chart-head">
            <div>
              <p className="fc-chart-title">Forecast vs. Actual Sales</p>
              <p className="fc-chart-sub">Monthly comparison · pesos at {String(accuracy.pesos_basis || '').split(' (')[0]}</p>
            </div>
            {/* The view switch beside the chart's title, the key on its own
                row under them (2026-10-21: a shorter card, to match the
                forecast card beside it). */}
            <div className="fc-chart-tools">
              <ChartViewToggle view={view} onChange={setView} options={FC_VIEWS} label="Forecast vs actual: lines, monthly miss or table" />
            </div>
          </div>
          {/* Every view's key laid in one cell, the current one shown (the
              others keep their space, unseen): the row keeps the tallest
              key's height, so switching views never moves the card or the
              one beside it (2026-10-19). */}
          <div className="fc-legend-stack">
            <ul className={`fc-legend${view === 'lines' ? '' : ' is-reserved'}`} aria-label="Legend">
              <li><span className="fc-legend-line" style={{ backgroundColor: FC_ACTUAL }} aria-hidden="true" />Actual sales</li>
              <li><span className="fc-legend-line is-forecast" style={{ backgroundColor: FC_FORECAST }} aria-hidden="true" />Forecast</li>
              <li><span className="fc-legend-band" style={{ backgroundColor: FC_TOO_HIGH }} aria-hidden="true" />Forecast too high</li>
              <li><span className="fc-legend-band" style={{ backgroundColor: FC_TOO_LOW }} aria-hidden="true" />Forecast too low</li>
            </ul>
            <ul className={`fc-legend${view === 'bars' ? '' : ' is-reserved'}`} aria-label="Legend">
              <li><span className="fc-legend-bar" style={{ backgroundColor: FC_TOO_HIGH }} aria-hidden="true" />Forecast too high</li>
              <li><span className="fc-legend-bar" style={{ backgroundColor: FC_TOO_LOW }} aria-hidden="true" />Forecast too low</li>
            </ul>
          </div>
          {view === 'table' ? (
            // In the chart's own box, so the card is the same height in
            // both views; the table scrolls inside it.
            <div className="fc-chart fc-chart-table">
              <ChartTable columns={tableColumns} rows={months} caption="Forecast and actual sales by month, in pesos" />
            </div>
          ) : view === 'bars' ? (
            // The miss alone: one bar per month, forecast − actual, above
            // zero where the forecast was too high (coral), below where it
            // was too low (teal) — the same rows as the lines, folded.
            <div
              className="fc-chart"
              role="img"
              aria-label={`Bar chart of the monthly miss, forecast minus actual sales in pesos, ${accuracy.label}: `
                + 'above zero the forecast was too high, below zero too low. Use the Table view for the exact figures.'}
            >
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={months} margin={{ top: 12, right: 16, left: 0, bottom: 4 }} barCategoryGap="28%">
                  <defs>
                    {/* Solid at the bar's tip, fading to the zero line, either side of it. */}
                    <Fade id="fc-miss-high" color={FC_TOO_HIGH} to={BAR_FADE_FLOOR} />
                    <Fade id="fc-miss-low" color={FC_TOO_LOW} to={BAR_FADE_FLOOR} flip />
                  </defs>
                  <CartesianGrid {...GRID_PROPS} />
                  <XAxis
                    dataKey="period"
                    tickFormatter={monthName}
                    axisLine={false}
                    tickLine={false}
                    tick={<MonthTick fontSize={11} fill={CHART_COLORS.axisLabel} />}
                    minTickGap={12}
                    height={30 + MONTH_TICK_EXTRA_HEIGHT + 14}
                    label={{ value: 'Month', position: 'insideBottom', offset: 0, ...FC_AXIS_TITLE }}
                  />
                  <YAxis
                    tickFormatter={missTick}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: CHART_COLORS.axisLabel }}
                    width={64}
                    domain={varianceTicks ? [varianceTicks[0], varianceTicks[varianceTicks.length - 1]] : ['auto', 'auto']}
                    ticks={varianceTicks ?? undefined}
                    label={{ value: 'Forecast − actual (₱)', angle: -90, position: 'insideLeft', textAnchor: 'middle', ...FC_AXIS_TITLE }}
                  />
                  <Tooltip content={<ForecastVsActualTooltip />} cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }} />
                  <ReferenceLine y={0} stroke="var(--color-slate-400)" />
                  <Bar dataKey="variance" name="Forecast − actual" radius={3} maxBarSize={28} {...chartAnim()}>
                    {months.map((m) => <Cell key={m.period} fill={m.variance >= 0 ? 'url(#fc-miss-high)' : 'url(#fc-miss-low)'} />)}
                  </Bar>
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div
              className="fc-chart"
              role="img"
              aria-label={`Line chart of monthly actual sales and forecast in pesos, ${accuracy.label}. Use the Table view for the exact figures.`}
            >
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={months} margin={{ top: 12, right: 16, left: 0, bottom: 4 }}>
                  <defs>
                    <LineShade id={shadeId} color={FC_ACTUAL} />
                  </defs>
                  {/* Horizontal gridlines only, as every chart on the page. */}
                  <CartesianGrid {...GRID_PROPS} />
                  <XAxis
                    dataKey="period"
                    tickFormatter={monthName}
                    axisLine={false}
                    tickLine={false}
                    tick={<MonthTick fontSize={11} fill={CHART_COLORS.axisLabel} />}
                    minTickGap={12}
                    height={30 + MONTH_TICK_EXTRA_HEIGHT + 14}
                    label={{ value: 'Month', position: 'insideBottom', offset: 0, ...FC_AXIS_TITLE }}
                  />
                  <YAxis
                    tickFormatter={(v) => formatCompactPesos(v)}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: CHART_COLORS.axisLabel }}
                    width={64}
                    domain={ticks ? [ticks[0], ticks[ticks.length - 1]] : [0, 'auto']}
                    ticks={ticks ?? undefined}
                    label={{ value: 'Pesos (₱)', angle: -90, position: 'insideLeft', textAnchor: 'middle', ...FC_AXIS_TITLE }}
                  />
                  <Tooltip content={<ForecastVsActualTooltip />} cursor={{ stroke: CHART_COLORS.gridline }} />
                  {/* The shade under actual sales, first so the miss bands read on top of it. */}
                  <Area {...SHADE_ONLY} dataKey="actual" fill={`url(#${shadeId})`} {...chartAnim(0)} />
                  {/* The miss, shaded between the lines: coral where the
                      forecast was too high, teal where too low. Recharts
                      draws an Area under every Line (its layer order). Neither
                      adds to the hover (tooltipType none): the note does. */}
                  <Area
                    type={LINE_TYPE} dataKey="tooHigh" name="Forecast too high" fill={FC_TOO_HIGH} fillOpacity={0.16}
                    stroke="none" dot={false} activeDot={false} {...chartAnim(0)} tooltipType="none" legendType="none"
                  />
                  <Area
                    type={LINE_TYPE} dataKey="tooLow" name="Forecast too low" fill={FC_TOO_LOW} fillOpacity={0.18}
                    stroke="none" dot={false} activeDot={false} {...chartAnim(0)} tooltipType="none" legendType="none"
                  />
                  <Line
                    {...SOLID_LINE} dataKey="actual" name="Actual sales" stroke={FC_ACTUAL}
                    dot={endDot(FC_ACTUAL, lastIndex)} activeDot={lineHoverDot} {...chartAnim(0)}
                  />
                  <Line
                    {...FORECAST_LINE} dataKey="forecast" name="Forecast" stroke={FC_FORECAST}
                    dot={endDot(FC_FORECAST, lastIndex)} activeDot={lineHoverDot} {...chartAnim(1)}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

      {/* 3. Where the misses went: two bars on one scale. */}
      <div className="fc-misses">
        <div className="fc-misses-head">
        <p className="fc-misses-title">
          <InfoTip label="What these amounts are" trigger="Where the misses went" triggerClassName="dash-tip-title" className="dash-tip-wrap">
            The forecast&apos;s differences from actual sales over {accuracy.label}, valued at{' '}
            {accuracy.pesos_basis}. &ldquo;Forecast too high&rdquo; adds up the months a product&apos;s forecast was
            above what it sold; &ldquo;forecast too low&rdquo; the months it was below. They show the direction the
            forecasts lean, not stock that was counted as excess or sales that were actually lost.
          </InfoTip>
        </p>
        </div>
        {/* Coral up, teal down (2026-10-21, mockup pass). The bar is the
            total's share of the range's sales, the same figure as the line
            above it, so its length means what it says; without sales to
            divide by there is no share and no bar. */}
        <div className="fc-miss-cards">
          {[
            { key: 'over', tone: 'high', Icon: ArrowUp, label: 'Forecast too high', note: 'Forecast above sales — risk of excess stock.', value: over },
            { key: 'under', tone: 'low', Icon: ArrowDown, label: 'Forecast too low', note: 'Sales above forecast — risk of stockouts.', value: under },
          ].map((b) => ({ ...b, share: missShare(b.value, soldTotal) })).map((b) => (
            <div className={`fc-miss-card is-${b.tone}`} key={b.key}>
              <div className="fc-miss-top">
                <span className="fc-miss-name">{b.label}</span>
                <span className="fc-miss-icon" aria-hidden="true"><b.Icon size={16} strokeWidth={2.5} /></span>
              </div>
              <span className="fc-miss-value">{formatCompactPesos(b.value)}</span>
              {b.share != null && (
                <span className="fc-miss-share">
                  <HoverShare value={b.value} sold={soldTotal} label={b.label} />
                </span>
              )}
              <span className="fc-miss-note">{b.note}</span>
              {b.share != null && (
                <div
                  className="fc-miss-track"
                  role="img"
                  aria-label={`${b.label}: ${formatCompactPesos(b.value)}, ${wholePct(b.share)} of sales over ${accuracy.label}`}
                >
                  <span className="chart-grow-x" style={{ width: `${Math.min(100, b.share * 100)}%` }} />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 4. The takeaway: the products to review, with their list. */}
      {runs.count > 0 && (
        <button type="button" className="fc-action fc-action-alert" onClick={() => onOpenList(showingBefore ? twinRunId : null)}>
          <AlertTriangle className="fc-action-icon" size={16} aria-hidden="true" />
          <span className="fc-action-text">
            <strong>{localeOrDash(runs.count)} products</strong> had forecasts that were too high {runs.run_months} or
            more months in a row.
          </span>
          <ArrowRight size={14} aria-hidden="true" />
        </button>
      )}
      {/* Accuracy one level up (Technical Adviser, 2 Oct 2026: "at category
          and total level"): the same scored rows summed per category, in
          pieces and pesos (GET /dashboard/accuracy?level=category). */}
      {onOpenCategories && (
        <button type="button" className="fc-action fc-action-quiet" onClick={() => onOpenCategories(showingBefore ? twinRunId : null)}>
          <span className="fc-action-text">See where the misses went, <strong>category by category</strong></span>
          <ArrowRight size={14} aria-hidden="true" />
        </button>
      )}
    </div>
  );
};

// One row per product category: the forecast against what sold, in pieces,
// and the misses in pesos split by direction. Pieces and pesos only; the
// accuracy percentages stay on the card's two headline figures.
const signedPieces = (v) => (v == null ? '—' : `${v >= 0 ? '+' : '−'}${formatUnits(Math.abs(v))}`);
export const CATEGORY_MISS_COLUMNS = [
  { key: 'products', label: 'Products', render: (r) => formatCount(r.products) },
  { key: 'forecast', label: 'Forecast (pieces)', sub: 'summed over the range', render: (r) => formatUnits(r.forecast_pieces) },
  { key: 'actual', label: 'Sold (pieces)', sub: 'summed over the range', render: (r) => formatUnits(r.actual_pieces) },
  { key: 'net', label: 'Net miss (pieces)', sub: '+ forecast too high, − too low', render: (r) => signedPieces(r.net_miss_pieces) },
  { key: 'over', label: 'Forecast too high (₱)', render: (r) => formatCompactPesos(r.surplus_pesos) },
  { key: 'under', label: 'Forecast too low (₱)', render: (r) => formatCompactPesos(r.shortage_pesos) },
];

export const OVER_RUN_COLUMNS = [
  { key: 'run', label: 'Months in a row', sub: 'forecast above sales', render: (r) => r.run_length },
  { key: 'last', label: 'Last month', render: (r) => (r.last_month ? formatMonth(r.last_month) : '—') },
  { key: 'pieces', label: 'Surplus (pieces)', sub: 'over the run', render: (r) => (r.surplus_pieces == null ? '—' : formatUnits(r.surplus_pieces)) },
  { key: 'pesos', label: 'Surplus (₱)', sub: 'at selling price', render: (r) => (r.surplus_pesos == null ? '—' : formatCompactPesos(r.surplus_pesos)) },
  { key: 'limited', label: 'Possibly stock-limited', render: (r) => (r.possibly_stock_limited ? 'Yes' : r.possibly_stock_limited === false ? 'No' : '—') },
];

// Products that entered or left Class A (GET /dashboard/class-changes): the
// range against the same months a year before, ranked on one revenue rule.
// How many each side names before "See all" opens the rest, in place.
const LIST_PREVIEW = 5;
// The Dashboard's Changes card: 6 rows before "See all" (2026-12-03, Kelvin: 8 rows made it much taller than the class
// shares beside it, leaving that card half empty).
const COMPACT_BARS = 6;

// One product's class in the comparison period and now, from the payload's
// own compare_class / class (null = not ranked in that range; the item's
// *_note says why). Shown only where a page asks for it (showClassMove: the
// ABC page, 2026-10-24); the ranking is the backend's, nothing is re-ranked.
// A Del Monte side with nothing collected (note 'not_collected', backend/
// marts.py _unranked_side) says so, apart from a real "no sales".
const ClassMove = ({ before, now, beforeNote, nowNote }) => {
  const word = (tier, note) => (tier ? `Class ${tier}` : note === 'not_collected' ? 'not collected' : 'not ranked');
  const side = (tier, note) => (tier ? <ClassBadge tier={tier} />
    : <span className="class-move-none" title={note && note !== 'not_collected' ? note : undefined}>{word(tier, note)}</span>);
  return (
    <span className="class-move">
      <span className="visually-hidden">{`${word(before, beforeNote)} before, ${word(now, nowNote)} now`}</span>
      <span className="class-move-sides" aria-hidden="true">
        {side(before, beforeNote)}
        <ArrowRight size={12} />
        {side(now, nowNote)}
      </span>
    </span>
  );
};

// One side (2026-10-19, after the mockup): a tinted header band — green for
// the ones that joined, red for the ones that left — then the products in
// the payload's own order, each with its change in revenue at the right.
// The full list scrolls inside the panel, so the card keeps its height.
const ChangeList = ({ title, tone, items, noun, onOpen, showClassMove = false, preview = LIST_PREVIEW }) => {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? items : items.slice(0, preview);
  return (
    <section className={`pending-change-list is-${tone}`} aria-label={`${title} (${items.length})`}>
      <h5 className="pending-change-head">
        {title} <span className="pending-change-count">({items.length})</span>
      </h5>
      {items.length === 0 ? <p className="pending-change-empty">None</p> : (
        <ul className={showAll ? 'is-expanded' : undefined}>
          {shown.map((item) => (
            <li key={item.sku_id || item.product_key || item.product_name}>
              <ProductName
                // A row without a SKU is a Del Monte category, served as its
                // raw path; shown readable, the key keeps the raw (2026-10-26).
                name={item.sku_id ? (item.product_name || item.category_path) : categoryLabel(item.product_name || item.category_path)}
                code={item.sku_id}
                onOpen={item.sku_id && onOpen ? () => onOpen(item.sku_id) : undefined}
                openLabel="Open its forecast"
              />
              {showClassMove && (
                <ClassMove before={item.compare_class} now={item.class}
                  beforeNote={item.compare_class_note} nowNote={item.class_note} />
              )}
              {item.change_pesos != null && (
                <span className={`pending-change-delta ${item.change_pesos >= 0 ? 'is-up' : 'is-down'}`}>
                  {signedPesos(item.change_pesos)}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {items.length > preview && (
        <button type="button" className="range-card-action pending-change-more" onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Show fewer' : `See all ${items.length} ${noun}`} <ArrowRight size={13} aria-hidden="true" />
        </button>
      )}
    </section>
  );
};

// Del Monte regrouped its product categories in Jan 2025 (ABCClassification
// DEL_MONTE_REGROUP_PERIOD): a comparison across that month sets old
// sub-category names against new ones, so most "entered" and "left" rows are
// a renaming, not a change in what sold.
const DEL_MONTE_REGROUP_PERIOD = '2025-01';
const crossesRegroup = (changes, p) => p.principal === 'delmonte'
  && changes.compare_start_period < DEL_MONTE_REGROUP_PERIOD
  && changes.end_period >= DEL_MONTE_REGROUP_PERIOD;

// Sales with no category are not a category: after every category, whatever their change (2026-12-05).
const byChange = (items) => [...items].sort((a, b) => (isUncategorisedRow(a) - isUncategorisedRow(b))
  || Math.abs(b.change_pesos ?? 0) - Math.abs(a.change_pesos ?? 0));

// Both sides of a change list as one set of diverging bars, with the biggest
// drop and rise as the headline. Only rows with a served change_pesos are
// drawn (DivergingBars drops the rest); their count is said under the bars.
// A change in pieces, signed, or "—" when a side has no pieces (never 0).
const signedPiecesPcs = (value) => (isMissing(value) ? '—' : `${value >= 0 ? '+' : '−'}${Math.round(Math.abs(value)).toLocaleString()} pcs`);
const signedPctText = (value) => (isMissing(value) ? '—' : `${value >= 0 ? '+' : '−'}${Math.abs(value).toFixed(1)}%`);

// `view` (2026-11-30, adviser B1/B2: "price or quantity?"): the bars follow the
// card's View by drop-down, pieces (change_pieces) or pesos (change_pesos); each
// row also shows the other measures, so a fall in pesos can be read as volume or
// price. Pieces are served for Unilever only (dashboard_range._with_pieces).
const signedCount = (value) => (isMissing(value) ? '—' : `${value >= 0 ? '+' : '−'}${Math.round(Math.abs(value)).toLocaleString()}`);
const toneOf = (value) => (isMissing(value) ? null : value >= 0 ? 'up' : 'down');

// D7: which side, if any, has no data because its months were not all collected (backend NOT_COLLECTED_TEXT).
const noDataSide = (item) => [item.pieces_note, item.compare_pieces_note].some((n) => typeof n === 'string' && n.startsWith('no data'));
// Del Monte (pesos only): a side not collected, or a category absent from a reported month, is "no data", never 0.
const NO_DATA_NOTES = new Set(['not_collected', 'category_absent']);
const hasNoDataSide = (item) => NO_DATA_NOTES.has(item.class_note) || NO_DATA_NOTES.has(item.compare_class_note) || noDataSide(item);

const ChangeBars = ({ entered, left, onOpen, view = VIEW_BY.PESOS, label = 'this period', compareLabel = 'a year earlier' }) => {
  const byPieces = view === VIEW_BY.PIECES;
  const format = byPieces ? signedPiecesPcs : signedPesos;
  // The mockup's columns (2026-11-30): Pieces · Pesos · Price/pc on the row's own line, the measure the bars
  // follow in bold. Only where pieces were served (Unilever); elsewhere the single pesos value stays.
  const withPieces = [...entered, ...left].some((item) => 'change_pieces' in item);
  const row = (side) => (item) => ({
    key: `${side}-${item.sku_id || item.product_key || item.product_name || item.category_path}`,
    name: item.sku_id ? (item.product_name || item.category_path) : categoryLabel(item.product_name || item.category_path),
    value: byPieces ? item.change_pieces : item.change_pesos,
    cells: withPieces ? [
      // D7 (Yuan, 2026-12-02): a side with no sales row is 0 pieces only where its months were collected; otherwise
      // the backend sends no pieces and a note, shown as "no data", never 0.
      { text: isMissing(item.change_pieces) && noDataSide(item) ? 'no data' : signedCount(item.change_pieces), on: byPieces, tone: toneOf(item.change_pieces) },
      { text: signedPesos(item.change_pesos), on: !byPieces, tone: toneOf(item.change_pesos) },
      // Price/pc only where both sides have a price; otherwise "n/a" (a side with no sale, or returns at or above sales).
      { text: item.change_price_pct == null && item.change_price_reason ? 'n/a' : signedPctText(item.change_price_pct) },
    ] : null,
    side,
    // A possible code change (backend/recode_candidates, Yuan's D5; the pairs are listed in docs/RECODE_CANDIDATES.md)
    // is flagged, not read as a real entry or exit. A MERGED pair (Yuan's R1) is a real entry or exit: its old code's
    // history is counted under the new code, said on the second line. D-P2 (Yuan, 2026-12-03): a pair whose unit size
    // changed reads "Replaced by a new size"; flagged, never merged. Otherwise the tag names the other class or that
    // nothing sold (utils/changeHeadline.moveTag; the mockup's class letter, and "Left" no longer bare).
    tag: item.recode_candidate && !item.recode_candidate.merged
      ? (item.recode_candidate.kind === 'new_size' ? 'Replaced by a new size' : 'Possible code change')
      : moveTag(item, side),
    recode: item.recode_candidate && !item.recode_candidate.merged ? item.recode_candidate : null,
    excluded: Boolean(item.recode_candidate && !item.recode_candidate.merged),
    // Name first, SKU code under it (Sir Catubag, 2 Oct 2026: "product name first, code underneath — everywhere").
    // A merged pair names its old code from either side of the pair (merged_from, 2026-12-03).
    detail: [item.sku_id, item.recode_candidate?.merged ? `merged from ${item.recode_candidate.old_code}`
      : item.recode_candidate?.merged_from ? `merged from ${item.recode_candidate.merged_from}` : null]
      .filter(Boolean).join(' · ') || undefined,
    // The served item, for the headline's figures (both periods' pieces and pesos, the price per piece in each).
    raw: item,
    noData: hasNoDataSide(item),
    onOpen: item.sku_id && onOpen ? () => onOpen(item.sku_id) : undefined,
  });
  const named = (list) => list.filter((i) => !isUncategorisedRow(i));
  const items = [...named(entered).map(row('entered')), ...named(left).map(row('left'))];
  const unranked = [['joined', entered], ['left', left]].filter(([, list]) => list.some(isUncategorisedRow)).map(([word]) => word);
  const unrankedNote = unranked.length > 0 && (
    <p className="range-note" title={UNCATEGORISED_TIP}>
      {`${UNCATEGORISED_NAME} also ${unranked.join(' and ')} the top sellers; it is not ranked.`}
    </p>
  );
  const valued = items.filter((it) => typeof it.value === 'number');
  // The headline follows the sort switch (2026-11-25, Audrey: it showed the
  // biggest drop whatever was picked, so every switch read negative).
  const [sort, setSort] = useState('size');
  // The bars animate after a sort only (2026-12-03, Kelvin: no animation on the Pesos / Quantity switch). Switching
  // View by turns it off until the next sort, so the rows are redrawn at their new lengths at once.
  const [sorted, setSorted] = useState(false);
  const [seenView, setSeenView] = useState(view);
  if (seenView !== view) {
    setSeenView(view);
    setSorted(false);
  }
  if (items.length === 0) return unrankedNote || <p className="pending-change-empty">None joined or left.</p>;
  // The headline is the list's first row in the order picked (2026-12-03, Kelvin), so it is always a row on screen.
  // A possible code change never leads it (D5): until Yuan confirms a pair, an old code's "drop" may be the same
  // product sold under its new code. Those it skips are counted, so the reader knows why the lead is not row one.
  const lead = pickLead(items, sort);
  const skipped = excludedAheadRows(items, lead, sort);
  const leadWords = {
    size: lead && lead.value < 0 ? 'the biggest change, a drop' : 'the biggest change, a rise',
    up: 'the biggest rise',
    down: 'the biggest drop',
  }[sort];
  // Good or bad (adviser 2026-11-29: "is it good or bad?"): more sold is better, in pieces or pesos (utils/changeVerdict).
  const tone = lead ? changeTone(lead.value, 'up') : null;
  const toneText = tone === 'better' || tone === 'worse' ? `, ${tone}` : '';
  // Named with the rows' own labels (2026-12-04): a "Replaced by a new size" row is not called a code change here.
  const aheadText = skipped.length > 0 ? ` · ${skippedRowsText(skipped)}` : '';
  // Pieces and pesos together, in figures, never a percent (adviser 2026-11-29: B2 "peso and quantity should always
  // come together", A1 quantity first, A5 a percent can mislead: +3,474% was 606 pieces growing to 21,659). The
  // measure View by names leads, with both periods' figures; the other measure follows; then whether the change came
  // from the number of pieces or from the price (B1), from the price per piece in each period (utils/changeHeadline).
  const r = lead?.raw;
  const sides = !r ? null : byPieces
    ? (isMissing(r.compare_pieces) || isMissing(r.pieces) ? null
      : `${netPcs(r.compare_pieces)} → ${netPcs(r.pieces)}`)
    : (isMissing(r.compare_revenue) || isMissing(r.revenue) ? null
      : `${formatCompactPesos(r.compare_revenue)} → ${formatCompactPesos(r.revenue)}`);
  const other = !r ? null : byPieces
    ? (isMissing(r.change_pesos) ? null : `pesos ${signedPesos(r.change_pesos)}`)
    : (isMissing(r.change_pieces) ? null : `pieces ${signedPiecesPcs(r.change_pieces)}`);
  const cause = withPieces ? changeCause(r) : null;
  const driverText = { quantity: 'quantity moved more than price', price: 'price moved more than quantity', both: 'quantity and price moved as much' };
  const causeText = !cause ? null : {
    price: () => `price per piece ${pesoPrice(cause.before)} → ${pesoPrice(cause.now)} (${signedPctText(cause.pct)}), so ${driverText[cause.driver]}`,
    no_sale_now: () => `no sale in ${label}, so all of the change is quantity`,
    no_sale_before: () => `no sale in ${compareLabel}, so all of the change is quantity`,
    returns: () => 'no price per piece: returns met or exceeded sales in one of the periods',
  }[cause.kind]();
  const tail = [other, causeText].filter(Boolean).map((t) => ` · ${t}`).join('');
  return (
    <>
      {lead ? (
        <CardLede num={format(lead.value)}>
          <strong>{lead.name}</strong> ({sides ? `${sides}${toneText}` : `${lead.side === 'entered' ? 'joined' : 'left'} the top sellers${toneText}`}), {leadWords}
          {tail}{aheadText}
        </CardLede>
      ) : valued.length > 0 && (
        <CardLede num="—">
          {valued.every((it) => it.excluded)
            ? `Every change here is marked ${[...new Set(valued.map((it) => `“${it.tag}”`))].join(' or ')}, so none leads this headline.`
            : sort === 'up' ? 'None of these products sold more than a year earlier.' : 'None of these products sold less than a year earlier.'}
        </CardLede>
      )}
      <DivergingBars
        items={items}
        format={format}
        sort={sort}
        onSortChange={(next) => { setSort(next); setSorted(true); }}
        // Bars grow out from 0 after a sort (2026-12-03, Kelvin), as on How far off; not on the Pesos / Quantity switch
        // nor on first load (same night, Kelvin: "so it does not animate").
        animate={sorted}
        preview={COMPACT_BARS}
        columns={withPieces ? ['Pieces', 'Pesos', 'Price/pc'] : null}
        columnsLead={withPieces ? 'Product' : null}
        upLabel={byPieces ? 'Sold more pieces than a year earlier' : 'Sold more in pesos than a year earlier'}
        downLabel={byPieces ? 'Sold fewer pieces' : 'Sold less in pesos'}
        ariaLabel={`Changes in ${byPieces ? 'pieces sold' : 'revenue'} of the products that joined or left the top sellers`}
      />
      {valued.length < items.length && (
        <p className="range-note">
          {(items.length - valued.length).toLocaleString()} without a {byPieces ? 'pieces' : 'revenue'} figure on both sides are not drawn
          {items.some((it) => it.noData && typeof it.value !== 'number')
            ? ': "no data" where the sales of a period were not collected (never counted as 0).' : '.'}
        </p>
      )}
      {unrankedNote}
      {/* The "Possible code change" and "Price/pc n/a" notes moved to the card's "How this is measured" (2026-12-03,
          Kelvin: the card stood far taller than the class shares beside it; Audrey 2026-11-25: no long text below the
          graphs). Each flagged row still carries its tag. */}
    </>
  );
};

// One side's totals: both figures when the backend has them. A figure it
// withholds (null, with its *_revenue_reason — a Del Monte range with
// nothing collected, since 2026-10-16) is named for what it is, never a ₱0
// that reads as a real zero.
const REASON_TEXT = { not_collected: 'not collected', category_absent: 'no sales under these category names' };
const whyNone = (reason) => REASON_TEXT[reason] || reason || 'no figure';
// `category_absent` (Del Monte): the other period was reported, but not under these category names (the Jan 2025
// renaming), so the side is said as a sentence of its own, not as what "their sales were" (2026-12-05).
const ABSENT = 'category_absent';
const sideSentence = (who, before, beforeReason, now, nowReason) => {
  const b = before != null ? <strong>{formatCompactPesos(before)}</strong> : null;
  const n = now != null ? <strong>{formatCompactPesos(now)}</strong> : null;
  if (b && n) return <>The ones that {who} sold {b} a year earlier and {n} now. </>;
  if (n) return <>The ones that {who} sold {n} now; a year earlier {beforeReason === ABSENT ? 'they had no sales under these category names' : `their sales were ${whyNone(beforeReason)}`}. </>;
  if (b) return <>The ones that {who} sold {b} a year earlier; {nowReason === ABSENT ? 'now they have no sales under these category names' : `their sales now are ${whyNone(nowReason)}`}. </>;
  return <>The ones that {who} have no sales figure on either side ({whyNone(nowReason)}). </>;
};

// Both sides' totals and the pesos they are in.
const changeTotals = (p) => (
  <>
    {/* A side with nobody in it says so, rather than "sold ₱0 and ₱0". */}
    {(p.entered || []).length > 0
      ? sideSentence('joined', p.entered_compare_revenue, p.entered_compare_revenue_reason, p.entered_revenue, p.entered_revenue_reason)
      : 'None joined. '}
    {(p.left || []).length > 0
      ? sideSentence('left', p.left_compare_revenue, p.left_compare_revenue_reason, p.left_revenue, p.left_revenue_reason)
      : 'None left. '}
    Pesos at {p.pesos_basis}.
  </>
);

// `showClassMove`: each product's class before and now beside its name (the
// ABC page). The Dashboard leaves it off and keeps its compact rows.
// `compact` (the Dashboard, 2026-11-05): one summary line and the top 3 rows a
// side, with the totals under Details and "See all" for the rest of the rows.
// `classFilter` (the Dashboard's ABC ring, F5 2026-11-09): every row here joined or left Class A, so Class A
// keeps them all; Class B or C keeps the rows that moved between the top sellers and that class (joined from
// it, or left for it). Only the lists are filtered: the counts and totals stay the whole range's.
const inClassFilter = (classFilter, side) => (item) => !classFilter || classFilter === 'A'
  || (side === 'entered' ? item.compare_class === classFilter : item.class === classFilter);

export const ClassChanges = ({ changes, onOpen, showClassMove = false, compact = false, classFilter = null, onClearClassFilter = null }) => {
  // The Dashboard's View by drop-down (2026-11-30, adviser B2), quantity first. Pieces exist only where the
  // backend served them (Unilever, dashboard_range._with_pieces); anywhere else the card stays in pesos and says so.
  const [view, setView] = useState(VIEW_BY.PIECES);
  if (!changes?.principals?.length) return null;
  const names = { unilever: 'Unilever', delmonte: 'Del Monte' };
  const multi = changes.principals.length > 1;
  const narrowed = classFilter && classFilter !== 'A';
  const piecesServed = changes.principals.some((p) => p.pieces_basis);
  const shownView = piecesServed ? view : VIEW_BY.PESOS;
  return (
    <CardShell
      title={classFilter ? `Changes in the top sellers · Class ${classFilter}` : 'Changes in the top sellers'}
      lede={compact ? null : 'Where changes happened'}
      // The order each list is in, said on the card (F4b, 2026-11-09): byChange below.
      // "Same months, a year apart" with the months named (2026-11-30, adviser A5): the backend ends both windows
      // at the last month with sales, so the label is the months actually compared.
      // D6 (Yuan, 2026-12-02): at most 12 months a year apart; a longer range compares its last 12 months.
      lead={(compact ? `Same months a year earlier, compares up to 12 months${changes.capped_to_12_months ? ' (the last 12 months of the range)' : ''}: ${changes.label} vs ${changes.compare_label}` : `${changes.label}, compared with ${changes.compare_label} (compares up to 12 months${changes.capped_to_12_months ? ': the last 12 months of the range' : ''}). Each list starts with the biggest change in revenue.`)
        + (compact ? '' : ' The amount beside each product is the change in its revenue between the two periods.')
        + generatedMonthsNote(changes)}
      leadVisible
      controls={compact ? (
        <ViewBySelect value={shownView} onChange={setView} piecesUnavailable={!piecesServed} />
      ) : null}
    >
      {classFilter && (
        <div className="range-class-filter" role="status">
          <span className="range-class-filter-chip">
            Class {classFilter}
            {onClearClassFilter && (
              <>
                {' · '}
                <button type="button" className="range-class-filter-clear" onClick={onClearClassFilter}>Clear</button>
              </>
            )}
          </span>
          <span className="range-class-filter-note">
            {narrowed
              ? `Only the products that moved between the top sellers and Class ${classFilter}.`
              : 'Class A is the top sellers, so every change below involves it.'}
          </span>
        </div>
      )}
      {changes.principals.map((p) => {
        const noun = p.grain === 'sku' ? 'products' : 'categories';
        const one = p.grain === 'sku' ? 'product' : 'category';
        // The Dashboard's rows under the class filter, and how many of them are possible code changes (said in
        // "How this is measured"; each such row is tagged).
        const shownEntered = (p.entered || []).filter(inClassFilter(classFilter, 'entered'));
        const shownLeft = (p.left || []).filter(inClassFilter(classFilter, 'left'));
        const recodeShown = [...shownEntered, ...shownLeft]
          .filter((i) => i.recode_candidate && !i.recode_candidate.merged).length;
        // A side where nothing at all was collected (Del Monte, Mar 2024 -
        // Feb 2025). The backend marks every compared category's revenue on
        // that side `not_collected` (backend/marts._unranked_side, only when
        // the principal has no real month in the range). Ranked from nothing,
        // that side has no top sellers, so the card used to say "0 categories
        // a year earlier" and list every current one as joined (audit FE-4,
        // 2026-10-21). No comparison is possible; it says so instead.
        const compareMissing = p.entered_compare_revenue_reason === 'not_collected'
          || p.left_compare_revenue_reason === 'not_collected';
        const nowMissing = p.entered_revenue_reason === 'not_collected'
          || p.left_revenue_reason === 'not_collected';
        const missingSide = compareMissing ? changes.compare_label : nowMissing ? changes.label : null;
        // "Open its forecast" for Unilever SKUs only: a Del Monte row is a
        // category, with no product forecast to open (ABCClassification's
        // openForecast, the same rule).
        const openRow = p.principal === 'unilever' ? onOpen : undefined;
        return (
          <div key={p.principal} className="range-change-block">
            {multi && <span className="pending-card-label">{names[p.principal] || p.principal}</span>}
            {p.blocked_reason ? <p className="range-blocked">{p.blocked_reason}</p> : missingSide ? (
              <p className="range-blocked">
                No comparison: {names[p.principal] || p.principal} sales were not collected for {missingSide}, so
                no {one} can be said to have joined or left the
                top sellers.{' '}
                {compareMissing
                  ? <>Top sellers in {changes.label}: <strong>{localeOrDash(p.class_a_count)}</strong> {noun}.</>
                  : <>Top sellers in {changes.compare_label}: <strong>{localeOrDash(p.compare_class_a_count)}</strong> {noun}.</>}
              </p>
            ) : (
              <>
                {crossesRegroup(changes, p) && (
                  <p className="range-regroup-note">
                    <strong>Del Monte regrouped its product categories in Jan 2025</strong>, so this comparison sets the
                    old sub-category names against the new ones: most categories below entered or left because they
                    were renamed, not because their sales changed.
                  </p>
                )}
                {!compact && (
                  <p className="range-note range-change-summary">
                    Top sellers: <strong>{localeOrDash(p.compare_class_a_count)}</strong> {noun} a year
                    earlier, <strong>{localeOrDash(p.class_a_count)}</strong> now
                    (<strong>{localeOrDash(p.stayed_count)}</strong> stayed).{' '}
                    {changeTotals(p)}
                  </p>
                )}
                {compact ? (
                  // The Dashboard (2026-11-25 redesign): both sides as one set
                  // of bars from a zero line, each the product's served change
                  // in revenue, tagged Joined or Left, with a sort switch.
                  <>
                    {!p.pieces_basis && <p className="range-note">{names[p.principal] || p.principal} is shown in pesos only: its sales come without pieces.</p>}
                    <ChangeBars
                      entered={shownEntered}
                      left={shownLeft}
                      onOpen={openRow}
                      view={p.pieces_basis ? shownView : VIEW_BY.PESOS}
                      label={changes.label}
                      compareLabel={changes.compare_label}
                    />
                  </>
                ) : (
                  <div className="pending-change-grid">
                    <ChangeList title={narrowed ? `Joined the top sellers from Class ${classFilter}` : 'Joined the top sellers'} tone="up" items={byChange((p.entered || []).filter(inClassFilter(classFilter, 'entered')))} noun={noun} onOpen={openRow} showClassMove={showClassMove} preview={LIST_PREVIEW} />
                    <ChangeList title={narrowed ? `Left the top sellers for Class ${classFilter}` : 'Left the top sellers'} tone="down" items={byChange((p.left || []).filter(inClassFilter(classFilter, 'left')))} noun={noun} onOpen={openRow} showClassMove={showClassMove} preview={LIST_PREVIEW} />
                  </div>
                )}
                {compact ? (
                  <HowMeasured>
                    <p>{p.revenue_rule}</p>
                    <p>Each bar is a {one}&apos;s change between {changes.compare_label} and {changes.label}: in pesos at {p.pesos_basis}, or in pieces when View by is Quantity. Joined from Class B: in Class B a year earlier, in the top sellers (Class A) now; Left for Class C: the other way. &quot;No sale&quot;: it sold nothing in that period.</p>
                    {p.pieces_basis && (
                      <p>Pieces: {p.pieces_basis}. Price per piece = pesos ÷ pieces for each period; its change is the newer price against the earlier one. A product with no pieces on a side has no price there, never one worked out from 0.</p>
                    )}
                    {p.pieces_basis && (
                      <p>The headline is the list&apos;s first row in the order picked, skipping a possible code change: its change in the measure View by shows, with both periods&apos; figures, then its change in the other measure. Then whether the change came more from the number of pieces sold or from the price: the price per piece in each period, and which of the two moved more, each compared as the ratio of now to a year earlier. A product with no sale in one period has no price there, so all of its change is in the number of pieces. More sold is better.</p>
                    )}
                    {p.pieces_basis && (
                      <p>Price/pc n/a: a side with no sale, or with returns at or above sales, has no meaningful price per piece.</p>
                    )}
                    {recodeShown > 0 && (
                      <p>
                        {recodeShown.toLocaleString()} marked &quot;Possible code change&quot; or &quot;Replaced by a new size&quot;: the
                        product stopped selling while a near-identical code started around the same month (or the reverse), or a pack
                        size was replaced by a new size. Unconfirmed until SSM confirms the pair, so it never leads the headline.
                      </p>
                    )}
                  </HowMeasured>
                ) : <p className="range-source">{p.revenue_rule}</p>}
              </>
            )}
          </div>
        );
      })}
    </CardShell>
  );
};

// Del Monte's product sales (GET /dashboard/product-sales): SSM has no
// product-level Del Monte sales, so these are its real sell-out split by
// each product's stock share (DEC-31) — every row an estimate. Shown under
// the data plan's own label (PROJECT_STATE §18.6), never as a KPI.
export const DEMO_PRODUCT_SALES_LABEL =
  'Demo: Del Monte product sales estimated from total sales × stock share — SSM has no product-level sales';
const PRODUCT_SALES_PREVIEW = 8;

// One row per product: its estimated pesos summed over the range's months. A month with no estimate (pesos
// null) adds nothing and is not counted; a product with no estimate in ANY month has pesos null (rendered as
// NOT_COLLECTED), never 0 — a summed 0 means estimates that added up to zero. Those products sort last.
export const productSalesTotals = (rows = []) => {
  const byProduct = new Map();
  for (const r of rows) {
    const key = r.product_key ?? r.sku_id;
    const entry = byProduct.get(key) || {
      product_key: r.product_key, sku_id: r.sku_id, product_name: r.product_name, pesos: null, months: new Set(),
    };
    if (r.pesos != null) {
      entry.pesos = (entry.pesos ?? 0) + r.pesos;
      entry.months.add(r.period);
    }
    byProduct.set(key, entry);
  }
  return [...byProduct.values()]
    .map((e) => ({ ...e, months: e.months.size }))
    .sort((a, b) => (a.pesos == null) - (b.pesos == null) || (b.pesos ?? 0) - (a.pesos ?? 0));
};

export const PRODUCT_SALES_COLUMNS = [
  { key: 'pesos', label: 'Estimated sales (₱)', sub: 'selling price, ex-VAT', render: (r) => formatCompactPesos(r.pesos) },
  { key: 'months', label: 'Months', sub: 'with an estimate', render: (r) => r.months },
];

export const DelMonteProductSalesCard = ({ sales, onOpenList }) => {
  if (!sales) return null;
  const totals = productSalesTotals(sales.rows);
  if (!totals.length) {
    return (
      <CardShell title="Del Monte product sales (demo)" blocked>
        <p className="range-blocked">No estimated product sales in {sales.label}.</p>
      </CardShell>
    );
  }
  return (
    <CardShell
      title="Del Monte product sales (demo)"
      lead={`${totals.length.toLocaleString()} products, ${sales.label}, highest estimated sales first.`}
    >
      <p className="range-regroup-note"><strong>{DEMO_PRODUCT_SALES_LABEL}.</strong></p>
      <ol className="range-product-list">
        {totals.slice(0, PRODUCT_SALES_PREVIEW).map((r) => (
          <li key={r.product_key ?? r.sku_id}>
            <ProductName name={r.product_name} code={r.sku_id} />
            <span className="range-product-value">{formatCompactPesos(r.pesos)}</span>
          </li>
        ))}
      </ol>
      {totals.length > PRODUCT_SALES_PREVIEW && (
        <button type="button" className="range-card-action" onClick={() => onOpenList(totals)}>
          See all {totals.length.toLocaleString()} products <ArrowRight size={12} aria-hidden="true" />
        </button>
      )}
    </CardShell>
  );
};
