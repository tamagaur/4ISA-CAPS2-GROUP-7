import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import SectionLede from './ui/SectionLede';
import NextTabLink from './NextTabLink';
import { OUT_OF_STOCK_NOT_COUNTED } from '../labels';
import { useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import {
  Search, ArrowRight, Clock, AlertTriangle, CheckCircle2,
  Package, ShieldCheck, ShoppingCart, TrendingUp,
} from 'lucide-react';
import { KpiBar, KpiTile } from './KpiTiles';
import { CardLede, HowMeasured, NeedsDataCard } from './ui/cardParts';
import {
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  ReferenceLine,
  ReferenceArea,
  Tooltip,
  ResponsiveContainer
} from 'recharts';
import { CHART_COLORS } from '../theme/colors';
import { useChartZoom, seriesDot, pointLabels, GRID_PROPS, EDGE_LABEL_MARGIN } from './ChartZoom';
import { COMPARISON_LINE, FORECAST_LINE, LINE_TYPE, LineShade, SOLID_LINE, ZONE_Z_INDEX, lineHoverDot, useLineShadeId } from './ui/lineDesign';
import RangePicker from './RangePicker';
import { ChartTable, ChartViewToggle } from './ChartTable';
import { useEntranceReplay } from '../theme/useEntranceReplay';
import RefreshingNote from './RefreshingNote';
import { LoadingStatus, SkeletonChart, SkeletonLine } from './Skeleton';
import LoadError, { describeLoadError } from './ui/LoadError';
import SlowLoadNotice from './ui/SlowLoadNotice';
import { getABCClassification } from '../api/abc';
import { getForecast } from '../api/forecast';
import { getForecastAccuracy, getDashboardData } from '../api/dashboard';
import { getRecommendations } from '../api/recommendations';
import { getSKUs } from '../api/sku';
import { useBrandLookup } from '../utils/useBrandLookup';
import { ForecastVsActualCard, ModelCompareCard, OtherModelsNotes, ProductForecastRecipe } from './PagePieces';
import ForecastTooltipBox from './ForecastTooltipBox';
import { SHORT_NAMES, comparable, ineligibleLines, mapeText, otherModelLines, pct1, pointsByMonth, scoreText } from '../utils/otherModels';
import { describeServedModel, describeFallbackReason } from '../utils/forecastModel';
import { usePermissions } from '../permissions/context';
import { P } from '../permissions/keys';
import TierBasisLabel from './TierBasisLabel';
import { prefersReducedMotion } from '../theme/motion';
import SkuDemandPatternPanel from './SkuDemandPatternPanel';
import { FIRST_DATA_YEAR } from '../dataCoverage';
import { isPlaceholderPeriod, isPreviewMode } from '../dataMode';
import { placeholderSpan, renderPlaceholderBand } from '../utils/placeholderBand';
import InfoTip from './InfoTip';
import MonthTick, { MONTH_TICK_EXTRA_HEIGHT, monthName } from './MonthTick';
import PageHeader from './ui/PageHeader';
import './SKUForecast.css';
import GapNote from './GapNote';
import { DemoCategoryForecast, SyntheticForecastBanner, SyntheticTag } from './DemoForecasts';
import { gapLabel, originLabel } from '../utils/gapReasons';
import { forecastLabels, SYNTHETIC_FORECAST_LABELS } from '../utils/syntheticForecast';
import { formatCompactQty, isMissing, NOT_COLLECTED } from '../utils/formatters';
import { sameMonthLastYear, yearEarlier } from '../utils/collectedMonths';
import { calendarFactorText, calendarSignoffText } from '../utils/calendarAdjustment';
import { AccuracyLevels, ForecastErrorCard, StockLimitedNote, STOCK_LIMITED_TEXT } from './PendingCards';
import { FORECAST_WEEKS_PER_MONTH, coverWeeks, weeklyFromForecast } from '../utils/threeWeekRule';
import { CATEGORY_MISS_COLUMNS, OVER_RUN_COLUMNS, ProductListModal } from './RangeCards';
import ExactValue from './ExactValue';
import { formatApprox } from '../utils/formatNumber';
import { philippineDay } from '../utils/formatDate';
import {
  PAGE_NAMES, tierBadge, tierSingular, tierTechnical,
} from '../labels';
import { URGENCY_HOVER, getUrgencyBadge } from '../utils/urgency';
import { localeOrDash } from '../utils/formatNumber';
import { UNCATEGORISED_NAME, splitUncategorised } from '../utils/categoryNames';

// Pinned-star colour: brand chrome (--color-brand-primary's hex — SVG
// presentation attributes can't take a CSS var()). It used to be the
// amber data colour, which means "watch" everywhere else in the app.
// Forecast accuracy percentages (WAPE) are held back while they are
// recomputed on the fairer test — see the stat block that reads this.
const SHOW_ACCURACY_PCT = false;

// A product outside the order plan has its weeks left as stock ÷ (forecast ÷ weeks in an average month): definition (b)
// of SSM's rule, from utils/threeWeekRule.js (no copy of the divisor here).

// The order plan's urgency (GET /recommendations), most urgent first, and its
// pill: the Reorder page's own order and classes.
const URGENCY_RANK = { CRITICAL: 0, URGENT: 1, PLANNED: 2, 'NO DATA': 3 };

// A month the chart draws that was generated, not recorded (backend/
// series_gaps.py): marked on the chart, and its note shown, only when drawn.
const GENERATED_REASONS = new Set([
  'no_data_recorded_before_2023', 'interpolated', 'taxonomy_change_bridge',
  'no_observation_before_series_start', 'series_gap_forward_filled',
]);

// Which model a product's sales months pick (analytics/forecasting/router.py
// LIVE_MODEL over length_v2's 3 / 12 / 24 thresholds). The router counts months WITH A SALE (router.py:55-59), so TSB
// is named by that count, not by whether the product sells every month (2026-12-05, audit FC-8).
const modelRule = (months) => (months >= 24 ? '24 or more → the machine-learning model (XGBoost) and the 3-month average (MA3), averaged'
  : months >= 12 ? '12–23 months with a sale → TSB' : '3–11 → 3-month average');

const fmtPcs = (v) => (v == null ? '—' : Math.round(v).toLocaleString());
const fmtWeeks = (w) => (w == null || !Number.isFinite(w) ? '—' : `${w < 10 ? w.toFixed(1) : Math.round(w)} weeks`);

// How long a plan row's stock lasts, in words (2026-10-20): a product the
// plan reads as 0 because it is missing from the stock count says so; a
// counted 0 is out of stock; under a day (1/7 of a week) says so instead of
// "0.0 weeks". Display only: the cover is the plan's own figure.
const NOT_IN_COUNT = OUT_OF_STOCK_NOT_COUNTED;
const coverText = (item, weeks) => {
  if (item.stock_not_in_count) return NOT_IN_COUNT;
  if (item.current_stock === 0) return 'Out of stock';
  if (weeks != null && Number.isFinite(weeks) && weeks < 1 / 7) return 'Less than a day';
  return fmtWeeks(weeks);
};

// The order as the plan works it out (the Reorder page's own arithmetic,
// ReorderRecommendations.jsx lpQtyTitle): the month's forecast + the
// order-up-to level (which includes the keep-at-least level) − stock on hand,
// never below 0, less any cut to fit the supplier allocation.
const orderBreakdown = (item, month) => {
  const n = fmtPcs;
  // NO DATA: a count row with no usable pack size (or no count) has no stock in pieces. The sum cannot be shown without
  // inventing the stock, so it says so and gives the plan's own order (until 2026-11-17 it printed "− 0 in stock").
  if (!item.stock_not_in_count && item.current_stock == null) {
    return `Stock on hand is not known in pieces for this product (${item.stock_blocked_reason || 'no usable stock count'}), `
      + `so the sum is not shown. The plan's order is ${n(item.q_i ?? 0)} pcs.`;
  }
  const stock = item.stock_not_in_count ? '0 (not in the stock count)' : n(item.current_stock);
  const parts = [
    item.forecast_units != null ? `${n(item.forecast_units)} forecast${month ? ` for ${month}` : ''}` : null,
    `${n(item.rop_i)} order up to (includes ${n(item.ss_i)} keep at least)`,
  ].filter(Boolean).join(' + ');
  const need = Math.max(0, (item.forecast_units ?? 0) + item.rop_i - (item.stock_not_in_count ? 0 : item.current_stock));
  const line = `${parts} − ${stock} in stock = ${n(need)} pcs.`;
  return item.short_units > 0
    ? `${line} ${n(item.short_units)} cut to fit the supplier allocation, so the order is ${n(item.q_i)} pcs.`
    : line;
};

// Runs of consecutive chart points matching `pred`, as [first, last] labels.
const pointRuns = (points, pred) => {
  const runs = [];
  let start = null;
  let prev = null;
  points.forEach((pt) => {
    if (pred(pt)) {
      if (start == null) start = pt.label;
      prev = pt.label;
    } else if (start != null) {
      runs.push([start, prev]);
      start = null;
    }
  });
  if (start != null) runs.push([start, prev]);
  return runs;
};

// The Show filter's "Pinned" option (2026-10-22): the search list and the
// order-plan table keep only pinned products.
const PINNED_FILTER = 'PINNED';
// Months where stock may have run out: amber, the app's "watch" colour.
const STOCK_LIMITED_FILL = CHART_COLORS.stockLimited;
// "Past sales and the forecast" (redesign 2026-10-26, from the mockup):
// actual sales, the same month a year earlier, and the forecast.
const SKU_ACTUAL = CHART_COLORS.skuActual;
const SKU_LAST_YEAR = CHART_COLORS.skuLastYear;
const SKU_FORECAST = CHART_COLORS.skuForecast;
// The mockup's line styles (2026-11-29): the forecast dashed, last year dotted.
const FORECAST_DASH = '6 5';
const LAST_YEAR_DASH = '3 4';
// The plot's height, with its month labels.
const CHART_HEIGHT = 320;
// Past / Tested / Next behind the chart (2026-11-29, the mockup's three
// spans): the tested months pale grey, the next month pale violet, each named
// at its top left in small capitals (the next in violet), as on the
// Dashboard's forecast card.
const CHART_ZONE_STYLE = {
  past: { label: 'Past', fill: '#FFFFFF', fillOpacity: 0, labelFill: '#64748B' },
  tested: { label: 'Tested', fill: '#F4F6FA', fillOpacity: 1, labelFill: '#64748B' },
  next: { label: 'Next', fill: '#F1ECFD', fillOpacity: 1, labelFill: '#6D4BC9' },
};

// Del Monte's sales data is invoice-grain with no SKU column, so the pipeline
// never forecasts it per SKU — its ABC rows are product categories. With the
// Topbar on Del Monte this replaces the picker; it also heads the message
// for a Del Monte row that reaches the chart card some other way.
const DEL_MONTE_NO_FORECAST =
  'No product forecast for Del Monte: its sales data has no product detail, only category sales.';

// The SKU picked this session, held at module scope rather than in
// component state or sessionStorage.
//
// This is a route-level component, so navigating to another page and back
// remounts it — component state alone would drop the selection on every
// tab switch. sessionStorage is the other obvious home and is wrong in the
// opposite direction: it survives a page reload, and a reload is exactly
// when this page should go back to asking the user to pick a SKU. A module
// variable lives as long as the loaded JS context does, which is precisely
// "until the tab is refreshed or closed".
let rememberedSKUCode = null;

// Unlike Dashboard/ABC Classification/Reorder Recs, this page's
// date range is its OWN, local to this component — not the shared
// cross-page one in DashboardLayout (see the localRange state below, and
// DateFilter's "local mode"). It seeds from the dashboard's range once on
// mount, then never affects and is never affected by any other page.
// Trims which real actuals get plotted (see chartData below); the
// forecast itself stays the pipeline's stored one-step value — the served
// model (MA3, TSB or the XGBoost + MA3 average, see utils/forecastModel.js)
// is batch-computed, not something a picked range can honestly recompute on
// the fly. The one exception, a served MA3, is handled in derivedForecast.
const MONTH_TO_NUM = {
  Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06',
  Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12',
};
const toPeriod = (month, year) =>
  month && year ? `${year}-${MONTH_TO_NUM[month]}` : undefined;

// Inclusive month count between two 'YYYY-MM' periods (a === b -> 1). Only
// meaningful when a <= b — callers check chronological order first.
const monthsBetween = (a, b) => {
  const [ay, am] = a.split('-').map(Number);
  const [by, bm] = b.split('-').map(Number);
  return (by * 12 + bm) - (ay * 12 + am) + 1;
};

// Same reasoning as DateFilter.jsx/DashboardLayout.jsx's MIN_RANGE_MONTHS:
// below this, the chart this page exists to show renders as 1-2
// disconnected dots rather than a readable trend.
// No minimum since 2026-11-30 (Kelvin): any range of one month or more can be picked, e.g. 3 months.
const MIN_RANGE_MONTHS = 1;

// The newest stored forecast row. GET /forecast/{sku} lists rows oldest
// first and the runner keeps earlier planning months, so [0] would keep
// serving the oldest month once a newer one is written.
const latestForecastRow = (result) => {
  const rows = result?.forecast;
  return rows?.length ? rows[rows.length - 1] : null;
};

// 'YYYY-MM' minus (count-1) months, inclusive — the start of a `count`-month
// window ending at `period`. Used by the too-short fix button to widen a
// range by pulling the start back, keeping the end (what the user actually
// picked) untouched.

const periodMinusMonths = (period, count) => {
  const [y, m] = period.split('-').map(Number);
  const total = y * 12 + (m - 1) - (count - 1);
  const year = Math.floor(total / 12);
  const monthIndex = ((total % 12) + 12) % 12;
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
};

const NUM_TO_MONTH = Object.fromEntries(Object.entries(MONTH_TO_NUM).map(([m, n]) => [n, m]));
// -> 'Mon YYYY'. Deliberately accepts BOTH shapes the API returns: actuals
// carry a 'YYYY-MM' period string, while forecast_date is a full ISO date
// ('2026-03-01' — it's a DATE column, see backend/schemas/forecast.py).
// Destructuring only the first two segments discards any day part, so both
// render identically; don't "fix" this into a strict 'YYYY-MM' parse.
const formatPeriod = (period) => {
  if (!period) return '';
  const [year, num] = period.split('-');
  return `${NUM_TO_MONTH[num] || num} ${year}`;
};

// X-axis tick + tooltip header: "Jan · 2026" — short month, middle dot,
// full year (matches the same format used on the Dashboard's charts, see
// Charts.jsx's formatAxisPeriod). The raw labels arrive in two different
// shapes (actuals 'YYYY-MM', forecast 'YYYY-MM-DD'), which rendered as a
// visibly inconsistent axis; this normalises both and keeps ticks short
// enough to sit horizontally without overlapping.
const formatAxisPeriod = (period) => {
  if (!period) return '';
  const [year, num] = period.split('-');
  return `${NUM_TO_MONTH[num] || num} · ${year}`;
};

// Axis titles (the Technical Adviser's rule, 2 Oct 2026: every chart names
// what each axis counts), in the Dashboard's look (Charts.jsx AXIS_TITLE).
// The mockup pass dropped them (2026-11-29); Audrey restored the rule
// (2026-11-30).
const AXIS_TITLE = { fontSize: 11, fontWeight: 600, fill: CHART_COLORS.axisLabel };

// Y-axis tick: 1.2M / 155k / 940. Monthly Unilever volumes run into the
// hundreds of thousands, and the raw values were wide enough to crowd the
// plot area.
const formatAxisQty = (value) => {
  if (isMissing(value)) return NOT_COLLECTED;
  const n = Math.abs(value);
  if (n >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  // One decimal below a hundred thousand, so neighbouring ticks never read the
  // same and a step such as four and a half thousand stays even.
  if (n >= 1_000) {
    const k = value / 1_000;
    return `${n < 100_000 && !Number.isInteger(k) ? k.toFixed(1).replace(/\.0$/, '') : Math.round(k)}k`;
  }
  return `${Math.round(value)}`;
};

// The other models' lines when the switch is on (the tested months).
const OTHER_MODEL_TONE = { ma3: '#2E9E5B', tsb: '#B45309', xgb_ma3_avg: '#DB2777' };
const OTHER_MODEL_KEYS = ['ma3', 'tsb', 'xgb_ma3_avg'];

// Typical miss and direction over a set of accuracy rows (GET /dashboard/accuracy, level=product): the average size of
// the miss per month in pieces and (when every month has a price) pesos, and its direction by the sign of the net miss,
// the backend's own rule (backend/marts.py accuracy_summary).
const missSummary = (rows, basis) => {
  const sum = (key) => rows.reduce((total, r) => total + (r[key] ?? 0), 0);
  const net = sum('miss_pieces');
  const forecastTotal = sum('forecast_pieces');
  return {
    pieces_per_month: sum('abs_miss_pieces') / rows.length,
    // Only when every month has both figures: a missing one is never read as 0.
    share_of_forecast: rows.every((r) => r.forecast_pieces != null && r.abs_miss_pieces != null) && forecastTotal > 0
      ? sum('abs_miss_pieces') / forecastTotal : null,
    pesos_per_month: rows.every((r) => r.abs_miss_pesos != null) ? sum('abs_miss_pesos') / rows.length : null,
    pesos_basis: basis,
    direction: net > 0 ? 'surplus' : net < 0 ? 'shortage' : 'mixed',
    over_months: rows.filter((r) => r.direction === 'over').length,
    under_months: rows.filter((r) => r.direction === 'under').length,
    months_scored: rows.length,
    window_start: rows[0].month,
    window_end: rows[rows.length - 1].month,
    source: rows[0].forecast_source === 'backtest_recreated' ? 'forecasts as made at the time (backtest)' : 'stored forecast runs',
  };
};

const CustomTooltip = ({ active, payload, label, bandLevel = null, recodeText = null }) => {
  if (active && payload && payload.length) {
    // Each line is drawn twice — the Line, plus the Area shading under it —
    // so the raw payload carries every value twice over. The fills declare
    // tooltipType="none", which Recharts passes through as `type`; dropping
    // those leaves one entry per real series.
    const series = payload.filter(p => p.type !== 'none' && p.value != null);
    const hasActual = series.some(p => p.dataKey === 'actual');
    // This month's own figures first, last year after them.
    const ORDER = { actual: 0, served: 1, forecast: 2, m_ma3: 3, m_tsb: 4, m_xgb_ma3_avg: 5, lastYear: 9 };
    const displayPayload = (hasActual
      ? series.filter(p => p.dataKey !== 'forecast')
      : series)
      .slice()
      .sort((a, b) => (ORDER[a.dataKey] ?? 9) - (ORDER[b.dataKey] ?? 9));

    // A true minus sign: a month's net figure is below zero when returns
    // outweighed sales, and "-12" read as a hyphen.
    const qty = (v) => (v == null ? '—' : Math.round(v) < 0 ? `−${Math.abs(Math.round(v)).toLocaleString()}` : Math.round(v).toLocaleString());
    const point = payload[0]?.payload;
    const forecastMonth = point?.actual == null && point?.forecast != null;
    // The forecast month's most likely range, from the month itself: the
    // range is a bar on the chart, not a series of its own (2026-11-29).
    const range = forecastMonth && Array.isArray(point.ci) && point.ci[0] !== point.ci[1] ? point.ci : null;

    return (
      <ForecastTooltipBox
        title={formatPeriod(label)}
        tag={forecastMonth ? 'Forecast' : null}
        before={(
          <>
            {point?.reason && (
              <p className="tooltip-item tooltip-gap">{gapLabel(point.reason)}</p>
            )}
            {point?.generatedSales && (
              <p className="tooltip-item tooltip-gap">Generated sales: SSM has not sent this month.</p>
            )}
            {point?.stockLimited && (
              <p className="tooltip-item tooltip-gap tooltip-stock">{recodeText ? `${recodeText}.` : `Possibly stock-limited: ${STOCK_LIMITED_TEXT}.`}</p>
            )}
          </>
        )}
        rows={displayPayload.map((entry) => ({ name: entry.name, value: `${qty(entry.value)} pcs`, color: entry.color }))}
        extra={range && (
          <div className="tooltip-row">
            <dt>
              <span className="tooltip-dot tooltip-dot-band" style={{ borderColor: SKU_FORECAST }} />
              Likely range
            </dt>
            <dd>{qty(range[0])} – {qty(range[1])} pcs</dd>
          </div>
        )}
      >
        {/* The band in plain words (Technical Adviser, 2 Oct 2026: "what is
            the range around the forecast?"). The level is GET /forecast's
            own interval.level_pct, so "9 in 10" is that figure. It is what
            the band is built for (z = 1.645), so it says "meant to cover"
            (2026-10-22). Tested on past months the 90% band covered fewer
            months than that: 82.3% to 88.9% across the four populations of
            docs/MANUSCRIPT_CHANGES_2026-12-02.md section 9.4 (measured
            2026-12-02), so the note says so without typing a share in. If the
            served level ever changes from 90, re-read that test before
            keeping "covered fewer" (2026-12-05, audit FC-1). */}
        {range && (
          <p className="tooltip-band-note">
            {bandLevel != null
              ? `This range is meant to cover about ${Math.round(bandLevel / 10)} in 10 months; tested on past months, it covered fewer.`
              : 'This range is meant to cover most months.'}
            {' '}The keep-at-least level (safety stock) is the buffer for months near the top of it.
          </p>
        )}
      </ForecastTooltipBox>
    );
  }
  return null;
};

const SKUForecast = () => {
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();
  const canOpenReorder = hasPermission(P.LP_VIEW);
  // The accuracy cards read GET /dashboard/accuracy, which the backend opens with dashboard.view only,
  // not forecast.view (which is all this page needs). Without it they are not fetched or drawn.
  const canSeeAccuracy = hasPermission(P.DASHBOARD_VIEW);
  // "Show details: how this forecast was made" at the foot of the page, which
  // the chart card's "Show details" opens (2026-10-28; in the chart card's
  // "How this is measured" since 2026-11-29).
  const detailsRef = useRef(null);
  const openDetails = () => {
    const el = detailsRef.current;
    if (!el) return;
    el.open = true;
    el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  };

  // This page's chart has its OWN date range, independent of the shared
  // cross-page one in DashboardLayout — seeded from the dashboard's
  // CURRENT applied range the moment this page mounts (matching "opens
  // with the dashboard's selection"), then lives entirely in this
  // component's own state from that point on. Changing it here never
  // writes back to the shared range (see DateFilter's `localValue`/
  // `onLocalChange` "local mode"), and since this is a route-level
  // component it remounts — re-seeding fresh — every time the user
  // navigates back to this page, so a later dashboard change is picked
  // up on the NEXT visit without this page's own pick ever leaking to
  // any other page in the meantime.
  const dashboardRange = useOutletContext() || {};
  // Shared principal scope (Topbar's segmented control).
  const { principal } = dashboardRange;
  // Del Monte has no SKU-level forecasts at all (DEL_MONTE_NO_FORECAST): the
  // page shows that message in place of the picker and fetches nothing.
  const isDelMonte = principal === 'delmonte';
  // Preview (backend/data_mode.py): with the what-if forecasts built, this
  // page shows them against the five-year history and the shared range
  // passes through. Without them the forecasts are the live, real-only
  // ones, so the range never reaches into the placeholder months: a shared
  // range starting there starts at the first real month here instead, and
  // one lying wholly inside them falls back to all real months.
  const previewOn = isPreviewMode(dashboardRange.dataMode);
  // Synthetic data on, and the server has some (DM_DEMO_ENABLED): Del Monte
  // then shows the demonstration's category forecasts in place of its message.
  const syntheticOn = previewOn && dashboardRange.syntheticAvailable === true;
  const whatIf = previewOn && Boolean(dashboardRange.previewInfo?.outputs);
  const realFloor = previewOn && !whatIf;
  const seedRange = (() => {
    const shared = {
      startMonth: dashboardRange.startMonth,
      startYear: dashboardRange.startYear,
      endMonth: dashboardRange.endMonth,
      endYear: dashboardRange.endYear,
    };
    if (!realFloor || Number(shared.startYear) >= FIRST_DATA_YEAR) return shared;
    const floorStart = { startMonth: 'Jan', startYear: String(FIRST_DATA_YEAR) };
    return Number(shared.endYear) >= FIRST_DATA_YEAR
      ? { ...shared, ...floorStart }
      : { ...floorStart, endMonth: dashboardRange.latestPeriod.month, endYear: dashboardRange.latestPeriod.year };
  })();
  // The page follows the dashboard's range LIVE (Technical Adviser, 2 Oct
  // 2026: change the filter and the screen answers; one range across the
  // pages). A pick on this page's own picker is an override, kept until
  // "Clear"; with none, the range is the shared one as it is now, so a
  // change on the dashboard (or a preset) reaches this page too.
  const [rangeOverride, setLocalRange] = useState(null);
  const localRange = rangeOverride ?? seedRange;
  // GET /data-mode answers after this page first renders; once the what-if
  // outputs are known to exist, drop any override so the five-year range shows.
  useEffect(() => {
    if (whatIf) setLocalRange(null);
  }, [whatIf]);
  const rangeStartPeriod = toPeriod(localRange.startMonth, localRange.startYear);
  const rangeEndPeriod = toPeriod(localRange.endMonth, localRange.endYear);

  // "Clear" (DateFilter's local-mode reset button) — snaps this page's own
  // range back to the dashboard's, same source the initial seed above used.
  // Nothing else on this page writes to the shared dashboard range, so
  // comparing localRange against the LIVE dashboardRange is equivalent to
  // comparing against the original seed — only shown once the user has
  // actually picked something different, never just because the page loaded.
  const resetToDashboardRange = () => setLocalRange(null);
  const isCustomRange = rangeOverride != null && (
    localRange.startMonth !== seedRange.startMonth ||
    localRange.startYear !== seedRange.startYear ||
    localRange.endMonth !== seedRange.endMonth ||
    localRange.endYear !== seedRange.endYear);

  const [rawItems, setRawItems] = useState([]);
  // Which ABC run the classes on this page are from (GET /abc's tier_a_periods),
  // stated as the Dashboard, ABC, Reorder and SKU Management pages state it.
  const [tierAPeriods, setTierAPeriods] = useState({});
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState(null);
  // A ?sku= link whose code is not in the list (FE-1, audit 2026-12-05): no other product is opened in its place.
  const [linkMissing, setLinkMissing] = useState(null);
  // Try again on a failed load re-runs that request (the list, the forecast).
  const [listAttempt, setListAttempt] = useState(0);
  const [forecastAttempt, setForecastAttempt] = useState(0);

  useEffect(() => {
    // Del Monte's ABC rows are product categories, not SKUs — there is
    // nothing to pick, so there is nothing to load.
    if (principal === 'delmonte') {
      setRawItems([]);
      setListError(null);
      setListLoading(false);
      return undefined;
    }
    let cancelled = false;
    setListLoading(true);
    setListError(null);
    getABCClassification({ principal })
      .then((res) => {
        if (cancelled) return;
        setRawItems(res.items || []);
        setTierAPeriods(res.tier_a_periods || {});
      })
      .catch((err) => {
        if (cancelled) return;
        setListError(describeLoadError(err));
      })
      .finally(() => {
        if (!cancelled) setListLoading(false);
      });
    return () => { cancelled = true; };
  }, [principal, listAttempt]);

  // GET /abc has no brand field; this used to print 'Unilever' (the
  // principal) as every SKU's brand. Real brand comes from the product
  // master, same lookup ABC Classification and Reorder Recs use.
  const brandLookup = useBrandLookup(principal);

  // Map ABC classification rows -> the SKU-picker shape this page renders.
  const sourceSKUs = useMemo(
    () =>
      rawItems.map((item) => ({
        code: item.sku_id,
        name: item.product_name || 'Unknown Product',
        brand: brandLookup?.get(String(item.sku_id)) ?? '',
        cat: item.tier,
        principal: item.principal,
      })),
    [rawItems, brandLookup]
  );

  const [searchQuery, setSearchQuery] = useState('');
  // The pickers that set these were removed: the category stays 'ALL', and
  // pins saved earlier in this browser still sort first in the plan table.
  const [selectedCategory] = useState('ALL');

  // Selected SKU. The page opens with NOTHING selected: no chart, no
  // demand pattern, just the prompt to pick one. It used to auto-select the
  // top Category A SKU by revenue, which meant the first thing a user saw
  // was a forecast for a product they hadn't asked about — easy to read as
  // "this is my data" when it was only a placeholder.
  const [selectedSKU, setSelectedSKU] = useState(null);

  // /forecast?sku=<code> — the dashboard's Class A changes list opens a
  // product here. The code is read once and the parameter dropped, so it
  // selects that product when the list loads and never overrides a pick
  // made after.
  const shadeId = useLineShadeId();
  const [searchParams, setSearchParams] = useSearchParams();
  const linkedSkuRef = useRef(searchParams.get('sku'));
  // The Dashboard's overview link asks for no product: no automatic pick then.
  const noAutoPickRef = useRef(searchParams.get('view') === 'overview');
  // /forecast?view=overview — the Dashboard's "How close past forecasts
  // were" link (2026-11-06) asks for the overview: no product, even one
  // picked earlier in this tab, and the accuracy card brought into view once
  // it has loaded. Read once and dropped, as ?sku= is.
  const overviewLinkRef = useRef(searchParams.get('view') === 'overview');
  const scrollToAccuracyRef = useRef(overviewLinkRef.current);
  useEffect(() => {
    if (!searchParams.has('sku') && searchParams.get('view') !== 'overview') return;
    const next = new URLSearchParams(searchParams);
    next.delete('sku');
    if (next.get('view') === 'overview') next.delete('view');
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-attach the selection to the freshly loaded list. Covers two cases
  // with one read: restoring the module-remembered pick after a route
  // remount, and refreshing the already-selected row so a late-arriving
  // brand shows up. A code that isn't in the list (a different principal's
  // scope, or no longer classified) clears the selection rather than
  // leaving the page requesting a SKU that isn't there — rememberedSKUCode
  // is deliberately left alone so switching the scope back restores it.
  useEffect(() => {
    if (sourceSKUs.length === 0) return;
    const linked = linkedSkuRef.current;
    if (linked) {
      linkedSkuRef.current = null;
      rememberedSKUCode = linked;
    } else if (overviewLinkRef.current) {
      overviewLinkRef.current = false;
      rememberedSKUCode = null;
    }
    setSelectedSKU((prev) => {
      const code = linked ?? prev?.code ?? rememberedSKUCode;
      if (!code) return null;
      return sourceSKUs.find((s) => s.code === code) ?? null;
    });
    // A link to a merged re-code's OLD code (Yuan's R1): that code is no longer listed, its history counts under the new
    // code, so open the new code (which says "merged from <old code>") instead of falling back to another product.
    // Any other code the list does not hold (GET /abc without a view lists only the products ranked in the latest run)
    // opens nothing: before 2026-12-05 the auto-pick below then opened the plan's first product as if it were the one
    // asked for (audit FE-1). The page says so instead.
    if (linked && !sourceSKUs.some((s) => s.code === linked)) {
      noAutoPickRef.current = true;
      setLinkMissing(linked);
      getForecast(linked, { principal })
        .then((res) => {
          const m = res?.recode_merged;
          const target = m?.role === 'old' ? sourceSKUs.find((s) => s.code === String(m.new_code)) : null;
          if (target) {
            setSelectedSKU(target);
            setLinkMissing(null);
          }
        })
        .catch(() => {});
    }
  }, [sourceSKUs, principal]);

  // Pinned SKUs. localStorage, NOT sessionStorage or the module-scoped
  // selection above: a pin is an explicit "keep this at the top for me"
  // that stays until the user unpins it, so it has to outlive a refresh,
  // a closed tab and a logout. auth.js's clearSession() only removes the
  // token and role keys, so signing out leaves this untouched by design.
  const [pinnedSKUs] = useState(() => {
    try {
      const saved = localStorage.getItem('san2_pinned_skus');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Persistent Recently Viewed/Forecasted SKUs (Max 5)
  const [recentSKUs, setRecentSKUs] = useState(() => {
    try {
      const saved = localStorage.getItem('san2_recent_forecast_skus');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Select SKU handler
  const handleSelectSKU = (sku) => {
    setSelectedSKU(sku);
    setLinkMissing(null);
    rememberedSKUCode = sku.code;

    // Update recent SKUs history (prepend, deduplicate, keep last 5)
    const updatedRecent = [sku.code, ...recentSKUs.filter(c => c !== sku.code)].slice(0, 5);
    setRecentSKUs(updatedRecent);
    try {
      localStorage.setItem('san2_recent_forecast_skus', JSON.stringify(updatedRecent));
    } catch { /* storage unavailable — the list still holds for this view */ }
  };

  // Filtering Logic. No brand filter: which principal's SKUs appear here is
  // the Topbar's principal scope, not a per-page control, so a brand
  // dropdown would be a second, competing filter over the same axis. Brand
  // is still matched on for SEARCH, so typing a principal's name doesn't
  // come back empty.
  const filteredSKUs = useMemo(() => {
    return sourceSKUs.filter(sku => {
      const matchesSearch = searchQuery === '' ||
        sku.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
        sku.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        sku.brand.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCat = selectedCategory === 'ALL'
        || (selectedCategory === PINNED_FILTER ? pinnedSKUs.includes(sku.code) : sku.cat === selectedCategory);
      return matchesSearch && matchesCat;
    });
  }, [sourceSKUs, searchQuery, selectedCategory, pinnedSKUs]);

  // Forecast data for the selected SKU — fetched from Forecast_Result via
  // GET /forecast/{sku_id}. forecast[] is legitimately empty for every SKU
  // outside Category A (forecasts are produced for Tier A only), and for a
  // Tier A SKU the runner (scripts/run_baseline_forecast.py) hasn't reached.
  const [forecastResult, setForecastResult] = useState(null);
  const [forecastLoading, setForecastLoading] = useState(false);
  // Which request produced the forecast currently in state. forecastResult
  // is NOT cleared when the selection changes, so during a SKU switch it
  // still holds the PREVIOUS SKU's series — fine while a blanket
  // !forecastLoading guard hid everything, but not once a refetch keeps the
  // view. Without this, switching SKU would paint the old product's chart
  // under the new product's name. Kept as an object so a SKU code
  // containing the separator can't collide.
  const [forecastFor, setForecastFor] = useState(null); // { sku, principal }

  // The server answered from the labelled synthetic demonstration (schema
  // demo, CLAUDE.md rule 2) instead of the pipeline's own forecast: the body
  // carries demonstration / data_source, and each actual its origin. Read
  // from the response, not inferred from the toggle, because a SKU with no
  // demonstration series is still answered from real data with the toggle on.
  const isDemonstration = forecastResult?.demonstration === true
    || forecastResult?.data_source === 'synthetic_demonstration';
  // Months the demonstration generated (anything but SSM's own figure).
  const generatedMonths = Object.entries(forecastResult?.origin_counts || {})
    .filter(([origin, n]) => origin !== 'real_copy' && n > 0);

  // Which of the two loading states the card is in. Same SKU, new scope
  // (principal or range) -> the series on screen is still this SKU's, so
  // keep it and mark it stale. Different SKU -> forecastResult still holds
  // the PREVIOUS product's series, so there is nothing honest to show yet
  // and the card waits.
  const showingThisSKU = Boolean(
    forecastFor && selectedSKU && forecastFor.sku === selectedSKU.code
  );
  const isForecastRefreshing = forecastLoading && showingThisSKU;
  const isForecastColdLoad = forecastLoading && !showingThisSKU;

  // Rebuild the chart card on any filter that changes what it plots: the
  // SKU, the principal scope, and this page's own date range. The SKU is in
  // here as well as on the container's `key` below — the key handles the
  // remount, this handles the other two, and a signature covering only some
  // of them would animate inconsistently depending on which control was
  // touched.
  //
  // Unlike the dashboard this is keyed on the CONTROLS, not on an arrival:
  // the range is sliced client-side from forecastResult with no request at
  // all, so there is no response landing to wait for.
  //
  // MUST stay below the state it reads. This block sat directly under
  // rangeEndPeriod, ~250 lines above selectedSKU/forecastLoading/
  // forecastFor — `const` bindings are in the temporal dead zone until
  // their declaration runs, so every render threw ReferenceError and the
  // route rendered nothing at all. It is still far above every early
  // return, so hook order is unaffected.
  const enterCycle = useEntranceReplay(
    `${selectedSKU?.code ?? ''}|${principal ?? ''}|${rangeStartPeriod ?? ''}|${rangeEndPeriod ?? ''}`
  );
  const [forecastError, setForecastError] = useState(null);

  // How far off the forecasts were for this product: its rows in GET
  // /dashboard/accuracy?level=product over this page's range (one row per
  // product x month, forecasts as made at the time). The endpoint has no
  // product filter, so the range's rows are fetched once per principal and
  // range (cached) and filtered here.
  const accuracyKey = `${principal ?? ''}|${rangeStartPeriod ?? ''}|${rangeEndPeriod ?? ''}`;
  const [accuracy, setAccuracy] = useState({ key: null, rows: [] });
  const accuracyLoadedKey = accuracy.key;
  useEffect(() => {
    if (!canSeeAccuracy || !selectedSKU || principal === 'delmonte' || accuracyLoadedKey === accuracyKey) return undefined;
    let cancelled = false;
    getForecastAccuracy({ level: 'product', period: rangeEndPeriod, startPeriod: rangeStartPeriod, principal })
      .then((res) => {
        if (!cancelled) setAccuracy({ key: accuracyKey, rows: res.rows || [] });
      })
      // The cards are extra to the page: on a failure they are left out.
      .catch(() => { if (!cancelled) setAccuracy({ key: accuracyKey, rows: [] }); });
    return () => { cancelled = true; };
  }, [canSeeAccuracy, selectedSKU, principal, accuracyKey, accuracyLoadedKey, rangeStartPeriod, rangeEndPeriod]);

  // The months of the chosen range where stock may have run out (the same rows; migration 0043's rule). The typical
  // miss reads the tested months instead (testedAccuracy below), so one test window is named on the page.
  const productAccuracy = useMemo(() => {
    // Never beside a synthetic forecast: these rows score the pipeline's real forecasts (rule 2).
    if (isDemonstration || !canSeeAccuracy || !selectedSKU || accuracy.key !== accuracyKey) return null;
    const rows = accuracy.rows.filter((r) => String(r.sku_code) === String(selectedSKU.code));
    return { stockLimited: rows.filter((r) => r.possibly_stock_limited).map((r) => r.month) };
  }, [isDemonstration, canSeeAccuracy, selectedSKU, accuracy, accuracyKey]);

  // The forecast-vs-actual card's own rows (2026-11-30, Forecast-v2: "the 12 tested months, Mar 2025 – Feb 2026"):
  // the 12 months up to the month before the stored forecast's, whatever range the page shows, from the same
  // endpoint (cached per principal and window). periodMinusMonths(end, n) is the first month of an n-month window
  // ending at end: (forecast month, 2) is the month before it. Only months with both a forecast and a sale figure.
  const latestForecastMonth = (() => {
    const d = latestForecastRow(forecastResult)?.forecast_date;
    return d ? String(d).slice(0, 7) : null;
  })();
  // The tested months end the month before the forecast month, and never on a generated month (2026-12-03): a range that
  // reaches one is withheld whole, which hid this card after every load. It then ends the month before the first one.
  const firstGeneratedMonth = [...(forecastResult?.practice_copy?.generated_months || [])].sort()[0] || null;
  const vsActualEnd = (() => {
    if (!latestForecastMonth) return null;
    const end = periodMinusMonths(latestForecastMonth, 2);
    return firstGeneratedMonth && end >= firstGeneratedMonth ? periodMinusMonths(firstGeneratedMonth, 2) : end;
  })();
  const vsActualStart = vsActualEnd ? periodMinusMonths(vsActualEnd, 12) : null;
  const vsActualKey = `${principal ?? ''}|${vsActualStart ?? ''}|${vsActualEnd ?? ''}`;
  const [vsActual, setVsActual] = useState({ key: null, rows: [] });
  const vsActualLoadedKey = vsActual.key;
  useEffect(() => {
    if (!canSeeAccuracy || !vsActualEnd || principal === 'delmonte' || vsActualLoadedKey === vsActualKey) return undefined;
    let cancelled = false;
    getForecastAccuracy({ level: 'product', period: vsActualEnd, startPeriod: vsActualStart, principal })
      .then((res) => {
        if (!cancelled) setVsActual({ key: vsActualKey, rows: res.accuracy_withheld ? [] : res.rows || [], basis: res.pesos_basis || null, withheld: res.accuracy_withheld ? res.blocked_reason : null });
      })
      .catch(() => { if (!cancelled) setVsActual({ key: vsActualKey, rows: [] }); });
    return () => { cancelled = true; };
  }, [canSeeAccuracy, vsActualEnd, vsActualStart, principal, vsActualKey, vsActualLoadedKey]);
  const productAccuracyRows = useMemo(() => {
    if (isDemonstration || !canSeeAccuracy || !selectedSKU || vsActual.key !== vsActualKey) return [];
    return vsActual.rows
      .filter((r) => String(r.sku_code) === String(selectedSKU.code) && r.forecast_pieces != null && r.actual_pieces != null)
      .sort((a, b) => (a.month < b.month ? -1 : a.month > b.month ? 1 : 0));
  }, [isDemonstration, canSeeAccuracy, selectedSKU, vsActual, vsActualKey]);
  const testedAccuracy = useMemo(() => {
    if (isDemonstration || !canSeeAccuracy || !selectedSKU || vsActual.key !== vsActualKey) return null;
    if (!productAccuracyRows.length) return { checked: false, withheld: vsActual.withheld || null };
    return { checked: true, error: missSummary(productAccuracyRows, vsActual.basis) };
  }, [isDemonstration, canSeeAccuracy, selectedSKU, vsActual, vsActualKey, productAccuracyRows]);

  // The current order plan (GET /recommendations, its latest cycle): the
  // "What to order" section and, with nothing selected, the table of planned
  // products. Every status is kept, so an accepted row still counts as planned.
  const [plan, setPlan] = useState({ principal: null, items: [], cycle: null, failed: false });
  useEffect(() => {
    if (principal === 'delmonte') return undefined;
    let cancelled = false;
    getRecommendations({ principal })
      .then((res) => {
        if (cancelled) return;
        const items = res.items || [];
        const cycle = items.reduce((max, i) => (max == null || i.planning_cycle_date > max ? i.planning_cycle_date : max), null);
        setPlan({ principal, items: items.filter((i) => i.planning_cycle_date === cycle), cycle, failed: false });
      })
      .catch(() => { if (!cancelled) setPlan({ principal, items: [], cycle: null, failed: true }); });
    return () => { cancelled = true; };
  }, [principal]);
  const planLoaded = plan.principal === principal;
  const planBySku = useMemo(() => new Map(plan.items.map((i) => [String(i.sku_id), i])), [plan.items]);
  const planItem = selectedSKU && planLoaded ? planBySku.get(String(selectedSKU.code)) ?? null : null;

  // Stock on hand for a product outside the plan (GET /sku current_stock,
  // pieces at the latest count). The same request useBrandLookup makes, so
  // it is usually served from the cache.
  const [skuStock, setSkuStock] = useState({ principal: null, map: null });
  useEffect(() => {
    if (principal === 'delmonte') return undefined;
    let cancelled = false;
    getSKUs({ principal })
      .then((res) => {
        if (!cancelled) setSkuStock({ principal, map: new Map((res.items || []).map((x) => [String(x.sku_id), x.current_stock])) });
      })
      .catch(() => { if (!cancelled) setSkuStock({ principal, map: null }); });
    return () => { cancelled = true; };
  }, [principal]);

  // The portfolio forecast's months (2026-11-29): the forecast tile's likely
  // range is its next month's served confidence_lower / confidence_upper, the
  // Dashboard forecast card's range bar.
  const [portfolioSeries, setPortfolioSeries] = useState(null);
  useEffect(() => {
    if (principal === 'delmonte') return undefined;
    let cancelled = false;
    getDashboardData({ principal })
      .then((res) => {
        if (cancelled) return;
        setPortfolioSeries(res?.portfolio_forecast?.series || null);
      })
      .catch(() => {
        if (cancelled) return;
        setPortfolioSeries(null);
      });
    return () => { cancelled = true; };
  }, [principal]);

  // How close past forecasts were, company-wide (moved here from the
  // Dashboard, 2026-11-06): GET /dashboard/accuracy's summary over this
  // page's range, the call the card already makes for its unadjusted twin.
  // Shown, and fetched, only while no product is picked; Del Monte has no
  // product forecasts to check. `attempt` is the error's Retry.
  const showOverviewAccuracy = canSeeAccuracy && !isDelMonte;
  const rangeIsOrdered = !rangeStartPeriod || !rangeEndPeriod || rangeStartPeriod <= rangeEndPeriod;
  const [overviewAttempt, setOverviewAttempt] = useState(0);
  const overviewKey = `${principal ?? ''}|${rangeStartPeriod ?? ''}|${rangeEndPeriod ?? ''}|${overviewAttempt}`;
  const [overview, setOverview] = useState({ key: null, data: null, error: null });
  const overviewLoadedKey = overview.key;
  useEffect(() => {
    if (!showOverviewAccuracy || !rangeIsOrdered || overviewLoadedKey === overviewKey) return undefined;
    let cancelled = false;
    getForecastAccuracy({ period: rangeEndPeriod, startPeriod: rangeStartPeriod, principal })
      .then((data) => { if (!cancelled) setOverview({ key: overviewKey, data, error: null }); })
      .catch((err) => { if (!cancelled) setOverview({ key: overviewKey, data: null, error: describeLoadError(err) }); });
    return () => { cancelled = true; };
  }, [showOverviewAccuracy, rangeIsOrdered, overviewKey, overviewLoadedKey, principal, rangeStartPeriod, rangeEndPeriod]);
  const overviewLoading = showOverviewAccuracy && rangeIsOrdered && overviewLoadedKey !== overviewKey;
  const overviewData = overviewLoadedKey === overviewKey ? overview.data : null;
  const overviewError = overviewLoadedKey === overviewKey ? overview.error : null;

  // The card's two lists, fetched on demand for the same range and run (the
  // "Before the adjustment" view passes the unadjusted twin's run): products
  // over-forecast several months in a row, and the misses by category.
  // Picking a product in the first opens it on this page.
  const [missList, setMissList] = useState(null);
  const openMissList = (kind, runId = null) => {
    setMissList({ kind, rows: [], loading: true, error: null });
    const args = { period: rangeEndPeriod, startPeriod: rangeStartPeriod, principal, run_id: runId };
    const request = kind === 'category'
      // Category rows carry no product: the category is the row's name. Misses with no category are listed last
      // (2026-12-05), not ranked among the categories.
      ? getForecastAccuracy({ ...args, level: 'category' })
        .then((res) => {
          const { named, other } = splitUncategorised(res.rows || [], 'category_path');
          return [...named.map((r) => ({ ...r, product_name: r.category_path })), ...other.map((r) => ({ ...r, product_name: UNCATEGORISED_NAME }))];
        })
      : getForecastAccuracy(args).then((res) => res.over_forecast_runs?.items || []);
    request
      .then((rows) => setMissList((prev) => (prev?.kind === kind ? { kind, rows, loading: false, error: null } : prev)))
      .catch((err) => setMissList((prev) => (prev?.kind === kind
        ? { kind, rows: [], loading: false, error: err.message || 'Failed to load the list' } : prev)));
  };
  const openFromMissList = (skuId) => {
    const code = String(skuId);
    const known = sourceSKUs.find((s) => String(s.code) === code);
    const row = missList?.rows.find((r) => String(r.sku_id) === code);
    setMissList(null);
    handleSelectSKU(known ?? { code, name: row?.product_name || 'Unknown Product', brand: '', cat: null, principal });
    // The product's page starts at the top, as a pick from the table does.
    document.querySelector('.main-content')?.scrollTo({ top: 0 });
  };
  const overRunRule = overviewData?.over_forecast_runs?.rule;

  // Arriving from the Dashboard's link: bring the card into view once it
  // has drawn (it sits under the product table, and waits for it, so the
  // data alone arriving is not enough).
  const accuracySectionRef = useRef(null);
  const overviewDrawn = Boolean(overviewData) && showOverviewAccuracy && rangeIsOrdered
    && !listLoading && !listError && (planLoaded || sourceSKUs.length === 0);
  useEffect(() => {
    if (!scrollToAccuracyRef.current || !overviewDrawn || !accuracySectionRef.current) return;
    scrollToAccuracyRef.current = false;
    accuracySectionRef.current.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  }, [overviewDrawn]);

  // The planned products, most urgent first (then fewest weeks left), for the
  // table shown while nothing is selected. Weeks left is the plan's own cover.
  // Pinned products first (2026-10-22), each group most urgent first; the
  // Show filter's "Pinned" keeps only those.
  const planRows = useMemo(() => {
    const byCode = new Map(sourceSKUs.map((x) => [String(x.code), x]));
    const pinned = new Set(pinnedSKUs.map(String));
    return plan.items
      .map((item) => ({
        item,
        sku: byCode.get(String(item.sku_id)) ?? null,
        weeks: item.days_of_cover != null ? item.days_of_cover / 7 : null,
        pinned: pinned.has(String(item.sku_id)),
      }))
      .filter((r) => selectedCategory !== PINNED_FILTER || r.pinned)
      .sort((a, b) => Number(b.pinned) - Number(a.pinned)
        || (URGENCY_RANK[a.item.urgency] ?? 9) - (URGENCY_RANK[b.item.urgency] ?? 9)
        || (a.weeks ?? Infinity) - (b.weeks ?? Infinity));
  }, [plan.items, sourceSKUs, pinnedSKUs, selectedCategory]);

  // Open the plan's first product on arrival (2026-11-25, after the mockup:
  // the chart is never an empty prompt). Only when nothing else decides the
  // pick: no ?sku= link, no remembered product still in the list, not the
  // Dashboard's overview link, and once per principal.
  const autoPickedFor = useRef(null);
  useEffect(() => {
    if (isDelMonte || !planLoaded || selectedSKU || sourceSKUs.length === 0 || planRows.length === 0) return;
    if (noAutoPickRef.current || linkedSkuRef.current) return;
    if (rememberedSKUCode && sourceSKUs.some((x) => String(x.code) === String(rememberedSKUCode))) return;
    if (autoPickedFor.current === principal) return;
    autoPickedFor.current = principal;
    const { item, sku } = planRows[0];
    const target = sku ?? {
      code: String(item.sku_id), name: item.product_name || 'Unknown Product', brand: '', cat: item.tier, principal: item.principal,
    };
    setSelectedSKU(target);
    rememberedSKUCode = target.code;
  }, [isDelMonte, planLoaded, selectedSKU, sourceSKUs, planRows, principal]);

  useEffect(() => {
    if (!selectedSKU) {
      setForecastResult(null);
      return;
    }
    // No Del Monte SKU has a forecast. The selection and its loaded result
    // are kept, not cleared, so switching back refreshes in place.
    if (principal === 'delmonte') return;
    let cancelled = false;
    setForecastLoading(true);
    setForecastError(null);
    getForecast(selectedSKU.code, { principal })
      .then((res) => {
        if (cancelled) return;
        // Since kelvin-etl (2026-10-15) GET /forecast sends every month of a
        // common grid: months before the product's first sale or after its
        // last come as empty points (reason outside_product_lifespan). This
        // page works from the product's own months (its date span, the
        // year-earlier comparison, the last actual), so those are dropped
        // here, once. A zero-sale month (no_sale, 0) and a blank capture
        // (null) stay, with their reasons.
        // The whole grid is the months whose data was collected (the demand series' first to last month); kept
        // apart so "same month last year" can tell a collected month with no sale (0) from no data (D7).
        setForecastResult(res
          ? { ...res,
            collectedPeriods: (res.actuals || []).map((a) => a.period),
            actuals: (res.actuals || []).filter((a) => a.reason !== 'outside_product_lifespan') }
          : res);
        setForecastFor({ sku: selectedSKU.code, principal });
      })
      .catch((err) => {
        if (cancelled) return;
        setForecastError(describeLoadError(err));
      })
      .finally(() => {
        if (!cancelled) setForecastLoading(false);
      });
    return () => { cancelled = true; };
  }, [selectedSKU, principal, forecastAttempt]);

  // Combine real trailing actuals + real forecast horizon into one chart
  // series. It now dynamically fills missing months between the first and last
  // actual data point with 0 to prevent straight lines skipping across void periods.
  //
  // This page's OWN local date range (2026-09, see localRange above): actuals
  // are trimmed to [rangeStartPeriod, rangeEndPeriod] before the gap-fill
  // below runs, so a narrower pick shows a narrower trailing-history window —
  // same "picker controls what's plotted" behavior Dashboard/ABC
  // have with the shared range, just scoped to this one chart. The forecast
  // point is NOT filtered by range — GET /forecast always returns the served
  // model's single latest-real-month+1 forecast regardless of what range is
  // picked (see this file's MONTH_TO_NUM comment above).
  // This SKU's own earliest real sale — independent of whatever range is
  // picked. When it's LATER than rangeStartPeriod, the chart's visible
  // start is set by this SKU genuinely having no sales before that month,
  // not by the picker "failing" to reach further back — surfaced as a
  // note below so that isn't mistaken for a bug (it isn't: some Category A
  // SKUs only have ~31 months of real history vs. others' full 38).
  // ── Per-SKU data coverage ────────────────────────────────────────────────
  // Coverage varies enormously across the corpus: SKUs begin AND end in
  // every month between 2023-01 and 2026-02 (only ~1/3 run the full span),
  // so a shared date range picked on another page is frequently outside a
  // given SKU's real history. Rather than silently drawing a truncated or
  // empty chart, the range is classified against this SKU's own bounds and
  // the result is reported to the user (see rangeStatus below).
  const skuCoverage = useMemo(() => {
    const periods = (forecastResult?.actuals || []).map((a) => a.period).sort();
    if (periods.length === 0) return null;
    return { start: periods[0], end: periods[periods.length - 1] };
  }, [forecastResult]);

  // MIN_RANGE_MONTHS (6) assumes the SKU HAS 6 months to show. Plenty of
  // real SKUs in the corpus don't — coverage runs from 2023-01 to 2026-02
  // but only ~1/3 of SKUs span the whole thing (see skuCoverage's own
  // comment above), so a SKU with 2 real months was being told to pick a
  // 6-month range it could never fill with real data — 4 of those months
  // would just be empty padding. The effective floor is now whichever is
  // SMALLER: the usual 6-month readability floor, or this SKU's own total
  // real coverage — so a 2-month SKU only needs to select 2 months, not
  // pad out to 6 for a rule that was never really about this SKU.
  const effectiveMinMonths = useMemo(() => {
    if (!skuCoverage) return MIN_RANGE_MONTHS;
    const skuSpan = monthsBetween(skuCoverage.start, skuCoverage.end);
    return Math.min(MIN_RANGE_MONTHS, skuSpan);
  }, [skuCoverage]);

  // The month the STORED forecast targets ('YYYY-MM'), sliced off the API's
  // ISO date. The pipeline always writes exactly last-real-month + 1, which
  // across the whole corpus is 2026-03.
  const storedForecastPeriod = useMemo(() => {
    const d = latestForecastRow(forecastResult)?.forecast_date;
    return d ? String(d).slice(0, 7) : null;
  }, [forecastResult]);

  // 'invalid'   — the range itself is backwards (start after end), e.g.
  //               start Dec 2024, end Jan 2024. Checked before anything
  //               else, since asking "does this SKU have 6 months of data
  //               in a backwards range" is meaningless.
  // 'too-short' — chronologically fine, but under effectiveMinMonths — the
  //               chart below would render as 1-2 disconnected dots.
  //               Checked before coverage too: a 1-month pick that also
  //               misses this SKU's history should say "too short," not
  //               "no data," since widening it is the actual fix either way.
  //               Uses effectiveMinMonths (SKU-aware), not the flat
  //               MIN_RANGE_MONTHS, so a SKU with genuinely less than 6
  //               months of real history isn't asked to select more than
  //               it has (see effectiveMinMonths above).
  // 'ok'        — picked range sits fully inside this SKU's history
  // 'partial'   — overlaps, but one/both ends fall outside it
  // 'none'      — no overlap at all; nothing honest to plot
  const rangeStatus = useMemo(() => {
    if (rangeStartPeriod && rangeEndPeriod && rangeStartPeriod > rangeEndPeriod) return 'invalid';
    if (rangeStartPeriod && rangeEndPeriod && monthsBetween(rangeStartPeriod, rangeEndPeriod) < effectiveMinMonths) {
      return 'too-short';
    }
    if (!skuCoverage || !rangeStartPeriod || !rangeEndPeriod) return 'ok';
    if (rangeEndPeriod < skuCoverage.start || rangeStartPeriod > skuCoverage.end) return 'none';
    if (rangeStartPeriod < skuCoverage.start || rangeEndPeriod > skuCoverage.end) return 'partial';
    return 'ok';
  }, [skuCoverage, rangeStartPeriod, rangeEndPeriod, effectiveMinMonths]);

  // Snap this page's local range to exactly the months this SKU has data for.
  const applySkuCoverageRange = () => {
    if (!skuCoverage) return;
    const [sy, sm] = skuCoverage.start.split('-');
    const [ey, em] = skuCoverage.end.split('-');
    setLocalRange({
      startMonth: NUM_TO_MONTH[sm], startYear: sy,
      endMonth: NUM_TO_MONTH[em], endYear: ey,
    });
  };

  // ── The forecast the page shows ─────────────────────────────────────────
  // The pipeline writes ONE one-step-ahead value per Tier A SKU, for the
  // month after its last real sale, from the model its sales history bins it
  // into (see utils/forecastModel.js). The forecast here follows the selected
  // range where that can be done honestly: end the range at Feb 2026 and the
  // target is Mar 2026; end it at Dec 2025 and the target is Jan 2026.
  //
  // Two sources, and the difference is deliberately visible to the user:
  //
  //   'stored'      — what the pipeline actually wrote to Forecast_Result.
  //                   Carries the real confidence band and MAPE, both from
  //                   the served model's rolling one-step holdout in
  //                   scripts/run_baseline_forecast.py. `plotted` when the
  //                   range reaches the month it projects from. For an
  //                   earlier cutoff it is still the number shown, unplotted
  //                   and with a note, rather than a browser stand-in: TSB and
  //                   the XGBoost + MA3 average only run in the pipeline, and
  //                   a provisional or no-order row isn't a forecast at all.
  //
  //   'recomputed'  — an earlier cutoff for a SKU whose served model IS MA3
  //                   (not a fallback — see forecastModel.js). MA3 is just
  //                   the mean of the last 3 months, so it is honestly
  //                   derivable here, done the way the pipeline does it:
  //                   history up to the cutoff, zero-filled calendar months
  //                   (build_series), floored at 0, and only with at least 3
  //                   months of sales (MIN_MONTHS_WITH_SALES — below that the
  //                   pipeline serves a provisional average). The confidence
  //                   band is NOT derivable: it needs the holdout RMSE only
  //                   the pipeline computes. So no band and no MAPE — left
  //                   absent rather than approximated. Flagged as a preview.
  //
  // No stored row (every SKU outside Category A) means no served model, so
  // nothing is recomputed for it either.
  //
  // The cutoff is the last actual IN RANGE rather than the range's end
  // month: when a SKU's data stops early, forecasting off the range end
  // would leave a gap of empty months between the last real point and the
  // projection.
  const MA_WINDOW = 3; // mirrors baseline.py's MA_WINDOW
  const MIN_SALES_MONTHS = 3; // mirrors baseline.py's MIN_MONTHS_WITH_SALES
  const addMonth = (period) => {
    const [y, m] = period.split('-').map(Number);
    return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  };

  const storedForecast = latestForecastRow(forecastResult);
  // The band's level, from GET /forecast's interval (backend/routers/
  // forecast.py, pinned to the runner's CONFIDENCE_Z): forecast +/- 1.645 x
  // the served model's holdout RMSE, a ~90% range. It was labelled a bare
  // "confidence interval".
  const bandLevel = forecastResult?.interval?.level_pct ?? null;
  // The band's multiplier as served (interval.z), never typed in (2026-12-05: the details said "± 1.645" as a literal).
  const bandZ = forecastResult?.interval?.z ?? null;
  const bandLabel = 'Most likely range';
  // Preview: the payload's own placeholder window, marked on the chart and
  // table the way the Dashboard and Category Trends mark it, so a 2021–22
  // placeholder month is never read as SSM's actual sales.
  const placeholder = forecastResult?.data_mode?.placeholder ?? null;
  const servedModel = useMemo(
    () => (storedForecast ? describeServedModel(storedForecast.model_params, storedForecast.status) : null),
    [storedForecast]
  );
  // The stored row's provenance, read by the stat row's holdout error and
  // the "How this forecast was made" block. holdout_metrics_served.months
  // is the served model's own scoring window; holdout_months is the same
  // count on rows written before it existed.
  const storedParams = storedForecast?.model_params || {};
  // The calendar adjustment (model_params.calendar_factor, Kelvin 2026-10-19).
  // The headline is the stored forecast_value, which IS the adjusted figure
  // (analytics/forecasting/router.py: value × factor; run_baseline_forecast
  // writes it as forecast_value) and the one the order plan reads (scripts/
  // run_lp.py CANDIDATE_QUERY, fr.forecast_value; /recommendations'
  // forecast_units). It used to lead with value_before_calendar while the
  // plan, the Dashboard and the range used the adjusted one (2026-10-24):
  // the figure before it is now in "Show details". "Pending" is said only
  // when GET /forecast's calendar_signed_off is false (calendarSignoffText).
  // A factor of exactly 1 (no earlier year of that month on record, router.py
  // still writes value_before_calendar) changed nothing: it is not called an
  // adjustment, and only "Why it may have changed" says there was none.
  const calendarOnRecord = servedModel?.calendar?.before != null;
  const calendarAdjusted = calendarOnRecord && servedModel.calendar.factor !== 1;
  const calendarPendingText = calendarAdjusted ? calendarSignoffText(forecastResult?.calendar_signed_off) : '';
  const calendarPending = calendarPendingText !== '';
  const adjustedValue = storedForecast?.forecast_value ?? null;
  const headlineStoredValue = adjustedValue;
  // "March", the month the adjustment is for.
  const adjustmentMonth = storedForecastPeriod
    ? new Date(`${storedForecastPeriod}-01T00:00:00`).toLocaleString('en-US', { month: 'long' })
    : null;
  // The months where stock may have run out, from this product's accuracy
  // rows (productAccuracy below; GET /dashboard/accuracy, migration 0043's
  // stock-limited rule).
  const stockLimitedPeriods = useMemo(() => productAccuracy?.stockLimited || [], [productAccuracy]);
  // A possible code change (GET /forecast/{sku} recode_candidate, Yuan's D5): an old code that stopped selling while a
  // near-identical code started says so, in place of "stock may have run out".
  const recodeCandidate = forecastResult?.recode_candidate || null;
  const recodeStopText = recodeCandidate && selectedSKU && String(recodeCandidate.old_code) === String(selectedSKU.code)
    ? `Stopped selling - possible code change to ${recodeCandidate.new_code}` : null;
  // A MERGED re-code (GET /forecast/{sku} recode_merged, Yuan's R1): the new code's history includes the old code's sales and
  // stock counts; the old code's history is counted under the new code.
  const recodeMerged = forecastResult?.recode_merged || null;
  const recodeMergedText = recodeMerged
    ? (recodeMerged.role === 'new'
      ? `Merged from ${recodeMerged.old_code} (${recodeMerged.old_name}): its sales and stock counts before the switch are counted here`
      : `Merged into ${recodeMerged.new_code} (${recodeMerged.new_name}): this code's sales and stock counts are counted there`)
    : null;
  // The chart below depends on the months themselves, not on the array's
  // identity, so a refetch with the same months doesn't rebuild it.
  const stockLimitedKey = stockLimitedPeriods.join(',');
  const holdoutMonths = storedParams.holdout_metrics_served?.months ?? storedParams.holdout_months ?? null;

  // The months behind the accuracy figures and the MA3 benchmark, so each
  // states its period (Sir Catubag, 2 Oct 2026). The runner builds every
  // SKU's series from its own first to its own last month on record
  // (scripts/run_baseline_forecast.py build_series), so both windows end at
  // this SKU's last actual month (skuCoverage.end, from the same table):
  //   test window — the last model_params.holdout_months of that series (the
  //                 20% holdout train_holdout_split takes), each forecast one
  //                 month ahead from the months before it
  //   MA3 months  — the series' last 3 months (router.ma3_value)
  const holdoutSplitMonths = storedParams.holdout_months ?? holdoutMonths;
  const holdoutStart = skuCoverage && holdoutSplitMonths ? periodMinusMonths(skuCoverage.end, holdoutSplitMonths) : null;
  // The forecast run's own check months (the order plan's MASE) sold nothing under this code (every month <= 0 pcs, or
  // no sales row, which is a zero for Unilever): a forecast of nothing then
  // scores almost perfectly, so the check says little about normal demand
  // (2026-11-29: a code whose sales had moved to a new code showed MASE 0.00).
  const holdoutSoldNothing = holdoutStart != null && !(forecastResult?.actuals || [])
    .some((a) => a.period >= holdoutStart && a.period <= skuCoverage.end && a.quantity > 0);
  const ma3Window = skuCoverage
    ? `${formatPeriod(periodMinusMonths(skuCoverage.end, MA_WINDOW))} – ${formatPeriod(skuCoverage.end)}`
    : null;

  const derivedForecast = useMemo(() => {
    if (!forecastResult || !storedForecast || !servedModel) return null;
    const actuals = [...(forecastResult.actuals || [])].sort((a, b) => a.period.localeCompare(b.period));
    const inRange = actuals
      .filter((a) => (!rangeStartPeriod || a.period >= rangeStartPeriod) && (!rangeEndPeriod || a.period <= rangeEndPeriod));
    if (inRange.length === 0) return null;

    const cutoff = inRange[inRange.length - 1].period;
    const target = addMonth(cutoff);

    const stored = {
      period: storedForecastPeriod,
      // The stored forecast_value: the headline figure (calendar-adjusted when adjusted).
      value: storedForecast.forecast_value ?? null,
      confidenceLower: storedForecast.confidence_lower,
      confidenceUpper: storedForecast.confidence_upper,
      mape: storedForecast.mape,
      source: 'stored',
      // The month the stored value projects from (the one before its target).
      basisPeriod: periodMinusMonths(storedForecastPeriod, 2),
    };
    if (storedForecastPeriod === target) {
      return { ...stored, plotted: servedModel.kind === 'forecast' };
    }

    if (servedModel.recomputable) {
      const history = actuals.filter((a) => a.period <= cutoff);
      if (history.filter((a) => a.quantity > 0).length >= MIN_SALES_MONTHS) {
        const qtyByPeriod = new Map(history.map((a) => [a.period, a.quantity]));
        const windowStart = periodMinusMonths(cutoff, MA_WINDOW);
        let sum = 0;
        let blankMonth = false;
        for (let p = windowStart; p <= cutoff; p = addMonth(p)) {
          // A month with a row but no quantity is a blank capture, not a zero sale (CLAUDE.md, NULL QUANTITY): the
          // runner leaves it out, so this page does not average it in as 0 (scenario audit 2026-11-18).
          if (qtyByPeriod.has(p) && qtyByPeriod.get(p) == null) blankMonth = true;
          sum += qtyByPeriod.get(p) ?? 0;
        }
        if (!blankMonth) return {
          period: target,
          value: Math.max(0, sum / MA_WINDOW),
          confidenceLower: null,
          confidenceUpper: null,
          mape: null,
          source: 'recomputed',
          plotted: true,
          basisPeriod: cutoff,
          windowStart,
        };
      }
    }

    return { ...stored, plotted: false, earlierCutoff: cutoff };
  }, [forecastResult, storedForecast, servedModel, storedForecastPeriod, rangeStartPeriod, rangeEndPeriod]);

  const chartData = useMemo(() => {
    if (!forecastResult) return [];
    const stockLimitedSet = new Set(stockLimitedKey ? stockLimitedKey.split(',') : []);

    // The chart always shows past, tested and next (2026-12-04): a range that
    // would cut the tested months, or leave no past before them, opens a year
    // before them instead. A range ending before the tested months is as picked.
    const window = forecastResult.demonstration || !forecastResult.other_models?.served ? null : forecastResult.other_models.window;
    const pastStart = window ? periodMinusMonths(window[0], 13) : null;
    const chartStart = pastStart && rangeStartPeriod && rangeStartPeriod > pastStart && (!rangeEndPeriod || rangeEndPeriod >= window[1])
      ? pastStart : rangeStartPeriod;

    // Sort actuals to ensure they are chronologically ordered, trimmed to
    // this page's own local range (never selected yet -> full history).
    const sortedActuals = [...(forecastResult.actuals || [])]
      .filter((a) => (!chartStart || a.period >= chartStart) && (!rangeEndPeriod || a.period <= rangeEndPeriod))
      .sort((a, b) => a.period.localeCompare(b.period));

    // Same month last year (Technical Adviser, 2 Oct 2026: "2025 vs 2024,
    // per product?"), read from the product's whole history, not just the
    // range. Yuan's D7 (2026-12-02): a month with no sales row counts as 0
    // only if that month's data was collected (inside the demand series'
    // collected months, before the product's first sale too); a month
    // outside them has no data and stays empty, never 0.
    const allActuals = forecastResult.actuals || [];
    const qtyAll = new Map(allActuals.map((a) => [a.period, a.quantity]));
    const collected = new Set(forecastResult.collectedPeriods || allActuals.map((a) => a.period));
    // The tested months' lines (GET /forecast other_models, stored values): what was served, and each model's own.
    const other = forecastResult.demonstration ? null : forecastResult.other_models;
    const servedBy = pointsByMonth(other?.served);
    const modelBy = Object.fromEntries((other?.lines || []).map((l) => [l.model, pointsByMonth(l)]));
    const testedOf = (period) => ({
      served: servedBy.get(period) ?? null,
      ...Object.fromEntries(OTHER_MODEL_KEYS.map((m) => [`m_${m}`, modelBy[m]?.get(period) ?? null])),
    });

    // A blank capture (a row whose quantity was never recorded) stays empty, never 0.
    const lastYearOf = (period) => sameMonthLastYear(period, qtyAll, collected);

    const actualPoints = [];
    if (sortedActuals.length > 0) {
      let currentPeriod = sortedActuals[0].period;
      const endPeriod = sortedActuals[sortedActuals.length - 1].period;
      let actualIndex = 0;

      while (currentPeriod <= endPeriod) {
        if (actualIndex < sortedActuals.length && sortedActuals[actualIndex].period === currentPeriod) {
          actualPoints.push({
            label: currentPeriod,
            ...testedOf(currentPeriod),
            actual: sortedActuals[actualIndex].quantity,
            lastYear: lastYearOf(currentPeriod),
            // Why this month is 0 or empty (backend/series_gaps.py), for the tooltip.
            reason: sortedActuals[actualIndex].reason ?? null,
            // A loaded month whose sales are generated (backend/practice_copy.label_payload; audit FC-3, 2026-12-05):
            // shaded and said in the tooltip, so it never reads as SSM's own sales.
            generatedSales: Boolean(sortedActuals[actualIndex].generated_sales_month),
            stockLimited: stockLimitedSet.has(currentPeriod),
          });
          actualIndex++;
        } else {
          actualPoints.push({
            label: currentPeriod,
            ...testedOf(currentPeriod),
            actual: 0,
            lastYear: lastYearOf(currentPeriod),
            stockLimited: stockLimitedSet.has(currentPeriod),
          });
        }

        const [yearStr, monthStr] = currentPeriod.split('-');
        let year = parseInt(yearStr, 10);
        let month = parseInt(monthStr, 10);
        month++;
        if (month > 12) {
          month = 1;
          year++;
        }
        currentPeriod = `${year}-${month.toString().padStart(2, '0')}`;
      }

      // Inject the final actual sales quantity into the forecast data key
      // so Recharts can draw a continuous line between the last actual point and the first forecast point
      const lastActualPoint = actualPoints[actualPoints.length - 1];
      // The range is a bar at the forecast month alone since 2026-11-29 (it
      // was a cone anchored here), so this point carries no range.
      if (derivedForecast?.plotted) {
        lastActualPoint.forecast = lastActualPoint.actual;
      }
    }

    // Only a forecast for the month right after the last plotted actual goes
    // on the chart: a stored value for a later month (earlier cutoff) or a
    // provisional / no-order row is shown in the stat row instead.
    const forecastPoints = derivedForecast?.plotted
      ? [{
        label: derivedForecast.period,
        forecast: derivedForecast.value,
        lastYear: lastYearOf(derivedForecast.period),
        ci: derivedForecast.confidenceLower != null && derivedForecast.confidenceUpper != null
          ? [derivedForecast.confidenceLower, derivedForecast.confidenceUpper]
          : undefined,
      }]
      : [];
    return [...actualPoints, ...forecastPoints];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forecastResult, rangeStartPeriod, rangeEndPeriod, derivedForecast, stockLimitedKey]);

  // Windowing for the chart below — see ./ChartZoom. This page's range can
  // run well past what the X axis can label without skipping months.
  const zoom = useChartZoom(chartData);

  // The shaded spans: months that were generated, not recorded. (Months where
  // stock may have run out are rings on the actual line since 2026-11-29:
  // actualDot below.)
  const generatedRuns = useMemo(() => pointRuns(zoom.view, (pt) => GENERATED_REASONS.has(pt.reason) || pt.generatedSales), [zoom.view]);
  // The reasons on the months the chart draws: the note under it explains
  // only those (a generated month's note never shows for a chart without one).
  const drawnReasons = useMemo(() => new Set(chartData.map((pt) => pt.reason).filter(Boolean)), [chartData]);

  // Chart or its table twin ("view as table", design pass 2026-09-26).
  const [chartView, setChartView] = useState('chart');

  // Direct label at the projection's end — the number the page is FOR,
  // repeated where the dashed line stops. Skipped when the point leaves
  // the zoom window.
  // GET /forecast answers with `demonstration: true` when the Topbar's synthetic-data switch is on and the
  // server's DM_DEMO_ENABLED is too: the forecast is then demo.unilever_sku_forecast, a generated figure. The
  // chart says so in four places a viewer cannot miss: the banner, the watermark inside the plot, the amber
  // dotted line with its own name, and the label at the line's end.
  // isDemonstration (from the response body, also true for data_source 'synthetic_demonstration') and the
  // labels must agree, so the response's own flag decides which label set is used.
  const labels = isDemonstration ? SYNTHETIC_FORECAST_LABELS : forecastLabels(forecastResult);
  const isDemoForecast = labels.isDemo;
  const forecastName = labels.name;
  const forecastColor = isDemoForecast ? CHART_COLORS.syntheticForecast : SKU_FORECAST;
  const forecastEndLabels = useMemo(() => {
    const end = [...zoom.view].reverse().find((pt) => pt.forecast != null && pt.actual == null);
    return pointLabels(zoom.view, end
      // "Mar 2026 · 3,400", as on the Dashboard's forecast (2026-11-29); the
      // sample-data forecast keeps its own name at the line's end.
      ? [{
        period: end.label,
        text: labels.isDemo ? `${labels.endLabel} ${formatAxisQty(end.forecast)}` : `${formatPeriod(end.label)} · ${formatApprox(end.forecast)}`,
      }]
      : [], { key: 'label' });
  }, [zoom.view, labels]);

  // The last month the chart plots an actual for — the end of what the
  // partial-range banner reports as "Showing …". Not skuCoverage.end: when
  // the range ends before the SKU's last sale, the chart stops at the range.
  // The forecast point never carries `actual`, so it is skipped.
  const lastPlottedActualPeriod = useMemo(
    () => [...chartData].reverse().find((pt) => pt.actual != null)?.label ?? null,
    [chartData]
  );
  // The actual line's dots (2026-11-29): a hollow amber ring on a month where
  // stock may have run out (it was a shaded span with a label above the
  // plot), and a dot on the latest month in view, like the Dashboard's
  // forecast card; any month gets one on hover.
  const actualDot = useCallback(({ cx, cy, payload, index }) => {
    if (cx == null || cy == null) return null;
    if (payload?.stockLimited) {
      return <circle key={`stock-${index}`} cx={cx} cy={cy} r={4.5} fill="var(--color-surface, #fff)" stroke={STOCK_LIMITED_FILL} strokeWidth={2.5} />;
    }
    return payload?.label === lastPlottedActualPeriod
      ? <circle key="latest" cx={cx} cy={cy} r={4.5} fill={SKU_ACTUAL} stroke="var(--color-surface, #fff)" strokeWidth={2} />
      : null;
  }, [lastPlottedActualPeriod]);

  // Past / Tested / Next behind the chart (CHART_ZONE_STYLE, the mockup's
  // three spans). Tested is the page's one test window (2026-12-04): the
  // backtest months GET /forecast's other_models holds, the same months as the
  // card under the chart; a sample-data forecast has none. Next runs from the
  // last actual month to the forecast, where the "Forecast begins" rule was.
  // Each span is cut to the months in view; on this axis a span of one month
  // has no width, so it is left out.
  const otherBlock = isDemonstration ? null : forecastResult?.other_models ?? null;
  const testedServed = otherBlock?.served ?? null;
  const testedStart = testedServed ? otherBlock.window?.[0] ?? null : null;
  const testedEnd = testedServed ? otherBlock.window?.[1] ?? null : null;
  const testedWindow = testedStart ? `${formatPeriod(testedStart)} – ${formatPeriod(testedEnd)}` : null;
  const testedSoldNothing = Boolean(otherBlock?.actuals?.length) && otherBlock.actuals.every((a) => !(a.value > 0));
  const [showOthers, setShowOthers] = useState(false);
  const drawnModels = showOthers ? otherModelLines(otherBlock) : [];
  const isDemoParams = Boolean(storedParams.demonstration);
  // The three Forecast-v2 cards (how it was made, forecast vs actual, the model against the 3-month average) show for a
  // product with a stored forecast, never beside a sample one; their jump links show with them.
  const showStory = showingThisSKU && !isForecastColdLoad && !forecastError && !isDemonstration && !isDemoParams
    && storedForecast?.status === 'ok' && Boolean(storedForecast.model_params?.method);
  const jumpTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const chartZones = useMemo(() => {
    const view = zoom.view;
    if (view.length < 2) return [];
    const first = view[0].label;
    const lastActual = [...view].reverse().find((pt) => pt.actual != null)?.label ?? null;
    const next = view.find((pt) => pt.actual == null && pt.forecast != null)?.label ?? null;
    if (!lastActual) return [];
    let tested = null;
    if (testedStart && testedEnd && !isDemoParams) {
      const x1 = testedStart < first ? first : testedStart;
      const x2 = testedEnd > lastActual ? lastActual : testedEnd;
      if (x1 < x2) tested = { x1, x2 };
    }
    const pastEnd = tested ? tested.x1 : next ? lastActual : null;
    return [
      pastEnd && pastEnd > first ? { key: 'past', x1: first, x2: pastEnd, ...CHART_ZONE_STYLE.past } : null,
      tested ? { key: 'tested', ...tested, ...CHART_ZONE_STYLE.tested } : null,
      next ? { key: 'next', x1: lastActual, x2: next, ...CHART_ZONE_STYLE.next } : null,
    ].filter(Boolean);
  }, [zoom.view, testedStart, testedEnd, isDemoParams]);

  // Dec 7 #2.2: the served forecast's last tested month, marked with a ring (the line ends there; the NEXT zone starts there).
  const servedEndDot = useMemo(() => {
    const lastServed = zoom.view.reduce((k, p, i) => (p.served != null ? i : k), -1);
    return ({ cx, cy, index }) => (index === lastServed && cx != null && cy != null
      ? <circle key={`served-end-${index}`} cx={cx} cy={cy} r={4} fill="var(--color-surface, #fff)" stroke={forecastColor} strokeWidth={2} />
      : null);
  }, [zoom.view, forecastColor]);

  // The forecast month's most likely range, as a bar through its dot.
  const nextRange = useMemo(() => {
    const pt = zoom.view.find((p) => p.actual == null && p.forecast != null && Array.isArray(p.ci) && p.ci[0] !== p.ci[1]);
    return pt ? [{ x: pt.label, y: pt.ci[0] }, { x: pt.label, y: pt.ci[1] }] : null;
  }, [zoom.view]);

  // The mockup's comparison beside the forecast (2026-11-29; it replaced the
  // change from the last actual month): the forecast against the same month a
  // year before, from this product's own served sales (chartData's lastYear).
  // Left out when that month sold nothing or is before the product's first
  // record, and for a sample-data forecast.
  const vsLastYearText = useMemo(() => {
    if (isDemoForecast || servedModel?.kind !== 'forecast' || !derivedForecast?.plotted || derivedForecast.value == null) return null;
    const point = chartData.find((pt) => pt.label === derivedForecast.period && pt.actual == null);
    const lastYear = point?.lastYear;
    if (!(lastYear > 0)) return null;
    const pct = ((derivedForecast.value - lastYear) / lastYear) * 100;
    const month = formatPeriod(yearEarlier(derivedForecast.period));
    if (Math.abs(pct) < 0.5) return `about the same as ${month}`;
    return `${pct > 0 ? '+' : '−'}${Math.round(Math.abs(pct))}% vs ${month}`;
  }, [isDemoForecast, servedModel, derivedForecast, chartData]);

  // Why this product got its model (item 1, 2026-10-19): the sales months
  // that picked it, the guard that set it aside, or the demonstration.
  const whyModel = (() => {
    if (storedParams.demonstration) {
      return 'Sample data: a 3-month average for every product. Turn sample data off to see this product\u2019s real forecast.';
    }
    const months = storedParams.sales_months;
    if (servedModel?.fallback) {
      return `${months != null ? `Its ${months} months of sales call for ${modelRule(months).split('→ ')[1]}, but` : 'Its usual model was set aside because'} `
        + `${describeFallbackReason(storedParams.backup_reason)}, so the 3-month average was used.`;
    }
    return months != null ? `Chosen because it has ${months} months of sales (${modelRule(months)}).` : null;
  })();

  // MASE to two decimals, three near 1 (where two would round 0.996 to 1.00).
  // Three decimals near 1 (two would round a value just under 1 up to 1.00)
  // and under 0.01 (two would show a small value as a perfect 0.00).
  const maseText = storedForecast?.mase != null
    ? storedForecast.mase.toFixed(Math.abs(storedForecast.mase - 1) < 0.01 || storedForecast.mase < 0.01 ? 3 : 2) : null;
  // The forecastability treatment, when one set the served figure (utils/forecastModel.js withTreatment).
  const treatment = servedModel?.treatment ?? null;

  // The usual miss is the real forecasts' record: not said beside the sample
  // forecast, which is never checked (rule 2). Shown in "Show details" only,
  // beside the MASE (2026-10-24): no percentage on the page face.
  const missShare = testedAccuracy?.checked && !storedParams.demonstration
    ? testedAccuracy.error?.share_of_forecast ?? null : null;
  // The months scored for the usual miss, for its line in "Show details".
  const missWindow = testedAccuracy?.error?.window_start && testedAccuracy.error.window_end
    ? (testedAccuracy.error.window_start === testedAccuracy.error.window_end
      ? formatPeriod(testedAccuracy.error.window_start)
      : `${formatPeriod(testedAccuracy.error.window_start)} – ${formatPeriod(testedAccuracy.error.window_end)}`)
    : null;

  // A product outside the plan: its stock and weeks left at this forecast
  // (stock ÷ (forecast ÷ weeks per month)), and why the plan leaves it out,
  // checked in order.
  const outsideStock = selectedSKU && skuStock.principal === principal
    ? skuStock.map?.get(String(selectedSKU.code)) ?? null : null;
  const outsideForecast = servedModel?.kind === 'forecast' ? headlineStoredValue ?? null : null;
  const outsideWeeks = outsideStock != null && outsideForecast > 0
    ? coverWeeks(outsideStock, weeklyFromForecast(outsideForecast)) : null;
  const notPlannedReason = (() => {
    if (!selectedSKU) return null;
    if (selectedSKU.cat !== 'A') return `The plan covers top sellers only; this one is a ${tierSingular(selectedSKU.cat)}.`;
    if (storedParams.demonstration) {
      return 'The plan is built from real forecasts only. Turn sample data off to see why this product isn\u2019t in it.';
    }
    if (!storedForecast || servedModel?.kind === 'provisional') return 'It has no forecast yet (too few months of sales), and the plan needs one.';
    if (servedModel?.kind === 'no_order') return 'No sales in the last 6 months, so no order is planned.';
    if (storedForecast.accuracy_withheld) return storedForecast.accuracy_withheld;
    if (storedForecast.mase != null && storedForecast.mase >= 1) {
      return 'Its forecast isn\u2019t reliable enough to use for ordering yet, so the plan leaves it out; nothing forecasts it '
        + 'another way.';
    }
    return 'Its forecast is reliable, but one of the plan\u2019s own checks set it aside.';
  })();

  // Small print under the provisional / no-order notice in the stat row:
  // what the pipeline stored and why it isn't a forecast. The counts come
  // from the run's own model_params, not recounted here.
  const describePlaceholder = () => {
    if (servedModel?.kind === 'no_order') {
      return 'Stored as 0 pcs: the order plan orders nothing for this product.';
    }
    const params = storedForecast?.model_params || {};
    const months = params.observed_months_used ?? params.months_with_sales;
    const needed = params.min_months_threshold ?? MIN_SALES_MONTHS;
    // Audit FC-7 (2026-12-05): the stored average reads months with a sale only (observed_months_used), so say so.
    const basis = months != null ? `its ${months} month${months === 1 ? '' : 's'} with a sale` : 'its months with a sale';
    const value = fmtPcs(storedForecast?.forecast_value);
    return `Average of ${basis}: ${value} pcs a month; months with no sale are left out of it. `
      + `A forecast needs at least ${needed} months of sales.`;
  };

  // The chart card, or in its place the card for a state with no chart
  // (loading, an error, a range that cannot be drawn).
  const chartReady = Boolean(
    !isForecastColdLoad && !forecastError && forecastResult && (rangeStatus === 'ok' || rangeStatus === 'partial')
  );

  return (
    <div className="forecast-page">
      <div className="forecast-content" data-enter-cycle={enterCycle}>
        <PageHeader
          title="SKU"
          accent="Forecast"
          subtitle="Next month’s demand for each product, and how close past forecasts came."
          actions={(
            <>
              {/* The Dashboard's range picker (quick ranges and custom
                  months) on this page's own range (2026-10-28; it replaced
                  the month selects here and the slider under the chart).
                  The range only sets which months the chart, its table and
                  the notes show: the forecast is the stored one whatever the
                  range (a range ending early gets the labelled preview), and
                  Del Monte has no chart to trim. */}
              {!isDelMonte && (
                <RangePicker
                  localValue={localRange}
                  onLocalChange={setLocalRange}
                  onReset={isCustomRange ? resetToDashboardRange : undefined}
                  minMonths={effectiveMinMonths}
                  realOnly={realFloor}
                />
              )}
              {hasPermission(P.SKU_VIEW) && <button
                type="button"
                className="btn btn-secondary"
                onClick={() => navigate('/sku-management')}
                title={`Go to the ${PAGE_NAMES.products} page`}
              >
                Browse all products <ArrowRight size={14} aria-hidden="true" />
              </button>}
            </>
          )}
        >
            <TierBasisLabel periods={tierAPeriods} />
            {/* Synthetic data on: the server answers a SKU that has a
                demonstration series from it, so the real-data notes below
                would be false for that product. Which SKUs those are is read
                from each response (isDemonstration), not from this toggle. */}
            {syntheticOn && !isDelMonte && (
              <p className="chart-placeholder-note">
                Sample data is on. A product that has a sample-data series is shown with it: its forecast is a
                labelled sample-data demonstration (a 3-month average of the months shown), not the pipeline&apos;s
                forecast and not checked for accuracy. A product without one still shows its real forecast.
                {realFloor ? `This chart starts no earlier than Jan ${FIRST_DATA_YEAR}.` : ''}
              </p>
            )}
            {whatIf && !syntheticOn && (
              <p className="chart-placeholder-note">
                Sample data: this forecast is a what-if run of the same models on the five-year history, 2021–22
                sample months included (built {philippineDay(dashboardRange.previewInfo.outputs.built_at)}).
                It is never saved and is not the live forecast.
              </p>
            )}
            {realFloor && !syntheticOn && (
              <p className="chart-placeholder-note">
                Sample data is on, but forecasts are made from real data only, so this chart starts no earlier than
                Jan {FIRST_DATA_YEAR}. The &ldquo;Sales pattern&rdquo; panel below does include the
                2021–22 sample months.
              </p>
            )}
        </PageHeader>

        {/* The mockup's summary tiles (2026-11-25 redesign; its four, 2026-11-29):
            the plan's own forecasts with the portfolio forecast's served range,
            the served company-wide error, and the plan's entry test as served
            (GET /dashboard/accuracy entry_test). Nothing computed beyond sums and
            counts of served rows. The mockup's "Models used" tile is not built:
            no route serves which model each product's forecast uses. */}
        {!isDelMonte && (() => {
          const items = planLoaded ? plan.items : [];
          const fcTotal = items.length && items.every((i) => i.forecast_units != null)
            ? items.reduce((s, i) => s + i.forecast_units, 0) : null;
          const below = items.filter((i) => i.urgency === 'CRITICAL' || i.urgency === 'URGENT').length;
          const wape = overviewData?.company_total?.value ?? null;
          const months = (overviewData?.by_month || []).filter((m) => m.net_miss_pesos != null && m.actual_pesos != null);
          const above = months.filter((m) => m.net_miss_pesos > 0).length;
          // The range only beside the total it belongs to: the portfolio
          // forecast's month for this plan, and only while its served forecast
          // is the same total as the plan's (the same products: the plan's entry test).
          const cycleMonth = plan.cycle ? String(plan.cycle).slice(0, 7) : null;
          const bucket = cycleMonth ? (portfolioSeries || []).find((p) => p.period === cycleMonth) : null;
          const range = bucket && fcTotal != null && bucket.forecast != null
            && Math.round(bucket.forecast) === Math.round(fcTotal)
            && bucket.confidence_lower != null && bucket.confidence_upper != null
            ? `range ${formatCompactQty(bucket.confidence_lower, 2)} – ${formatCompactQty(bucket.confidence_upper, 2)}` : null;
          // The entry test's counts are withheld (null, with accuracy_withheld saying why) while the newest forecast rests on generated
          // sales (backend/practice_copy.py): the tile then says so. Calling .toLocaleString on them crashed the page (2026-12-03).
          const entryServed = overviewData?.entry_test ?? null;
          const entry = entryServed && entryServed.mase_passed != null && entryServed.mase_scored != null ? entryServed : null;
          const entryWithheld = (typeof entryServed?.accuracy_withheld === 'string' && entryServed.accuracy_withheld)
            || (overviewData?.accuracy_withheld ? overviewData.blocked_reason : null);
          return (
            <div className="kpi-tiles forecast-tiles">
              <KpiTile
                label={plan.cycle ? `Forecast, ${formatPeriod(plan.cycle)}` : 'Forecast, next month'}
                Icon={TrendingUp}
                value={fcTotal != null ? Math.round(fcTotal).toLocaleString() : null}
                unit="pieces"
                context={[`${items.length.toLocaleString()} products in the plan`, range].filter(Boolean).join(' · ')}
                reason={planLoaded ? 'No forecast for the plan’s products.' : 'Loading the plan…'}
                tooltip={[
                  "The sum of each planned product's forecast for the plan's month, in pieces.",
                  range ? 'The range is the most likely range of that total, as on the Dashboard’s forecast.' : null,
                ]}
              />
              <KpiTile
                label="Miss on the company total"
                value={wape != null ? `${(wape * 100).toFixed(1)}%` : null}
                pill={months.length ? { text: `above sales in ${above} of ${months.length} months`, tone: above > months.length / 2 ? 'down' : 'neutral' } : null}
                context={overviewData?.label ? `all products added up, in pesos · ${overviewData.label}` : 'all products added up, in pesos'}
                reason={overviewError || overviewData?.blocked_reason || (canSeeAccuracy ? 'Loading…' : 'Needs the forecast accuracy permission')}
                tooltip="The forecasts' total miss as a share of total sales, every product added up first (the company total), in pesos, over the months shown. It is not the product-level WAPE (weighted average percentage error) reported as forecast accuracy, which scores each product's own miss. A forecast estimates demand; it is not a sales target."
              />
              <KpiTile
                label="Passed the check"
                Icon={CheckCircle2}
                iconTone="good"
                value={entry ? localeOrDash(entry.mase_passed) : null}
                unit={entry ? `of ${localeOrDash(entry.mase_scored)} products` : null}
                visual={entry ? (
                  <KpiBar
                    value={entry.mase_passed}
                    max={entry.mase_scored}
                    tone="good"
                    label={`${localeOrDash(entry.mase_passed)} of ${localeOrDash(entry.mase_scored)} forecasts passed`}
                  />
                ) : null}
                context={entry ? `MASE (error vs a naive forecast) below ${entry.mase_gate} · the rest are not in the plan` : null}
                reason={overviewError || entryWithheld || (canSeeAccuracy ? (overviewData ? 'The forecasts’ test scores are not available.' : 'Loading…') : 'Needs the forecast accuracy permission')}
                tooltip={entry ? [
                  `Products whose forecast error in testing was below the average month-to-month change in their sales before the test months (MASE below ${entry.mase_gate}), of the ${localeOrDash(entry.mase_scored)} with a test score, on the ${formatPeriod(entry.forecast_date)} forecast.`,
                  'Only those are planned: the plan’s entry test, a team decision not confirmed by SSM or the adviser.',
                ] : null}
              />
              <KpiTile
                label="Below target in the plan"
                Icon={AlertTriangle}
                iconTone="danger"
                accent={below > 0 ? 'danger' : null}
                value={planLoaded ? localeOrDash(below) : null}
                valueTone={below > 0 ? 'danger' : null}
                unit="products"
                context={plan.cycle ? `Critical or Urgent · ${formatPeriod(plan.cycle)} plan` : 'Critical or Urgent'}
                reason="Loading the plan…"
                tooltip="Planned products whose stock is below target stock (Urgent) or below safety stock (Critical)."
              />
            </div>
          );
        })()}

        {/* Del Monte: the message REPLACES the picker and everything under
            it. Its ABC rows are product categories, and listing them here
            as if they were SKUs led to a request that could only 404. */}
        {isDelMonte && syntheticOn && <DemoCategoryForecast />}
        {isDelMonte && !syntheticOn && (
          <div className="forecast-empty-state">
            <div className="forecast-empty-icon">
              <Search size={28} strokeWidth={1.6} />
            </div>
            <h3 className="forecast-empty-title">{DEL_MONTE_NO_FORECAST}</h3>
            <p className="forecast-empty-body">
              Del Monte is ranked by product category on the ABC Classification page. Switch the scope to
              Unilever to forecast a product.
            </p>
            {hasPermission(P.ABC_VIEW) && (
              <button className="forecast-range-fix-btn" onClick={() => navigate('/abc')}>
                Open ABC Classification
              </button>
            )}
          </div>
        )}

        {/* In the shape of the "pick a SKU" panel the page rests on once
            the list lands, so that panel replaces this one in place. */}
        {!isDelMonte && listLoading && (
          <>
            <LoadingStatus>Loading products…</LoadingStatus>
            <SlowLoadNotice />
            <div className="forecast-empty-state" aria-hidden="true">
              <SkeletonLine className="skeleton-circle" width="56px" height="56px" />
              <SkeletonLine width="18rem" height="1rem" />
              <SkeletonLine width="26rem" height="0.75rem" />
            </div>
          </>
        )}
        {!isDelMonte && listError && !listLoading && (
          <LoadError what="the SKU list" message={listError} onRetry={() => setListAttempt((n) => n + 1)} />
        )}

        {/* The page's resting state until the user picks a SKU — nothing is
            auto-selected, so this is what a fresh visit (or a refresh)
            shows. Also covers the genuinely empty list. */}
        {/* With nothing selected: the products in the current order plan,
            most urgent first, each opening its forecast (2026-10-19); the
            old prompt only when there is no plan to list. Since 2026-11-06
            it is the page's first section, "Forecast by SKU", with the
            company-wide accuracy card under it. */}
        {/* The mockup's layout (2026-11-25 redesign): the plan's products on
            the left, with search; the picked product's chart on the right. */}
        {!isDelMonte && linkMissing && !selectedSKU && !listLoading && !listError && (
          <p className="range-note" role="status">
            Product {linkMissing} is not in this list (the products ranked in the latest ABC run), so no other product was
            opened in its place.
          </p>
        )}
        {!isDelMonte && !listLoading && !listError && sourceSKUs.length > 0 && (
          <div className="forecast-mock-layout">
            <aside className="forecast-list-card" aria-labelledby="forecast-by-sku-title">
              <h3 id="forecast-by-sku-title" className="forecast-list-title">Forecast by SKU</h3>
              <p className="forecast-list-sub">
                {planLoaded
                  ? `${plan.items.length.toLocaleString()} products in the${plan.cycle ? ` ${formatPeriod(plan.cycle)}` : ''} plan, most urgent first`
                  : 'Loading the order plan…'}
              </p>
              <label className="forecast-list-search">
                <Search size={14} aria-hidden="true" />
                <input
                  type="search"
                  placeholder="Search every product"
                  aria-label="Search every product by name, code or brand"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </label>
              <ul className="forecast-list">
                {(searchQuery.trim()
                  ? filteredSKUs.slice(0, 60).map((sku) => ({ key: sku.code, sku, name: sku.name, sub: sku.code, badge: tierBadge(sku.cat), badgeClass: `forecast-cat-badge cat-${sku.cat}` }))
                  : planRows.map(({ item, sku }) => {
                    const target = sku ?? { code: String(item.sku_id), name: item.product_name || 'Unknown Product', brand: '', cat: item.tier, principal: item.principal };
                    return {
                      key: target.code,
                      sku: target,
                      name: target.name,
                      sub: item.forecast_units != null ? `${formatApprox(item.forecast_units)} pcs forecast next month (not the order)` : 'No forecast',
                      badge: item.urgency,
                      badgeClass: getUrgencyBadge(item.urgency),
                    };
                  })).map((row) => (
                  <li key={row.key}>
                    <button
                      type="button"
                      className={`forecast-list-row${selectedSKU?.code === row.key ? ' is-on' : ''}`}
                      aria-pressed={selectedSKU?.code === row.key}
                      onClick={() => handleSelectSKU(row.sku)}
                    >
                      <span className="forecast-list-name" title={row.name}>{row.name}</span>
                      <span className="forecast-list-meta-row">
                        <span className="forecast-list-meta">{row.sub}</span>
                        {row.badge && <span className={`${row.badgeClass} forecast-list-badge`}>{row.badge}</span>}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {searchQuery.trim() && filteredSKUs.length === 0 && <p className="forecast-list-sub">No product matches.</p>}
              {searchQuery.trim() && filteredSKUs.length > 60 && <p className="forecast-list-sub">Showing 60 of {filteredSKUs.length.toLocaleString()}; type more to narrow it.</p>}
            </aside>
            <div className="forecast-mock-main">
              {!selectedSKU && (
                <div className="forecast-empty-state">
                  <div className="forecast-empty-icon"><Search size={28} strokeWidth={1.6} /></div>
                  <h3 className="forecast-empty-title">Pick a product</h3>
                  <p className="forecast-empty-body">Choose a product on the left to see its past sales and forecast.</p>
                </div>
              )}
              {selectedSKU && (
                <>
            {/* "Past sales and the forecast" (2026-11-29, Audrey: match the
                mockup's SKU Forecast). One card: the chart with this product's
                Past / Tested / Next months, the served model's evidence under
                it, and every note about this forecast. The "Next month
                forecast" card that followed it repeated the lede's figure, its
                range and the evidence strip's verdict; its notes moved in here,
                and it remains only for the states with no chart (loading, an
                error, a range that cannot be drawn), in the chart's place. */}
            {chartReady ? (
              <div
                className="forecast-chart-container forecast-chart-card"
                key={`chartcard-${selectedSKU.code}`}
                aria-busy={isForecastRefreshing}
              >
                <div className="forecast-chart-head">
                  <div className="forecast-chart-heading">
                    <h3 className="forecast-card-title ui-card-title">
                      Past sales and the forecast{' '}
                      <span className={`forecast-cat-badge cat-${selectedSKU.cat}`} title={tierTechnical(selectedSKU.cat)}>{tierBadge(selectedSKU.cat)}</span>
                      <InfoTip
                        label="About this chart"
                        trigger={<><i className="dash-info-i" aria-hidden="true">i</i><span className="visually-hidden">About this chart</span></>}
                        triggerClassName="dash-info-btn"
                      >
                        This product&apos;s sales by month, in pieces, and its forecast for the month after with the most
                        likely range. Tested marks the months checked: each shows what today&apos;s model forecasts for that
                        month from the months before it.
                      </InfoTip>
                    </h3>
                  </div>
                  <div className="forecast-chart-tools">
                    {canOpenReorder && planItem && (
                      <button type="button" className="forecast-plan-link forecast-pill-link" onClick={() => navigate(`/reorder?sku=${encodeURIComponent(selectedSKU.code)}`)}>
                        What to order <ArrowRight size={13} aria-hidden="true" />
                      </button>
                    )}
                    {otherBlock?.available && (
                      <label className="pp-toggle">
                        <input type="checkbox" checked={showOthers} onChange={(e) => setShowOthers(e.target.checked)} />
                        Show the other models
                      </label>
                    )}
                    <ChartViewToggle view={chartView} onChange={setChartView} label="Forecast: chart or table" />
                  </div>
                </div>
                {isForecastRefreshing && <RefreshingNote>Updating {selectedSKU.name}…</RefreshingNote>}
                {isDemonstration && (
                  <div className="demo-forecasts-head" role="note">
                    <SyntheticTag />
                    <p className="demo-forecasts-lead">
                      {forecastResult.demonstration_note
                        || 'Sample demonstration data, generated for visualisation only.'}
                      {' '}The forecast below is the average of this product&apos;s last 3 months in the series shown.
                      It is not the pipeline&apos;s forecast, has not been checked for accuracy, and is never used for
                      SSM&apos;s real orders.
                      {generatedMonths.length > 0
                        ? ` Months SSM did not record are generated: ${generatedMonths.map(([origin, n]) => `${n} ${originLabel(origin)}`).join(', ')}.`
                        : ''}
                      {forecastResult.forecast_note ? ` ${forecastResult.forecast_note}` : ''}
                    </p>
                  </div>
                )}
                {/* The card's answer: the served forecast for the next month, its
                    most likely range and the same month a year before; with no
                    forecast, why there is none. */}
                {servedModel && servedModel.kind !== 'forecast' ? (
                  <div className="forecast-lede-note">
                    <p className="forecast-lede-main">
                      {servedModel.kind === 'provisional'
                        ? 'Not enough sales yet for a forecast.'
                        : 'No sales in the last 6 months, so no order is planned.'}
                    </p>
                    <p className="forecast-lede-sub">{describePlaceholder()}</p>
                  </div>
                ) : forecastResult.forecast.length === 0 ? (
                  <p className="forecast-lede-main">
                    {forecastResult.blocked_reason
                      ? forecastResult.blocked_reason
                      : selectedSKU.cat === 'A'
                        ? `No forecast has been generated for ${selectedSKU.name} (${selectedSKU.code}) yet.`
                        : `Forecasts are made for top sellers only.${selectedSKU.cat ? ` ${selectedSKU.name} (${selectedSKU.code}) is a ${tierSingular(selectedSKU.cat)}.` : ''}`}
                  </p>
                ) : derivedForecast?.value != null ? (
                  <CardLede num={formatApprox(derivedForecast.value)}>
                    pieces of <strong>{selectedSKU.name}</strong>
                    {isDemoForecast ? ', a sample-data forecast for ' : derivedForecast.source === 'recomputed' ? ' recalculated for ' : ' forecast for '}
                    <strong>{formatPeriod(derivedForecast.period)}</strong>
                    {derivedForecast.confidenceLower != null && derivedForecast.confidenceUpper != null
                      ? ` · likely ${formatApprox(derivedForecast.confidenceLower)} – ${formatApprox(derivedForecast.confidenceUpper)}` : ''}
                    {vsLastYearText ? ` · ${vsLastYearText}` : ''}
                  </CardLede>
                ) : (
                  <p className="forecast-lede-main">No sales in the selected range.</p>
                )}
                {isDemoForecast && (
                  <SyntheticForecastBanner />
                )}
                {/* Where this product's other cards are (2026-11-30): they sit under this tall card. */}
                {showStory && (
                  <nav className="forecast-jump" aria-label="More on this product">
                    <span className="forecast-jump-label">More on this product</span>
                    {productAccuracyRows.length > 0 && (
                      <button type="button" className="forecast-jump-link" onClick={() => jumpTo('fc-vs-actual')}>Forecast vs actual ↓</button>
                    )}
                    <button type="button" className="forecast-jump-link" onClick={() => jumpTo('fc-made')}>How it was made ↓</button>
                    {comparable(otherBlock) && (
                      <button type="button" className="forecast-jump-link" onClick={() => jumpTo('fc-models')}>How the model compares ↓</button>
                    )}
                  </nav>
                )}
                {chartView === 'table' ? (
                    <ChartTable
                      caption="Actual sales and forecast by month, in pcs"
                      columns={[
                        {
                          key: 'period',
                          label: 'Month',
                          format: (v) => `${formatAxisPeriod(v)}${isPlaceholderPeriod(v, placeholder) ? ' (sample data)' : ''}`,
                          align: 'left',
                        },
                        { key: 'actualV', label: 'Actual (pcs)', format: fmtPcs },
                        ...(testedServed ? [{ key: 'servedV', label: 'Forecast served (pcs)', format: fmtPcs }] : []),
                        ...drawnModels.map((l) => ({ key: `m_${l.model}`, label: `${SHORT_NAMES[l.model]} (pcs)`, format: fmtPcs })),
                        { key: 'forecastV', label: `${forecastName} (pcs)`, format: fmtPcs },
                        { key: 'lastYearV', label: 'Same month last year (pcs)', format: fmtPcs },
                        { key: 'ciLow', label: 'Most likely, low (pcs)', format: fmtPcs },
                        { key: 'ciHigh', label: 'Most likely, high (pcs)', format: fmtPcs },
                      ]}
                      rows={chartData.map((pt) => ({
                        period: pt.label,
                        actualV: pt.actual ?? null,
                        servedV: pt.served ?? null,
                        ...Object.fromEntries(drawnModels.map((l) => [`m_${l.model}`, pt[`m_${l.model}`] ?? null])),
                        lastYearV: pt.lastYear ?? null,
                        // The bridge point borrows the last actual purely so
                        // the lines join — the table stays honest and shows
                        // the forecast only for its own month.
                        forecastV: pt.actual == null ? pt.forecast ?? null : null,
                        ciLow: pt.actual == null && Array.isArray(pt.ci) ? pt.ci[0] : null,
                        ciHigh: pt.actual == null && Array.isArray(pt.ci) ? pt.ci[1] : null,
                      }))}
                    />
                ) : (
                  <>
                    <div
                      className={`chart-wrapper forecast-plot${zoom.canPan ? ' chart-pannable' : ''}${isDemoForecast ? ' chart-synthetic' : ''}`}
                      ref={zoom.containerRef}
                      {...zoom.panHandlers}
                    >
                      {isDemoForecast && (
                        <div className="chart-watermark" aria-hidden="true">{labels.watermark}</div>
                      )}
                      <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
                        <ComposedChart data={zoom.view} margin={{ top: 12, right: EDGE_LABEL_MARGIN, left: 0, bottom: 4 }}>
                          {/* The shade under actual sales (ui/lineDesign.jsx). */}
                          <defs>
                            <LineShade id={shadeId} color={SKU_ACTUAL} />
                          </defs>
                          <CartesianGrid {...GRID_PROPS} stroke="#E9EDF3" />
                          {renderPlaceholderBand(placeholderSpan(zoom.view.map((pt) => ({ period: pt.label })), placeholder))}
                          {/* Past / Tested / Next, as in the mockup: a tint behind
                              the lines and the name at the top left (chartZones). */}
                          {chartZones.map((z) => (
                            <ReferenceArea
                              key={z.key}
                              x1={z.x1}
                              x2={z.x2}
                              fill={z.fill}
                              fillOpacity={z.fillOpacity}
                              stroke="none"
                              zIndex={ZONE_Z_INDEX}
                              label={{
                                value: z.label.toUpperCase(),
                                position: 'insideTopLeft',
                                offset: 6,
                                fontSize: 10.5,
                                fontWeight: 700,
                                letterSpacing: 0.8,
                                fill: z.labelFill,
                              }}
                            />
                          ))}
                          {/* Generated months, named at the top. */}
                          {generatedRuns.map(([x1, x2]) => (
                            <ReferenceArea
                              key={`gen-${x1}`}
                              x1={x1}
                              x2={x2}
                              fill={CHART_COLORS.placeholder}
                              fillOpacity={0.18}
                              stroke="none"
                              label={{ value: 'Sample data', position: 'insideTop', fontSize: 10, fill: CHART_COLORS.axisLabel }}
                            />
                          ))}
                          {/* Months by name, the year under the first month in view
                              and under the first labelled month of each later year
                              (with months skipped, January may not be labelled), and
                              the axis titles under and beside the ticks. A numeric
                              interval counts forward from the window's first month,
                              so that month is always labelled, and every month once
                              the window is narrow enough (./ChartZoom). */}
                          <XAxis
                            dataKey="label"
                            axisLine={false}
                            tickLine={false}
                            tick={(
                              <MonthTick
                                fill="#64748B"
                                fontSize={11.5}
                                showYear={(value) => {
                                  const i = zoom.view.findIndex((pt) => pt.label === value);
                                  const before = i > 0 ? zoom.view[i - (zoom.labelInterval + 1)]?.label : null;
                                  return i <= 0 || !before || before.slice(0, 4) !== String(value).slice(0, 4);
                                }}
                              />
                            )}
                            tickFormatter={monthName}
                            tickMargin={8}
                            minTickGap={12}
                            height={44 + MONTH_TICK_EXTRA_HEIGHT}
                            interval={zoom.labelInterval}
                            // Room past the last month for the range bar and its dot. Dec 7 #2.2 (Sir Catubag: "bakit yung
                            // nandoon sa dulo natatakpan ng box yung line?"): wider, so the next month's dot and range
                            // bar sit inside the plot instead of on its right edge (was 14).
                            padding={{ left: 0, right: 34 }}
                            label={{ value: 'Month', position: 'insideBottom', offset: 0, ...AXIS_TITLE }}
                          />
                          <YAxis
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: '#8792A2', fontSize: 11.5 }}
                            tickFormatter={formatAxisQty}
                            width={62}
                            tickMargin={6}
                            label={{ value: 'Units (pcs)', angle: -90, position: 'insideLeft', textAnchor: 'middle', ...AXIS_TITLE }}
                            // From 0, never below (2026-10-20): sales can't be negative.
                            domain={[0, 'auto']}
                            allowDataOverflow
                          />
                          <Tooltip content={<CustomTooltip bandLevel={bandLevel} recodeText={recodeStopText} />} cursor={{ stroke: '#CBD2DC', strokeDasharray: '3 3' }}
                            // Kept inside the chart sideways; free to run below it, so it is never cut off.
                            allowEscapeViewBox={{ x: false, y: true }} wrapperStyle={{ zIndex: 20 }} />
                          {/* The next month's most likely range: a pale bar through
                              its dot, as on the Dashboard's forecast (it was a cone
                              from the last actual month). The axis stretches to hold it. */}
                          {nextRange && (
                            <ReferenceLine
                              segment={nextRange}
                              stroke={forecastColor}
                              strokeWidth={4}
                              strokeOpacity={0.25}
                              strokeLinecap="round"
                              ifOverflow="extendDomain"
                              // Dec 7 #2.2: behind the lines, so the bar never covers the forecast's end or its dot.
                              zIndex={ZONE_Z_INDEX}
                            />
                          )}
                          {/* Last year: thinner, dotted, a paler teal (the mockup's). */}
                          <Line
                            {...COMPARISON_LINE}
                            type={LINE_TYPE}
                            dataKey="lastYear"
                            stroke={SKU_LAST_YEAR}
                            strokeDasharray={LAST_YEAR_DASH}
                            dot={false}
                            activeDot={lineHoverDot}
                            name="Same month last year"
                            {...zoom.zoomAnim(1)}
                          />
                          {/* Actual sales: straight from month to month with a light
                              shade beneath (actualDot marks the months where stock
                              may have run out, and the latest month). A blank capture
                              (null) breaks the line: SSM recorded no value that month,
                              so none is drawn across it (2026-12-05, audit FE-4). */}
                          <Area
                            {...SOLID_LINE}
                            type={LINE_TYPE}
                            dataKey="actual"
                            stroke={SKU_ACTUAL}
                            fill={`url(#${shadeId})`}
                            dot={actualDot}
                            activeDot={lineHoverDot}
                            name="Actual"
                            {...zoom.zoomAnim(1)}
                            connectNulls={false}
                          />
                          {/* The tested months: on the switch each model's own forecast, and on top what was served then. */}
                          {drawnModels.map((l) => (
                            <Line
                              key={l.model}
                              {...COMPARISON_LINE}
                              type={LINE_TYPE}
                              dataKey={`m_${l.model}`}
                              stroke={OTHER_MODEL_TONE[l.model]}
                              dot={false}
                              activeDot={lineHoverDot}
                              name={SHORT_NAMES[l.model]}
                              {...zoom.zoomAnim(2)}
                              connectNulls={false}
                            />
                          ))}
                          {testedServed && (
                            <Line
                              {...FORECAST_LINE}
                              type={LINE_TYPE}
                              dataKey="served"
                              stroke={forecastColor}
                              // Dec 7 #2.2: a ring on the served forecast's last tested month, so the line visibly ends
                              // at that month instead of looking cut off by the NEXT zone that starts there.
                              dot={servedEndDot}
                              activeDot={lineHoverDot}
                              name="Forecast served"
                              {...zoom.zoomAnim(2)}
                              connectNulls={false}
                            />
                          )}
                          <Line
                            {...FORECAST_LINE}
                            type={LINE_TYPE}
                            dataKey="forecast"
                            stroke={forecastColor}
                            strokeDasharray={isDemoForecast ? '2 5' : FORECAST_DASH}
                            dot={seriesDot({ color: forecastColor, r: 5.5, skip: (p) => p?.actual != null })}
                            activeDot={lineHoverDot}
                            name={forecastName}
                            label={forecastEndLabels}
                            {...zoom.zoomAnim(2)}
                            connectNulls
                          />
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                    {/* Under the plot, as in the mockup: one entry per mark the
                        chart draws, each swatch a miniature of its mark. */}
                    <div className="chart-legend forecast-legend">
                      {chartData.some((pt) => pt.actual != null) && (
                        <div className="legend-item">
                          <svg className="legend-swatch" viewBox="0 0 28 12" aria-hidden="true">
                            <line x1="1" y1="6" x2="27" y2="6" stroke={SKU_ACTUAL} strokeWidth={SOLID_LINE.strokeWidth} strokeLinecap="round" />
                          </svg>
                          <span className="legend-label">Actual</span>
                        </div>
                      )}
                      {testedServed && (
                        <div className="legend-item">
                          <svg className="legend-swatch" viewBox="0 0 28 12" aria-hidden="true">
                            <line x1="1" y1="6" x2="27" y2="6" stroke={forecastColor} strokeWidth={FORECAST_LINE.strokeWidth} strokeLinecap="round" strokeDasharray={FORECAST_DASH} />
                          </svg>
                          <span className="legend-label">{otherBlock.served_label}: {scoreText(testedServed, otherBlock.mase_scale)}</span>
                        </div>
                      )}
                      {drawnModels.map((l) => (
                        <div className="legend-item" key={l.model}>
                          <svg className="legend-swatch" viewBox="0 0 28 12" aria-hidden="true">
                            <line x1="1" y1="6" x2="27" y2="6" stroke={OTHER_MODEL_TONE[l.model]} strokeWidth={COMPARISON_LINE.strokeWidth} strokeLinecap="round" strokeDasharray={COMPARISON_LINE.strokeDasharray} />
                          </svg>
                          <span className="legend-label">{SHORT_NAMES[l.model]}: {scoreText(l, otherBlock.mase_scale)}</span>
                        </div>
                      ))}
                      {showOthers && ineligibleLines(otherBlock).map((l) => (
                        <div className="legend-item" key={l.model}>
                          <span className="legend-label">{SHORT_NAMES[l.model]}: {l.not_eligible_text}</span>
                        </div>
                      ))}
                      {chartData.some((pt) => pt.forecast != null) && (
                        <div className="legend-item">
                          <svg className="legend-swatch" viewBox="0 0 28 12" aria-hidden="true">
                            <line x1="1" y1="6" x2="27" y2="6" stroke={forecastColor} strokeWidth={FORECAST_LINE.strokeWidth} strokeLinecap="round" strokeDasharray={isDemoForecast ? '2 5' : FORECAST_DASH} />
                          </svg>
                          <span className="legend-label">{labels.legend}</span>
                        </div>
                      )}
                      {chartData.some((pt) => Array.isArray(pt.ci) && pt.ci[0] !== pt.ci[1]) && (
                        <div className="legend-item">
                          <svg className="legend-swatch" viewBox="0 0 28 12" aria-hidden="true">
                            <line x1="14" y1="2.5" x2="14" y2="9.5" stroke={forecastColor} strokeOpacity="0.25" strokeWidth="6" strokeLinecap="round" />
                          </svg>
                          <span className="legend-label">{bandLabel}</span>
                        </div>
                      )}
                      {chartData.some((pt) => pt.lastYear != null) && (
                        <div className="legend-item">
                          <svg className="legend-swatch" viewBox="0 0 28 12" aria-hidden="true">
                            <line x1="1" y1="6" x2="27" y2="6" stroke={SKU_LAST_YEAR} strokeWidth={COMPARISON_LINE.strokeWidth} strokeLinecap="round" strokeDasharray={LAST_YEAR_DASH} />
                          </svg>
                          <span className="legend-label">Same month last year</span>
                        </div>
                      )}
                      {chartData.some((pt) => pt.stockLimited && pt.actual != null) && (
                        <div className="legend-item">
                          <svg className="legend-swatch" viewBox="0 0 28 12" aria-hidden="true">
                            <circle cx="14" cy="6" r="4" fill="#fff" stroke={STOCK_LIMITED_FILL} strokeWidth="2.2" />
                          </svg>
                          <span className="legend-label">{recodeStopText || 'Stock may have run out'}</span>
                        </div>
                      )}
                      {chartData.some((pt) => GENERATED_REASONS.has(pt.reason) || isPlaceholderPeriod(pt.label, placeholder)) && (
                        <div className="legend-item">
                          <svg className="legend-swatch" viewBox="0 0 28 12" aria-hidden="true">
                            <rect x="1" y="1.5" width="26" height="9" rx="2.5" fill={CHART_COLORS.placeholder} fillOpacity="0.3" />
                          </svg>
                          <span className="legend-label">Sample data, not SSM&apos;s</span>
                        </div>
                      )}
                      {chartData.some((pt) => pt.generatedSales) && (
                        <div className="legend-item">
                          <svg className="legend-swatch" viewBox="0 0 28 12" aria-hidden="true">
                            <rect x="1" y="1.5" width="26" height="9" rx="2.5" fill={CHART_COLORS.placeholder} fillOpacity="0.3" />
                          </svg>
                          <span className="legend-label">Generated sales, not SSM&apos;s</span>
                        </div>
                      )}
                    </div>
                    {/* What the chart's zero and empty months mean, in the
                        backend's words: only the reasons still on the chart. */}
                    <GapNote note={forecastResult?.gap_note} codes={drawnReasons} />
                    {chartData[0] && rangeStartPeriod && chartData[0].label < rangeStartPeriod && (
                      <p className="range-note">
                        The chart opens at {formatPeriod(chartData[0].label)}, before the range picked above, so that past,
                        tested and next are all on it.
                      </p>
                    )}
                    {showOthers && <OtherModelsNotes block={otherBlock} />}
                  </>
                )}
                {/* The notes on this forecast (from the "Next month forecast"
                    card, 2026-11-29): the months where stock may have run out,
                    the calendar adjustment, an unchecked or withheld score, and
                    what the picked range changes. */}
                <div className="forecast-notes">
                  {recodeMergedText && (
                    <p className="pending-stock-limited">
                      <span>
                        <strong>{recodeMergedText}</strong> (switch around {formatPeriod(recodeMerged.switch_month)}; merged on the team&apos;s decision, not confirmed by SSM).
                      </span>
                    </p>
                  )}
                  {recodeStopText ? (
                    <p className="pending-stock-limited">
                      <span>
                        <strong>{recodeStopText}</strong> (switch around {formatPeriod(recodeCandidate.switch_month)}; unconfirmed until SSM confirms the pair).
                      </span>
                    </p>
                  ) : <StockLimitedNote periods={stockLimitedPeriods} />}
                  {/* The headline is the adjusted figure the order plan uses;
                      the figure before it is in "Show details". */}
                  {/* A treatment set the figure (2026-11-29): said first, with the
                      value before it, since the calendar note alone read as if
                      the adjustment had made the figure. */}
                  {servedModel?.kind === 'forecast' && treatment && derivedForecast?.source === 'stored' && (
                    <p className="forecast-headline-sub">
                      {treatment.name === 'fading'
                        ? `Set to ${fmtPcs(adjustedValue)} pcs by the fading rule: this product's last 3 months sold far below its 12-month average, so the forecast is capped at the average of those 3 months.`
                        : `Set to ${fmtPcs(adjustedValue)} pcs, last month's sales, by the succession rule: a new code of the same product started selling in the 3 months before, so demand is moving to it.`}
                      {treatment.before != null ? ` Before the rule: ${fmtPcs(treatment.before)} pcs${calendarAdjusted ? ', calendar adjustment included' : ''}.` : ''}
                      {' '}The rule is a team decision. How the figure was reached is in &ldquo;Show details&rdquo;.
                    </p>
                  )}
                  {servedModel?.kind === 'forecast' && calendarAdjusted && !treatment && derivedForecast?.source === 'stored' && (
                    <p className="forecast-headline-sub">
                      Includes a calendar adjustment for {adjustmentMonth ?? 'this month'}
                      {calendarPending ? `, ${calendarPendingText}` : ''}. The figure before it is in &ldquo;Show details&rdquo;.
                    </p>
                  )}
                  {servedModel?.kind === 'forecast' && derivedForecast && !testedServed && testedAccuracy && !testedAccuracy.checked && !storedParams.demonstration && (
                    <p className="forecast-headline-sub">
                      {testedAccuracy.withheld || 'Our forecasts for this product haven’t been checked against past sales yet.'}
                    </p>
                  )}
                  {derivedForecast?.source === 'stored' && derivedForecast.confidenceLower == null && storedForecast?.accuracy_withheld && (
                    <p className="forecast-headline-sub">
                      No likely range: it comes from forecast error, which is not shown for a month that rests on generated sales.
                    </p>
                  )}
                {/* Partial overlap: the chart is real but narrower than what
                    was picked. Says exactly which end fell short and why,
                    names this SKU's true window, and offers a one-click
                    snap — so a short chart never reads as a broken filter. */}
                {rangeStatus === 'partial' && skuCoverage && (
                  <div className="forecast-range-warning">
                    <div className="forecast-range-warning-text">
                      <strong>Showing {formatPeriod(chartData[0]?.label)} – {formatPeriod(lastPlottedActualPeriod)}.</strong>{' '}
                      This product only has recorded sales from {formatPeriod(skuCoverage.start)} to{' '}
                      {formatPeriod(skuCoverage.end)}
                      {rangeStartPeriod < skuCoverage.start && rangeEndPeriod > skuCoverage.end
                        ? ', so both ends of your selected range fall outside it.'
                        : rangeStartPeriod < skuCoverage.start
                          ? `, so the start of your range (${formatPeriod(rangeStartPeriod)}) has no data.`
                          : `, so the end of your range (${formatPeriod(rangeEndPeriod)}) has no data.`}
                    </div>
                    <button className="forecast-range-fix-btn" onClick={applySkuCoverageRange}>
                      Use this product&apos;s range
                    </button>
                  </div>
                )}

                {/* Never let a recomputed forecast pass as pipeline output.
                    Only a served MA3 is recomputed (see derivedForecast), so
                    the point estimate is this SKU's own model on real
                    months, but it has no confidence interval or accuracy
                    score because those need the holdout evaluation only
                    scripts/run_baseline_forecast.py performs. */}
                {derivedForecast?.source === 'recomputed' && (
                  <p className="forecast-range-note">
                    <strong>Recalculated from real sales for {formatPeriod(derivedForecast.period)}.</strong>{' '}
                    Your range ends before {formatPeriod(skuCoverage?.end)}, so this is the average of the 3 months up to{' '}
                    {formatPeriod(derivedForecast.basisPeriod)}, worked out the same way as the real forecast. It has no
                    &ldquo;most likely&rdquo; range and no reliability check: those exist only for the{' '}
                    {formatPeriod(storedForecastPeriod)} forecast. Extend the range to {formatPeriod(skuCoverage?.end)} to see it.
                  </p>
                )}

                {/* An earlier cutoff the browser can't honestly forecast
                    from: the stored number stays the one shown (unplotted —
                    it projects from a month outside the range), and this
                    says why nothing was recomputed in its place. */}
                {servedModel?.kind === 'forecast' && derivedForecast?.source === 'stored' && !derivedForecast.plotted && (
                  <p className="forecast-range-note">
                    <strong>Showing the {formatPeriod(derivedForecast.period)} forecast.</strong>{' '}
                    {servedModel.recomputable
                      ? `This product had fewer than ${MIN_SALES_MONTHS} months of sales up to ${formatPeriod(derivedForecast.earlierCutoff)}, so no forecast can be worked out for a range ending there.`
                      : `This product's forecast can only be worked out by the forecasting run, not on this page, so nothing is shown for a range ending ${formatPeriod(derivedForecast.earlierCutoff)}.`}
                    {' '}Extend the range to {formatPeriod(derivedForecast.basisPeriod)} to see it on the chart.
                  </p>
                )}
                </div>
                {/* The evidence strip and how it is measured describe a stored
                    forecast: a product with none (outside the top sellers, or
                    not yet forecast) shows neither, not four empty boxes. */}
                {storedForecast && (
                  <>
                  {/* The mockup's evidence strip (2026-11-25 redesign): the served
                      model, its test months, its MASE verdict and its typical miss. */}
                  <div className="forecast-evidence">
                    <div className="forecast-evidence-cell">
                      <span className="forecast-evidence-label">Model</span>
                      <span className="forecast-evidence-value">{servedModel?.label || '—'}</span>
                      {typeof whyModel === 'string' && <span className="forecast-evidence-sub">{whyModel}</span>}
                    </div>
                    <div className="forecast-evidence-cell">
                      <span className="forecast-evidence-label">Tested on</span>
                      <span className="forecast-evidence-value">{testedServed ? `${otherBlock.tested_months} months held back` : '—'}</span>
                      <span className="forecast-evidence-sub">
                        {testedServed
                          ? `${testedWindow}${testedSoldNothing ? ' · no sales in those months' : ''}${otherBlock.tested_note ? ` · ${otherBlock.tested_note}` : ''}`
                          : 'not forecast in the tested months'}
                      </span>
                    </div>
                    <div className="forecast-evidence-cell">
                      <span className="forecast-evidence-label">Accuracy</span>
                      <span className="forecast-evidence-value">{testedServed ? scoreText(testedServed, otherBlock.mase_scale) : 'Not checked'}</span>
                      {testedServed?.mape_reason && <span className="forecast-evidence-sub">{testedServed.mape_reason}</span>}
                      {testedServed && (testedSoldNothing ? (
                        <span className="forecast-evidence-sub">the tested months had no sales, so this says little about normal demand</span>
                      ) : (
                        <span className="forecast-evidence-sub">of the forecast served; MASE below 1 = misses smaller than the usual month-to-month change</span>
                      ))}
                      {/* The plan's entry test is the forecast run's own MASE; said when the run stored one. */}
                      {storedForecast?.mase != null && (
                        <span className={`forecast-evidence-sub ${storedForecast.mase < 1 ? 'is-good' : 'is-bad'}`}>
                          Order plan&apos;s entry test, the run&apos;s own check: MASE {maseText}, {storedForecast.mase < 1 ? 'passes' : 'does not pass: not in the plan'}
                        </span>
                      )}
                    </div>
                    <div className="forecast-evidence-cell">
                      <span className="forecast-evidence-label">Typical miss</span>
                      <span className="forecast-evidence-value">
                        {testedAccuracy?.checked ? `±${formatApprox(testedAccuracy.error.pieces_per_month)} pcs a month` : '—'}
                      </span>
                      {testedAccuracy?.checked && (
                        <span className="forecast-evidence-sub">
                          above sales in {testedAccuracy.error.over_months} of the {testedAccuracy.error.months_scored} tested months
                        </span>
                      )}
                      {testedAccuracy && !testedAccuracy.checked && testedAccuracy.withheld && (
                        <span className="forecast-evidence-sub">{testedAccuracy.withheld}</span>
                      )}
                    </div>
                  </div>
                  <HowMeasured>
                    <p>
                      Each tested month was forecast from the months before it only, so it was never seen. MAPE: each month&apos;s
                      miss, ignoring direction, as a share of that month&apos;s sales, averaged. MASE: the average miss over the
                      average month-to-month change in this product&apos;s sales before the tested months. Typical miss: the average
                      miss in pieces over the same months. The order plan&apos;s entry test is MASE, below 1.
                    </p>
                    {testedServed?.wape != null && (
                      <p>
                        WAPE over the tested months, for the forecast served: {pct1(testedServed.wape)}. Both are kept because MAPE
                        counts every month the same but cannot be taken for a month that sold nothing ({mapeText(testedServed)} here),
                        while WAPE weighs each month by its pieces and still can.
                      </p>
                    )}
                    {bandLevel != null && (
                      <p>
                        The most likely range is meant to cover about {Math.round(bandLevel / 10)} in 10 months, a design target; tested on
                        past months, it covered fewer.
                      </p>
                    )}
                    <p>
                      A forecast estimates customer demand; it is not a sales target. How this one was made is under{' '}
                      <button type="button" className="forecast-inline-link" onClick={openDetails}>Show details</button> below.
                    </p>
                  </HowMeasured>
                  </>
                )}
              </div>
            ) : (
              <div
                className="forecast-chart-container forecast-chart-card"
                key={`chart-${selectedSKU.code}`}
                aria-busy={isForecastRefreshing}
              >
                <h3 className="forecast-card-title ui-card-title">Past sales and the forecast</h3>
                {/* First load for this SKU: the lede, the chart and the evidence
                    strip, in the loaded card's own classes. */}
                {isForecastColdLoad && (
                  <>
                    <LoadingStatus>Loading forecast…</LoadingStatus>
                    <SlowLoadNotice />
                    <SkeletonLine width="20rem" height="1.6rem" />
                    <SkeletonChart variant="line" height={CHART_HEIGHT} />
                    <div className="forecast-evidence" aria-hidden="true">
                      {[0, 1, 2, 3].map((k) => (
                        <div className="forecast-evidence-cell" key={k}>
                          <SkeletonLine width="5rem" height="0.6rem" />
                          <SkeletonLine width="7rem" height="0.9rem" />
                        </div>
                      ))}
                    </div>
                  </>
                )}
                {isForecastRefreshing && <RefreshingNote>Updating {selectedSKU.name}…</RefreshingNote>}
                {forecastError && !forecastLoading && (
                  <LoadError
                    what={`the forecast for ${selectedSKU.name}`}
                    message={forecastError}
                    onRetry={() => setForecastAttempt((n) => n + 1)}
                  />
                )}

              {/* A null result (GET /forecast 404 -> getForecast null) gets a
                  message, never a blank card: every block below needs a
                  forecastResult. With the Topbar on Del Monte the picker is
                  replaced before this card exists; the Del Monte wording here
                  covers one of its category rows turning up in another
                  scope's list, since those rows can only ever 404. */}
              {!forecastLoading && !forecastError && showingThisSKU && !forecastResult && (
                <p className="forecast-subtitle">
                  {selectedSKU.principal === 'delmonte'
                    ? `${DEL_MONTE_NO_FORECAST} ${selectedSKU.name} is a product category, not a product.`
                    : `No product record was found for ${selectedSKU.code}, so there is no forecast to show.`}
                </p>
              )}

              {/* A merged re-code (Yuan's R1), when there is no chart to carry the note (an old code has no history of its
                  own; a new code's merged history may not reach the picked range): say where the sales are counted. */}
              {!isForecastColdLoad && !forecastError && forecastResult && recodeMergedText && (
                <p className="forecast-subtitle">
                  {recodeMergedText} (switch around {formatPeriod(recodeMerged.switch_month)}; merged on the team&apos;s decision, not confirmed by SSM).
                </p>
              )}

              {/* Forecasts are produced for Category A only, so for B and C
                  an empty forecast[] is the design, not a gap — no "yet". */}
              {!isForecastColdLoad && !forecastError && forecastResult && forecastResult.forecast.length === 0 && (
                <p className="forecast-subtitle">
                  {forecastResult.blocked_reason
                    ? forecastResult.blocked_reason
                    : selectedSKU.cat === 'A'
                    ? `No forecast has been generated for ${selectedSKU.name} (${selectedSKU.code}) yet.`
                    : `Forecasts are made for top sellers only.${selectedSKU.cat ? ` ${selectedSKU.name} (${selectedSKU.code}) is a ${tierSingular(selectedSKU.cat)}.` : ''}`}
                </p>
              )}

              {/* Start after end (e.g. Dec 2024 - Jan 2024) — DateFilter
                  already shows an inline warning the instant this happens,
                  but this page still has to refuse to render a chart for a
                  backwards range rather than silently treating it as empty.
                  Offers a one-click fix (swap the two dates) since, unlike
                  the 'none' case below, there's no ambiguity about what the
                  user actually meant. */}
              {!isForecastColdLoad && !forecastError && forecastResult && rangeStatus === 'invalid' && (
                <div className="forecast-range-error">
                  <span className="forecast-range-error-title">Invalid date range</span>
                  <p className="forecast-range-error-body">
                    Your start date (<strong>{formatPeriod(rangeStartPeriod)}</strong>) is after your end date
                    (<strong>{formatPeriod(rangeEndPeriod)}</strong>). Pick a start date on or before the end date
                    to see this product&apos;s sales history and forecast.
                  </p>
                  <button
                    className="forecast-range-fix-btn"
                    onClick={() => setLocalRange({
                      startMonth: localRange.endMonth, startYear: localRange.endYear,
                      endMonth: localRange.startMonth, endYear: localRange.startYear,
                    })}
                  >
                    Swap dates ({formatPeriod(rangeEndPeriod)} – {formatPeriod(rangeStartPeriod)})
                  </button>
                </div>
              )}

              {/* Chronologically fine but too narrow to read as a trend —
                  floor is effectiveMinMonths, not a flat MIN_RANGE_MONTHS,
                  so a SKU with less than 6 months of real history (common —
                  see skuCoverage's comment above) only has to select as
                  many months as it actually has, not pad out to 6. Fix
                  button widens to exactly that floor, ending at whatever
                  end date the user already picked, rather than resetting
                  the whole selection. */}
              {!isForecastColdLoad && !forecastError && forecastResult && rangeStatus === 'too-short' && (
                <div className="forecast-range-error">
                  <span className="forecast-range-error-title">
                    Range too short — {monthsBetween(rangeStartPeriod, rangeEndPeriod)} month
                    {monthsBetween(rangeStartPeriod, rangeEndPeriod) === 1 ? '' : 's'} selected
                  </span>
                  <p className="forecast-range-error-body">
                    <strong>{formatPeriod(rangeStartPeriod)} – {formatPeriod(rangeEndPeriod)}</strong> isn&apos;t
                    enough points for a readable trend. Select at least <strong>{effectiveMinMonths} month{effectiveMinMonths === 1 ? '' : 's'}</strong>
                    {effectiveMinMonths < MIN_RANGE_MONTHS
                      ? `: this product only has ${effectiveMinMonths} month${effectiveMinMonths === 1 ? '' : 's'} of sales, so that's all it has.`
                      : '.'}
                  </p>
                  <button
                    className="forecast-range-fix-btn"
                    onClick={() => {
                      const widerStart = periodMinusMonths(rangeEndPeriod, effectiveMinMonths);
                      const [wy, wm] = widerStart.split('-');
                      setLocalRange({
                        startMonth: NUM_TO_MONTH[wm], startYear: wy,
                        endMonth: localRange.endMonth, endYear: localRange.endYear,
                      });
                    }}
                  >
                    Use last {effectiveMinMonths} month{effectiveMinMonths === 1 ? '' : 's'} (ending {formatPeriod(rangeEndPeriod)})
                  </button>
                </div>
              )}

              {/* No overlap at all between the picked range and this SKU's
                  history — a chart here would be an empty grid, so state the
                  problem and offer the fix instead of rendering nothing. */}
              {!isForecastColdLoad && !forecastError && forecastResult && rangeStatus === 'none' && (
                <div className="forecast-range-error">
                  <span className="forecast-range-error-title">
                    No data for {selectedSKU.name} in the selected range
                  </span>
                  <p className="forecast-range-error-body">
                    You selected <strong>{formatPeriod(rangeStartPeriod)} – {formatPeriod(rangeEndPeriod)}</strong>,
                    but this product only has recorded sales from{' '}
                    <strong>{formatPeriod(skuCoverage?.start)}</strong> to{' '}
                    <strong>{formatPeriod(skuCoverage?.end)}</strong>. Pick a range inside that window to see its
                    sales history and forecast.
                  </p>
                  <button className="forecast-range-fix-btn" onClick={applySkuCoverageRange}>
                    Use this product&apos;s range ({formatPeriod(skuCoverage?.start)} – {formatPeriod(skuCoverage?.end)})
                  </button>
                </div>
              )}

              </div>
            )}

            {/* After the 29 Nov consultation (2026-11-30, Forecast-v2; adviser T111, T113-T116, T138): how this product's
                forecast was made, its forecasts against what sold in the tested months, and the model used against the
                3-month average on it. Stored figures only; never beside a sample forecast. */}
            {showStory && (
              <div className="forecast-story">
                {productAccuracyRows.length > 0 && (
                  <ForecastVsActualCard id="fc-vs-actual" rows={productAccuracyRows} otherModels={otherBlock} />
                )}
                <ProductForecastRecipe
                  id="fc-made"
                  params={storedForecast.model_params}
                  forecast={storedForecast.forecast_value}
                  period={storedForecastPeriod}
                />
                <ModelCompareCard id="fc-models" otherModels={otherBlock} params={storedForecast.model_params} period={storedForecastPeriod} />
              </div>
            )}

            {/* What to order (2026-10-19): from the current order plan, or
                for a product outside it, its stock, weeks left at this
                forecast and why the plan leaves it out. */}
            {showingThisSKU && !isForecastColdLoad && !forecastError && (
              <section className="forecast-order-card" aria-label="What to order">
                <h3 className="forecast-card-title ui-card-title">What to order</h3>
                {!planLoaded ? (
                  <LoadingStatus>Loading the order plan…</LoadingStatus>
                ) : plan.failed ? (
                  <p className="forecast-order-reason">The order plan couldn&apos;t be loaded.</p>
                ) : planItem ? (
                  <>
                    <SectionLede>From the current order plan{plan.cycle ? ` for ${formatPeriod(plan.cycle)}` : ''}.</SectionLede>
                    {/* Said only from the plan's own forecast_units: the same
                        figure as the headline, or a different one named as such. */}
                    {calendarAdjusted && planItem.forecast_units != null && adjustedValue != null
                      && String(plan.cycle ?? '').slice(0, 7) === storedForecastPeriod && (
                      <p className="forecast-order-reason">
                        {Math.round(planItem.forecast_units) === Math.round(adjustedValue)
                          ? `This plan uses the forecast above (${fmtPcs(planItem.forecast_units)} pcs), calendar adjustment included.`
                          : `This plan was worked out on a forecast of ${fmtPcs(planItem.forecast_units)} pcs, not the `
                            + `${fmtPcs(adjustedValue)} pcs above.`}
                      </p>
                    )}
                    <dl className="forecast-order-grid">
                      <div>
                        <dt><span className="forecast-order-icon is-stock" aria-hidden="true"><Package size={20} /></span>In stock now</dt>
                        <dd>
                          {planItem.stock_not_in_count ? (
                            <>
                              {NOT_IN_COUNT}
                              <InfoTip label="About a product missing from the stock count" size={12}>
                                This product is missing from the stock count, so the plan reads it as 0 on hand. The stock
                                file lists no zero rows, so a missing product is most likely out of stock.
                              </InfoTip>
                            </>
                          ) : planItem.current_stock != null ? <><ExactValue value={planItem.current_stock} /> pcs</> : 'no stock count'}
                        </dd>
                      </div>
                      <div>
                        <dt>
                          <span className="forecast-order-icon is-cover" aria-hidden="true"><Clock size={20} /></span>
                          Lasts about
                          <InfoTip label="About how long stock lasts" size={12}>
                            How long the stock on hand lasts at recent actual sales, not the forecast: pieces in stock ÷ the
                            3-month average of pieces sold, at 30.44 calendar days a month (the plan&apos;s days of cover ÷ 7).
                          </InfoTip>
                        </dt>
                        <dd>{coverText(planItem, planItem.days_of_cover != null ? planItem.days_of_cover / 7 : null)}</dd>
                      </div>
                      <div>
                        <dt>
                          <span className="forecast-order-icon is-safety" aria-hidden="true"><ShieldCheck size={20} /></span>
                          Keep at least
                          <InfoTip label="About keep at least" size={12}>
                            Safety stock: the buffer the plan keeps for a month that sells more than forecast.
                          </InfoTip>
                        </dt>
                        <dd><ExactValue value={planItem.ss_i} /> pcs</dd>
                      </div>
                      <div>
                        <dt>
                          <span className="forecast-order-icon is-order" aria-hidden="true"><ShoppingCart size={20} /></span>
                          Order
                          <InfoTip label="How the order is worked out" size={12}>
                            {orderBreakdown(planItem, plan.cycle ? formatPeriod(plan.cycle) : null)}
                            {/* A planner's accepted quantity (plan_q_i, the row's
                                decided_q_i, else q_i; Main-BE 16f4f4b, 2026-10-24)
                                replaces the plan's own figure, as on Reorder and the
                                Dashboard; the sum above is the plan's. */}
                            {planItem.plan_q_i != null && planItem.plan_q_i !== planItem.q_i
                              && ` A planner accepted ${Math.round(planItem.plan_q_i).toLocaleString()} pcs instead of the plan's ${fmtPcs(planItem.q_i)} pcs.`}
                          </InfoTip>
                        </dt>
                        <dd><strong><ExactValue value={planItem.plan_q_i ?? planItem.q_i} /> pcs</strong></dd>
                      </div>
                      <div>
                        <dt>
                          <span className={`forecast-order-icon is-status is-${String(planItem.urgency || '').toLowerCase().replace(/\s+/g, '-')}`} aria-hidden="true">
                            <AlertTriangle size={20} />
                          </span>
                          Status
                        </dt>
                        <dd>
                          <span className={getUrgencyBadge(planItem.urgency)} title={URGENCY_HOVER[planItem.urgency]}>
                            {planItem.urgency}
                          </span>
                        </dd>
                      </div>
                    </dl>
                    {canOpenReorder && (
                      <button
                        type="button"
                        className="forecast-plan-link forecast-pill-link"
                        onClick={() => navigate(`/reorder?sku=${encodeURIComponent(selectedSKU.code)}`)}
                      >
                        Open in Reorder Recommendations
                        <ArrowRight size={13} aria-hidden="true" />
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <p className="forecast-order-reason"><strong>Not in the current order plan.</strong> {notPlannedReason}</p>
                    <dl className="forecast-order-grid">
                      <div>
                        <dt><span className="forecast-order-icon is-stock" aria-hidden="true"><Package size={20} /></span>In stock now</dt>
                        <dd>{outsideStock != null ? <><ExactValue value={outsideStock} /> pcs</> : 'no stock count'}</dd>
                      </div>
                      <div>
                        <dt>
                          <span className="forecast-order-icon is-cover" aria-hidden="true"><Clock size={20} /></span>
                          Lasts about
                          <InfoTip label="About how long stock lasts" size={12}>
                            Stock on hand ÷ (this forecast ÷ {FORECAST_WEEKS_PER_MONTH.toFixed(2)} weeks a month): how long the stock
                            lasts if sales match the forecast. Not from the plan.
                          </InfoTip>
                        </dt>
                        <dd>{fmtWeeks(outsideWeeks)}</dd>
                      </div>
                    </dl>
                  </>
                )}
              </section>
            )}

            {/* How this product sells, in plain words (the measures are in
                "Show details"), above the chart since 2026-10-28 (Audrey). Keyed on
                the product so it replays its entrance. */}
            <SkuDemandPatternPanel
              key={`pattern-${selectedSKU.code}`}
              skuId={selectedSKU.code}
              principal={principal}
            />

            {/* Everything technical, closed by default (2026-10-20): the model
                and why, bin, MASE, the range's method, the past misses with
                the backtest source and the pesos basis, the sales-pattern
                measures and the top-seller rule with its adviser caveat. */}
            {showingThisSKU && !isForecastColdLoad && !forecastError && forecastResult && (
              <details className="forecast-details ui-details" ref={detailsRef}>
                <summary>Show details: how this forecast was made</summary>
                <div className="forecast-details-body">
                  {/* How this forecast was made — the stored number's
                      provenance, straight from model_params: the served
                      model, the history bin that picked it, the MA3
                      benchmark (computed for every SKU), and for the
                      XGBoost + MA3 average both components. Shown only
                      beside the stored number it describes: a browser preview
                      is explained by its own note, and a provisional /
                      no-order row isn't a forecast. Names models only; no
                      claim that one is more accurate than MA3. */}
                  {!isDemonstration && servedModel?.kind === 'forecast' && derivedForecast?.source === 'stored' && (
                    <div className="forecast-howmade">
                      <span className="forecast-howmade-title">The forecast model</span>
                      <dl className="forecast-howmade-list">
                        <div className="forecast-howmade-item">
                          <dt>Model</dt>
                          <dd>
                            {servedModel.label ?? storedParams.method ?? '—'}
                            {servedModel.plain ? `: ${servedModel.plain.long}` : ''}
                            {whyModel && <span className="forecast-howmade-why">{whyModel}</span>}
                          </dd>
                        </div>
                        {/* Whether the forecast knows what time of year it is. */}
                        {servedModel.plain?.season && (
                          <div className="forecast-howmade-item">
                            <dt>Time of year</dt>
                            <dd>{servedModel.plain.season}</dd>
                          </div>
                        )}
                        {/* The figure before the calendar adjustment and the
                            factor; the headline is the adjusted figure. */}
                        {calendarAdjusted && adjustedValue != null && (
                          <div className="forecast-howmade-item">
                            <dt>Calendar adjustment{adjustmentMonth ? ` (${adjustmentMonth})` : ''}</dt>
                            <dd>
                              Before the adjustment: {fmtPcs(servedModel.calendar.before)} pieces. The calendar factor,
                              {' '}{calendarFactorText({ factor: servedModel.calendar.factor })}, takes it to{' '}
                              {treatment && treatment.before != null
                                ? `${fmtPcs(treatment.before)} pcs, before the ${treatment.name} rule below`
                                : `the ${fmtPcs(adjustedValue)} pcs shown above`}: how this month has sold against the 3 months before it
                              {servedModel.calendar.years != null ? ` in ${servedModel.calendar.years} earlier ${servedModel.calendar.years === 1 ? 'year' : 'years'}` : ''}
                              , for this product (its own years, leaning on the typical product where it has few).
                              {calendarPending
                                ? ` The adjustment is ${calendarPendingText}.`
                                : ''}
                              {' '}The order plan uses the adjusted figure{treatment ? ' after the rule below' : ''}.
                            </dd>
                          </div>
                        )}
                        {treatment && (
                          <div className="forecast-howmade-item">
                            <dt>{treatment.name === 'fading' ? 'Fading rule' : 'Succession rule'}</dt>
                            <dd>
                              {treatment.before != null ? `${fmtPcs(treatment.before)} pcs ` : 'The forecast '}
                              {treatment.name === 'fading'
                                ? `capped at ${fmtPcs(adjustedValue)} pcs, the average of the last 3 months (never below 0): those months sold far below the product's 12-month average.`
                                : `set to ${fmtPcs(adjustedValue)} pcs, last month's sales: a new code of the same product (same brand, category and content per piece, or the same name family) started selling in the 3 months before.`}
                              {' '}A team rule, backtested before it was switched on.
                            </dd>
                          </div>
                        )}
                        {storedParams.bin && (
                          <div className="forecast-howmade-item">
                            <dt>Bin (history)</dt>
                            <dd>
                              {storedParams.sales_months != null
                                ? `${storedParams.sales_months} sales month${storedParams.sales_months === 1 ? '' : 's'} → `
                                : ''}
                              {storedParams.bin}
                            </dd>
                          </div>
                        )}
                        {storedParams.ma3_value != null && (
                          <div className="forecast-howmade-item">
                            <dt>3-month average (MA3){ma3Window ? `, ${ma3Window}` : ''}</dt>
                            <dd>{Math.round(storedParams.ma3_value).toLocaleString()} pcs a month</dd>
                          </div>
                        )}
                        {/* Reliability on the same basis as the dashboard's
                            count and the LP's gate: MASE < 1 means the
                            served model's error on its own rolling holdout
                            is below the average month-to-month change in
                            the product's sales before those months. */}
                        {storedForecast?.mase != null && (
                          <div className="forecast-howmade-item">
                            <dt>
                              Reliability
                              <InfoTip label="About reliability">
                                MASE compares this model&apos;s errors in the forecast run&apos;s own check with the average month-to-month change in this product&apos;s sales before them.
                                Below 1 means the model does better than that; 1 or more means it doesn&apos;t.
                                {/* Three decimals near 1, where two would round
                                    0.996 up to "1.00" beside the verdict in plain
                                    words (the verdict uses the
                                    stored value). */}
                                {' '}This product: MASE {maseText}.
                                {/* MASE_GATE is a team decision, DEC-46, not confirmed by SSM or the adviser. */}
                                {' '}Using this check to decide which products get an order is a team decision, not confirmed by SSM or the adviser.
                              </InfoTip>
                            </dt>
                            <dd className={storedForecast.mase < 1 ? '' : 'forecast-howmade-warn'}>
                              {/* The verdict in plain words; the score is
                                  behind the "?" for the adviser. */}
                              {storedForecast.mase < 1
                                ? 'Test error below the average month-to-month change in sales before the test months'
                                : 'Test error not below the average month-to-month change in sales before the test months'}:
                              {' '}MASE {maseText} (below 1 means the test error is below that change)
                              {', in the forecast run’s own check, which the order plan reads'}
                              {holdoutSoldNothing ? '. Those months had no sales under this code, so a forecast of nothing scores almost perfectly: the check says little about normal demand' : ''}
                              {calendarAdjusted ? '. Worked out on the adjusted forecast; there is no separate check without the adjustment.' : ''}
                            </dd>
                          </div>
                        )}
                        {/* The usual miss, moved here from the page face
                            (2026-10-24): the past-misses card below
                            leaves it out (showShare), so it is said once. */}
                        {missShare != null && (
                          <div className="forecast-howmade-item">
                            <dt>Typical miss</dt>
                            <dd>
                              About {Math.round(missShare * 100)}% of the forecast: how far past forecasts for this product
                              {' '}were off, too high or too low, added up and divided by what was forecast
                              {missWindow ? `, over ${missWindow}` : ''}.
                            </dd>
                          </div>
                        )}
                        {storedParams.method === 'xgb_ma3_avg' && storedParams.components && (
                          <div className="forecast-howmade-item">
                            <dt>Components</dt>
                            <dd>
                              Trained model (XGBoost) {storedParams.components.xgb != null ? Math.round(storedParams.components.xgb).toLocaleString() : '—'}
                              {' + '}
                              3-month average (MA3) {storedParams.components.ma3 != null ? Math.round(storedParams.components.ma3).toLocaleString() : '—'}
                              {' '}pcs, averaged
                            </dd>
                          </div>
                        )}
                        {derivedForecast.confidenceLower != null && derivedForecast.confidenceUpper != null && (
                          <div className="forecast-howmade-item">
                            <dt>Most likely range</dt>
                            <dd>
                              {fmtPcs(derivedForecast.confidenceLower)}–{fmtPcs(derivedForecast.confidenceUpper)} pcs: the forecast
                              {bandZ != null ? ` ± ${bandZ} ×` : ' plus or minus a multiple of'} the model&apos;s error on past months (holdout root-mean-square error)
                              {bandLevel != null ? `, meant to cover about ${Math.round(bandLevel / 10)} in 10 months (a design target; tested on past months, it covered fewer)` : ''}.
                              {calendarAdjusted ? ' Worked out around the adjusted forecast; there is no separate range without the adjustment.' : ''}
                            </dd>
                          </div>
                        )}
                      </dl>
                      {/* The guard rejected the TSB / XGBoost value and MA3
                          was served instead (router.py). The raw code stays
                          in the tooltip; the chip restates it plainly. */}
                      {storedParams.backup_fired === true && (
                        <span className="forecast-fallback-chip">
                          <AlertTriangle size={13} aria-hidden="true" />
                          Served the 3-month average (MA3) as a fallback — {describeFallbackReason(storedParams.backup_reason)}
                        </span>
                      )}
                    </div>
                  )}

                  {testedAccuracy?.checked && (
                    <div className="forecast-details-section">
                      <ForecastErrorCard error={testedAccuracy.error} detailed showShare={false} />
                      {SHOW_ACCURACY_PCT && <AccuracyLevels accuracy={forecastResult?.accuracy} />}
                    </div>
                  )}
                  {testedAccuracy && !testedAccuracy.checked && (
                    <p className="forecast-accuracy-none">
                      {testedAccuracy.withheld || 'Not checked against sales: no forecast for this product was scored in the tested months.'}
                    </p>
                  )}
                  <div className="forecast-details-section">
                    <span className="forecast-howmade-title">Sales pattern, measured</span>
                    <SkuDemandPatternPanel
                      key={`pattern-details-${selectedSKU.code}`}
                      skuId={selectedSKU.code}
                      principal={principal}
                      variant="details"
                    />
                  </div>
                  <div className="forecast-details-section">
                    <span className="forecast-howmade-title">Top sellers</span>
                    <TierBasisLabel periods={tierAPeriods} />
                    {tierAPeriods?.Unilever && (
                      <p className="forecast-details-note">
                        Unilever&apos;s rule (Class A over the last 12 months, plus new products that are Class A over the
                        last 3) is a team decision.
                      </p>
                    )}
                  </div>
                </div>
              </details>
            )}
                </>
              )}
            </div>
          </div>
        )}
        {!isDelMonte && !selectedSKU && !listLoading && !listError && sourceSKUs.length === 0 && (
          <div className="forecast-empty-state">
            <div className="forecast-empty-icon">
              <Search size={28} strokeWidth={1.6} />
            </div>
            <h3 className="forecast-empty-title">
              {sourceSKUs.length === 0
                ? 'No ranked products for this principal'
                : 'Choose a product to see its forecast'}
            </h3>
            <p className="forecast-empty-body">
              {sourceSKUs.length === 0
                ? 'There are no ranked products for this principal yet, so there is nothing to forecast.'
                : 'Search by product name, code or brand above.'}
            </p>
          </div>
        )}

        {/* How close past forecasts were, company-wide (from the Dashboard,
            2026-11-06), under the product table and only while no product is
            picked: a product's own miss is in its "Show details". Drawn once
            the table has settled, so it never shows above it first. */}
        {showOverviewAccuracy && rangeIsOrdered && !listLoading && !listError && (planLoaded || sourceSKUs.length === 0) && (
          <section ref={accuracySectionRef} className="forecast-accuracy-overview" aria-label="How close the forecasts were">
            {overviewLoading && (
              <>
                <LoadingStatus>Loading how close past forecasts were…</LoadingStatus>
                <div className="chart-widget fc-card" aria-hidden="true">
                  <SkeletonLine width="16rem" height="1.1rem" />
                  <SkeletonLine width="22rem" height="0.8rem" />
                  <SkeletonChart variant="line" height={300} />
                </div>
              </>
            )}
            {overviewError && !overviewLoading && (
              <LoadError what="how close past forecasts were" message={overviewError} onRetry={() => setOverviewAttempt((n) => n + 1)} />
            )}
            {/* "Which way the forecast missed" (2026-11-25 redesign, after the
                mockup): each month's net miss as a share of that month's sales,
                from the served by_month rows (net_miss_pesos = forecast − actual). */}
            {overviewData && !overviewLoading && (() => {
              const months = (overviewData.by_month || [])
                .filter((m) => m.net_miss_pesos != null && m.actual_pesos > 0)
                .sort((a, b) => (a.period < b.period ? -1 : 1))
                .map((m) => ({ period: m.period, pct: (m.net_miss_pesos / m.actual_pesos) * 100 }));
              if (months.length === 0) {
                return <p className="forecast-list-sub">{overviewData.blocked_reason || 'No scored months in this range.'}</p>;
              }
              const above = months.filter((m) => m.pct > 0).length;
              // A round scale either side of 0, named at the left as in the
              // mockup (2026-11-29): the largest miss rounded up to a round step.
              const largest = Math.max(...months.map((m) => Math.abs(m.pct)));
              const scale = [5, 10, 20, 25, 50, 100].find((step) => step >= largest) ?? Math.ceil(largest / 100) * 100;
              const signed = (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(0)}%`;
              return (
                <div className="forecast-bias-card">
                  <h3 className="forecast-list-title">
                    Which way the forecast missed
                    <InfoTip
                      label="About this chart"
                      trigger={<><i className="dash-info-i" aria-hidden="true">i</i><span className="visually-hidden">About this chart</span></>}
                      triggerClassName="dash-info-btn"
                    >
                      Each month&apos;s forecasts against what sold, every scored product together, in pesos. Above the line the
                      forecast was higher than sales; below it, lower.
                    </InfoTip>
                  </h3>
                  <CardLede num={`${above} of ${months.length}`}>
                    months had the forecast above sales · {months.length - above} below{overviewData.label ? ` · ${overviewData.label}` : ''}
                  </CardLede>
                  <div className="forecast-bias-frame">
                    {/* Axis titles (AXIS_TITLE above): the bars are each month's
                        forecast against its sales, in %; the columns are months. */}
                    <span className="forecast-bias-title is-y" aria-hidden="true">Forecast vs sales (%)</span>
                    <span className="forecast-bias-title is-x" aria-hidden="true">Month</span>
                    <span className="forecast-bias-axis" style={{ top: 0 }} aria-hidden="true">+{scale}%</span>
                    <span className="forecast-bias-axis" style={{ top: '50%' }} aria-hidden="true">0</span>
                    <span className="forecast-bias-axis" style={{ top: '100%' }} aria-hidden="true">{'−'}{scale}%</span>
                    <div className="forecast-bias-plot" role="img" aria-label={months.map((m) => `${formatPeriod(m.period)} ${signed(m.pct)}`).join(', ')}>
                      {months.map((m, i) => {
                        const h = (Math.min(Math.abs(m.pct), scale) / scale) * 50;
                        const over = m.pct >= 0;
                        const [year, month] = m.period.split('-');
                        return (
                          <div key={m.period} className="forecast-bias-col">
                            <span className={`forecast-bias-bar ${over ? 'is-over' : 'is-under'}`} style={{ top: `${over ? 50 - h : 50}%`, height: `${h}%` }} />
                            <span className={`forecast-bias-val ${over ? 'is-over' : 'is-under'}`} style={{ top: `${over ? Math.max(0, 50 - h - 9) : Math.min(91, 50 + h + 1)}%` }}>
                              {signed(m.pct)}
                            </span>
                            <span className="forecast-bias-month">
                              {NUM_TO_MONTH[month] || month}
                              {(i === 0 || month === '01') && <span className="forecast-bias-year">{year}</span>}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <div className="forecast-bias-legend">
                    <span><i className="is-over" />Forecast above sales</span>
                    <span><i className="is-under" />Forecast below sales</span>
                    <button type="button" className="forecast-plan-link forecast-pill-link" onClick={() => openMissList('over')}>Products over-forecast several months in a row <ArrowRight size={13} aria-hidden="true" /></button>
                    <button type="button" className="forecast-plan-link forecast-pill-link" onClick={() => openMissList('category')}>Misses by category <ArrowRight size={13} aria-hidden="true" /></button>
                  </div>
                  <HowMeasured>
                    <p>Each bar is the month&apos;s forecast minus its actual sales, as a share of those sales, in pesos ({overviewData.company_total?.value != null ? `company-wide WAPE (weighted average percentage error) ${(overviewData.company_total.value * 100).toFixed(1)}%` : 'company-wide'}). A forecast above sales means stock was planned that did not sell.</p>
                  </HowMeasured>
                </div>
              );
            })()}
            {/* The mockup's two forecast-checking charts (2026-11-25 redesign),
                in their places; plain words only since 2026-11-29, as on the
                Dashboard's needs-data card. */}
            {overviewData && !overviewLoading && (
              <div className="forecast-needs-data">
                <NeedsDataCard
                  title="Forecast vs actual, every product-month"
                  shows="One dot per product and month, forecast against what sold, with a dashed line for a perfect forecast."
                  reason="Each product-month's forecast and sales are not in this page's data yet."
                />
                <NeedsDataCard
                  title="Error by class, forecast vs a simple guess"
                  shows="Each ABC class's WAPE beside the WAPE of a naive forecast, which carries each month's sales forward as the next month's."
                  reason="The simple guess's error is not in this page's data yet, by class or overall."
                />
              </div>
            )}
          </section>
        )}
        <ProductListModal
          isOpen={Boolean(missList)}
          onClose={() => setMissList(null)}
          loading={missList?.loading}
          error={missList?.error}
          rows={missList?.rows || []}
          {...(missList?.kind === 'category' ? {
            title: 'Forecast misses by category',
            lede: 'Which categories the forecast misses most',
            subtitle: [overviewData?.label, 'Unilever products with a scored forecast',
              overviewData?.pesos_basis ? `pesos at ${String(overviewData.pesos_basis).split(' (')[0]}` : null]
              .filter(Boolean).join(' · '),
            columns: CATEGORY_MISS_COLUMNS,
            firstColumnLabel: 'Category',
            footnote: 'Largest misses in pesos first. A category can be too high in some months and too low in others; '
              + `the net miss in pieces says which way it leaned overall. "${UNCATEGORISED_NAME}" is not a category, so it is listed last.`,
          } : {
            title: 'Products over-forecast several months in a row',
            lede: 'Where the forecast keeps overshooting',
            subtitle: [overviewData?.label, overRunRule].filter(Boolean).join(' · '),
            columns: OVER_RUN_COLUMNS,
            footnote: 'Largest surplus first. Click a product to open its forecast.',
            onOpenProduct: openFromMissList,
            openLabel: 'Open its forecast',
          })}
        />

        <NextTabLink />
      </div>
    </div>
  );
};

export default SKUForecast;
