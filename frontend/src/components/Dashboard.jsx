import React, { useEffect, useRef, useState } from 'react';
import { useOutletContext, useNavigate, useLocation, Link } from 'react-router-dom';
import PageHeader from './ui/PageHeader';
import InfoTip from './InfoTip';
import AtRiskProductsModal from './AtRiskProductsModal';
import ClassProductsModal from './ClassProductsModal';
import CountQualityModal from './CountQualityModal';
import {
  ClassChanges, IdleStockCard, ProductListModal, IDLE_COLUMNS, aboveRuleColumns,
} from './RangeCards';
import RangePicker from './RangePicker';
import { formatCompactCount, policyRatio, shareOf, stockChangeTone, urgencyParts } from '../utils/kpiMath';
import {
  SalesVsStockWidget,
  PortfolioForecastWidget,
} from './Charts';
import { PlanOrdersCard, PlanVsRuleCard } from './OrderCards';
import { formatCompactPesos } from '../utils/formatters';
import {
  getClassChanges, getDashboardData, getIdleStock, getStockBridge, getStockCountQuality, getStockDetail, peekDashboardData,
} from '../api/dashboard';
import { CHART_COLORS } from '../theme/colors';
import { ALL_PRINCIPALS, DEFAULT_PRINCIPAL, labelForPrincipal } from '../principals';
import { DEFAULT_STEP, DashSteps, PrincipalSwitch, showsSummary, stepOf } from './DashboardSteps';
import { staleCoverageNotice } from '../dataCoverage';
import { actNowSentence } from '../utils/actNowSentence';
import { couldRunOutNotCountedPill } from '../utils/notCountedLabels';
import { compareLabel, comparePeriod } from '../utils/stockCompare';
import { usePermissions } from '../permissions/context';
import { P } from '../permissions/keys';
import { PLACEHOLDER_START, isPlaceholderPeriod, isPreviewMode } from '../dataMode';
import { FIRST_DATA_YEAR } from '../dataCoverage';
import { COMPARE_MODES, compareOptionLabel, comparisonAvailable, comparisonRange, endAtLatest, periodToParam } from '../periodFilter';
import { FOLLOWS_RANGE } from './BasisTag';
import { useEntranceReplay } from '../theme/useEntranceReplay';
import { prefersReducedMotion } from '../theme/motion';
import RefreshingNote from './RefreshingNote';
import { DemoForecastList } from './DemoForecasts';
import { DemoOrderPlanCard } from './DemoOrderPlan';
import { formatDate, formatMonth, philippineDay } from '../utils/formatDate';
import { monthsBetween } from '../utils/timeline';
import { noSaleNote } from '../utils/aboveRuleNote';
import { calendarFactorText, calendarSignoffText, calendarYearsText } from '../utils/calendarAdjustment';
import { LoadingStatus, SkeletonChart, SkeletonLine, SkeletonStatCards } from './Skeleton';
import { AlertTriangle, CalendarX, Clock, Package, ShieldCheck, ShoppingCart, TrendingUp } from 'lucide-react';
import EmptyState from './ui/EmptyState';
import LoadError, { describeLoadError } from './ui/LoadError';
import SlowLoadNotice from './ui/SlowLoadNotice';
import SalesHeatmap from './SalesHeatmap';
import ClassShareCard from './ClassShareCard';
import { KpiBar, KpiSpark, KpiSplit, KpiTile, changePill } from './KpiTiles';
import { changeVerdict } from '../utils/changeVerdict';
import LocationCaveat from './ui/LocationCaveat';
import { ForecastByProductTable, ForecastDetails, HowFarOffCard, HowFastCard, IdleStockTable, OrderPlanExplainer, PiecesStockCard, ShelfLifeCard, StockBridgeCard, TiedUpCard } from './DashboardPieces';
import { MiniChanges, MiniForecastList, MiniOrderList, MiniShareBar, MiniStockLine, SectionHighlights } from './DashboardHighlights';
import { formatCompactQty } from '../utils/formatters';
import { demandHighlights } from '../utils/forecastHighlights';
import { NeedsDataCard } from './ui/cardParts';
import { calendarYearView } from './calendarYearView';
import { LABEL_SALES } from '../utils/threeWeekRule';
import './Dashboard.css';
import './Charts.css';
import { localeOrDash } from '../utils/formatNumber';

// value/contextLine for a KPI card whose backend field can be honestly
// null: blockedReason present -> render "—" with the reason underneath
// (KPICard's existing contextLine slot, directly under the value — no
// new prop needed); otherwise the real formatted value with its normal
// context line.
function kpiDisplay(value, blockedReason, formatter, normalContext) {
  if (blockedReason) return { value: '—', contextLine: blockedReason };
  return { value: formatter(value), contextLine: normalContext };
}

// When the stock behind a card was counted (GET /dashboard's stock_counts,
// the latest count): "stock counted Apr 6, 2026". A Del Monte count has no
// loaded date (its stored one is a 1st-of-month placeholder, never shown),
// so it names the month: "count month: Dec 2025 (exact date not recorded)".
function stockCountedLine(counts) {
  const usable = (counts || []).filter((c) => c.available);
  return usable.map((c) => {
    const who = usable.length > 1 ? `${PRINCIPAL_NAMES[c.principal] || c.principal} ` : '';
    // A plan made before the opening count was loaded starts from a projection, never a count (opening_basis).
    if (c.opening_basis === 'projected') {
      return `${who}PROJECTED opening stock (from the ${formatMonth(c.period)} count${c.counted_on ? `, counted ${formatDate(c.counted_on)}` : ''}, plus orders on the way, less sales)`;
    }
    return c.counted_on
      ? `${who}stock counted ${formatDate(c.counted_on)}`
      : `${who}count month: ${formatMonth(c.period)} (exact date not recorded)`;
  }).join(' · ') || null;
}

// GET /dashboard's sales/stock window covers the exact start-through-end
// range the picker applied — this page always sends both `period` and
// `startPeriod` (the picker opens on 12 months, DashboardLayout.jsx). The
// backend's own fallback, a fixed trailing 12 months ending at `period`,
// only applies to callers that omit the start; before startPeriod was
// sent, a range wider than 12 months (e.g. Apr 2023 - Mar 2026) silently
// clipped to its last 12, which read as "the start date does nothing."
// Weeks of cover follows the range's end (its count), not its start.
const MONTH_TO_NUM = {
  Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06',
  Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12',
};
const toPeriod = (month, year) =>
  month && year ? `${year}-${MONTH_TO_NUM[month]}` : undefined;

// 'YYYY-MM' -> 'Feb 2026'. Every figure on this page belongs to a specific
// month, and until 2026-09-23 no card said which: the Sales card read
// "This period's total sales" while the backend walks back to the most
// recent month that HAS data, which under All principals is Dec 2025 (Del
// Monte's last) against Unilever's own Feb 2026. Same card, same caption,
// two different months depending on a filter elsewhere on the page.
const NUM_TO_MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const periodLabel = (period) => {
  if (!period) return null;
  const [year, num] = String(period).split('-');
  return `${NUM_TO_MONTH[Number(num) - 1] || num} ${year}`;
};

// 'YYYY-MM-DD' -> 'Apr 6, 2026': the day a stock count was taken (GET
// /dashboard's kpis.soh_count_date, Inventory_Fact_Real.snapshot_date). The
// stock filed under "Mar 2026" is Unilever's count of Apr 6, 2026; the
// Technical Adviser read the bare month as a month-end figure, so stock
// figures name the count day whenever the backend knows it. Written with
// the app's shared formatDate so every page writes a day the same way.
const dayLabel = (day) => (day ? formatDate(day) : null);

// Names the principals a figure actually covers, but only when that is
// NARROWER than what the user asked for — saying "Unilever only" while the
// Unilever filter is already on would be noise. Under All principals it is
// the whole point: stock valuation and the ABC run are Unilever-only today
// (Del Monte carries no unit cost, and the latest ABC run has no Del Monte
// rows), which the page used to present as the portfolio's own numbers.
const PRINCIPAL_NAMES = { unilever: 'Unilever', delmonte: 'Del Monte' };
const coverageNote = (coverage, pagePrincipal) => {
  if (!coverage || coverage.length === 0) return null;
  if (pagePrincipal !== ALL_PRINCIPALS) return null;
  if (coverage.length > 1) return null;
  return `${PRINCIPAL_NAMES[coverage[0]] || coverage[0]} only`;
};

// The selected range's own sales total (kpis.sales_cumulative, data marts
// since 2026-10-04) under the Sales card's month: "₱391.1M over Mar 2025 –
// Feb 2026 (all 12 months)". Under All principals a month counts only when
// both principals have sales, so a part-year total names the months left out
// rather than passing for the year. Nothing for a one-month range, where the
// total is the card's own figure.
function rangeTotal(total, pagePrincipal) {
  if (!total) return null;
  if (total.value == null) return total.blocked_reason ? { short: null, detail: total.blocked_reason } : null;
  if ((total.months_in_range || 0) <= 1) return null;
  const partial = total.months_with_data !== total.months_in_range;
  const missing = total.missing_months || [];
  const short = `${formatCompactPesos(total.value)} over `
    + `${partial ? `${total.months_with_data} of ${total.months_in_range} months, ` : ''}${total.label}`;
  const detail = partial && missing.length
    ? `No ${pagePrincipal === ALL_PRINCIPALS ? 'figure for both principals' : 'sales on record'} in `
      + `${missing.map(periodLabel).join(', ')}; the range total covers the other months.`
    : `All ${total.months_in_range} months of the range have sales on record.`;
  return { short, detail };
}

// Sparkline + "vs last month" extras for a value card, from GET
// /dashboard's kpis.sales_trend / kpis.soh_trend (backend/chart_insights
// .py) — every number and month here is the backend's. The change renders
// as a shaded pill coloured by direction (Audrey's call, 2026-09-26):
// green when the figure rose, red when it fell, gray when flat — with the
// arrow repeating the direction so it never relies on colour alone.
// `noun` follows the comparison month ("vs Jan 2026 count") where the month
// alone would not say what was compared — the stock card's months are counts.
const trendExtras = (trend, color, noun = '') => {
  if (!trend) return {};
  const extras = {};
  if ((trend.points?.length ?? 0) >= 2) {
    extras.trend = { points: trend.points, color };
  }
  if (trend.delta_pct != null && trend.prev_period) {
    // The comparison month is the nearest earlier one WITH data (backend/
    // chart_insights.kpi_trend); months_apart says when that is not simply
    // last month, e.g. Del Monte's Dec 2025 against Sep 2025. When the gap
    // is a month the backend passed over as an unusual count (backend/
    // data_notes.py — Unilever's Feb 2026 stock), the pill stays as short as
    // the other cards' (Audrey, 2026-10-01): the chart below marks that
    // month as unusual and says why.
    const gap = (trend.skipped || []).length === 0 && trend.months_apart > 1
      ? ` (${trend.months_apart} months earlier)`
      : '';
    extras.deltaLine = `${Math.abs(trend.delta_pct).toFixed(1)}% vs ${periodLabel(trend.prev_period)}${noun ? ` ${noun}` : ''}${gap}`;
    extras.trendDirection = trend.delta_pct > 0 ? 'up' : trend.delta_pct < 0 ? 'down' : undefined;
    extras.deltaTone = trend.delta_pct > 0 ? 'positive' : trend.delta_pct < 0 ? 'negative' : 'neutral';
  } else if (trend.delta_blocked_reason) {
    // The nearest earlier count is more than a year back (kpi_trend's
    // MAX_COMPARE_GAP_MONTHS): no percentage, and the backend says why.
    extras.deltaLine = trend.delta_blocked_reason;
    extras.deltaTone = 'neutral';
  }
  return extras;
};

// "Share of Category A SKUs at/above safety stock" — display thresholds
// for the card's colour, not a pipeline rule: below 60% is an act-now
// signal (red), below 90% a watch (amber), otherwise healthy. The 9% live
// figure used to render in the neutral indigo every card wore, which read
// as "fine" for a number that plainly isn't.
const SAFETY_STOCK_WATCH = 0.9;
const SAFETY_STOCK_ACT = 0.6;
const safetyStockMetricType = (rate) => {
  if (rate == null) return undefined; // blocked: slate, no verdict
  if (rate < SAFETY_STOCK_ACT) return 'danger';
  if (rate < SAFETY_STOCK_WATCH) return 'watch';
  return 'healthy';
};

// One continuous page: no numbered sections, no per-section explanation.
// Each widget is tagged with the kind of analytics it answers, so the three
// types in the analytical mapping (reports/PROJECT_DIAGNOSIS_2026-09-21.md
// §3) are demonstrable at a glance without a paragraph above each one.
//   Descriptive — what happened
//   Predictive  — what happens next
//   Prescriptive— what to do about it
// The mapping has no diagnostic questions, so there is no Diagnostic card
// (removed 2026-09-24 together with GET /segment/summary).
// `realOnly` (preview mode only) tags a predictive or prescriptive widget
// that preview deliberately leaves on real data (backend/data_mode.py), so
// the page says which cards the placeholder months reach and which not.
//
// `question` is the plain question the card answers, and it leads (Technical
// Adviser, 2 Oct 2026: every card starts from "this answers: which products
// matter most?", and jargon is not a label). Read down the page the
// questions are the storyline: what happened -> which products matter ->
// what happens next -> what to do. `hint` is a few quiet words naming what
// the card shows; the analytics type stays as the small tag after them.
// The Client policy card is hidden (3 Oct 2026 analysis): its headline
// compares the plan with SSM's 3-week rule on one basis only, and the answer
// flips with the basis — more stock than the rule at peak (order-up-to)
// stock, less at average stock — pending SSM's answer on whether 3 weeks is
// a minimum or an average. GET /dashboard's policy_comparison serves neither
// of those two figures yet, so they can't be shown side by side from data.
// The widget and its props are untouched; set this to true to bring it back.
// On since 2026-11-30 (D7, Kelvin, on the revised mockup's default, pending Audrey): the plan's target stock
// against SSM's rule. SSM's answer on minimum vs average is still open; the card's own text states its basis.
const SHOW_POLICY_CARD = true;

// Why the "Suggested orders" card is empty for Del Monte. The card used to say only "No pending recommendations",
// which reads like a fault. Checked against SellOut_Fact_Real, 2026-10-20: no Del Monte category has three
// consecutive real months ending at its latest month (Dec 2025; the best any category has is 1), and the
// moving-average-3 model needs three, so no real forecast exists to plan an order from.
const DEL_MONTE_NO_ORDERS_REASON =
  'Del Monte has no real forecast, so nothing is recommended to order. No category has three consecutive months '
  + 'of real sales ending at its latest month, and the 3-month moving average needs three.';
// What an empty card says on the category-only principal: one note at the top
// of the page gives the reason (2026-11-05).
const CATEGORY_ONLY_EMPTY = 'Not available';
// The sentences that describe or interpret a chart are hidden for now
// (Audrey, 2026-10-13): the line under each card's title, the generated
// takeaways and the how-to-read notes, leaving a card its title, switches,
// legend and plot. What warns stays: synthetic months, missing data, an
// assumption SSM has not confirmed. Nothing is taken out of the widgets;
// the list of what is hidden is under .dashboard-plain in Dashboard.css.
// Set this to true to bring every sentence back.
const SHOW_CHART_DESCRIPTIONS = false;

// The origins a demonstration month is made of (GET /dashboard's
// demonstration.monthly_totals: real / interpolated / bridged / backcast
// pesos), in that order; null for a month that is not from it.
const DEMO_ORIGINS = ['real', 'interpolated', 'bridged', 'backcast'];
const demoOrigins = (month) => (month ? DEMO_ORIGINS.filter((k) => month[k] != null) : null);

// With synthetic data on, Del Monte: each year's bar also counts the
// demonstration's months with no real sales (its canonical monthly totals;
// never a sum of its category series, docs/DEMO_DATA.md) and lists them as
// synthetic, so AnnualViewChart hatches the bar and says how many. Real
// months keep their real figures. Unilever's generated months come in
// annual_sales itself.
//
// Only for the principal the demonstration is for (2026-10-18): under All
// principals the block is still Del Monte's, and adding its months to the
// combined years put Del Monte-only synthetic pesos into months the combined
// figure has no Unilever sales for, then counted the year as complete.
const withDemoYears = (annual, demonstration, principal) => {
  const generated = demonstration?.demonstration && demonstration.principal === principal
    ? (demonstration.monthly_totals || []).filter((m) => m.real == null && m.pesos != null)
    : [];
  if (!annual?.years || generated.length === 0) return annual;
  return {
    ...annual,
    years: annual.years.map((y) => {
      const extra = generated.filter((m) => m.period.startsWith(`${y.year}-`));
      if (extra.length === 0) return y;
      const periods = [y.first_month, y.last_month, ...extra.map((m) => m.period)].filter(Boolean).sort();
      return {
        ...y,
        sales: Math.round(((y.sales ?? 0) + extra.reduce((sum, m) => sum + m.pesos, 0)) * 100) / 100,
        months: y.months + extra.length,
        first_month: periods[0],
        last_month: periods[periods.length - 1],
        synthetic_months: [...(y.synthetic_months || []), ...extra.map((m) => m.period)].sort(),
      };
    }),
  };
};

// GET /dashboard's sales_vs_stock as the hero chart's rows. Used for the
// page's own range and for the comparison period's, so both lines are read
// the same way (count days only where the counts record one; flagged counts
// keep their reason).
const chartPoints = (payload, { synthetic = false } = {}) => {
  if (!payload) return [];
  const counts = (payload.kpis?.stock_counts || []).filter((c) => c.available);
  const dayKnown = counts.length === 0 || counts.every((c) => c.counted_on);
  const flags = new Map((payload.stock_on_hand_flags || []).map((f) => [f.period, f.reason]));
  // The latest month with data for this answer's principal, as served.
  const latestData = payload.latest_data_period_by_principal?.[payload.principal] ?? payload.latest_data_period ?? null;
  // With synthetic data on (the Topbar switch) and the server's demonstration
  // switch on, Del Monte's generated months come in a block of their own (GET
  // /dashboard's demonstration, schema demo; CLAUDE.md rule 2), never in the
  // real sales line. A month with no real sales takes the demonstration's
  // canonical monthly total as its estimate, drawn dotted beside the real
  // line, with how it was made for the tooltip.
  const demo = synthetic && payload.demonstration?.demonstration
    ? new Map((payload.demonstration.monthly_totals || []).map((m) => [m.period, m]))
    : null;
  const demoMonth = (pt) => (demo && pt.sales == null ? demo.get(pt.period) ?? null : null);
  // Retired synthetic_v2 stock (kind 'generated') is left out: synthetic data
  // comes from schema demo only, and the demonstration has no stock. The
  // backend still sends it in preview (post-merge data check, item B1).
  const retiredStock = (pt) => String(pt.stock_on_hand_estimated_kind || '').includes('generated');
  return (payload.sales_vs_stock || []).map((pt) => ({
    period: pt.period,
    sales: pt.sales,
    stockOnHand: pt.stock_on_hand,
    stockCountDay: dayKnown ? dayLabel(pt.stock_count_date) : null,
    received: pt.received,
    // Purchases estimated from stock counts and sales (Unilever has no
    // purchase records): the chart's Purchases view only, never a KPI.
    receivedEstimated: pt.received_estimated ?? null,
    receivedEstimatedNegativeSkus: pt.received_estimated_negative_skus ?? null,
    // The marts' estimates for months with no real figure, and returns
    // (DEC-31; 'filled' in real mode, 'generated' in preview): the chart and
    // its table only, labelled by kind, never a KPI.
    salesEstimated: demoMonth(pt)?.pesos ?? pt.sales_estimated ?? null,
    salesEstimatedKind: demoMonth(pt) ? 'demonstration' : (pt.sales_estimated_kind ?? null),
    salesOrigin: demoOrigins(demoMonth(pt)),
    stockEstimated: retiredStock(pt) ? null : (pt.stock_on_hand_estimated ?? null),
    stockEstimatedKind: retiredStock(pt) ? null : (pt.stock_on_hand_estimated_kind ?? null),
    returns: pt.returns ?? null,
    returnsEstimated: pt.returns_estimated ?? null,
    returnsEstimatedKind: pt.returns_estimated_kind ?? null,
    stockUnusual: flags.get(pt.period) || null,
    // Flagged even when no reason came with it: the chart then says "Reason
    // not recorded" rather than losing the flag.
    stockFlagged: flags.has(pt.period),
    // The month's sales are not SSM's own figure: a filled or generated row
    // counted so the month isn't a gap (backend/marts.py, COMPLETE MONTHS).
    salesSynthetic: pt.provenance?.sales === 'synthetic',
    // Why the month has no sales figure (backend/series_gaps.py, kelvin-etl
    // 2026-10-15): not_collected (Del Monte) or no data before 2023. Not for a
    // month after the principal's latest data (2026-11-28): the backend marks
    // those not_collected too, with Del Monte's collection-failure note, when
    // they are simply not loaded yet; with no reason, the month reads "No
    // figure on record".
    salesReason: pt.sales_reason && !(latestData && pt.period > latestData) ? pt.sales_reason : null,
  }));
};

// The shared comparison (src/periodFilter.js) as a KPI pill: the change from
// the comparison period's figure, coloured by direction, with what it was
// compared with spelled out ("range total vs Mar 2024 – Feb 2025"). Null when
// there is no earlier figure to divide by.
const comparePill = (now, then, label) => {
  if (now == null || then == null || !(Number(then) > 0)) return null;
  const pct = ((Number(now) - Number(then)) / Number(then)) * 100;
  return {
    deltaLine: `${Math.abs(pct).toFixed(1)}% ${label}`,
    // The change and what it compared, apart, for the stock card's boxes.
    pct,
    label,
    now: Number(now),
    then: Number(then),
    trendDirection: pct > 0 ? 'up' : pct < 0 ? 'down' : undefined,
    deltaTone: pct > 0 ? 'positive' : pct < 0 ? 'negative' : 'neutral',
  };
};

// What each kind of question is called on screen. The analytics terms
// (descriptive, predictive, prescriptive) stay in data-kind for the styles
// and for reviewers; SSM's staff read the plain words (Audrey, 2026-10-15).
// The mockup's eyebrows (2026-11-27, Audrey: match the mockup's headings).
const KIND_LABEL = { Summary: 'At a glance', Descriptive: 'What happened', Predictive: 'What’s next', Prescriptive: 'What to do' };

// Each question is a section heading (2026-10-16, no step numbers): the
// question with the section's one "?" (2026-11-05: what the period tag means
// and anything else worth knowing), a thin accent rule running to the right,
// then the period tag, the stock count's date and the kind.
// `hideKind` leaves out the kind label ("Looking back") for one section.
// `id` makes the slot a link target (#idle-stock, from the Reorder page).
// `finding` (F9, 2026-11-09): one plain sentence under the question, what the section's figures show and what
// that means, so the section can be retold without reading the chart.
// The mockup's section heading (2026-11-27, Audrey chose its style): the kind
// of question as a small eyebrow, then the question, its key words in the
// italic accent. No rule and no tag at the end of the line any more. The
// section's notes (the period it reads, and anything else worth knowing) stay
// behind the small "i" after the question.
const Slot = ({ kind, question, hint, realOnly = false, basis = null, finding = null, id, children }) => {
  const notes = [basis?.detail, hint?.more].filter(Boolean);
  const tipLabel = `More about ${hint?.name || 'this section'}`;
  return (
    <div className="dash-slot" data-kind={kind} id={id}>
      <div className="dash-kind-row">
        <span className="dash-kind">
          {KIND_LABEL[kind] || kind}
          {realOnly && (
            <span className="dash-real-only" title="Sample data reaches the charts that show history only. This card reads real data.">
              Real data only
            </span>
          )}
        </span>
        {question && (
          <h2 className="dash-question">
            {question}
            {/* Named for its section, so a screen reader's list of buttons does
                not read six identical "More about this section" (2026-10-22). */}
            {notes.length > 0 && (
              <InfoTip
                label={tipLabel}
                trigger={<><i className="dash-info-i" aria-hidden="true">i</i><span className="visually-hidden">{tipLabel}</span></>}
                triggerClassName="dash-info-btn"
                className="dash-tip-wrap"
              >
                {notes.map((line) => <span key={line} className="chart-tip-line">{line}</span>)}
              </InfoTip>
            )}
          </h2>
        )}
      </div>
      {/* The row's subgrid (Dashboard.css, .dash-row > .dash-slot) has two
          rows: the heading and ONE item. More than one item (the finding
          line, an action card, a second card) overlapped in that second row,
          hiding all but the last (seen 2026-11-25). They now share one
          stack, so every item shows, one under the other. */}
      {finding || React.Children.toArray(children).length > 1 ? (
        <div className="dash-slot-body">
          {finding && <p className="dash-finding">{finding}</p>}
          {children}
        </div>
      ) : children}
    </div>
  );
};

// The FIRST load only (nothing to show yet): the open tab's shape, so the page does not go blank (2026-12-03,
// Kelvin): the tiles where the tab shows them, the section's question, and a skeleton for every card of the tab:
// that card's own title, a line for its lede and its chart's silhouette at about its height (Kelvin, same day: "a
// skeleton for the cards as well so it's not just a white box"). The spinner in each card's centre is the same one
// the real cards carry while they load (Dashboard.css, "Loading inside each card"), because this sits in a
// `.dashboard-body is-loading`. Once a response has landed the real cards stay on screen instead (the one-build gate
// below no longer swaps them for this). Titles and questions are the cards' own fixed words, never data.
const TAB_SKELETON = {
  summary: {
    kind: 'Descriptive',
    question: <>Does our stock <span className="title-accent">match what we sell</span>?</>,
    cards: [
      { title: 'Pieces sold and stock on hand, by month', variant: 'bars', height: 300 },
      { title: 'How far off is each product?', variant: 'hbars', rows: 5, height: 220 },
      { title: 'How fast is stock moving?', variant: 'line', height: 180 },
    ],
  },
  sales: {
    kind: 'Descriptive',
    question: <>How have sales and stock <span className="title-accent">changed</span>?</>,
    cards: [
      { title: 'Sales and inventory value, by month (₱)', variant: 'bars', height: 300 },
      { title: 'Sales by month and year (₱)', variant: 'list', rows: 3, height: 160 },
    ],
  },
  products: {
    kind: 'Descriptive',
    question: <>Which products <span className="title-accent">matter most</span>?</>,
    pair: true,
    cards: [
      { title: 'Share by ABC class', variant: 'hbars', rows: 3, height: 240 },
      { title: 'Changes in the top sellers', variant: 'list', rows: 3, height: 240 },
    ],
  },
  forecast: {
    kind: 'Predictive',
    question: <>How much will <span className="title-accent">sell next month</span>?</>,
    cards: [{ title: 'Forecast demand', variant: 'line', height: 300 }],
  },
};

// One card's skeleton: its title (or a title bar), a lede line, and its chart's silhouette; the spinner comes from
// the CSS. Also stands in for a real card whose own request is still out (the top-seller changes on Top products).
const LoadingCard = ({ title = null, variant = 'line', height = 300, rows }) => (
  <div className="chart-widget skeleton-card dash-loading-card" aria-hidden="true">
    {title ? (
      <div className="chart-header">
        <div className="chart-title-area"><h4>{title}</h4></div>
      </div>
    ) : <SkeletonLine variant="title" />}
    <SkeletonLine width="58%" height="0.75rem" />
    <SkeletonChart variant={variant} height={height} rows={rows} />
  </div>
);

const TabSkeleton = ({ tab }) => {
  const plan = TAB_SKELETON[tab] || null;
  const cards = plan
    ? plan.cards.map((card) => <LoadingCard key={card.title} {...card} />)
    : <LoadingCard />;
  return (
    <div className="dash-tab-skeleton" aria-hidden="true">
      {showsSummary(tab) && (
        <div className="kpi-tiles">
          <SkeletonStatCards count={5} cardClassName="kpi-tile" />
        </div>
      )}
      <div className="dash-row dash-row-trend">
        <div className="dash-slot">
          <div className="dash-kind-row">
            {plan ? (
              <>
                <span className="dash-kind">{KIND_LABEL[plan.kind]}</span>
                <h2 className="dash-question">{plan.question}</h2>
              </>
            ) : <SkeletonLine width="5.5rem" height="1.1rem" />}
          </div>
          <div className={plan?.pair ? 'dash-pair' : 'dash-slot-body'}>{cards}</div>
        </div>
      </div>
    </div>
  );
};

// The sticky section menu's jump targets, in page order — the page's own
// story: the headline numbers, what happened, what's next, what to do. Each
// id sits on the row it names; the hint (the chip's tooltip) says which part
// of that story the section tells.
const DASH_SECTIONS = [
  { id: 'dash-summary', label: 'Summary', hint: 'The headline numbers' },
  { id: 'dash-sales', label: 'Sales & stock', hint: 'How sales and the value of stock changed over time' },
  { id: 'dash-abc', label: 'Top products', hint: 'The products that bring in most of the sales, and which joined or left them' },
  { id: 'dash-forecast', label: 'Forecast', hint: 'How much the top sellers will sell next' },
  { id: 'dash-order', label: 'What to order', hint: 'What to order now, and the money in stock that is not selling' },
  // The 3-week comparison is named only while its card is shown.
  ...(SHOW_POLICY_CARD ? [{ id: 'dash-policy', label: 'The 3-week rule', hint: "The plan's safety stock against SSM's 3-week rule" }] : []),
];

// The one plain sentence under each step's question (Audrey, 2026-10-15:
// the page tells one story for SSM's staff, from which products matter to
// what to order, as Sir Catubag asked on 2 Oct). No figures here: every
// number is on the cards, with its period and unit.
// Each section's line under its question (2026-10-21, Audrey: less text on
// the page): `text` is one short line; `more`, when there is more worth
// knowing, opens from the "?" beside it (Slot). Same facts as before, the
// units and the 9-in-10 band included.
const STORY = {
  sales: { name: 'sales and stock' },
  abc: {
    name: 'the top sellers',
    more: 'These top sellers are the ones the system forecasts and plans orders for.',
  },
  changes: {
    name: 'products that joined or left the top sellers',
    more: 'Compared with the same months a year earlier, with how much each one\'s sales changed.',
  },
  // The reliability check (MASE < 1) is a team decision (DEC-46), not confirmed by SSM or the adviser,
  // and the band's 9 in 10 is its design (z = 1.645), never measured
  // (Technical Adviser, 2 Oct 2026; 2026-10-22).
  forecast: {
    name: 'the forecast',
    more: 'Only the top sellers whose forecast test error was below the average month-to-month change in their sales before the test months (a reliability check the team adopted, '
      + 'not confirmed by SSM or the adviser).',
  },
  order: {
    name: 'suggested orders',
    more: "Critical means the product's stock is already below its safety stock. Safety stock uses each product's "
      + 'month-to-month demand variability scaled to days, a method pending adviser confirmation.',
  },
  idle: {
    name: 'stock with no sale',
    more: 'Valued at what SSM last paid for it.',
  },
};

const DASH_SECTION_IDS = DASH_SECTIONS.map((s) => s.id);

// The reason on the LP cards for an account without lp.view (GET
// /dashboard's lp_hidden).
const LP_HIDDEN_NOTE = 'Needs the reorder-recommendation permission';

// Safety stock for a Unilever SKU is set from its monthly demand variability,
// scaled to days (a daily series is impossible, DEC-03), a method awaiting the
// Technical Adviser's ruling (Technical Adviser, 2 Oct 2026: flag a pending
// method where it sets a number). 2026-10-22.
const SAFETY_STOCK_METHOD_NOTE = "Safety stock uses each product's monthly demand variability scaled to days, "
  + 'a method pending adviser confirmation.';

// Which section is being read, and whether the toolbar has stuck under the
// top bar. Both are read off the pane that scrolls, once per frame while it
// scrolls. That is .main-content (DashboardLayout), with the top bar sticky
// inside it. It used to read `.dashboard`, which was a scroll container of
// its own (overflow-y: auto) that never scrolled, being as tall as the page:
// the toolbar stuck to it and so never stuck, and the chips never followed
// the reader (fixed 2026-10-21; Dashboard.css .dashboard now clips instead).
// `enabled` is false until the sections exist (skeleton, error).
function useSectionSpy(toolbarRef, enabled) {
  const [active, setActive] = useState(DASH_SECTION_IDS[0]);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const bar = toolbarRef.current;
    const scroller = bar?.closest('.main-content') || bar?.closest('.dashboard');
    if (!bar || !scroller) return undefined;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const barRect = bar.getBoundingClientRect();
      // Stuck = resting against the top bar's bottom edge (or the pane's top
      // where there is no top bar).
      const topbar = scroller.querySelector(':scope > .topbar');
      const line = topbar ? topbar.getBoundingClientRect().bottom : scroller.getBoundingClientRect().top;
      setStuck(scroller.scrollTop > 0 && barRect.top <= line + 1);
      if (!enabled) return;
      // The last section whose top has reached the toolbar is the one being
      // read. At the very bottom the last one wins, even though it is too
      // short to ever scroll up to the toolbar.
      let current = DASH_SECTION_IDS[0];
      DASH_SECTION_IDS.forEach((id) => {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top - barRect.bottom <= 24) current = id;
      });
      const scrollable = scroller.scrollHeight > scroller.clientHeight + 2;
      const atEnd = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2;
      setActive(scrollable && atEnd ? DASH_SECTION_IDS[DASH_SECTION_IDS.length - 1] : current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    measure();
    return () => {
      scroller.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(frame);
    };
  }, [toolbarRef, enabled]);
  return { active, stuck };
}

// One chip per section; the current one is filled. Chips are buttons, not
// #hash links: a hash would land the section under the sticky toolbar and
// push a history entry per click.
// Also the Summary cards' links to the charts below them.
const jumpTo = (id) => {
  document.getElementById(id)?.scrollIntoView({
    behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    block: 'start',
  });
};

const Dashboard = () => {
  const { role, hasPermission } = usePermissions();
  const isAdmin = role === 'admin';
  const {
    startMonth, startYear, endMonth, endYear, principal, setPrincipal, dataMode, compare = COMPARE_MODES.YEAR, handleResetToLatestYear,
    dataLatest: outletLatest, latestPeriod: principalLatest = null,
  } = useOutletContext() || {};
  const preview = isPreviewMode(dataMode);
  const period = toPeriod(endMonth, endYear);
  const startPeriod = toPeriod(startMonth, startYear);
  // Every input the request varies on, principal included. It was
  // `period|startPeriod` only, which silently broke the principal filter
  // on this page: the fetch effect below early-returns when
  // loadedKey === requestKey, and switching principal leaves both periods
  // untouched, so the request was never issued and the dashboard kept
  // showing the previous principal's numbers. Nothing remounted it
  // either — DashboardLayout's <Outlet key={refreshKey}> only changes on
  // the Topbar's Refresh.
  const requestKey = `${period ?? ''}|${startPeriod ?? ''}|${principal ?? ''}`;

  // The comparison period (Month-over-month and year-over-year / Year-over-year /
  // Prior period (same duration) / No comparison, chosen beside the date picker) and its own GET /dashboard, so every
  // compared figure is measured exactly like the one beside it. Fetched
  // after the page's own answer lands, so it never slows the first view; a
  // comparison that would start before the data does is not fetched.
  // Equal months (2026-11-30, adviser A5): a range running past the principal's
  // latest month with sales ends there first, so "Jan – Dec 2026" with sales to
  // Feb compares Jan – Feb 2026 with Jan – Feb 2025, not with all of 2025.
  const versus = comparisonRange(
    endAtLatest({ startMonth, startYear, endMonth, endYear }, principalLatest), compare, preview ? PLACEHOLDER_START : undefined,
  );
  const versusKey = versus && !versus.beforeData ? `${versus.endPeriod}|${versus.startPeriod}|${principal ?? ''}` : null;
  const [versusLoaded, setVersusLoaded] = useState({ key: null, data: null, failed: false });
  // A comparison that starts before the data isn't fetched above, because the
  // cards compare whole periods. The hero chart can still show the part that
  // exists, month by month, so it fetches that part for itself. Not when the
  // range's own months already hold it (Jan 2023 onward against a year earlier).
  const dataFloor = preview ? PLACEHOLDER_START : { month: 'Jan', year: String(FIRST_DATA_YEAR) };
  const chartPart = versus?.beforeData ? comparisonAvailable(versus, dataFloor) : null;
  const chartPartKey = chartPart && chartPart.startPeriod < startPeriod
    ? `${chartPart.endPeriod}|${chartPart.startPeriod}|${principal ?? ''}`
    : null;
  const [chartPartLoaded, setChartPartLoaded] = useState({ key: null, data: null, failed: false });

  // `loaded` remembers WHICH range its data belongs to. When the range
  // changes, the previous range's view stays on screen (dimmed, labeled
  // "Updating") until the new one arrives, instead of blanking the page
  // for the whole request. Seeded from the response cache, so revisiting a
  // range already fetched this session renders on the first frame.
  const [loaded, setLoaded] = useState(() => {
    const cached = peekDashboardData({ period, startPeriod, principal });
    return cached ? { key: requestKey, data: cached } : null;
  });
  const [error, setError] = useState(null); // { key, message }
  // Bumped by "Try again" on a failed load, to re-run the fetch below.
  const [attempt, setAttempt] = useState(0);
  // The list behind "N below safety stock" (AtRiskProductsModal).
  const [showAtRisk, setShowAtRisk] = useState(false);
  const [showCountQuality, setShowCountQuality] = useState(false);
  const countQualityPrincipal = principal ?? DEFAULT_PRINCIPAL;
  const [countQualityState, setCountQualityState] = useState({ principal: null, data: null, loading: false, error: null });
  const [stockDetailState, setStockDetailState] = useState({ key: null, data: null, loading: false, error: null });
  const [stockBridgeState, setStockBridgeState] = useState({ key: null, data: null, loading: false, error: null });
  // The SSM target picked on the Summary card (103/105/108%), shared with the
  // Sales per year chart's dashed line and "to go" bar (2026-10-19). Null
  // until a level is picked: both then read the allocation's default_pct.
  const [allocPct, setAllocPct] = useState(null);
  // The class whose products are listed for the range (ClassProductsModal), or null.
  const [listedClass, setListedClass] = useState(null);
  // The class picked on the ABC ring, which filters "Changes in the top sellers" beside it (F5, 2026-11-09).
  // Keyed to the request, so a new range or principal starts unfiltered without an effect.
  const [abcFilter, setAbcFilter] = useState({ key: null, tier: null });
  const activeAbcFilter = abcFilter.key === requestKey ? abcFilter.tier : null;
  // Class A changes for the same range and principal (GET /dashboard/
  // class-changes), keyed like `loaded` so a stale range never shows.
  const [classChanges, setClassChanges] = useState(null); // { key, data }
  // The list behind a range card's figure: { kind, rows, loading, error }.
  const [rangeList, setRangeList] = useState(null);
  // Del Monte's estimated product sales (GET /dashboard/product-sales), on
  // the Del Monte view only.
  const navigate = useNavigate();
  const loadedKey = loaded?.key;

  // Every card, the portfolio forecast included, follows the Topbar's
  // principal filter (2026-09-30). The forecast card's own filter, and the
  // separate GET /dashboard it fetched for that scope, are on branch
  // parked/all-principals-filter.
  const pagePrincipal = principal ?? DEFAULT_PRINCIPAL;
  const stockBridgeRequestKey = `${pagePrincipal}|${startPeriod ?? ''}|${period ?? ''}`;
  const stockDetailRequestKey = stockBridgeRequestKey;

  useEffect(() => {
    if (loadedKey === requestKey) return undefined;
    let cancelled = false;
    setError(null);
    getDashboardData({ period, startPeriod, principal })
      .then((res) => {
        if (!cancelled) setLoaded({ key: requestKey, data: res });
      })
      .catch((err) => {
        if (!cancelled) setError({ key: requestKey, message: describeLoadError(err) });
      });
    return () => {
      cancelled = true;
    };
  }, [requestKey, loadedKey, period, startPeriod, principal, attempt]);

  useEffect(() => {
    if (countQualityPrincipal !== 'unilever') {
      setCountQualityState({ principal: countQualityPrincipal, data: null, loading: false, error: null });
      return undefined;
    }
    let cancelled = false;
    setCountQualityState({ principal: countQualityPrincipal, data: null, loading: true, error: null });
    getStockCountQuality({ principal: countQualityPrincipal })
      .then((res) => {
        if (!cancelled) setCountQualityState({ principal: countQualityPrincipal, data: res, loading: false, error: null });
      })
      .catch((err) => {
        if (!cancelled) setCountQualityState({ principal: countQualityPrincipal, data: null, loading: false, error: err.message });
      });
    return () => { cancelled = true; };
  }, [countQualityPrincipal]);

  useEffect(() => {
    if (pagePrincipal !== 'unilever') {
      setStockBridgeState({ key: stockBridgeRequestKey, data: null, loading: false, error: null });
      return undefined;
    }
    let cancelled = false;
    setStockBridgeState({ key: stockBridgeRequestKey, data: null, loading: true, error: null });
    getStockBridge({ period, startPeriod, principal: pagePrincipal })
      .then((res) => {
        if (!cancelled) setStockBridgeState({ key: stockBridgeRequestKey, data: res, loading: false, error: null });
      })
      .catch((err) => {
        if (!cancelled) setStockBridgeState({ key: stockBridgeRequestKey, data: null, loading: false, error: err.message });
      });
    return () => { cancelled = true; };
  }, [stockBridgeRequestKey, pagePrincipal, period, startPeriod]);

  useEffect(() => {
    if (pagePrincipal !== 'unilever') {
      setStockDetailState({ key: stockDetailRequestKey, data: null, loading: false, error: null });
      return undefined;
    }
    let cancelled = false;
    setStockDetailState({ key: stockDetailRequestKey, data: null, loading: true, error: null });
    getStockDetail({ period, startPeriod, principal: pagePrincipal })
      .then((res) => {
        if (!cancelled) setStockDetailState({ key: stockDetailRequestKey, data: res, loading: false, error: null });
      })
      .catch((err) => {
        if (!cancelled) setStockDetailState({ key: stockDetailRequestKey, data: null, loading: false, error: err.message });
      });
    return () => { cancelled = true; };
  }, [stockDetailRequestKey, pagePrincipal, period, startPeriod]);

  useEffect(() => {
    if (!versusKey || loadedKey !== requestKey) return undefined;
    let cancelled = false;
    getDashboardData({ period: versus.endPeriod, startPeriod: versus.startPeriod, principal })
      .then((res) => { if (!cancelled) setVersusLoaded({ key: versusKey, data: res, failed: false }); })
      .catch(() => { if (!cancelled) setVersusLoaded({ key: versusKey, data: null, failed: true }); });
    return () => { cancelled = true; };
    // versus' periods are read through versusKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [versusKey, loadedKey, requestKey, principal]);
  const prior = versusKey && versusLoaded.key === versusKey ? versusLoaded : null;

  useEffect(() => {
    if (!chartPartKey || loadedKey !== requestKey) return undefined;
    let cancelled = false;
    getDashboardData({ period: chartPart.endPeriod, startPeriod: chartPart.startPeriod, principal })
      .then((res) => { if (!cancelled) setChartPartLoaded({ key: chartPartKey, data: res, failed: false }); })
      .catch(() => { if (!cancelled) setChartPartLoaded({ key: chartPartKey, data: null, failed: true }); });
    return () => { cancelled = true; };
    // chartPart's periods are read through chartPartKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chartPartKey, loadedKey, requestKey, principal]);

  // The hero chart's own comparison (2026-11-30, Kelvin): the WHOLE range a year (or a period) earlier, so the months
  // after the latest sales still show last year's real bars ("Jan – Dec 2026" draws Mar – Dec 2025 in light bars).
  // The tiles and every compared figure keep the equal-months `versus` above (adviser A5); only the chart reads this.
  const chartVersus = comparisonRange({ startMonth, startYear, endMonth, endYear }, compare, preview ? PLACEHOLDER_START : undefined);
  const chartFullKey = chartVersus && !chartVersus.beforeData && versus && !versus.beforeData
    && chartVersus.endPeriod !== versus.endPeriod
    ? `${chartVersus.endPeriod}|${chartVersus.startPeriod}|${principal ?? ''}` : null;
  const [chartFullLoaded, setChartFullLoaded] = useState({ key: null, data: null, failed: false });
  useEffect(() => {
    if (!chartFullKey || loadedKey !== requestKey) return undefined;
    let cancelled = false;
    getDashboardData({ period: chartVersus.endPeriod, startPeriod: chartVersus.startPeriod, principal })
      .then((res) => { if (!cancelled) setChartFullLoaded({ key: chartFullKey, data: res, failed: false }); })
      .catch(() => { if (!cancelled) setChartFullLoaded({ key: chartFullKey, data: null, failed: true }); });
    return () => { cancelled = true; };
    // chartVersus' periods are read through chartFullKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chartFullKey, loadedKey, requestKey, principal]);
  const chartFull = chartFullKey && chartFullLoaded.key === chartFullKey ? chartFullLoaded : null;
  const priorPart = chartPartKey && chartPartLoaded.key === chartPartKey ? chartPartLoaded : null;

  // Every month on record, for the Sales by month and year heatmap (2026-11-25
  // redesign): the same GET /dashboard, asked for Jan of the first data year
  // to the principal's latest month, read for its monthly sales only. Fetched
  // after the page's own answer; a failure leaves only that card empty.
  const [heatLoaded, setHeatLoaded] = useState({ key: null, data: null, failed: false });
  const heatLatest = loaded?.data
    ? (loaded.data.latest_data_period_by_principal?.[principal ?? DEFAULT_PRINCIPAL] || loaded.data.latest_data_period || null)
    : null;
  const heatKey = heatLatest ? `${principal ?? DEFAULT_PRINCIPAL}|${heatLatest}` : null;
  useEffect(() => {
    if (!heatKey || heatLoaded.key === heatKey) return undefined;
    let cancelled = false;
    getDashboardData({ period: heatLatest, startPeriod: `${FIRST_DATA_YEAR}-01`, principal })
      .then((res) => { if (!cancelled) setHeatLoaded({ key: heatKey, data: res, failed: false }); })
      .catch(() => { if (!cancelled) setHeatLoaded({ key: heatKey, data: null, failed: true }); });
    return () => { cancelled = true; };
    // heatLatest is read through heatKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heatKey, principal]);
  const heatReady = heatKey && heatLoaded.key === heatKey;


  useEffect(() => {
    let cancelled = false;
    getClassChanges({ period, startPeriod, principal })
      .then((res) => { if (!cancelled) setClassChanges({ key: requestKey, data: res }); })
      // The card is extra to the page: on a failure it is left out, and the
      // rest of the dashboard stands.
      .catch(() => { if (!cancelled) setClassChanges({ key: requestKey, data: null }); });
    return () => { cancelled = true; };
  }, [requestKey, period, startPeriod, principal]);

  // Opens a range card's product list, fetched on demand for the same range:
  // 'idle' (stock with no sale) or 'above'.
  // 'above' (2026-10-22): the products behind the Stock cover card's "Above
  // SSM's 3-week rule" (GET /dashboard/stock-detail), most pesos above the
  // rule first; `meta` keeps the response's count date, sales window and
  // totals for the list's header (Technical Adviser, 2 Oct 2026: the list
  // behind a count one click away).
  // The forecast-miss lists ('over', 'category') moved with their card to
  // SKU Forecast on 2026-11-06.
  const openRangeList = (kind) => {
    setRangeList({ kind, rows: [], meta: null, loading: true, error: null });
    let meta = null;
    const request = kind === 'idle'
      ? getIdleStock({ period, principal }).then((res) => res.items || [])
      : getStockDetail({ period, startPeriod, principal }).then((res) => {
        const why = res.blocked_reason || res.cover_blocked_reason;
        if (why) throw new Error(why);
        meta = res;
        return (res.items || [])
          .filter((r) => r.above_rule_pesos > 0)
          .sort((a, b) => b.above_rule_pesos - a.above_rule_pesos);
      });
    request
      .then((rows) => setRangeList((prev) => (prev?.kind === kind ? { kind, rows, meta, loading: false, error: null } : prev)))
      .catch((err) => setRangeList((prev) => (prev?.kind === kind
        ? { kind, rows: [], loading: false, error: err.message || 'Failed to load the list' } : prev)));
  };

  const isRefreshing = Boolean(loaded) && loaded.key !== requestKey;

  const currentError = error?.key === requestKey ? error.message : null;

  // Also above the early returns (hooks). The section chips only work once
  // the sections exist, so they stay disabled under the skeleton or an error.
  // A range with no data (2026-10-16): no month of sales and nothing on the
  // chart, real or estimated. 'all' = nothing to show at all (no stock count
  // either), so the page says why instead of a page of blanks; 'sales' = no
  // sales, but a stock count stands, so the cards stay under a note. Never a
  // made-up 0 (CLAUDE.md hard rule 3).
  const rangeEmpty = (() => {
    if (!loaded || loaded.key !== requestKey) return null;
    const d = loaded.data || {};
    const sales = d.kpis?.sales_cumulative;
    if (!sales || sales.months_with_data !== 0) return null;
    const points = Array.isArray(d.sales_vs_stock) ? d.sales_vs_stock : [];
    const shown = (p) => [p.sales, p.stock_on_hand, p.sales_estimated, p.stock_on_hand_estimated].some((v) => v != null);
    if (points.some(shown)) return null;
    // Preview (synthetic data on): the labelled demonstration's months stand in the range (GET /dashboard's demonstration.
    // monthly_totals, schema demo), so a range of them is not "nothing to show" although no REAL month is in it (2026-11-18:
    // Del Monte Jan 2021 - Dec 2022 read "SSM's records start in January 2023" over 24 months of labelled back-cast).
    const generated = preview && d.demonstration?.demonstration && d.demonstration.principal === pagePrincipal
      ? (d.demonstration.monthly_totals || []) : [];
    if (generated.some((m) => m.pesos != null && (!startPeriod || m.period >= startPeriod) && (!period || m.period <= period))) return null;
    return d.kpis?.soh_value != null ? 'sales' : 'all';
  })();
  const emptyReason = (() => {
    if (!rangeEmpty) return null;
    const d = loaded.data;
    const latest = d.latest_data_period_by_principal?.[pagePrincipal] || d.latest_data_period;
    if (period && period < `${FIRST_DATA_YEAR}-01`) {
      return `SSM's records start in January ${FIRST_DATA_YEAR}, so there is nothing to show before then.`;
    }
    if (latest && startPeriod > latest) {
      return `The latest month with ${labelForPrincipal(pagePrincipal)} sales is ${periodLabel(latest)}; `
        + "later months haven't been loaded yet.";
    }
    return pagePrincipal === 'delmonte'
      ? 'No Del Monte sales are on record for these months. A month with no record can be a collection gap, not zero sales.'
      : `No sales were recorded for ${labelForPrincipal(pagePrincipal)} in these months.`;
  })();
  const latestRangeAction = handleResetToLatestYear && (
    <button type="button" className="btn btn-primary" onClick={handleResetToLatestYear}>Go to the latest data</button>
  );

  const sectionsReady = Boolean(loaded) && !currentError && rangeEmpty !== 'all';
  const toolbarRef = useRef(null);
  const { stuck: toolbarStuck } = useSectionSpy(toolbarRef, sectionsReady);
  // The section on show (DashboardSteps.jsx DASH_STEPS). A link to a card in another section
  // opens that section first, then brings the card into view.
  const [tab, setTab] = useState(DEFAULT_STEP);

  // ── One build per tab (2026-11-30, Audrey/Kelvin: cards and graphs loaded
  // piece by piece) ─────────────────────────────────────────────────────
  // A tab reads more than GET /dashboard: the "Compare with" period (versus),
  // the part of it the hero chart can show (chartPart), Class A changes and
  // every month on record (heat). Each landed on its own, after the cards had
  // already built, so text and series popped in late and Recharts re-drew on
  // the new data. Now a tab's cards wait until every request it shows has
  // settled (answered or failed), then build together, once. A request still
  // out after GATE_MS no longer holds the tab back: its card fills in later,
  // exactly as before, rather than leaving the page blank.
  const GATE_MS = 2500;
  const versusPending = Boolean(versusKey) && versusLoaded.key !== versusKey;
  const chartPartPending = Boolean(chartPartKey) && chartPartLoaded.key !== chartPartKey;
  const chartFullPending = Boolean(chartFullKey) && chartFullLoaded.key !== chartFullKey;
  const changesPending = Boolean(loaded) && classChanges?.key !== loaded.key;
  const heatPending = Boolean(heatKey) && !heatReady;
  const tabWaits = {
    summary: versusPending || chartPartPending || chartFullPending || changesPending,
    sales: versusPending || chartPartPending || chartFullPending || heatPending,
    products: changesPending,
  }[tab] || false;
  const gateKey = `${loadedKey ?? ''}|${tab}`;
  const [gateExpired, setGateExpired] = useState(null);
  useEffect(() => {
    if (!tabWaits) return undefined;
    const timer = setTimeout(() => setGateExpired(gateKey), GATE_MS);
    return () => clearTimeout(timer);
  }, [tabWaits, gateKey]);
  const tabReady = Boolean(loaded) && (!tabWaits || gateExpired === gateKey);
  // Since 2026-12-03 (Kelvin: "not make the card frame disappear, just add a
  // loading indicator on the center of the card") the gate no longer swaps
  // the cards for a placeholder: they stay on screen, and while the gate is
  // shut (or a new range loads) each carries a spinner at its centre over a
  // light veil (`is-loading` on .dashboard-body; Dashboard.css). The numbers
  // fill in under the veil and show together when it lifts. The entrance
  // build plays when a tab opens, not when its data lands, because replaying
  // it then would fade every card out and back in. Must sit above the early
  // returns below: hooks cannot be called conditionally.
  const cardsLoading = !tabReady || isRefreshing;
  const enterCycle = useEntranceReplay(tab);

  const goTo = (id) => {
    const target = stepOf(id);
    if (target && target !== tab) {
      setTab(target);
      requestAnimationFrame(() => requestAnimationFrame(() => jumpTo(id)));
    } else {
      jumpTo(id);
    }
  };

  // /#idle-stock (the Reorder page links here, 2026-10-22): once the cards
  // have loaded, bring the idle-stock card into view, once per arrival.
  // Once per visit, not per location.key: the layout keeps the hash when it
  // rewrites the address on a filter change (DashboardLayout, 2026-10-24),
  // and each rewrite is a new key, which used to jump back to the card.
  const location = useLocation();
  const hashScrolled = useRef(false);
  useEffect(() => {
    if (location.hash !== '#idle-stock') {
      hashScrolled.current = false;
      return;
    }
    if (!sectionsReady || hashScrolled.current) return;
    // The card is in the Order step: open it first.
    if (tab !== stepOf('idle-stock')) {
      setTab(stepOf('idle-stock'));
      return;
    }
    const el = document.getElementById('idle-stock');
    if (!el) return;
    hashScrolled.current = true;
    el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  }, [sectionsReady, location.hash, tab]);

  // Header is rendered in every state — loading, error and loaded — rather
  // than only on success. The date picker lives inside it, so blanking the
  // whole page on load meant the control the user had just changed
  // disappeared underneath them on every single refetch, and an error left
  // them with no way to pick a different range to recover.
  //
  // The date picker sits in a toolbar with the section menu that sticks
  // under the top bar once the title scrolls away (2026-09-25), so the range
  // stays in reach however far down the page someone has read. The
  // principal filter needs no such help: it is in the top bar, which never
  // scrolls.
  const header = (
    <>
      <PageHeader className="dash-page-header" title="Inventory" accent="pulse">
        {/* The question the whole page answers, before any number (Sir
            Catubag, 2 Oct: a reader measures every card against it). One
            line since 2026-10-21, with no "?" (Audrey, 2026-10-22). */}
        <p className="dash-main-question">
          Monitor inventory, forecast demand and decide <strong className="title-accent">how much of each product to order</strong>.
        </p>
      </PageHeader>
      <div className={`dash-toolbar${toolbarStuck ? ' is-stuck' : ''}`} ref={toolbarRef}>
        <DashSteps active={tab} onPick={setTab} enabled={sectionsReady} />
        <div className="dctls">
          {setPrincipal && <PrincipalSwitch principal={principal} setPrincipal={setPrincipal} />}
          {/* The same picker and panel, in the mockup's look (2026-11-27,
              Audrey: keep the button, restyle it; DashboardSteps.css). */}
          <div className="dctl">
            <span className="dctl-label">Range</span>
            <RangePicker compareLabel="Compare" />
          </div>
        </div>
      </div>
    </>
  );

  if (currentError) {
    return (
      <div className="dashboard">
        <div className="dashboard-content">
          {header}
          <LoadError what="the dashboard" message={currentError} onRetry={() => setAttempt((n) => n + 1)} />
        </div>
      </div>
    );
  }

  if (!loaded) {
    return (
      <div className="dashboard">
        <div className="dashboard-content">
          {header}
          <LoadingStatus>Loading dashboard data…</LoadingStatus>
          <SlowLoadNotice />
          {/* The open tab's own shape, every card framed and loading (2026-12-03), not one card. */}
          <div className="dashboard-body is-loading" aria-hidden="true"><TabSkeleton tab={tab} /></div>
        </div>
      </div>
    );
  }

  if (rangeEmpty === 'all') {
    return (
      <div className="dashboard">
        <div className="dashboard-content">
          {header}
          <EmptyState
            role="status"
            icon={CalendarX}
            title={`No data for ${startMonth} ${startYear} – ${endMonth} ${endYear}`}
            actions={latestRangeAction}
          >
            <p>{emptyReason}</p>
            <p>Pick another range above, or jump to the latest months that have data.</p>
          </EmptyState>
        </div>
      </div>
    );
  }

  const { data } = loaded;
  const kpis = data.kpis || {};
  // Preview only: the payload's own placeholder window (null in real mode),
  // which marks the months and the cards the placeholder data reaches.
  const placeholder = data.data_mode?.placeholder ?? null;
  // The fields this payload left on real data (backend/data_mode.py). With
  // the what-if forecasts built, the predictive and prescriptive cards
  // follow the five-year history too; without them they stay real and say so.
  const realOnly = new Set(data.data_mode?.real_only || []);
  const portfolioRealOnly = preview && realOnly.has('portfolio_forecast');
  const placeholderNote = (period) => (
    isPlaceholderPeriod(period, placeholder)
      ? `${periodLabel(period)} is a generated month — these classes come from generated sales, not SSM's.`
      : null
  );

  // Each card names the month it is for, and the principals it covers when
  // those are narrower than the page's own filter — see periodLabel /
  // coverageNote above for why both are necessary.
  const salesMonth = periodLabel(kpis.sales_period);
  const sohMonth = periodLabel(kpis.soh_period);
  const sohCoverage = coverageNote(kpis.soh_coverage, pagePrincipal);
  // Only under All principals (GET /dashboard's vat_note): the combined
  // pesos mix Unilever's VAT-inclusive amounts with Del Monte's
  // VAT-exclusive ones, and the card must say so rather than imply one basis.
  const vatNote = data.vat_note || null;
  // The tax basis of a single principal's pesos (sales_vs_stock_basis.sales),
  // so the figure states its unit in full: "₱27.9M · Feb 2026 · incl. VAT".
  // A Del Monte range can bring "(except Aug 2023, recorded with tax)"; that
  // aside matters on the card only when the card's own month is the one
  // recorded with tax — and then that month IS tax-inclusive.
  const salesBasisRaw = data.sales_vs_stock_basis?.sales || null;
  const salesBasis = !salesBasisRaw ? null
    : salesMonth && salesBasisRaw.includes(salesMonth) ? 'selling price, VAT-inclusive (recorded with tax)'
      : salesBasisRaw.split(' (')[0];
  // One context line (UI pass): the month and the range's own total, both
  // periods stated. The price basis and the months behind the total sit in
  // the card's "?".
  const salesRange = kpis.sales_blocked_reason ? null : rangeTotal(kpis.sales_cumulative, pagePrincipal);
  // The annual card's "?" (its latest month is the latest with sales, not
  // the range's end): the price basis, the VAT note, the range's months.
  const salesTooltip = [
    salesBasis ? `Sales at ${salesBasis}.` : null,
    vatNote ? `${vatNote}.` : null,
    salesRange?.detail,
  ].filter(Boolean).join(' ');
  // The stock card also answers SSM's own rule (client meeting, Sep 2026:
  // keep three weeks of sales in stock) with the backend's weeks_of_cover,
  // so the target and the actual sit on one line. Since the data marts
  // (DEC-36, 2026-10-04) it reads the card's own count, the one at the
  // range's end, against the 12 months of sales up to that count; the
  // tooltip names that year.
  const cover = kpis.weeks_of_cover || {};
  // SSM's rule as served (GET /dashboard inventory.policy_weeks); no written-in
  // fallback (2026-11-28): with none served, nothing on the page shows a rule.
  const policyWeeks = data.inventory?.policy_weeks ?? null;
  const coverWindow = cover.sales_window
    ? `${periodLabel(cover.sales_window.start)} – ${periodLabel(cover.sales_window.end)}`
    : null;
  // The weeks figure names the sales it is measured in, so "6.2 weeks"
  // never reads as weeks of the range on screen. Not a final figure while
  // the backend serves a caveat (Unilever: stock is the Ilocos Sur
  // warehouse's, product sales La Union's, a match SSM has not confirmed):
  // the card says "provisional" and the tooltip gives the caveat as served.
  const coverProvisional = Boolean(cover.caveat);
  // Del Monte's year has sales in only some months (6 of 12 in 2025); the
  // average is over those, and the tooltip says so rather than imply a year.
  const coverMonthsNote = cover.months_used != null && cover.months_used < 12
    ? ` Only ${cover.months_used} of those months have sales on record; the average is over those.`
    : '';
  // The inventory and stock-cover cards' "?" (2026-10-11): what the card
  // used to spell out in lines of text, one short paragraph each.
  const inventoryTooltip = [
    'Stock on hand at each product\'s last purchase price (the buying price), which is not SSM\'s true cost, so the '
      + 'value is an estimate. It is the stock count at the end of the selected range, not a total over the range, so '
      + 'it changes with the date filter.',
    // What the tile shows, and nothing it does not (2026-11-28: this used to
    // describe the detail card's boxes, gone since the tiles of 2026-11-25).
    'The change beside it compares with the previous stock count on record, skipping an earlier count marked unusual.',
  ];
  // The figure's unit is the backend's weeks_of_cover.basis (2026-10-22):
  // 'pieces' (Unilever: pieces in stock ÷ pieces sold a week, so no price
  // enters it) or 'pesos' (Del Monte has no pack size: stock at last purchase
  // price ÷ sales at selling price). The "?" used to blame the two prices for
  // the Unilever figure too, which is in pieces (backend/routers/dashboard.py
  // cover_at). The product list behind "Above the 3-week rule" (GET
  // /dashboard/stock-detail) works in pesos, so its own cover differs.
  const coverInPieces = cover.basis === 'pieces';
  const coverTooltip = [
    cover.value != null && coverWindow
      ? (coverInPieces
        ? `Stock cover = pieces in stock ÷ average pieces sold per week over ${coverWindow}, the 12 months up to the count.`
        : `Stock cover = stock value (at last purchase price) ÷ average weekly sales (at selling price) over ${coverWindow}, `
          + 'the 12 months up to the count.')
        + coverMonthsNote
        + (policyWeeks != null
          ? ` SSM's rule is to keep ${policyWeeks} weeks of sales in stock: the black mark on the bar, which runs to ${policyWeeks * 2} weeks.`
          : '')
      : null,
    cover.value == null ? null
      : coverInPieces
        ? 'Both sides are in pieces, so no price enters this figure. The product list behind "Above the '
          + `${policyWeeks != null ? `${policyWeeks}-week ` : ''}rule" is worked out in pesos (stock at last purchase price, sales at selling price), so `
          + 'the weeks it shows differ from this one.'
        // Two price bases in one ratio: cover reads lower than on one basis.
        : 'Stock is valued at last purchase price and sales at selling price, so cover reads lower than it would on '
          + 'one price basis.',
    coverProvisional ? `Provisional: ${cover.caveat}.` : null,
  ];
  // The count the cover is measured at, for the card's face (2026-10-22: it
  // was on hover only). Del Monte's count has no recorded day.
  const coverCountLine = cover.value == null ? null
    : cover.stock_count_date ? `Stock counted ${dayLabel(cover.stock_count_date)}`
      : cover.stock_period ? `${periodLabel(cover.stock_period)} count (exact date not recorded)` : null;
  // Stock is valued at the SOH file's own extended cost — each product's
  // last purchase price (Inventory_Fact.valuation) — and dated by the day it
  // was counted, not by the month it is filed under: "At last purchase
  // price · stock counted Apr 6, 2026". A count with no recorded day (Del
  // Monte: its stored date is a 1st-of-month placeholder) names its month
  // instead — kpis.stock_counts, the same line the safety-stock card uses.
  const latestCounts = (kpis.stock_counts || []).filter((c) => c.available);
  const countDayKnown = latestCounts.length === 0 || latestCounts.every((c) => c.counted_on);
  const countDay = countDayKnown ? dayLabel(kpis.soh_count_date) : null;
  const countLabel = stockCountedLine(kpis.stock_counts)
    || (countDay ? `counted ${countDay}` : sohMonth ? `${sohMonth} count` : null);
  // Said once for the Summary section, in a chip (2026-11-05). A card reading a
  // different count keeps its own date, so every figure still shows its count.
  const countChip = countLabel ? `${countLabel.charAt(0).toUpperCase()}${countLabel.slice(1)}` : null;
  const sohValue = kpiDisplay(
    kpis.soh_value, kpis.soh_value_blocked_reason, formatCompactPesos,
    ['At last purchase price (an estimate, not SSM’s confirmed cost)', countLabel, sohCoverage].filter(Boolean).join(' · '),
  );
  // The same count in pieces (kpis.soh_snapshot.pieces: cases x pack size
  // + loose pieces), short on the card with the exact figure on hover.
  // Unilever only: Del Monte's files carry no pack size, so the backend
  // sends null there with the reason (pieces_note), and the card says it
  // is in pesos only rather than drawing a partial total.
  const sohPieces = kpis.soh_snapshot?.pieces ?? null;
  const piecesNote = kpis.soh_snapshot?.pieces_note || null;
  const inventorySubtitle = sohValue.value === '—' ? sohValue.contextLine
    : sohPieces != null ? `${formatCompactCount(sohPieces)} pieces · at last purchase price, an estimate`
      : piecesNote ? 'Pesos only (no pack size on file) · at last purchase price, an estimate' : 'At last purchase price, an estimate';
  const inventorySubtitleTitle = sohValue.value === '—' ? undefined
    : sohPieces != null ? `${Math.round(sohPieces).toLocaleString()} pieces (cases × pack size + loose pieces)`
      : piecesNote || undefined;

  // The hero chart's rows (chartPoints), and what it compares them with: the
  // "Compare with" setting and that period's rows once they land. Its months
  // are the ones this answer is about (loadedKey), so during a range change the
  // chart on screen stays one consistent picture.
  const salesVsStock = chartPoints(data, { synthetic: preview });
  // The Sales vs Inventory card's answer (2026-11-25 redesign), from its own
  // served months: the range's highest real sales month, and the latest stock
  // value on its own. Sample-data months and months with no figure are not
  // candidates; under two real months, none. The first-month-against-last-month
  // stock change it carried until 2026-11-30 is gone: the adviser called that
  // comparison misleading (29 Nov, A5: compare the month before or the same
  // month a year earlier, which the tiles and the comparison strip do).
  // D1 (Yuan, 2026-12-02): the headline is the range's LAST month with sales, and the stock is that month's own count,
  // shown with its flag when flagged, beside the last unflagged count in the range.
  const svsFlags = Object.fromEntries((data.stock_on_hand_flags || []).map((f) => [f.period, f.reason]));
  const svsLede = (() => {
    const real = salesVsStock.filter((p) => typeof p.sales === 'number' && !p.salesSynthetic);
    if (!real.length) return null;
    const head = real[real.length - 1];
    const headStock = salesVsStock.find((p) => p.period === head.period && typeof p.stockOnHand === 'number' && p.stockOnHand > 0) || null;
    const flag = headStock ? svsFlags[head.period] : null;
    const clean = [...salesVsStock].reverse()
      .find((p) => typeof p.stockOnHand === 'number' && p.stockOnHand > 0 && p.period <= head.period && !svsFlags[p.period]) || null;
    // Worded as the pieces view's headline (2026-12-03, Kelvin: one short line beside the figure, then one line for the
    // last unflagged count). Same served months and figures as before.
    const stockText = headStock
      ? ` · stock worth ${formatCompactPesos(headStock.stockOnHand)}${flag ? ' · count flagged' : ''}`
      : ' · no stock count that month';
    const foot = flag && clean && clean.period !== head.period
      ? `Last unflagged count, ${periodLabel(clean.period)}: stock worth ${formatCompactPesos(clean.stockOnHand)}.` : null;
    return { num: formatCompactPesos(head.sales), text: `sold in ${periodLabel(head.period)}${stockText}`, foot };
  })();
  // Every month on record (heatLoaded above), for the heatmap.
  const heatPoints = heatReady && heatLoaded.data
    ? chartPoints(heatLoaded.data).filter((p) => p.period >= `${FIRST_DATA_YEAR}-01`)
    : [];
  const [shownEnd, shownStart] = (loadedKey || '').split('|');
  const chartRange = { start: shownStart || null, end: shownEnd || null };
  const chartCompareAnswer = versus?.beforeData ? priorPart : prior;
  // The whole range earlier when the range runs past the latest sales (chartFull above), else the tiles' comparison.
  const chartCompare = chartFullKey
    ? {
        mode: compare,
        shift: chartVersus.shift,
        label: chartVersus.label,
        floor: periodToParam(dataFloor.month, dataFloor.year),
        points: chartFull?.data ? chartPoints(chartFull.data, { synthetic: preview }) : [],
        pending: !chartFull,
        failed: Boolean(chartFull?.failed),
      }
    : versus
    ? {
        mode: compare,
        shift: versus.shift,
        label: versus.label,
        floor: periodToParam(dataFloor.month, dataFloor.year),
        points: chartCompareAnswer?.data ? chartPoints(chartCompareAnswer.data, { synthetic: preview }) : [],
        pending: versus.beforeData ? Boolean(chartPartKey) && !priorPart : !prior,
        failed: Boolean(chartCompareAnswer?.failed),
      }
    : null;

  const abcMix = (data.abc_mix || []).map((d) => ({
    tier: d.tier,
    count: d.count,
    sharePct: d.revenue_share_pct,
    revenue: d.revenue ?? null,
  }));
  // The principals the ABC run covers (GET /dashboard's abc_coverage), named
  // when narrower than the page's filter: under All principals the latest
  // run is usually Unilever's alone, so the ring, the warehouse-status bars
  // and the below-safety-stock card are Unilever figures and say so.
  const abcCoverage = coverageNote(data.abc_coverage, pagePrincipal);
  // What one ranked row is: Del Monte is ranked by product category (DEC-03).
  const abcCovered = data.abc_coverage || [];
  const abcUnits = abcCovered.length === 1 && abcCovered[0] === 'delmonte'
    ? 'categories'
    : abcCovered.includes('delmonte') ? 'items' : 'products';

  // The page's own payload, so the card and the MASE reliability count
  // (GET /dashboard's forecast block) describe the page's principal.
  const portfolioForecast = data.portfolio_forecast || {};
  // With synthetic data on, Del Monte: the demonstration's category forecasts
  // (GET /dashboard's demonstration.forecasts), shown under the empty card.
  const demoForecasts = preview && pagePrincipal === 'delmonte' && data.demonstration?.demonstration
    ? data.demonstration.forecasts || [] : [];
  // ...and its order plan and dead stock (the same block), shown under the empty "Suggested orders" card.
  const demoPlan = preview && pagePrincipal === 'delmonte' && data.demonstration?.demonstration
    ? data.demonstration : null;
  const forecastReliability = data.forecast || null;
  // A real-only forecast card in preview has nothing in the placeholder
  // months by construction — dropped rather than drawn as a blank run.
  // The one stored forecast is for the month after the latest sales month
  // (Mar 2026). It is drawn only when the range ends on that latest month;
  // an earlier range would put Mar 2026 right after its last month, as if
  // the next month (2024 then Mar 2026). The card says where to look then.
  const forecastPeriod = portfolioForecast.insight?.forecast_period ?? null;
  // The forecast card always shows the latest forecast whatever the range (Yuan, 2026-12-02). When the range does not
  // reach the latest month with sales, the actual sales beside it are the same number of months ending there
  // (GET /dashboard portfolio_forecast.actual_window), and the card says so.
  const forecastBeyondRange = false;
  const forecastNote = null;
  const actualWindow = portfolioForecast.actual_window || null;
  const forecastWindowNote = actualWindow && !actualWindow.follows_range && forecastPeriod
    ? `The forecast is for ${periodLabel(forecastPeriod)}, the month after the latest sales, whatever the range; `
      + `the actual sales beside it are ${actualWindow.label}, the months before it.`
    : null;
  // The calendar factor inside the forecast (GET /dashboard's
  // portfolio_forecast.calendar_adjustment, 2026-10-19): the forecast card,
  // the error card and the order plan's cards all say it, from this one block.
  const calendarAdj = portfolioForecast.calendar_adjustment?.applied ? portfolioForecast.calendar_adjustment : null;
  const portfolioSeries = (portfolioForecast.series || [])
    .filter((pt) => !(forecastBeyondRange && pt.period > period))
    .filter((pt) => !(portfolioRealOnly && isPlaceholderPeriod(pt.period, placeholder)))
    .map((pt) => ({
    period: pt.period,
    actual: pt.actual,
    forecast: pt.forecast,
    confidenceLower: pt.confidence_lower,
    confidenceUpper: pt.confidence_upper,
    // The same month's forecast before the calendar factor (its own month only).
    beforeAdjustment: calendarAdj && pt.period === calendarAdj.forecast_period ? calendarAdj.before_pieces : null,
  }));

  const reorderPreview = data.reorder_preview || {};
  const reorderRows = (reorderPreview.rows || []).map((r) => ({
    sku: r.sku_id,
    product: r.product_name,
    urgency: r.urgency,
    orderQty: r.q_i,
    // Why that urgency: the stock it was judged on (0 when the product is
    // missing from the opening count) against its safety stock.
    stock: r.current_stock ?? null,
    safetyStock: r.ss_i ?? null,
    // The need the order fills up to: the plan's target stock (rop_i, served on every row).
    target: r.rop_i ?? null,
    // This month's forecast (forecast_units), the first layer of the need (the order explainer, 2026-11-30).
    forecast: r.forecast_units ?? null,
    notInCount: Boolean(r.stock_not_in_count),
    // What the supplier allocation left the order short of the need (short_units), and the product's ABC class as the
    // Reorder page shows it (tier, tier_period, tier_is_current): What to order's Orders card (2026-12-04).
    short: r.short_units ?? null,
    tier: r.tier ?? null,
    tierPeriod: r.tier_period ?? null,
    tierIsCurrent: r.tier_is_current ?? null,
    // Flagged to check before ordering (review_flag), as the Reorder page
    // flags it (Technical Adviser, 2 Oct 2026: what to order, and what not
    // to order blindly).
    needsReview: r.needs_review === true,
    reviewReasons: r.review_reasons || [],
  }));
  // The plan's products by status for What to order's rules line (2026-12-04): out of stock (not counted) first and
  // taken out of Could run out / Running low, so the counts add up to the plan (utils/kpiMath.urgencyParts, the
  // backend's out_of_stock_by_urgency). Null when the served counts do not add up, so no count is shown.
  const planParts = urgencyParts({
    pending: reorderPreview.plan_count,
    critical: reorderPreview.critical_count,
    urgent: reorderPreview.urgent_count,
    noData: reorderPreview.no_data_count,
    outOfStock: reorderPreview.out_of_stock_count,
    outOfStockBy: reorderPreview.out_of_stock_by_urgency,
  });
  const planStatusCount = (key) => (planParts ? planParts.find((p) => p.key === key)?.value ?? 0 : null);
  // The planned SKUs' share of the latest month's pieces: this card's own
  // last actual against the Summary card's pieces for the same month.
  const latestPortfolioActual = [...portfolioSeries].reverse().find((pt) => pt.actual != null) || null;
  const salesSnap = kpis.sales_snapshot || null;
  const piecesShare = latestPortfolioActual && salesSnap?.pieces > 0 && salesSnap.period === latestPortfolioActual.period
    ? {
      pct: (latestPortfolioActual.actual / salesSnap.pieces) * 100,
      period: periodLabel(salesSnap.period),
      all: salesSnap.pieces,
      theirs: latestPortfolioActual.actual,
    }
    : null;

  // Hero-strip figures. Each reads the same backend field the widget
  // below it is drawn from, so a card and its chart can never disagree; a
  // missing field renders "—" with the reason, never 0.

  // An account without lp.view gets GET /dashboard with every LP-derived
  // figure left out and lp_hidden set (Yuan's permissions proposal): those
  // cards say why they're empty, and the reorder and policy widgets are
  // not drawn at all rather than drawn with zeros.
  const lpHidden = data.lp_hidden === true;
  // The LP cycle every LP figure on the page belongs to ("Mar 2026"),
  // written "Mar 2026 plan" beside each one.
  const lp = data.lp || {};
  const lpCycleLabel = periodLabel(lp.cycle_date ? String(lp.cycle_date).slice(0, 7) : null);
  const exposure = data.safety_stock_exposure || {};
  // The ring ranks the selected range; plan and safety-stock figures use the
  // Tier A list from their ABC run (t12m_new, DEC-38), so labels name its period.
  // Under All principals safety_stock_exposure.tier_a_count is BOTH
  // principals' Tier A (2026-10-24: 190 = Unilever's products as of Feb 2026
  // + Del Monte's categories as of Dec 2025, tier_a_periods), while the plan
  // and its forecasts (forecast.total_count, 189) are Unilever's alone: Del
  // Monte has no product forecasts and no plan. So the plan's label names
  // Unilever's run, and the safety-stock card names both runs instead of
  // calling all 190 "in the order plan". GET /dashboard sends no count per
  // principal, so the split is said in words, never worked out here.
  const tierPeriods = exposure.tier_a_periods || {};
  const mixedTier = Object.keys(tierPeriods).length > 1;
  const tierPeriodsText = Object.entries(tierPeriods)
    .sort((a, b) => (b[0] === 'Unilever') - (a[0] === 'Unilever'))
    .map(([who, p]) => `${who} as of ${periodLabel(p)}`).join(', ');
  const planTierPeriod = mixedTier ? tierPeriods.Unilever ?? null : exposure.tier_a_period;
  const planTierLabel = planTierPeriod ? `Top sellers as of ${periodLabel(planTierPeriod)}` : 'Top sellers';
  const planTierPhrase = planTierPeriod ? `top sellers as of ${periodLabel(planTierPeriod)}` : 'top sellers';
  const bothTierRuns = Boolean(mixedTier && tierPeriods.Unilever && tierPeriods['Del Monte']);
  // The Below safety stock card's line under its bar, All principals only.
  const belowScopeNote = bothTierRuns
    ? `Unilever's products as of ${periodLabel(tierPeriods.Unilever)} and Del Monte's categories as of `
      + `${periodLabel(tierPeriods['Del Monte'])}. The order plan does not cover Del Monte, so its categories can't be checked.`
    : null;
  const exposureReason = lpHidden
    ? LP_HIDDEN_NOTE
    : exposure.blocked_reason || 'Safety-stock exposure cannot be measured yet';
  // Health tier for the safety-stock card, from the same rate the
  // exposure figures are derived from.
  const ssTier = safetyStockMetricType(kpis.safety_stock_rate ?? null);
  const belowSs = kpiDisplay(
    exposure.below_count ?? null, exposure.below_count == null ? exposureReason : null,
    (v) => `${localeOrDash(v)} of ${(exposure.comparable_count ?? 0).toLocaleString()}`,
    // Two dates meet in this figure — the LP plan's safety stock and the
    // stock count it is checked against (the latest count, stock_counts) —
    // so both are named.
    [
      'Class A SKUs with a stock count',
      lpCycleLabel ? `${lpCycleLabel} plan` : null,
      stockCountedLine(exposure.stock_counts),
      abcCoverage,
    ].filter(Boolean).join(' · ')
  );
  // A range ending before the plan's opening count: the card shows the
  // current plan's figure, like the pending-reorder card, and says it does
  // not follow the date range (safety_stock_exposure.pinned_to_plan).
  const ssPinned = Boolean(exposure.pinned_to_plan) && exposure.below_count != null;
  const ssPinnedFlag = ssPinned ? {
    label: 'Current plan',
    tone: 'info',
    detail: `Safety stock exists only for the ${lpCycleLabel ? `${lpCycleLabel} ` : 'current '}plan, which starts from the `
      + `${periodLabel(exposure.plan_opening_period) || 'latest'} stock count. Your date range ends before that, so this `
      + `card shows the plan's own figure and does not follow the date range.`,
  } : null;
  const belowSsTooltip = `Of the Class A SKUs the ${lpCycleLabel ? `${lpCycleLabel} ` : ''}plan covers that have a `
    + 'stock count, how many hold less than their safety stock — the plan\'s own figure for each SKU, in pieces.';

  // Pending action count — the "what to do" figure in the hero strip. Now
  // the CURRENT LP cycle only: it counted every undecided row ever written,
  // so 179 leftovers from runs going back to 2023-05 were being presented
  // as work awaiting a decision today (429 against the real 250).
  const pendingCount = data.recommendations?.product_count ?? 0;
  // No order plan covers this scope at all: GET /dashboard's lp.cycle_date
  // is null only when the scope has no plan row in any status
  // (backend/lp_cycle.current_cycle), so a fully decided plan still counts
  // as covered. That is Del Monte today: it has no SKU-level sales to
  // forecast. Its Reorder Recommendations card used to say "0 products, nothing
  // awaiting a decision" and Suggested orders "No pending recommendations",
  // as if a plan existed and were done (audit FE-1, 2026-10-21). Both now
  // say there is no plan, in the Reorder page's own words
  // (ReorderRecommendations.jsx, the empty table).
  const noPlan = !lpHidden && !lp.cycle_date;
  const noPlanNote = pagePrincipal === 'delmonte'
    ? 'The order plan does not cover Del Monte: it has no SKU-level sales to forecast, so there are no reorder recommendations for it.'
    : 'No run of the order plan has produced recommendations for this scope yet.';
  // Non-null only when this payload knows a newer month than the layout's
  // "today": a month loaded since the layout last read GET /data-mode.
  const coverageStale = staleCoverageNotice(data.latest_data_period, outletLatest);
  // The cards connected (Technical Adviser, 2 Oct 2026): which products
  // matter (ABC card) -> which are at risk (the count below, and the list
  // behind it) -> what to order (Reorder Recs). The list is GET
  // /dashboard's safety_stock_exposure.below_items — the rows the count was
  // taken from — so it opens only when there is a count and its rows.
  const belowItems = exposure.below_items || [];
  const canListAtRisk = !lpHidden && (exposure.below_count ?? 0) > 0 && belowItems.length > 0;
  const openAtRisk = () => setShowAtRisk(true);


  // The range cards (RangeCards.jsx). Class A changes arrive on their own
  // request; only the answer for the range on screen is shown.
  const rangeChanges = classChanges?.key === loaded.key ? classChanges.data : null;
  // Every product link opens SKU Forecast, which needs forecast.view: without it there is no link.
  const openForecast = hasPermission(P.FORECAST_VIEW) ? (sku) => navigate(`/forecast?sku=${encodeURIComponent(sku)}`) : undefined;

  // ── The shared comparison on the inventory card ──────────────────────
  // Stock compares the COUNT at each range's end (a snapshot); with "Same
  // months last year" it is the card's "vs a year ago" box. It says what it
  // compared, and a gap says so instead of a percentage (Del Monte has no
  // stock count from Mar 2024 to Feb 2025).
  const noEarlierData = { deltaLine: `No comparison: the data starts Jan ${preview ? PLACEHOLDER_START.year : FIRST_DATA_YEAR}` };
  const stockCompare = (() => {
    if (!versus || kpis.soh_value == null) return {};
    if (versus.beforeData) return noEarlierData;
    if (!prior) return {};
    if (prior.failed) return { deltaLine: `Could not load ${versus.label} to compare` };
    const then = prior.data?.kpis || {};
    // The backend falls back to the latest count on or before each range's
    // end. The earlier count may sit no further from its range's end than
    // this range's count sits from its own, so the two counts are as far
    // apart as the two ranges and "vs a year ago" means a year. Until
    // 2026-10-21 it only had to fall inside the comparison range: for a
    // whole-year range a Feb 2024 count passed as Dec 2024's, and Del Monte
    // compared Dec 2025 with it, 22 months back, as "a year ago" (audit
    // FE-3; Del Monte has no count from Mar 2024 to Feb 2025). No tolerance
    // is invented: this range's own lag is the allowance, 0 months when its
    // count is in its last month.
    const lagNow = kpis.soh_period ? Math.max(monthsBetween(kpis.soh_period, period).length - 1, 0) : 0;
    const lagThen = then.soh_period ? monthsBetween(then.soh_period, versus.endPeriod).length - 1 : null;
    // The two counts must sit the same distance before their range ends, so
    // they are exactly as far apart as the ranges: an old count could
    // otherwise be met by a CLOSER one, or by itself (Del Monte Mar 2024 –
    // Feb 2025 found Feb 2024 on both sides and showed 0%; audit NEW3-FE-1).
    if (then.soh_value != null && lagThen != null && lagThen >= 0 && lagThen < lagNow
      && then.soh_period >= versus.startPeriod) {
      return {
        deltaLine: `No count a year before the ${periodLabel(kpis.soh_period)} one to compare `
          + `(the nearest is ${periodLabel(then.soh_period)})`,
      };
    }
    if (then.soh_value == null || lagThen == null || lagThen < 0 || lagThen > lagNow
      || then.soh_period < versus.startPeriod) {
      const earliest = monthsBetween(versus.startPeriod, versus.endPeriod).slice(-(lagNow + 1))[0] || versus.endPeriod;
      return {
        deltaLine: earliest === versus.endPeriod
          ? `No stock count in ${periodLabel(versus.endPeriod)} to compare`
          : `No stock count from ${periodLabel(earliest)} to ${periodLabel(versus.endPeriod)} to compare`,
      };
    }
    const thenCounts = (then.stock_counts || []).filter((c) => c.available);
    const thenDayKnown = thenCounts.length === 0 || thenCounts.every((c) => c.counted_on);
    const thenLabel = (thenDayKnown && then.soh_count_date
      ? `vs count of ${dayLabel(then.soh_count_date)}`
      : then.soh_period ? `vs ${periodLabel(then.soh_period)} count` : `vs the end of ${versus.label}`)
      + (then.soh_period && then.soh_period !== versus.endPeriod ? ' (nearest earlier count)' : '')
      + (then.soh_count_note ? ' (a count marked unusual)' : '');
    return comparePill(kpis.soh_value, then.soh_value, thenLabel) || {};
  })();

  // ── Period basis of every card (BasisTag) ─────────────────────────────
  // Which cards move with the date filter, and what the others are pinned
  // to, so a filter change never looks like a card that failed to update.
  const planBasis = {
    label: lpCycleLabel ? `${lpCycleLabel} plan` : 'Current plan',
    follows: false,
    detail: 'Does not change with the date filter: it reads the current order plan, its opening stock count '
      + 'and its Class A list.',
  };
  const rangeBasis = { label: 'Selected range', follows: true, detail: FOLLOWS_RANGE };
  const annualChartSales = preview
    ? withDemoYears(data.annual_sales, data.demonstration, pagePrincipal)
    : data.annual_sales;
  const selectedYearView = calendarYearView(data.annual_sales, data.allocation || {}, endYear);
  const allocation = selectedYearView?.allocation || data.allocation || {};
  const BASIS = {
    sales: { ...rangeBasis, detail: `${FOLLOWS_RANGE} The big figure is the range's last month; the range total is under it.` },
    stock: {
      label: 'Range-end count',
      follows: true,
      detail: `${FOLLOWS_RANGE} It is the stock count at the end of the selected range, not a total over the range.`,
    },
    plan: planBasis,
    chart: {
      ...rangeBasis,
      detail: `${FOLLOWS_RANGE} The chart shows the selected months and, in a lighter shade, the months they are `
        + 'compared with, from the "Compare with" setting. The panel under it shows each month\'s change.',
    },
    abc: {
      ...rangeBasis,
      // abc_basis.note is left out: it carries fixed counts ("as of 2026-02:
      // 175 here, 189 there") that do not follow the range or the principal
      // (177 and 190 under All principals, Mar 2025 – Feb 2026). The card's
      // own note gives both counts as served.
      detail: `${FOLLOWS_RANGE} Classes are ranked on sales over the whole range.`
        + (data.abc_basis ? ` ${data.abc_basis.label}.` : '')
        + (data.abc_basis?.differs_from_planning_basis && data.abc_basis.planning_basis?.unilever?.label
          ? ` The order plan keeps Unilever's own list instead: ${data.abc_basis.planning_basis.unilever.label}.`
          : ''),
    },
    classChanges: {
      label: 'Range vs a year earlier',
      follows: true,
      detail: `${FOLLOWS_RANGE} It compares the selected range with the same months a year earlier; a range that runs past the latest month with sales ends at that month first, so equal months are compared.`,
    },
    idle: {
      label: 'Range-end count',
      follows: true,
      detail: `${FOLLOWS_RANGE} It reads the stock count at the range's end and the months with no sales before it.`,
    },
    forecast: {
      ...rangeBasis,
      detail: `${FOLLOWS_RANGE} The past months follow the range; the forecast month is the one after the latest `
        + 'sales, drawn when the range ends there.',
    },
    allocation: {
      label: selectedYearView
        ? `${selectedYearView.basisYear} → ${selectedYearView.allocationYear}`
        : 'Selected year',
      follows: true,
      detail: `${FOLLOWS_RANGE} The selected calendar year's allocation is based on the previous calendar year's sales. `
        + 'This changes the visual reference only; it does not change the LP plan.',
    },
  };

  // ── The top row (HeroKpis.jsx): the figures above, side by side ─────────
  const yoy = selectedYearView?.yoy || null;
  const rangeSales = kpis.sales_cumulative || {};
  // Synthetic months (generated to complete the range, not SSM's files) are
  // named in the banner above the cards. Each figure built on them says so
  // on its own card too (the Technical Adviser: what is real and what is
  // generated must be visible where the number is). Only the selected
  // range's months are known here (kpis.sales_cumulative.synthetic_months).
  const syntheticInRange = rangeSales.synthetic_months || [];
  const monthsText = (list) => list.map(periodLabel).join(', ');
  const rangeSyntheticMark = syntheticInRange.length > 0
    ? `Includes ${syntheticInRange.length} generated month${syntheticInRange.length === 1 ? '' : 's'}`
    : null;
  const allocSyntheticMark = selectedYearView?.syntheticMonths.length > 0
    ? `Calendar year ${selectedYearView.year} sales include generated months: ${monthsText(selectedYearView.syntheticMonths)}`
    : null;
  // The chart's sentence quotes two months; say so when either is synthetic.
  const insightSynthetic = syntheticInRange.filter((m) => (data.sales_vs_stock_insight?.text || '').includes(periodLabel(m)));
  const chartSyntheticNote = insightSynthetic.length > 0
    ? `${monthsText(insightSynthetic)} ${insightSynthetic.length === 1 ? 'is a generated month' : 'are generated months'}, `
      + 'not SSM\u2019s own figures.'
    : null;
  const annualCard = {
    allocation,
    yoy,
    yearView: selectedYearView,
    allocSynthetic: allocSyntheticMark,
    basis: {
      label: selectedYearView
        ? `Calendar year ${selectedYearView.basisYear} → ${selectedYearView.allocationYear}`
        : 'Selected calendar year',
      follows: true,
      detail: `${FOLLOWS_RANGE} The selected year’s allocation is based on the previous calendar year’s sales. `
        + 'Partial previous years show a monthly reference only. This does not change the LP plan.',
    },
    tooltip: salesTooltip,
  };
  // ── The three KPI cards (HeroKpis.jsx, 2026-10-11) ───────────────────
  // Each shows a figure, one supporting line and the date it is for; how a
  // figure is formed, and what moves with the date filter, is in its "?".
  const capitalise = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : null);
  const hasStock = sohValue.value !== '—';
  const inventoryCover = hasStock && cover.value != null
    ? {
      weeks: Number(cover.value),
      provisional: coverProvisional,
      stockValue: cover.stock_value ?? null,
      basis: cover.basis ?? null,
      counted: [coverCountLine === countChip || cover.stock_period === kpis.soh_period ? null : coverCountLine,
        coverageNote(cover.coverage, pagePrincipal)].filter(Boolean).join(' · ') || null,
    }
    : null;
  // When the plan was generated (lp.lp_generated_at), so a figure that moved
  // since yesterday can be traced to a re-run (the LP ran on 19 Oct 2026
  // while the cards were being checked).
  const planRun = lp.lp_generated_at ? dayLabel(philippineDay(lp.lp_generated_at)) : null;
  // When the served forecasts were written (lp.forecast_generated_at), for the
  // stale-plan note's plain sentence.
  const forecastRun = lp.forecast_generated_at ? dayLabel(philippineDay(lp.forecast_generated_at)) : null;
  // The plan orders the same gated SKUs the forecast card sums, from their
  // stored forecasts: when those carry the calendar factor, every plan row
  // made after that forecast is built on it. lp.is_stale is true when even
  // one row predates it (2026-10-22: one leftover decided row did), which
  // used to hide the note while 109 of 110 rows carried the factor; the
  // Technical Adviser's sign-off must be visible wherever it moves an order.
  const planRows = lp.row_count ?? 0;
  const olderPlanRows = lp.stale_row_count ?? 0;
  const planCalendarNote = calendarAdj && !lpHidden && lp.cycle_date && planRows > olderPlanRows
    ? `The order quantities are built on the calendar-adjusted forecast (${calendarFactorText(calendarAdj)} for `
      + `${periodLabel(calendarAdj.forecast_period)}, learned from ${calendarYearsText(calendarAdj) || 'earlier years'})`
      + `${calendarSignoffText(calendarAdj.signed_off) ? `, ${calendarSignoffText(calendarAdj.signed_off)}` : ''}`
      + `${olderPlanRows > 0 ? ` (${localeOrDash(olderPlanRows)} of the ${localeOrDash(planRows)} plan rows predate it)` : ''}.`
    : null;
  const planCalendarSummary = calendarAdj && !lpHidden && lp.cycle_date && planRows > olderPlanRows
    ? `${calendarFactorText(calendarAdj)} · ${periodLabel(calendarAdj.forecast_period)}`
      + `${calendarSignoffText(calendarAdj.signed_off) ? ' · review pending' : ''}`
    : null;
  const planLabel = lpCycleLabel ? `${lpCycleLabel} plan${planRun ? ` · run ${planRun}` : ''}` : null;
  // Below safety stock: the count, the SKUs it was checked on, and the two
  // dates that meet in it (the plan's safety stock, the stock count).
  const belowBlocked = belowSs.value === '—';
  const belowTooltip = belowBlocked ? null : [
    belowSsTooltip,
    `${(exposure.comparable_count ?? 0).toLocaleString()} of the ${(exposure.tier_a_count ?? 0).toLocaleString()} `
      + `Class A ${abcUnits}${tierPeriodsText ? ` (${mixedTier ? tierPeriodsText : `as of ${periodLabel(exposure.tier_a_period)}`})` : ''} `
      + 'have both a safety stock in the plan and a stock count. The others can\'t be checked and are left out of both numbers.'
      + (bothTierRuns ? ' Del Monte\'s categories are among them: the order plan does not cover Del Monte.' : ''),
    'A planned SKU missing from the stock count is left out here; the order plan reads it as 0 on hand, '
      + 'so What to order can count more products below safety stock.',
    'The ABC page judges the same plan on the latest stock count, so its below-safety-stock number can differ.',
    ssPinnedFlag ? ssPinnedFlag.detail
      : `The ${lpCycleLabel ? `${lpCycleLabel} ` : ''}order plan, the latest one. This card does not change with `
        + 'the date filter: safety stock exists only for the current plan.',
    // A method awaiting the Technical Adviser's sign-off, said where it sets
    // the number (Technical Adviser, 2 Oct 2026; CLAUDE.md known open items).
    SAFETY_STOCK_METHOD_NOTE,
  ];
  // Reorder recommendations: the Reorder page's own three counts, from
  // reorder_preview.action_counts (2026-11-05), so the below-target count is
  // the same on both pages.
  const actions = lpHidden || noPlan || !(reorderPreview.plan_count > 0) ? null : reorderPreview.action_counts ?? null;
  // What still waits for someone, as the Reorder page counts it: a row with
  // nothing to order has no decision to make.
  const awaitingCount = actions ? actions.act_now + actions.review_later : reorderPreview.pending_count;
  // The whole plan stays the card's figure, so the rows add up to it: a row
  // already decided that orders something is its own row, once there is one.
  const decidedCount = actions ? reorderPreview.plan_count - awaitingCount - actions.no_order : 0;
  const pendingParts = actions ? [
    { key: 'actNow', value: actions.act_now },
    { key: 'reviewLater', value: actions.review_later },
    { key: 'noOrder', value: actions.no_order },
    ...(decidedCount > 0 ? [{ key: 'decided', value: decidedCount }] : []),
  ] : null;
  // One finding per section (F9, 2026-11-09): what the served figures show, then what that means, in words a
  // non-analyst can retell. Built only from values this page already shows; a part with no figure is left out,
  // and no part is a new calculation. Top products and the idle-stock card already lead with their own finding.
  // D-P1 (Yuan, 2026-12-03): one count with one name on every page, the Reorder page's Act Now breakdown:
  // below target + not in the stock count (both in the plan, awaiting a decision). Top sellers outside the plan are not in it.
  const actNowBlock = lpHidden || noPlan ? null : reorderPreview.act_now || null;
  const notCountedCount = actNowBlock?.out_of_stock ?? null;
  const actNowCount = actNowBlock && actNowBlock.below_target != null && actNowBlock.out_of_stock != null
    ? actNowBlock.below_target + actNowBlock.out_of_stock : actions?.act_now ?? null;
  const notCountedNote = notCountedCount > 0 ? ` (${localeOrDash(notCountedCount)} not in the stock count)` : '';
  // F6 (2026-12-04): the same sentence as Reorder Recommendations' Act now (utils/actNowSentence.js).
  const actNowWords = actNowBlock ? actNowSentence({
    belowTarget: actNowBlock.below_target, notCounted: notCountedCount, outside: actNowBlock.check_manually ?? 0,
  }) : null;
  const summaryFinding = (() => {
    const parts = [];
    if (actNowWords) {
      parts.push(`act now: ${actNowWords}`);
    } else if (actNowCount != null) {
      parts.push(`${localeOrDash(actNowCount)} ${actNowCount === 1 ? 'product is' : 'products are'} below target or not counted`
        + ` and ${actNowCount === 1 ? 'needs' : 'need'} an order decision`);
    }
    if (inventoryCover?.weeks != null) {
      parts.push(`stock covers ${inventoryCover.weeks.toFixed(1)} weeks of sales against SSM's ${policyWeeks}-week rule`);
    }
    if (!belowBlocked && exposure.comparable_count > 0 && exposure.below_count != null) {
      parts.push(`${localeOrDash(exposure.below_count)} of the ${localeOrDash(exposure.comparable_count)} top sellers checked `
        + 'are below safety stock');
    }
    if (parts.length === 0) return null;
    const lead = parts.join('; ');
    return `${lead.charAt(0).toUpperCase()}${lead.slice(1)}.${actNowCount > 0 ? ' Start with those orders, under What to order.' : ''}`;
  })();
  // The selected calendar year (selectedYearView): its sales so far against the same months a year earlier.
  const salesFinding = selectedYearView?.sales != null && selectedYearView.months > 0 && yoy?.pct != null
    ? `Sales ${selectedYearView.months < 12 ? 'so far ' : ''}in ${selectedYearView.year} are ${formatCompactPesos(selectedYearView.sales)}, `
      + `${yoy.pct >= 0 ? 'up' : 'down'} ${Math.abs(yoy.pct).toFixed(1)}% on ${yoy.label}`
      + `${selectedYearView.syntheticMonths.length ? ' (counting generated months)' : ''}. `
      + 'The charts below show which years and months moved it, and how stock followed.'
    : null;
  const orderingCount = actions ? reorderPreview.plan_count - actions.no_order : null;
  const orderFinding = actions && reorderPreview.total_order_qty != null
    ? `The plan orders ${Math.round(reorderPreview.total_order_qty).toLocaleString()} pieces across `
      + `${localeOrDash(orderingCount)} ${orderingCount === 1 ? 'product' : 'products'}; the `
      + `${localeOrDash(actNowCount)} waiting for a decision (below target or not in the stock count) come first.`
    : null;
  // The one high-priority list (backend/act_now.py, the Reorder page's Act Now
  // card): out of stock, below target, and out of stock outside the plan.
  const actNow = lpHidden || noPlan ? null : reorderPreview.act_now || null;
  const openingCount = stockCountedLine(reorderPreview.stock_counts);
  const pendingTooltip = lpHidden ? null : [
    `Order recommendations in the ${planLabel || 'current plan'}: the whole plan, as the Reorder page counts it. `
      + 'A row that has been accepted or dismissed stays in it. '
      + (awaitingCount != null
        ? `${localeOrDash(awaitingCount)} of them still wait for a decision `
          + `(${(reorderPreview.pending_order_qty ?? 0).toLocaleString()} pieces). ` : '')
      + 'Undecided rows from earlier plans are not counted.',
    // The tile's own parts (2026-11-28: the old card's labels were described here).
    'Act now: below target or not in the stock count, and waiting for a decision. Review later: waiting for a decision, not below target. '
      + 'Decided: accepted or dismissed. '
      + `Stock is the count that opens the plan${openingCount ? ` (${openingCount})` : ''}; a SKU missing from that `
      + 'count is read as 0 on hand.',
    'Pieces to order: each pending row\'s order quantity, rounded up to a whole piece, added together.',
    planBasis.detail,
    planCalendarNote,
  ];
  // Why the plan holds these products and not every top seller (GET
  // /dashboard's forecast block; Sir Catubag, 2 Oct 2026: "what happens to
  // the rest?"): tested, passed, failed the reliability check, too new.
  const fc = data.forecast || {};
  const planScope = !lpHidden && fc.total_count != null && fc.evaluated_count != null && fc.unreliable_count != null
    ? {
      total: fc.total_count,
      evaluated: fc.evaluated_count,
      failed: fc.unreliable_count,
      passed: fc.evaluated_count - fc.unreliable_count,
      gate: fc.mase_gate ?? null,
      // Forecasts exist for Unilever only, so under All the list is named as Unilever's.
      tierLabel: mixedTier ? `Unilever's ${planTierPhrase}` : planTierPhrase,
    }
    : null;
  // Critical reads a planned product missing from the opening count as 0 on
  // hand; the Below safety stock card cannot check those. Said on the card
  // only when the two counts differ by exactly that many.
  const noCount = exposure.uncheckable?.no_stock_count;
  const criticalAddsUp = !lpHidden && !belowBlocked && noCount > 0 && reorderPreview.critical_count != null
    && reorderPreview.critical_count - exposure.below_count === noCount;
  const criticalNote = criticalAddsUp
    ? `${reorderPreview.critical_count} Critical = ${exposure.below_count} below safety stock + ${noCount} not in the stock count.`
    : null;
  if (criticalAddsUp) {
    pendingTooltip.push(`${reorderPreview.critical_count} critical = the ${exposure.below_count} below safety stock + ${noCount} missing from `
      + 'the stock count, which the plan reads as 0 on hand (the Below safety stock card cannot check those).');
  }

  // Months in the range with no sales on record (Del Monte has many). Said
  // once, under the filters, so a short total is never read as a low year.
  const salesTotal = kpis.sales_cumulative;
  const gapMonths = salesTotal?.missing_months || [];
  const rangeGapNote = salesTotal && salesTotal.months_in_range > 1 && gapMonths.length > 0
    ? `${pagePrincipal === ALL_PRINCIPALS ? 'Both principals have' : `${labelForPrincipal(pagePrincipal)} has`} sales on record for `
      + `${salesTotal.months_with_data} of the ${salesTotal.months_in_range} months in this range. `
      // With synthetic data on, Del Monte's charts fill those months from the
      // demonstration, so the list gives way to what is real and what is not.
      + (preview && data.demonstration?.demonstration
        ? `Totals and comparisons count those months only; the charts draw the other ${gapMonths.length} as generated.`
        : `No sales on record in ${gapMonths.map(periodLabel).join(', ')}: totals and comparisons cover the other months only.`)
    : null;
  // Months whose sales are generated or filled, not SSM's files (counted
  // since 2026-10-11 so the months are complete). Said once, here, so no
  // total on the page passes as SSM's own figure.
  const syntheticMonths = salesTotal?.synthetic_months || [];
  const syntheticNote = syntheticMonths.length > 0
    ? `${syntheticMonths.length} of the ${salesTotal.months_with_data} months of sales in this range ${syntheticMonths.length === 1 ? 'is' : 'are'} generated `
      + `(SSM has not sent ${syntheticMonths.length === 1 ? 'that month' : 'those months'}): ${syntheticMonths.map(periodLabel).join(', ')}. `
      + 'Sales totals and comparisons on this page include them.'
    : null;
  const idle = data.idle_stock || {};
  const idleSubtitle = [
    idle.count_date ? `Stock counted ${dayLabel(idle.count_date)}` : idle.count_period ? `${periodLabel(idle.count_period)} count` : null,
    idle.window_start && idle.window_end
      ? `no sale ${periodLabel(idle.window_start)} – ${periodLabel(idle.window_end)}` : null,
    idle.pesos_basis ? `value ${idle.pesos_basis}` : null,
  ].filter(Boolean).join(' · ');

  // The list behind the Stock cover card's "Above SSM's 3-week rule"
  // (2026-10-22): GET /dashboard/stock-detail's products holding stock
  // beyond the rule, most pesos above it first, with the count day, the sales
  // months and the price bases stated. Its weeks are in pesos and the card's
  // (Unilever) in pieces, so the footnote names both units.
  const aboveMeta = rangeList?.kind === 'above' ? rangeList.meta : null;
  const aboveTotals = aboveMeta?.totals || null;
  const aboveWeeks = aboveMeta?.policy_weeks ?? kpis.above_policy?.policy_weeks ?? policyWeeks;
  const aboveListProps = {
    title: aboveTotals?.above_rule_pesos != null && aboveTotals.above_rule_products != null
      ? `Above SSM's ${aboveWeeks}-week rule: ${formatCompactPesos(aboveTotals.above_rule_pesos)} in `
        + `${localeOrDash(aboveTotals.above_rule_products)} products`
      : `Above SSM's ${aboveWeeks}-week rule`,
    lede: `Stock beyond ${aboveWeeks} weeks of each product's own sales`,
    subtitle: [
      aboveMeta?.principal ? PRINCIPAL_NAMES[aboveMeta.principal] || aboveMeta.principal : null,
      aboveMeta?.count_date ? `stock counted ${dayLabel(aboveMeta.count_date)}`
        : aboveMeta?.count_period ? `${periodLabel(aboveMeta.count_period)} count (exact date not recorded)` : null,
      aboveMeta?.sales_window
        ? `sales ${periodLabel(aboveMeta.sales_window.start)} – ${periodLabel(aboveMeta.sales_window.end)}` : null,
      aboveMeta?.pesos_basis ? `stock ${aboveMeta.pesos_basis}` : null,
    ].filter(Boolean).join(' · '),
    columns: aboveRuleColumns(aboveWeeks),
    footnote: [
      `Most pesos above the rule first. Above the rule = the product's stock value − ${aboveWeeks} weeks of its average `
        + 'weekly sales; stock is at last purchase price, sales at selling price.',
      // Counted from the rows, so it reconciles with the list: a no-sale
      // product valued at ₱0 has nothing above the rule and is not listed
      // (utils/aboveRuleNote, 2026-10-24).
      Array.isArray(aboveMeta?.items) && aboveMeta.items.length > 0
        ? noSaleNote(aboveMeta.items)
        : aboveTotals?.no_sale_products > 0
          ? `${localeOrDash(aboveTotals.no_sale_products)} products had no sale in those months, so all of their stock counts `
            + 'as above the rule.'
          : null,
      aboveTotals?.weeks_of_cover != null
        ? `In pesos, this stock covers ${aboveTotals.weeks_of_cover.toFixed(1)} weeks of sales`
          + (coverInPieces && cover.value != null
            ? `; the Stock cover card's ${Number(cover.value).toFixed(1)} weeks is in pieces, so the two differ.`
            : '.')
        : null,
    ].filter(Boolean).join(' '),
    onOpenProduct: openForecast,
    openLabel: 'Open its forecast',
  };

  // ── The inventory card's boxes (2026-10-18 redesign) ─────────────────
  // A change in stock is coloured by where cover stands (kpiMath
  // .stockChangeTone): more stock is bad when cover is already past the target.
  const signedPct = (pct) => `${pct >= 0 ? '+' : '−'}${Math.abs(pct).toFixed(1)}%`;
  const coverRatioNow = cover.value != null ? policyRatio(cover.value, policyWeeks) : null;
  const changeCell = (pct, sub, now, then) => ({
    value: signedPct(pct),
    direction: pct > 0 ? 'up' : pct < 0 ? 'down' : null,
    tone: stockChangeTone(pct, coverRatioNow),
    sub,
    // The two pesos figures compared, for the box's "?".
    now: now ?? null,
    then: then ?? null,
  });
  // vs last count: kpis.soh_trend, the card's own counts. The backend passes
  // over a count the team judged unusual and says so (skipped / latest_unusual).
  // When the LATEST count is the unusual one it sends no comparison at all;
  // the card still shows one (the year-ago box beside it compares the same
  // count), from the trend's own last two points, with the warning in its
  // "?" (2026-10-19). "n/a" with no figure invited "why?" for a count that
  // was on record.
  const sohTrend = kpis.soh_trend || null;
  const sohPoints = (sohTrend?.points || []).filter((pt) => pt.value != null);
  const sohLatest = sohPoints.length ? sohPoints[sohPoints.length - 1] : null;
  const sohPrev = sohPoints.length >= 2 ? sohPoints[sohPoints.length - 2] : null;
  const lastCountCell = !sohTrend || ((sohTrend.delta_pct == null || !sohTrend.prev_period) && !sohTrend.latest_unusual)
    ? { reason: 'No earlier count on record' }
    : sohTrend.latest_unusual
      ? (sohLatest && sohPrev && sohPrev.value > 0
        ? {
          ...changeCell(((sohLatest.value - sohPrev.value) / sohPrev.value) * 100, `${periodLabel(sohPrev.period)} count`, sohLatest.value, sohPrev.value),
          note: `This count is marked "needs checking": ${sohTrend.latest_unusual}`,
        }
        : { reason: 'This count is marked unusual, so it is not compared' })
      : changeCell(
        sohTrend.delta_pct,
        compareLabel({ label: `${periodLabel(sohTrend.prev_period)} count`, skipped_flagged: (sohTrend.skipped || []).map((k) => ({ label: periodLabel(k.period) })) }),
        (sohTrend.points || []).find((pt) => pt.period === sohTrend.latest_period)?.value,
        sohTrend.prev_value,
      );
  // vs a year ago: the shared comparison's count, when it is a year back.
  const yearAgoCell = !versus || versus.shift !== 12
    ? { reason: `Choose "${compareOptionLabel(COMPARE_MODES.YEAR)}" to compare` }
    : stockCompare.pct != null
      ? changeCell(stockCompare.pct, stockCompare.label.replace(/^vs /, ''), stockCompare.now, stockCompare.then)
      : { reason: stockCompare.deltaLine || `Loading ${versus.label}…` };
  // Not sold in 6 months: GET /dashboard's idle_stock (Unilever only; Del
  // Monte's sales are by category, so it is "—" with the backend's reason,
  // never 0). Its share of the card's value only when both read the same
  // count for the same principals.
  const idleLabel = `Not sold in ${idle.window_rule_months ?? 6} months`;
  const idleCell = idle.blocked_reason || idle.pesos == null
    ? { label: idleLabel, value: null, reason: idle.blocked_reason || 'No figure for this stock count.' }
    : (() => {
      const sameCount = idle.count_period === kpis.soh_period;
      const sameScope = (idle.coverage || []).join() === (kpis.soh_coverage || []).join();
      return {
        label: idleLabel,
        value: idle.pesos,
        share: sameCount && sameScope ? shareOf(idle.pesos, kpis.soh_value) : null,
        stock: kpis.soh_value,
        // The no-sale list's length, for the card's "See the N products".
        products: idle.products ?? 0,
        note: !sameScope ? 'Unilever only.' : !sameCount ? `From the ${periodLabel(idle.count_period)} count.` : null,
      };
    })();

  // The one principal with no per-product plan (real data only: with synthetic
  // data on, those cards show the demonstration, labelled).
  const categoryOnly = pagePrincipal === 'delmonte' && !preview && noPlan;
  const categoryOnlyReasons = categoryOnly ? [...new Set([
    belowSs.contextLine,
    noPlanNote,
    portfolioForecast.scope_label,
    DEL_MONTE_NO_ORDERS_REASON,
    idle.blocked_reason,
  ].filter(Boolean))] : [];

  // ── The summary tiles (KpiTiles.jsx, 2026-11-25 redesign) ─────────────
  // The mockup's five cards, each read from the same served figures as the
  // detailed cards they replaced (HeroKpis.jsx). A change is
  // shown only when both sides are served; otherwise the tile says why.
  // (signedPct is the inventory card's helper, above.)
  const salesNow = kpis.sales_blocked_reason ? null : salesTotal?.value ?? null;
  const salesThen = versus && !versus.beforeData && prior && !prior.failed
    ? prior.data?.kpis?.sales_cumulative?.value ?? null : null;
  const salesChange = comparePill(salesNow, salesThen, versus?.label || '');
  const salesMonthsNote = salesTotal && salesTotal.months_in_range > 1 && salesTotal.months_with_data !== salesTotal.months_in_range
    ? `${salesTotal.months_with_data} of ${salesTotal.months_in_range} months on record` : null;
  const stockChange = sohTrend && sohTrend.delta_pct != null && sohTrend.prev_period && !sohTrend.latest_unusual
    ? { text: `${signedPct(sohTrend.delta_pct)} vs ${periodLabel(sohTrend.prev_period)} count`, tone: 'neutral' } : null;
  const coverWeeks = inventoryCover?.weeks ?? null;
  const policyPlaceholder = !SHOW_POLICY_CARD && !lpHidden && pagePrincipal !== 'delmonte';
  const toOrderCount = lpHidden || noPlan ? null : (orderingCount ?? pendingCount);

  // ── The Summary tiles in pieces (2026-11-30, adviser A1/A5) ─────────────
  // GET /dashboard pieces_summary (backend/dashboard_pieces.py): the range's
  // last month sold and the count at its end, each beside the month before and
  // the same month a year earlier. Which pills show follows "Compare with".
  // A pill's colour follows the measure's own better direction (served
  // `better`); stock has none until the team picks the 3-week rule (D2b), so its
  // pills stay neutral. Unilever only: any other scope keeps pesos and says why.
  const piecesSummary = data.pieces_summary || {};
  const soldPcs = piecesSummary.sold?.available ? piecesSummary.sold : null;
  const stockPcs = piecesSummary.stock?.available ? piecesSummary.stock : null;
  const stockBridge = stockBridgeState.key === stockBridgeRequestKey
    ? stockBridgeState
    : { key: stockBridgeRequestKey, data: null, loading: pagePrincipal === 'unilever', error: null };
  const stockDetail = stockDetailState.key === stockDetailRequestKey
    ? stockDetailState
    : { key: stockDetailRequestKey, data: null, loading: pagePrincipal === 'unilever', error: null };
  const countQuality = countQualityState.principal === countQualityPrincipal
    ? countQualityState
    : { principal: countQualityPrincipal, data: null, loading: countQualityPrincipal === 'unilever', error: null };
  const showPrevPill = compare === COMPARE_MODES.PREVIOUS || compare === COMPARE_MODES.BOTH;
  const showYearPill = compare === COMPARE_MODES.YEAR || compare === COMPARE_MODES.BOTH;
  // D-P3 (Yuan, 2026-12-03): no change pill when either side is a generated month (practice_copy.generated_months:
  // sales SSM has not sent). The card's range note says the month is generated.
  const generatedMonths = new Set(data.practice_copy?.generated_months || []);
  // Sales only: a stock count taken in a generated month is still a real count.
  const generatedSide = (block, point) => Boolean(block) && block === soldPcs
    && (Boolean(block.generated_sales_month) || generatedMonths.has(block.period) || generatedMonths.has(point?.period));
  const monthPill = (point, better, block) => {
    if (!point || generatedSide(block, point)) return null;
    if (point.change_pct != null) return changePill(`${signedPct(point.change_pct)} vs ${compareLabel(point)}`, point.change_pct, better);
    return point.reason ? { text: point.reason, tone: 'neutral' } : null;
  };
  // `better` defaults to the served direction; the stock tile passes its own, judged against SSM's rule (stockBetter).
  // A generated month on either side gives no pill and no verdict (D-P3, generatedSide above).
  const monthPills = (block, better = block?.better) => (block
    ? [showPrevPill ? monthPill(block.previous, better, block) : null, showYearPill ? monthPill(block.year_ago, better, block) : null].filter(Boolean)
    : null);
  const monthVerdict = (block, better = block?.better) => (block && better
    ? [showPrevPill && !generatedSide(block, block.previous) ? changeVerdict(block.previous?.change_pct, better, compareLabel(block.previous)) : null,
        showYearPill && !generatedSide(block, block.year_ago) ? changeVerdict(block.year_ago?.change_pct, better, block.year_ago?.label) : null]
      .filter(Boolean).join(' · ') || null
    : null);
  const salesMonthPesos = kpis.sales_snapshot?.value ?? null;
  // The plan's products against their need (GET /dashboard plan_gaps), and the stock tile's verdict against SSM's
  // rule (D2b on the mockup's default): this month's pieces above the rule against the month before, product by
  // product (pieces_series). Further above the rule is worse.
  const planGaps = data.plan_gaps || null;
  // Counts that miss a large share of the month's sales (GET /dashboard stock_partial_counts): labelled "partial count".
  const partialCountNote = (data.stock_partial_counts || []).length
    ? `Partial count: ${data.stock_partial_counts.map((c) => `${periodLabel(c.period)} (${c.reason.replace(/^Partial count: /, '')})`).join(' · ')}`
    : null;
  // The Sales vs Inventory Value chart (unchanged): Sales & stock's own card, and the pesos view of Summary's pieces chart.
  const salesVsStockChart = (
    <SalesVsStockWidget data={salesVsStock} gapNote={data.gap_note ?? null} placeholder={placeholder} insight={data.sales_vs_stock_insight} syntheticNote={chartSyntheticNote} note={[vatNote, partialCountNote].filter(Boolean).join(' ') || null} basis={data.sales_vs_stock_basis} compare={chartCompare} range={chartRange} policyWeeks={policyWeeks} lede={svsLede}
      latestPeriod={principalLatest ? periodToParam(principalLatest.month, principalLatest.year) : null} />
  );
  // The count the plan reads (reorder_preview.stock_counts, role 'opening'): named on every plan-based card.
  const planCount = (reorderPreview.stock_counts || []).find((c) => c.role === 'opening' && c.available) || null;
  const planCountLabel = planCount
    ? `the plan's opening count, ${periodLabel(planCount.period)}${planCount.counted_on ? ` (counted ${dayLabel(planCount.counted_on)})` : ''}${planCount.flag ? `, ${planCount.flag}` : ''}`
    : null;
  // The stock tile's verdict (D1): the headline month's count against SSM's rule (3 weeks of that month's sales) beside
  // the month before, both sides of the rule; only when the comparison asks for the previous month.
  const seriesPts = data.pieces_series?.points || [];
  const kTh = (v) => `${(v / 1000).toFixed(Math.abs(v) >= 100000 ? 0 : 1)}k`;
  const monthBefore = (p) => {
    const y = Number(p.slice(0, 4)); const m = Number(p.slice(5, 7));
    return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
  };
  const ruleNow = stockPcs ? seriesPts.find((p) => p.period === stockPcs.period && p.above_rule != null) || null : null;
  // The pill's own comparison month (it skips a flagged count), so the verdict and the pill name the same month.
  const rulePrevPeriod = ruleNow ? comparePeriod(stockPcs.previous, monthBefore(ruleNow.period)) : null;
  const rulePrev = ruleNow ? seriesPts.find((p) => p.period === rulePrevPeriod && p.above_rule != null) || null : null;
  // The stock pills' direction (2026-12-03, Kelvin: follow the mockup's colours). Judged against SSM's 3-week rule at
  // the headline count, as the served better_note says, and as adviser A3 puts it (near the line is the goal): the
  // count above the rule means less stock is better; below it, more is better. Totals, as the tile itself shows. No
  // rule value for that month (no sales recorded) or stock exactly on it leaves the pills grey.
  const stockBetter = ruleNow && ruleNow.rule > 0 && ruleNow.stock != null && ruleNow.stock !== ruleNow.rule
    ? (ruleNow.stock > ruleNow.rule ? 'down' : 'up') : null;
  const stockVerdict = showPrevPill && ruleNow && rulePrev
    ? `${ruleNow.above_rule > rulePrev.above_rule ? 'Further above' : 'Closer to'} SSM's rule than in ${rulePrevPeriod === stockPcs.previous?.period ? compareLabel(stockPcs.previous) : rulePrev.label}: `
      + `+${kTh(ruleNow.above_rule)} above / −${kTh(ruleNow.below_rule)} below, against +${kTh(rulePrev.above_rule)} / −${kTh(rulePrev.below_rule)}`
    : null;
  const cleanPt = stockPcs?.unusual
    ? [...seriesPts].reverse().find((p) => p.above_rule != null && !p.unusual && p.period < stockPcs.period) || null : null;
  const cleanPct = cleanPt && cleanPt.rule > 0 ? ((cleanPt.stock - cleanPt.rule) / cleanPt.rule) * 100 : null;
  const flaggedLine = cleanPt && cleanPct != null
    ? `Last unflagged month, ${cleanPt.label}: ${cleanPct >= 0 ? '+' : '−'}${Math.abs(cleanPct).toFixed(1)}% overall, `
      + `yet +${kTh(cleanPt.above_rule)} above the rule and −${kTh(cleanPt.below_rule)} below`
    : null;
  const planFixed = lpCycleLabel ? `${lpCycleLabel} plan · fixed` : 'current plan · fixed';
  const tiles = [
    soldPcs ? {
      key: 'sales',
      label: 'Pieces sold',
      Icon: TrendingUp,
      tooltip: [
        `Pieces sold in ${soldPcs.label}, the range's last month with sales: net pieces (sales minus returns), Unilever products.`,
        'Compared with the month before and the same month a year earlier; more pieces sold is better.',
        rangeSyntheticMark ? `${rangeSyntheticMark}.` : null,
      ],
      value: Math.round(soldPcs.pieces).toLocaleString(),
      unit: 'pcs',
      second: salesMonthPesos != null ? `${formatCompactPesos(salesMonthPesos)} in sales` : null,
      pills: monthPills(soldPcs),
      verdict: monthVerdict(soldPcs),
      context: `${soldPcs.label} · all Unilever products sold`,
      onOpen: () => goTo('dash-sales'),
    } : {
      key: 'sales',
      label: 'Sales',
      Icon: TrendingUp,
      tooltip: [salesTooltip, rangeSyntheticMark ? `${rangeSyntheticMark}.` : null, piecesSummary.sold?.reason || null],
      value: salesNow != null ? formatCompactPesos(salesNow) : null,
      visual: <KpiSpark points={salesVsStock.filter((p) => typeof p.sales === 'number').map((p) => ({ value: p.sales }))} color={CHART_COLORS.salesSeries} />,
      // More sales is better: the pill's colour follows that, not the sign alone.
      pill: salesChange ? changePill(signedPct(salesChange.pct), salesChange.pct, 'up') : null,
      verdict: salesChange ? changeVerdict(salesChange.pct, 'up', versus.label) : null,
      context: [salesChange ? `vs ${versus.label}` : salesTotal?.label, salesMonthsNote, rangeSyntheticMark, piecesSummary.sold?.reason || null].filter(Boolean).join(' · '),
      reason: kpis.sales_blocked_reason || salesTotal?.blocked_reason || null,
      onOpen: () => goTo('dash-sales'),
    },
    stockPcs ? {
      key: 'inventory',
      label: 'Stock on hand',
      Icon: Package,
      tooltip: [
        `Pieces in the ${stockPcs.label} stock count (cases × pack size + loose pieces), every Unilever product in the count.`,
        `SSM's rule here is ${LABEL_SALES}.`,
        'Compared with the count before and the count a year earlier.',
        stockBetter
          ? `Colours: the ${stockPcs.label} count is ${stockBetter === 'down' ? 'above' : 'below'} SSM's 3-week rule, so ${stockBetter === 'down' ? 'less' : 'more'} stock is better (green: ${stockBetter === 'down' ? 'down' : 'up'}, yellow: ${stockBetter === 'down' ? 'up' : 'down'}).`
          : stockPcs.better_note || null,
        // The flagged-count note (Yuan, 2026-10-04: the count is kept and says so) lives here, on the card it is about,
        // not as a banner over the page (2026-12-03, Kelvin). Same served words (kpis.soh_count_note).
        hasStock ? kpis.soh_count_note || null : null,
        ...(Array.isArray(inventoryTooltip) ? inventoryTooltip : [inventoryTooltip]),
      ],
      value: Math.round(stockPcs.pieces).toLocaleString(),
      unit: 'pcs',
      // The mockup's words; "value of inventory, an estimate" is in the tooltip (inventoryTooltip).
      second: hasStock && sohValue.value !== '—' ? `${sohValue.value} at last purchase price` : null,
      pills: monthPills(stockPcs, stockBetter),
      verdict: [monthVerdict(stockPcs, stockBetter), stockVerdict, flaggedLine].filter(Boolean).join(' · ') || null,
      // A count flagged unusual (backend/data_notes) is the headline when it is the headline month's (D1), with its reason.
      context: [countChip ? countChip.replace(/^Stock counted/, 'counted') : null, 'all counted products',
        stockPcs.unusual ? `count flagged: ${stockPcs.unusual}` : null, stockPcs.partial || null].filter(Boolean).join(' · ') || null,
      qualityAction: {
        Icon: AlertTriangle,
        label: countQuality.error ? 'Count quality unavailable'
          : countQuality.loading ? 'Count quality · loading'
            : `Count quality · ${countQuality.data?.verdict?.text || 'unresolved'}`,
        onClick: () => setShowCountQuality(true),
      },
      onOpen: () => goTo('dash-sales'),
    } : {
      key: 'inventory',
      label: 'Inventory value',
      Icon: Package,
      tooltip: [hasStock ? kpis.soh_count_note || null : null, ...(Array.isArray(inventoryTooltip) ? inventoryTooltip : [inventoryTooltip]),
        piecesSummary.stock?.reason || null],
      value: hasStock ? sohValue.value : null,
      visual: <KpiSpark points={sohPoints.map((p) => ({ value: p.value }))} color={CHART_COLORS.stockSeries} />,
      pill: stockChange,
      // The mockup's wording (2026-11-27): "counted 28 Feb 2026 · an estimate";
      // the price basis is in the tooltip.
      context: [countChip ? countChip.replace(/^Stock counted/, 'counted') : null, 'an estimate'].filter(Boolean).join(' · '),
      reason: sohValue.contextLine,
      onOpen: () => goTo('dash-sales'),
    },
    planGaps?.available ? {
      // Replaces Stock cover on the Summary (2026-11-30, the revised mockup; D3 on its default, Kelvin, pending Audrey):
      // stock beyond the plan's own need (this month's forecast + target stock). Weeks of cover moved to "How fast is
      // stock moving?" on Sales & stock.
      key: 'cover',
      label: 'More than needed',
      Icon: Package,
      tooltip: [
        "Pieces held above each product's need in the current plan: this month's forecast, then safety stock, then the rest of the target.",
        'Value: those pieces at each product’s last purchase price in the stock count (an estimate).',
        planGaps.basis,
      ],
      value: Math.round(planGaps.more_than_needed.pieces).toLocaleString(),
      unit: 'pcs',
      // The mockup's blue (2026-12-03, Kelvin): stock above need, a fact to watch, not an alarm (red stays for
      // "Could run out"). Only when the served figure is above zero; the number itself is unchanged.
      accent: planGaps.more_than_needed.pieces > 0 ? 'above' : null,
      valueTone: planGaps.more_than_needed.pieces > 0 ? 'above' : null,
      second: `in ${localeOrDash(planGaps.more_than_needed.products)} products${planGaps.more_than_needed.value != null ? ` · ${formatCompactPesos(planGaps.more_than_needed.value)} tied up` : ''}`,
      context: `of ${localeOrDash(planGaps.products)} products in the plan · ${planFixed}${planCount ? ` · ${periodLabel(planCount.period)} count` : ''}`,
      onOpen: () => goTo('dash-stock-need'),
    } : {
      key: 'cover',
      label: 'Stock cover',
      Icon: Clock,
      tooltip: coverTooltip,
      value: coverWeeks != null ? coverWeeks.toFixed(1) : null,
      unit: 'weeks',
      valueTone: coverWeeks != null && coverWeeks < policyWeeks ? 'watch' : null,
      visual: (
        <KpiBar
          value={coverWeeks}
          max={policyWeeks * 2}
          mark={policyWeeks}
          tone={coverWeeks != null && coverWeeks < policyWeeks ? 'watch' : null}
          label={`${coverWeeks?.toFixed(1)} weeks of cover against SSM's ${policyWeeks}-week rule`}
        />
      ),
      pill: inventoryCover?.provisional ? { text: 'Provisional', tone: 'neutral' } : null,
      context: policyWeeks != null ? `SSM rule: ${policyWeeks} weeks (black mark) · scale to ${policyWeeks * 2}` : null,
      reason: cover.blocked_reason || 'No stock count for this range.',
      onOpen: kpis.above_policy?.products > 0 ? () => openRangeList('above') : null,
    },
    planGaps?.available ? {
      // The mockup's tile (2026-11-30): the plan's products below safety stock, the pieces they lack, and how many of them
      // are not in the stock count (read as 0, as the plan reads them). The same products as Reorder's Critical and
      // "How far off is each product?", from the plan's opening count (named in context).
      key: 'below',
      label: 'Could run out',
      accent: planGaps.could_run_out.products > 0 ? 'danger' : null,
      tooltip: ['Products in the current plan whose stock on hand is below their safety stock.',
        'Pieces short: what they lack to reach safety stock, summed product by product.',
        'A product missing from the stock count is read as 0 on hand, as the plan reads it.'],
      value: localeOrDash(planGaps.could_run_out.products),
      unit: planGaps.could_run_out.products === 1 ? 'product' : 'products',
      valueTone: planGaps.could_run_out.products > 0 ? 'danger' : null,
      second: planGaps.could_run_out.products > 0
        ? `${Math.round(planGaps.could_run_out.pieces_short).toLocaleString()} pcs short of safety stock` : null,
      pills: planGaps.could_run_out.not_in_count > 0
        ? [{ text: couldRunOutNotCountedPill(planGaps.could_run_out.not_in_count, planGaps.could_run_out.products), tone: 'danger' }] : [],
      context: [planGaps.could_run_out.not_in_count > 0 ? 'treated as 0 on hand' : null, `of ${planGaps.products} plan products`, planFixed, planCount ? `${periodLabel(planCount.period)} count` : null].filter(Boolean).join(' · ') || null,
      onOpen: () => goTo('dash-stock-need'),
    } : {
      key: 'below',
      label: 'Could run out',
      // The pieces those products lack to reach safety stock (safety_stock_exposure.below_pieces_short), adviser A1.
      second: exposure.below_pieces_short != null && exposure.below_count > 0
        ? `${Math.round(exposure.below_pieces_short).toLocaleString()} pcs short of safety stock` : null,
      Icon: AlertTriangle,
      iconTone: 'danger',
      accent: !belowBlocked && exposure.below_count > 0 ? 'danger' : null,
      tooltip: belowTooltip,
      value: belowBlocked || exposure.below_count == null ? null : localeOrDash(exposure.below_count),
      unit: abcUnits,
      valueTone: exposure.below_count > 0 ? 'danger' : null,
      // The products below safety stock against the products checked: the
      // same two served counts as the value and the pill.
      visual: exposure.comparable_count > 0 && exposure.below_count != null ? (
        <KpiBar
          value={exposure.below_count}
          max={exposure.comparable_count}
          tone={exposure.below_count > 0 ? 'danger' : null}
          label={`${localeOrDash(exposure.below_count)} of the ${localeOrDash(exposure.comparable_count)} ${abcUnits} checked are below safety stock`}
        />
      ) : null,
      pill: exposure.comparable_count > 0 ? { text: `of ${localeOrDash(exposure.comparable_count)} checked`, tone: exposure.below_count > 0 ? 'danger' : 'neutral' } : null,
      context: capitalise(planTierPhrase),
      reason: belowSs.contextLine,
      onOpen: canListAtRisk ? openAtRisk : null,
    },
    {
      key: 'order',
      // The mockup's label names the plan's month (2026-11-30): "To order · March 2026".
      label: lpCycleLabel ? `To order · ${lpCycleLabel}` : 'To order this cycle',
      Icon: ShoppingCart,
      iconTone: 'plan',
      tooltip: [...(Array.isArray(pendingTooltip) ? pendingTooltip : [pendingTooltip]), planLabel ? `${planLabel}.` : null],
      // Pieces first (2026-11-30, adviser A1/F1): the plan's total order in pieces, the product count beneath.
      value: toOrderCount != null && reorderPreview.total_order_qty != null
        ? Math.round(reorderPreview.total_order_qty).toLocaleString()
        : toOrderCount != null ? localeOrDash(toOrderCount) : null,
      unit: toOrderCount != null && reorderPreview.total_order_qty != null ? 'pcs' : toOrderCount === 1 ? 'product' : 'products',
      second: toOrderCount != null && reorderPreview.total_order_qty != null
        ? `across ${localeOrDash(toOrderCount)} ${toOrderCount === 1 ? 'product' : 'products'}` : null,
      // The order breakdown: the products that order something, split as the
      // Reorder page counts them (reorder_preview.action_counts). The three
      // parts add up to the value: act now + review later + already decided.
      visual: actions && orderingCount > 0 ? (
        <KpiSplit
          parts={[
            { key: 'actNow', label: 'act now', value: actions.act_now, tone: 'danger' },
            { key: 'reviewLater', label: 'review later', value: actions.review_later, tone: 'plan' },
            { key: 'decided', label: 'decided', value: decidedCount, tone: 'muted' },
          ]}
          label={`Of the ${localeOrDash(orderingCount)} products to order: ${localeOrDash(actions.act_now)} act now `
            + `(below target + not in the stock count, waiting for a decision), ${localeOrDash(actions.review_later)} review later `
            + `(awaiting a decision), ${localeOrDash(decidedCount)} already decided`}
        />
      ) : null,
      // The foot's link (2026-12-03, Kelvin): "See each product →" opens the Reorder Recommendations page, most urgent
      // first. A real link, shown only when that page can be opened (permission and a plan), so it never leads nowhere.
      link: toOrderCount != null && hasPermission(P.LP_VIEW) && !noPlan ? { text: 'See each product', to: '/reorder' } : null,
      context: `${planFixed} · most urgent first`,
      reason: lpHidden ? LP_HIDDEN_NOTE : noPlan ? (categoryOnly ? DEL_MONTE_NO_ORDERS_REASON : noPlanNote) : null,
      to: hasPermission(P.LP_VIEW) && !noPlan ? '/reorder' : null,
    },
  ];

  // ── The Summary tab's section highlights (DashboardHighlights.jsx, 2026-11-28,
  // Audrey: Summary should show more than the tiles). One card per section,
  // each with that section's own headline, from the figures the section
  // shows; a card with no figure gives the section's reason instead.
  // Trimmed 2026-12-03 (Kelvin, "go with your recommendation": the current figures at the lighter look of the earlier
  // cards): no kind label over each title, a small picture only where it adds something (the class share bar, the
  // first orders), and no note that repeats the sentence above it. Sales & stock stays in pieces with its
  // better / worse comparisons (adviser A1, A5); What to order keeps its first products (F1).
  // Second rows (2026-12-03, Kelvin, "go with your recommendation"): every card is a figure, one line and one row of
  // detail, so the two cards of a row come out the same height. Sales & stock: its comparisons as labels with their
  // size (A5, principle 3) and the stock count against SSM's rule (A3); Forecast: its largest products (D1, I1).
  const pctWords = (v) => (v >= 10 ? `${Math.round(v)}%` : `${v.toFixed(1)}%`);
  const abcTotalCount = abcMix.reduce((s, m) => s + (m.count || 0), 0);
  const abcA = abcMix.find((m) => m.tier === 'A') || null;
  const changedCount = rangeChanges?.principals
    ? rangeChanges.principals.reduce((s, p) => s + (p.entered || []).length + (p.left || []).length, 0) : null;
  const nextForecast = forecastNote ? null : demandHighlights(portfolioSeries).next;
  // The Forecast section's own by-product rows (largest first, served sorted), its first three.
  const forecastTop = nextForecast && portfolioForecast.by_product?.available ? (portfolioForecast.by_product.rows || []).slice(0, 3) : [];
  const orderTotal = !lpHidden && !noPlan && reorderPreview.total_order_qty != null && orderingCount != null
    ? reorderPreview.total_order_qty : null;
  const highlightItems = [
    {
      key: 'sales',
      section: 'Sales & stock',
      // Pieces first, compared like for like (2026-11-30, adviser A1/A5): the latest month's pieces sold against the
      // month before and the same month a year earlier, each saying better or worse. The first-month-against-last-month
      // stock change it carried before is gone (the comparison the adviser called misleading). Pesos only where pieces
      // are not served (Del Monte, All principals), as the range's sales with no such comparison.
      num: soldPcs ? `${Math.round(soldPcs.pieces).toLocaleString()} pcs` : (salesNow != null ? formatCompactPesos(salesNow) : null),
      text: soldPcs ? <>sold in <strong>{soldPcs.label}</strong></> : 'sales in the range',
      // The comparisons as labels with their size, then the headline month's stock count against SSM's rule: the
      // same served figures as the Pieces sold and Stock tiles (stock and rule as the Stock vs rule card reads them).
      visual: soldPcs ? (
        <>
          {/* A generated month on either side gives no label (D-P3, generatedSide): a null change is left out. */}
          <MiniChanges
            items={[
              { key: 'previous', change: generatedSide(soldPcs, soldPcs.previous) ? null : soldPcs.previous?.change_pct, against: soldPcs.previous?.label, better: 'up' },
              { key: 'year', change: generatedSide(soldPcs, soldPcs.year_ago) ? null : soldPcs.year_ago?.change_pct, against: soldPcs.year_ago?.label, better: 'up' },
            ]}
          />
          {stockPcs && (
            <MiniStockLine
              label={stockPcs.label}
              stock={stockPcs.pieces}
              rule={ruleNow?.rule ?? null}
              weeks={data.pieces_series?.policy_weeks ?? null}
              flagged={!!stockPcs.unusual}
            />
          )}
        </>
      ) : null,
      reason: kpis.sales_blocked_reason || 'No sales figure for this range.',
      onOpen: () => goTo('dash-sales'),
    },
    {
      key: 'products',
      section: 'Top products',
      num: abcA && abcTotalCount > 0 && abcA.sharePct != null ? pctWords(((abcA.count || 0) / abcTotalCount) * 100) : null,
      // Pesos and pieces together (2026-11-30, adviser C1: Class A's share differs by quantity).
      text: abcA?.sharePct != null ? (
        <>
          of {abcUnits} make <strong>{pctWords(Number(abcA.sharePct))}</strong> of {data.abc_pieces_shares?.available ? 'pesos' : 'sales'}
          {data.abc_pieces_shares?.available && data.abc_pieces_shares.classes?.A?.pieces_sold_share_pct != null && (
            <> and <strong>{pctWords(Number(data.abc_pieces_shares.classes.A.pieces_sold_share_pct))}</strong> of pieces</>
          )} (Class A)
        </>
      ) : null,
      visual: <MiniShareBar mix={abcMix} label="Each class's share of sales: Class A, B and C" />,
      note: changedCount != null && rangeChanges?.compare_label
        ? `${localeOrDash(changedCount)} joined or left the top sellers since ${rangeChanges.compare_label}` : null,
      reason: 'No ABC ranking for this range.',
      onOpen: () => goTo('dash-abc'),
    },
    {
      key: 'forecast',
      section: 'Forecast',
      num: nextForecast ? `${formatCompactQty(nextForecast.value, 2)} pcs` : null,
      text: nextForecast ? (
        <>
          {/* "Pieces of what?" (adviser, 0:50:18): the total names what it sums; the list under it names the largest. */}
          {portfolioForecast.gated_sku_count > 0 ? `forecast across ${localeOrDash(portfolioForecast.gated_sku_count)} products for ` : 'forecast for '}
          <strong>{formatMonth(nextForecast.period)}</strong>
          {nextForecast.low != null && nextForecast.high != null
            ? ` (likely ${formatCompactQty(nextForecast.low, 2)} – ${formatCompactQty(nextForecast.high, 2)})` : ''}
          {forecastTop.length > 0 ? ', largest first' : ''}
        </>
      ) : null,
      visual: <MiniForecastList rows={forecastTop} />,
      reason: categoryOnly ? CATEGORY_ONLY_EMPTY : forecastNote || portfolioForecast.scope_label || 'No forecast for this range.',
      onOpen: () => goTo('dash-forecast'),
    },
    {
      key: 'order',
      section: 'What to order',
      num: orderTotal != null ? `${Math.round(orderTotal).toLocaleString()} pcs` : null,
      // "most urgent first" names the order of the list under it: the suggested orders card's own order (Critical,
      // then Urgent, then share of revenue × pieces short).
      text: orderTotal != null
        ? `to order across ${localeOrDash(orderingCount)} ${orderingCount === 1 ? 'product' : 'products'}${lpCycleLabel ? ` for the ${lpCycleLabel} plan` : ''}${reorderRows.length > 0 ? ', most urgent first' : ''}`
        : null,
      visual: <MiniOrderList rows={reorderRows.slice(0, 3)} />,
      reason: lpHidden ? LP_HIDDEN_NOTE : categoryOnly ? DEL_MONTE_NO_ORDERS_REASON : noPlanNote,
      onOpen: () => goTo('dash-order'),
    },
  ];

  return (
    <div className={`dashboard${SHOW_CHART_DESCRIPTIONS ? '' : ' dashboard-plain'}`}>
      <div className="dashboard-content">
        {header}

        {isRefreshing && (
          <RefreshingNote>
            Updating to {startMonth} {startYear} – {endMonth} {endYear}…
          </RefreshingNote>
        )}
        {isRefreshing && <SlowLoadNotice key={requestKey} />}

        {/* The range has no sales, but a stock count stands: the cards stay,
            and this says why the sales figures are blank. */}
        {!isRefreshing && rangeEmpty === 'sales' && (
          <EmptyState
            compact
            role="status"
            icon={CalendarX}
            title={`No sales data for ${startMonth} ${startYear} – ${endMonth} ${endYear}`}
            actions={latestRangeAction}
          >
            <p>{emptyReason} The stock figures below are from the latest count before this range.</p>
          </EmptyState>
        )}

        <div
          className={`dashboard-body${isRefreshing ? ' is-refreshing' : ''}${cardsLoading ? ' is-loading' : ''}`}
          aria-busy={cardsLoading}
          data-enter-cycle={enterCycle}
          role="region"
          id="dash-tabpanel"
          aria-labelledby={`dash-tab-${tab}`}
        >
          {/* The date picker's ceiling and the app's pinned "today" are a
              hand-edited constant. When the database moves past it, every
              page quietly keeps ending at the old month — so the page says
              so in plain words, and names the one file to edit only to
              admins, who can get it changed. */}
          {coverageStale && (
            <div className="dash-stale-note" role="status">
              <AlertTriangle size={14} aria-hidden="true" />
              <span>
                <strong>Newer sales data is available than this app shows.</strong>{' '}
                Sales are loaded through {coverageStale.live}, but the date range still ends at{' '}
                {coverageStale.pinned}, so the newest months don&apos;t appear on any page yet.
              </span>
            </div>
          )}

          {/* The LP's own freshness. q_i and rop_i are solved against the
              forecasts of the day the LP ran; when the forecasts are later
              rewritten (they were, on 2026-09-21, while the LP last ran
              2026-08-24) those two are built on numbers the table no longer
              holds, and ss_i reflects the demand history as of that run.
              Taken off the page 2026-09-24, restored 2026-09-29 at Audrey's
              request until the LP is rerun. It renders only while
              lp.is_stale, so a fresh run hides it without a code change. */}
          {lp.is_stale && (
            // The finding and its size on the note's face; the backend's full
            // reason (when the runs were, and how to clear it) one click down
            // (2026-10-21: the paragraph filled the top of the page).
            // Plain words on the face (2026-10-22, Technical Adviser, 2 Oct
            // 2026: jargon is not a label): the sentence is written here from
            // lp's numbers, since lp.reason names q_i, rop_i, MASE and a
            // script. lp.reason stays in Details for admins only.
            <div className="dash-stale-note" role="status">
              <AlertTriangle size={14} aria-hidden="true" />
              <div className="dash-stale-body">
                <p className="dash-stale-head">
                  <strong>
                    {olderPlanRows > 0 && olderPlanRows < planRows ? 'Part of the order plan' : 'The order plan'}
                    {' '}was made before the latest forecast.
                  </strong>
                  {planRows > 0 && olderPlanRows > 0 && (
                    <>
                      {' '}{localeOrDash(olderPlanRows)} of the {localeOrDash(planRows)} suggested orders
                      {lpCycleLabel ? ` in the ${lpCycleLabel} plan` : ''} predate it.
                    </>
                  )}
                </p>
                <details className="dash-stale-more">
                  <summary>Details</summary>
                  <p>
                    {forecastRun ? `The forecast was last updated ${forecastRun}` : 'The forecast was updated after part of the plan'}
                    {planRun ? `; the plan last ran ${planRun}` : ''}.
                    {' '}A re-run updates only the products it plans again; the older orders keep the quantities they were
                    given, so check them on the Reorder page before ordering.
                    {lp.superseded_pending_count > 0 && (
                      <>
                        {' '}{localeOrDash(lp.superseded_pending_count)} undecided orders from earlier plans are not
                        counted here.
                      </>
                    )}
                  </p>
                  {isAdmin && lp.reason && <p>Technical note: {lp.reason}</p>}
                </details>
              </div>
            </div>
          )}

          {/* Hero strip — the four figures that answer "what is happening
              right now": money in, money parked, service risk, and work
              waiting. */}
          <div className="dash-top">
          {/* A count the team judged unusual is kept and says so (kpis.soh_count_note, Yuan 2026-10-04). Since
              2026-12-03 (Kelvin: no warning strips over the page) the note is on the Stock on hand card's "i", in the
              API's own words, instead of a banner here. */}
          {/* One principal has category-level sales only, so these cards are
              empty on purpose and are never filled. One note says why; each
              card's own reason is behind its "?". With synthetic data on, the
              cards show what the demonstration gives them, as before. */}
          {categoryOnly && (
            <p className="dash-gap-note" role="note">
              <AlertTriangle size={14} aria-hidden="true" />
              <span>
                {noPlanNote} Below safety stock, Reorder Recommendations, Forecast demand, Suggested
                orders and Stock with no sale stay empty for that reason.
                <InfoTip label="Why each of these cards is empty">
                  {categoryOnlyReasons.map((line) => <span key={line} className="chart-tip-line">{line}</span>)}
                </InfoTip>
              </span>
            </p>
          )}
          {syntheticNote && (
            <p className="dash-gap-note" role="note">
              <AlertTriangle size={14} aria-hidden="true" />
              <span>{syntheticNote}</span>
            </p>
          )}
          </div>
          {/* Lead with reorder actions and the stock risks behind them, then
              show the allocation basis and inventory context. */}
          {/* The tab's cards stay on screen while its requests settle (cardsLoading above): each shows a
              spinner at its centre until then (2026-12-03), instead of being swapped for a placeholder. */}
          <>
          {/* The Summary tiles on Summary and the descriptive sections only
              (Sales & stock, Top products); Forecast and What to order open on
              their own cards (Audrey, 2026-11-26). */}
          {/* The mockup's heading over the tiles (2026-11-30), on Summary: where things stand in the latest month. */}
          {tab === 'summary' && (
            <div className="dash-summary-head">
              <span className="dash-summary-eyebrow">Where things stand · {soldPcs?.label || periodLabel(period)}, the range&apos;s last month with sales</span>
              <h2>How far is our stock from <span className="title-accent">what each product needs</span>?</h2>
              {/* The problem first (2026-11-30, the adviser at 1:08:47: start from the problem you solve). Words only: the
                  rule's weeks come from the API (policyWeeks), no figure is written here. */}
              <p className="dash-summary-problem">
                SSM keeps about {policyWeeks ?? 3} weeks of stock for every product, the same rule for all. Below, in pieces:
                which products end up holding more than they need, which could run out, and what to order.
              </p>
            </div>
          )}
          {showsSummary(tab) && (
            <div className="kpi-tiles dash-section-anchor" id="dash-summary">
              {/* As the mockup draws them (2026-11-30): label, value, its second line, the comparisons, no icon chip and
                  no inline chart; the trends are on the tabs' own charts. */}
              {tiles.map(({ key, Icon: _icon, iconTone: _tone, visual: _visual, ...tile }) => <KpiTile key={key} compact {...tile} />)}
            </div>
          )}
          {showsSummary(tab) && soldPcs && (
            <p className="pieces-foot dash-tiles-foot">Pieces = the selling unit SSM records; sizes differ by product.</p>
          )}

          {/* Summary, under the tiles (2026-11-30, Kelvin: the new stock cards belong on Summary, Sales & stock keeps
              its own chart): stock against pieces sold and SSM's rule, how far off each product is, how fast stock
              moves and what the excess is worth (the revised mockup, adviser A1-A7, G1). */}
          {tab === 'summary' && (data.pieces_series?.available || data.plan_gaps?.available) && (
            <div className="dash-row dash-row-trend dash-section-anchor" id="dash-stock-need">
              <Slot
                kind="Descriptive"
                question={<>Does our stock <span className="title-accent">match what we sell</span>?</>}
                hint={{
                  name: 'stock against what sells',
                  more: 'In pieces first: stock against pieces sold and SSM’s 3-week rule, each product against its need in the plan, how fast stock moves, and what the excess is worth.',
                }}
              >
                <LocationCaveat text={data.location_caveat} className="dash-section-caveat" />
                <PiecesStockCard series={data.pieces_series} caveat={data.location_caveat} pesosView={salesVsStockChart} latestPeriod={principalLatest ? periodToParam(principalLatest.month, principalLatest.year) : null} />
                {data.plan_gaps?.available && (
                  <HowFarOffCard gaps={data.plan_gaps} policyWeeks={policyWeeks ?? 3} caveat={data.location_caveat} countLabel={planCountLabel}
                    planLabel={lpCycleLabel}
                    countOn={planCount ? (planCount.counted_on ? dayLabel(planCount.counted_on) : periodLabel(planCount.period)) : null}
                    countFlag={planCount?.flag || null} />
                )}
                <HowFastCard
                  series={data.pieces_series}
                  caveat={data.location_caveat}
                  earlier={prior?.data?.pieces_series?.points || []}
                  productDetail={stockDetail.data}
                  productDetailLoading={stockDetail.loading}
                  productDetailError={stockDetail.error}
                />
                {pagePrincipal === 'unilever' && (
                  <StockBridgeCard
                    data={stockBridge.data}
                    loading={stockBridge.loading}
                    error={stockBridge.error}
                  />
                )}
                {/* The mockup's "In pesos · What is that stock worth?" (2026-11-30): the money above the plan's need beside
                    the stock with no sale, side by side, one height. */}
                {(data.plan_gaps?.available || data.idle_stock) && (
                  <>
                    <div className="dash-subhead">
                      <span className="dash-summary-eyebrow">In pesos</span>
                      <h3>What is that stock <span className="title-accent">worth</span>?</h3>
                    </div>
                    <div className="dash-pair-equal">
                      {data.plan_gaps?.available && (
                        <TiedUpCard gaps={data.plan_gaps} countLabel={planCountLabel} planLabel={lpCycleLabel}
                          countOn={planCount ? (planCount.counted_on ? dayLabel(planCount.counted_on) : periodLabel(planCount.period)) : null}
                          countFlag={planCount?.flag || null} />
                      )}
                      {/* #idle-stock: the Reorder page's link lands here (DashboardSteps maps it to Summary). */}
                      {data.idle_stock && (
                        <div className="dash-pair-item" id="idle-stock">
                          {/* The mockup's table (2026-11-30, adviser G1: "value of inventory", pieces beside value). */}
                          <IdleStockTable
                            idle={data.idle_stock}
                            scope={coverageNote(data.idle_stock.coverage, pagePrincipal)}
                            onOpenList={() => openRangeList('idle')}
                            blockedNote={categoryOnly ? CATEGORY_ONLY_EMPTY : null}
                          />
                        </div>
                      )}
                    </div>
                    {/* Which of that excess could spoil (adviser 0:24:27 / 0:26:14), derived: see ShelfLifeCard. */}
                    <ShelfLifeCard risk={data.shelf_life_risk} />
                  </>
                )}
              </Slot>
            </div>
          )}
          {/* Summary: under the tiles, one highlight per section, each
              opening its section (2026-11-28). Named "Each section at a glance" (2026-12-03, Kelvin), the Summary tab's
              own words for it (DashboardSteps): "Where do things stand?" here beside the page heading's "Where things
              stand" read as one thing in two places. Kept last: it ends the adviser's narrative on What to order. */}
          {tab === 'summary' && (
            <div className="dash-row dash-row-trend dash-section-anchor" id="dash-glance">
              {/* The line under the question is on the page, not behind an "i" (2026-12-03, Kelvin, the earlier cards'
                  look): it is what says the cards open their sections. */}
              <Slot
                kind="Summary"
                question={<>Each section <span className="title-accent">at a glance</span></>}
                finding="Each card is one section’s headline, from the figures that section shows. Click a card to open it."
              >
                <SectionHighlights items={highlightItems} />
              </Slot>
            </div>
          )}

          {tab === 'sales' && (
            <>
          {/* Step 1 — what happened: yearly sales beside the monthly sales and
              stock chart, across the full row. */}
          <div className="dash-row dash-row-trend dash-section-anchor" id="dash-sales">
            {/* The mockup's question, word for word (2026-11-27). */}
            <Slot kind="Descriptive" question={<>How have sales and stock <span className="title-accent">changed</span>?</>} hint={STORY.sales} basis={BASIS.chart}>
              {/* On the section's face (2026-11-30): its cards set stock against sales, which come from different places. */}
              <LocationCaveat text={data.location_caveat} className="dash-section-caveat" />
              {/* Two cards in one row (layout pass, 2026-10-12): the Annual
                  View bars at about 40% and the Sales vs Inventory chart at
                  about 60%, stacked where the row is too narrow (.dash-split,
                  a container query, so the menu opening narrows it too). The
                  bars are each calendar year's sales (GET /dashboard's
                  annual_sales). */}
              {/* The mockup's order (2026-11-25 redesign): Sales vs Inventory
                  across the row, then every month on record, then the
                  calendar-year card with its allocation levels beside the
                  yearly bars those levels draw on. */}
              {/* With the Summary card's View by (2026-12-03, Kelvin): opens on pesos, this tab's own chart; Quantity shows
                  the pieces chart. Same served figures as both views on Summary. */}
              <PiecesStockCard series={data.pieces_series} caveat={data.location_caveat} pesosView={salesVsStockChart} latestPeriod={principalLatest ? periodToParam(principalLatest.month, principalLatest.year) : null} initialView="pesos" />
              {/* It follows the principal, not the date range. */}
              <div className="dash-heat-row">
                <SalesHeatmap points={heatPoints} loading={!heatReady} failed={Boolean(heatReady && heatLoaded.failed)} />
              </div>
            </Slot>
          </div>

            </>
          )}

          {tab === 'products' && (
            <>
          {/* Steps 2 and 3 — which products matter: the classes for the range,
              beside the products that joined or left the top sellers. */}
          {/* One question over both cards, side by side, as in the mockup
              (2026-11-27): the class shares, and the products that joined or
              left the top sellers. Both cards' notes are behind its "i". */}
          <div className="dash-row dash-row-trend dash-section-anchor" id="dash-abc">
            <Slot
              kind="Descriptive"
              question={<>Which products <span className="title-accent">matter most</span>?</>}
              hint={{ name: 'the top products', more: [STORY.abc.more, rangeChanges ? STORY.changes.more : null].filter(Boolean).join(' ') }}
              basis={{ detail: [BASIS.abc.detail, rangeChanges ? BASIS.classChanges.detail : null].filter(Boolean).join(' ') }}
            >
              <div className={`dash-pair${rangeChanges || changesPending ? '' : ' is-single'}`}>
              {/* The mockup's class-share bars (2026-11-25 redesign) in place
                  of the ring: the same abc_mix, the same class filter. */}
              <ClassShareCard
                mix={abcMix}
                piecesShares={data.abc_pieces_shares || null}
                units={abcUnits}
                revenueLabel={data.abc_revenue?.label || null}
                coverage={abcCoverage}
                syntheticNote={rangeSyntheticMark
                  ? `The revenue ranked here includes ${syntheticInRange.length} generated month${syntheticInRange.length === 1 ? '' : 's'}: ${monthsText(syntheticInRange)}.`
                  : placeholderNote(data.abc_revenue?.period)}
                planningNote={data.abc_basis?.differs_from_planning_basis && pagePrincipal !== 'delmonte'
                  ? 'Ranks sales over the range on screen only. The ABC page, the SKU list and the order plan use each principal’s own monthly run '
                    + '(Unilever: the last 12 months, plus products first sold within them), so their Class A count can be higher.'
                  : null}
                onOpenClass={setListedClass}
                filterTier={rangeChanges ? activeAbcFilter : null}
                onFilterTier={rangeChanges ? (tier) => setAbcFilter({ key: requestKey, tier }) : null}
              />
              {/* While its request is out the card keeps its place as a skeleton (2026-12-03), so the pair does
                  not open single and then split when the changes land. */}
              {rangeChanges ? (
                <ClassChanges
                  changes={rangeChanges}
                  onOpen={openForecast}
                  compact
                  classFilter={activeAbcFilter}
                  onClearClassFilter={() => setAbcFilter({ key: requestKey, tier: null })}
                />
              ) : changesPending && (
                <LoadingCard title="Changes in the top sellers" variant="list" rows={3} height={240} />
              )}
              </div>
            </Slot>
          </div>
            </>
          )}

          {tab === 'forecast' && (
            <>
          {/* Step 4 — what comes next: the forecast for the top sellers. How
              close past forecasts came moved to SKU Forecast (2026-11-06);
              the card's foot links there, opening the page with no product
              picked, where that card sits under the product table. */}
          <div className="dash-row dash-row-trend dash-section-anchor" id="dash-forecast">
            <Slot kind="Predictive" question={<>How much will <span className="title-accent">sell next month</span>?</>} hint={STORY.forecast} realOnly={portfolioRealOnly && demoForecasts.length === 0} basis={BASIS.forecast}>
              <PortfolioForecastWidget
                series={portfolioSeries}
                gatedSkuCount={portfolioForecast.gated_sku_count ?? 0}
                scopeLabel={portfolioForecast.scope_label}
                // The backend's scope_label already says it plainly for Del
                // Monte ("No SKU-level forecasts exist for Del Monte — …").
                // The local sentence only stands in if it is ever missing,
                // so the card can't fall back to a generic "No forecast data".
                emptyReason={
                  categoryOnly ? CATEGORY_ONLY_EMPTY : portfolioForecast.scope_label
                    || (pagePrincipal === 'delmonte'
                      ? 'No SKU-level forecasts for Del Monte — it has no SKU-level sales data, only category sell-out.'
                      : undefined)
                }
                reliability={forecastReliability}
                // Without lp.view there is no planScope (or period), but the
                // count is still Unilever's alone under All principals.
                tierLabel={planScope?.tierLabel ?? (pagePrincipal === ALL_PRINCIPALS ? `Unilever's ${planTierPhrase}` : null)}
                planLabel={lpCycleLabel ? `${lpCycleLabel} plan` : null}
                forecastNote={forecastNote}
                windowNote={forecastWindowNote}
                piecesShare={piecesShare}
                calendar={forecastBeyondRange ? null : calendarAdj}
                // The plan's entry test as served, for the evidence boxes (2026-11-25).
                entryTest={pagePrincipal !== 'delmonte' ? data.forecast_accuracy?.entry_test ?? null : null}
                // The header's "By product" table and the Test error box (2026-12-03, Kelvin, from the mockup; D1/I1, E3).
                byProductTable={portfolioForecast.by_product?.available ? <ForecastByProductTable byProduct={portfolioForecast.by_product} /> : null}
                comparison={portfolioForecast.model_comparison}
                // Del Monte has no product forecasts to check, so no link.
                footer={hasPermission(P.FORECAST_VIEW) && pagePrincipal !== 'delmonte' ? (
                  <Link
                    // In the address, not in navigation state: the layout
                    // rewrites the address while the page changes, which
                    // drops state but keeps other parameters (as ?sku=).
                    to="/forecast?view=overview"
                    className="pf-evidence-link"
                    aria-label="Validation evidence: how close past forecasts were, on the SKU Forecast page"
                  >
                    <ShieldCheck size={13} aria-hidden="true" /> Validation evidence
                  </Link>
                ) : null}
                tested={pagePrincipal !== 'delmonte' ? portfolioForecast.tested ?? null : null}
              />
              {/* The card opened up (2026-11-30, adviser D1/D2/I1): what moves the forecast and the models. Each product's
                  forecast opens from the card's header since 2026-12-03. */}
              <ForecastDetails
                byProduct={portfolioForecast.by_product}
                movement={portfolioForecast.movement}
                forecastPeriod={portfolioForecast.calendar_adjustment?.forecast_period || nextForecast?.period || null}
                comparison={portfolioForecast.model_comparison}
              />
              {demoForecasts.length > 0 && <DemoForecastList forecasts={demoForecasts} canOpenForecast={hasPermission(P.FORECAST_VIEW)} />}
            </Slot>
          </div>
            </>
          )}

          {tab === 'order' && !lpHidden && (
          // Steps 6 and 7, what to do: this cycle's order (Sir Catubag, 2 Oct:
          // what to order, then what it costs or saves). The mockup's order
          // (2026-12-04): one question; the orders product by product, then the
          // plan against SSM's 3-week rule by class, then how the order is built.
            <div className="dash-row dash-row-trend dash-row-natural dash-section-anchor" id="dash-order">
                <Slot
                  kind={lpHidden ? 'Descriptive' : 'Prescriptive'}
                  question={lpHidden
                    ? <>How much <span className="title-accent">money is stuck</span> in stock that is not selling?</>
                    : <>What should we <span className="title-accent">order now</span>?</>}
                  hint={lpHidden ? STORY.idle : { name: STORY.order.name, more: [STORY.order.more, data.idle_stock ? STORY.idle.more : null].filter(Boolean).join(' ') }}
                  realOnly={!lpHidden && preview && realOnly.has('reorder_preview')}
                  basis={lpHidden ? BASIS.idle : { detail: [BASIS.plan?.detail, data.idle_stock ? BASIS.idle?.detail : null].filter(Boolean).join(' ') }}
                >
                  {/* The orders, product by product, first (2026-12-04, the redesign mockup; adviser F1: per product,
                      the total last; H2: the rule behind each status on the card). It replaces the action card, whose
                      total led the tab, and its counts now sit beside each status's rule. */}
                  {!lpHidden && (
                    <PlanOrdersCard
                      rows={reorderRows.slice(0, 8)}
                      totalOrderQty={reorderPreview.total_order_qty ?? null}
                      orderCount={orderingCount ?? null}
                      planCount={reorderPreview.plan_count ?? null}
                      criticalCount={planStatusCount('critical')}
                      urgentCount={planStatusCount('urgent')}
                      outOfStockCount={planStatusCount('outofstock')}
                      emptyReason={categoryOnly ? CATEGORY_ONLY_EMPTY : pagePrincipal === 'delmonte' ? DEL_MONTE_NO_ORDERS_REASON : noPlan ? noPlanNote : undefined}
                      weights={reorderPreview.lp_weights}
                      cycleLabel={lpCycleLabel}
                      runLabel={planRun ? `run ${planRun}` : null}
                      calendarNote={planCalendarNote}
                      calendarSummary={planCalendarSummary}
                      inputsArePlaceholders={Boolean(data.policy_comparison?.inputs_are_placeholders)}
                      canReview={hasPermission(P.LP_VIEW)}
                      actNowText={actNowWords}
                    />
                  )}
                  {/* The plan against SSM's 3-week rule, by class (the stock with no sale moved to Sales & stock, 2026-11-30). */}
                  {(policyPlaceholder || (SHOW_POLICY_CARD && !lpHidden)) && (
                    <div className="dash-pair is-single">
                      {/* While the policy card stays off (SHOW_POLICY_CARD, above), its
                          place says why (Audrey chose a needs-data card over leaving it out). */}
                      {policyPlaceholder && (
                        // Facts only (2026-11-28, Audrey: no written-in analysis): what the
                        // card is for, and that the data does not hold it yet.
                        <NeedsDataCard
                          title={`Order plan vs SSM's ${policyWeeks != null ? `${policyWeeks}-week ` : ''}rule`}
                          shows="The stock the order plan holds against SSM's rule, in total and by ABC class."
                          reason="This comparison is not in the dashboard's data yet."
                        />
                      )}
                      {/* The policy question this project exists to answer, once its
                          comparison is corrected (SHOW_POLICY_CARD). */}
                      {SHOW_POLICY_CARD && !lpHidden && <PlanVsRuleCard comparison={data.policy_comparison} canReview={hasPermission(P.LP_VIEW)} />}
                    </div>
                  )}
                  {/* The plan's inputs in plain words (adviser 0:03:41: "what are the input variables?"). */}
                  {!lpHidden && !noPlan && <OrderPlanExplainer rows={reorderRows.slice(0, 8)} policyWeeks={policyWeeks ?? 3} />}
                  {!lpHidden && demoPlan?.order_plan && (
                    <DemoOrderPlanCard plan={demoPlan.order_plan} kind="delmonte" deadStock={demoPlan.dead_stock || null} />
                  )}
                </Slot>
            </div>
          )}
          </>

        </div>
      </div>
      <ProductListModal
        isOpen={Boolean(rangeList)}
        onClose={() => setRangeList(null)}
        loading={rangeList?.loading}
        error={rangeList?.error}
        rows={rangeList?.rows || []}
        {...(rangeList?.kind === 'above' ? aboveListProps : {
          title: data.idle_stock?.window_rule_months ? `Stock with no sale in ${data.idle_stock.window_rule_months} months` : 'Idle stock',
          lede: "Money stuck in stock that isn't moving",
          subtitle: idleSubtitle,
          columns: IDLE_COLUMNS,
          footnote: 'Most stock value first.',
        })}
      />
      <ClassProductsModal
        isOpen={listedClass != null}
        onClose={() => setListedClass(null)}
        tier={listedClass}
        args={{ period, startPeriod, principal }}
        onOpenProduct={openForecast}
        onOpenAbcPage={hasPermission(P.ABC_VIEW) ? () => navigate(`/abc?class=${listedClass}&basis=range`) : undefined}
      />
      <AtRiskProductsModal
        isOpen={showAtRisk && canListAtRisk}
        onClose={() => setShowAtRisk(false)}
        items={belowItems}
        chain={{
          classACount: exposure.tier_a_count ?? null,
          plannedCount: pendingCount || null,
          measurableCount: exposure.comparable_count ?? null,
          belowCount: exposure.below_count ?? null,
          abcMonth: periodLabel(ssPinned ? exposure.tier_a_period : data.abc_revenue?.period),
          planLabel: lpCycleLabel ? `${lpCycleLabel} plan` : null,
          countDay: ssPinned
            ? (exposure.stock_counts || []).filter((c) => c.available && c.counted_on).map((c) => dayLabel(c.counted_on))[0] ?? null
            : countDay,
        }}
        revenueShare={exposure.below_revenue_share ?? null}
        revenueTotal={data.abc_revenue?.ranked_total ?? null}
        onOpenProduct={(sku) => navigate(`/reorder?sku=${encodeURIComponent(sku)}`)}
        onOpenPlan={() => navigate('/reorder')}
      />
      <CountQualityModal
        isOpen={showCountQuality}
        onClose={() => setShowCountQuality(false)}
        loading={countQuality.loading}
        error={countQuality.error}
        data={countQuality.data}
      />
    </div>
  );
};

export default Dashboard;
