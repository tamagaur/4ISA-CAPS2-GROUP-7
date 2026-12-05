// Reference Guide (/data-dictionary): the dashboard's data dictionary, what
// each figure means and how it is formed. Since 2026-11-30 (the adviser's
// consultation of 2026-11-29, ReferenceGuide-v2) one word is open at a time:
// a grouped word list with search, topic pills and "Most asked" chips on the
// left; the open word on the right, with its picture where one helps
// (ReferenceVisuals.jsx), the technical details folded, and the words before
// and after it. Content by Maica (94bc190); the
// layout redesigned 2026-10-18 after Audrey's mock-up: a header band, two
// notices, a search over every entry, category pills, and glossary rows
// whose definition is always visible and whose methodology opens on demand
// (a quick glossary for staff, the full method for reviewers).
//
// The entries below are the page's only content: Maica's definitions and
// methods (later edits dated beside each entry), split on 2026-10-26 into a
// plain "How it's computed" and a closed "Technical details" (her method
// text), with `caveat` as a short badge. Nothing on this page reads the principal, range or data mode:
// it explains them, so the top bar's principal switch is not shown here.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { getRecommendations } from '../api/recommendations';
import { Link } from 'react-router-dom';
import {
  AlertTriangle, ArrowLeft, ArrowRight, BarChart3, ChartLine, ClipboardCheck, Database, Info,
  Search, SearchX, Star, TrendingUp, X,
} from 'lucide-react';
import PageHeader from './ui/PageHeader';
import ReferencePicture from './ReferenceVisuals';
import { usePermissions } from '../permissions/context';
import { P } from '../permissions/keys';
import { OUT_OF_STOCK_NOT_COUNTED, NOT_CONFIRMED, TO_BE_CONFIRMED } from '../labels';
import { shortParagraphs } from '../utils/shortParagraphs';
import './DataDictionary.css';

// The order weights entry, filled from the stored plan's lp_model.weights (analytics/params.LP_WEIGHTS, written into
// lp_run.model by scripts/run_lp.py; "TEAM (asserted)", in no scribe note; analytics/optimization/lp.py stage 3).
// `weights` is null while the plan is read, and `failed` when it could not be: the entry then says where to see them.
const ORDER_WEIGHTS_TERM = 'Order weights';
const ORDER_WEIGHTS_ENTRY = { orderWeights: true, term: ORDER_WEIGHTS_TERM };
const pctOf = (v) => `${Math.round(Number(v) * 100)}%`;
function orderWeightsEntry(weights, failed = false, serviceLevelPct = null) {
  const has = weights && ['cost', 'service_level', 'storage'].every((k) => Number.isFinite(Number(weights[k])));
  const values = has
    ? `Purchase cost ${pctOf(weights.cost)}, need met ${pctOf(weights.service_level)} (the share of each product’s need `
      + `that is ordered, weighted by its sales value) and storage ${pctOf(weights.storage)}, as stored with the current plan.`
    : failed
      ? 'The current plan could not be read here, so its weights are not shown; the Reorder page shows them with the plan.'
      : 'Reading the weights from the current plan…';
  return {
    term: ORDER_WEIGHTS_TERM,
    caveat: 'Team setting, source not yet confirmed; costs not yet confirmed by SSM',
    definition: 'How the plan decides which products give way when the supplier allocation cannot cover every order.',
    plain: 'When the supplier can’t fill every order, the plan decides which products get less by weighing what they cost to buy, how much of each product’s need is met, and storage.',
    technical: `${values} These weights are a team setting; their source is not yet confirmed. They only matter when the allocation is short; with enough allocation every need is ordered in full. Storage has no effect today: every product carries the same placeholder storage cost per piece, so it cannot tell one product from another. The ${serviceLevelPct != null ? `${serviceLevelPct}% ` : ''}service level belongs to the safety stock, not to these weights. The procurement and storage costs behind them are ${NOT_CONFIRMED}.`,
  };
}

// The safety-stock and allocation entries, filled from the same stored plan's lp_model (2026-12-05, audit FE-6: the
// multiplier, the service level, the review and lead days and the allocation percentage were typed in here, so the guide
// could disagree with the plan). `model` is null while the plan is read; `failed` when it could not be.
const SAFETY_STOCK_TERM = 'Safety stock';
const SAFETY_STOCK_ENTRY = { fromPlan: 'safety', term: SAFETY_STOCK_TERM };
const ALLOCATION_TERM = 'Monthly supplier allocation';
const ALLOCATION_ENTRY = { fromPlan: 'allocation', term: ALLOCATION_TERM };
const planNumber = (v) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
const planText = (v) => String(Number(v.toFixed(2)));
const fromPlanNote = (failed, what) => (failed
  ? `The current plan could not be read here, so its ${what} are not shown; the Reorder page shows them with the plan.`
  : `Reading the ${what} from the current plan…`);
function safetyStockEntry(model, failed = false) {
  const z = planNumber(model?.z_score);
  const level = planNumber(model?.service_level_pct);
  const review = planNumber(model?.inputs?.review_days);
  const lead = planNumber(model?.inputs?.lead_days);
  const formula = z != null && level != null && review != null && lead != null
    ? `${planText(z)} (for a ${planText(level)}% service level) times the product’s daily demand variability times the square root of the review period plus the lead time, in pieces. The review period (weekly orders, ${planText(review)} business days) and lead time (${planText(lead)} business days), as stored with the current plan, are ${NOT_CONFIRMED}.`
    : `A multiplier set by the service level, times the product’s daily demand variability times the square root of the review period plus the lead time, in pieces. ${fromPlanNote(failed, 'service level, review period and lead time')}`;
  return {
    term: SAFETY_STOCK_TERM,
    caveat: 'Inputs not yet confirmed; method pending adviser confirmation',
    definition: 'Extra stock kept so a product does not run out if sales come in higher than forecast before the next delivery.',
    plain: 'The extra stock grows with how much a product’s sales swing, and with how long it takes to reorder and receive it.',
    technical: `${formula} Unilever has no daily sales, so its daily variability is worked out from monthly sales (the monthly variation divided by the square root of the average business days in a month), which assumes one day’s sales don’t affect the next: an assumption pending adviser confirmation.`,
  };
}
function allocationEntry(model, failed = false) {
  const pct = planNumber(model?.inputs?.allocation_pct);
  return {
    term: ALLOCATION_TERM,
    definition: 'The most pieces the plan may order from a principal in a month.',
    plain: 'A monthly ceiling on how much the plan may order from each principal, based on last year’s sales.',
    technical: `Last year’s sales in pieces times the allocation percentage${pct != null ? ` (${planText(pct)}% in the current plan)` : ''}, divided by 12, for each principal. The percentage is the rule SSM described in the September 2026 client meeting, with a minimum, a middle and a maximum level; which level applies is to be confirmed by SSM.${pct != null ? '' : ` ${fromPlanNote(failed, 'allocation percentage')}`}`,
  };
}

// In alphabetical order (Audrey, 2026-10-18), for the pills and the sections.
// Each section has its own one-line description (2026-10-26).
const sections = [
  { id: 'category-trends', label: 'Category Trends', icon: ChartLine, blurb: 'Which way each product category is heading, and how sure the trend is.' },
  { id: 'forecasts', label: 'Forecasts', icon: TrendingUp, blurb: 'How next month’s sales forecast is made, and how far to trust it.' },
  { id: 'reorder-planning', label: 'Reorder Planning', icon: ClipboardCheck, blurb: 'How the order plan decides what to order and how urgently.' },
  { id: 'sales-stock', label: 'Sales & Stock', icon: Database, blurb: 'What the sales, stock and purchases charts show, and how gaps are handled.' },
  { id: 'summary', label: 'Summary', icon: BarChart3, blurb: 'What each card at the top of the Dashboard measures.' },
  { id: 'top-products', label: 'Top Products', icon: Star, blurb: 'How products are ranked into top, middle and low sellers.' },
];

// Each entry (2026-10-26): `definition` (always visible), `plain` ("How it's
// computed": one or two sentences for SSM's purchasing staff, no formulas,
// model names or acronyms) and `technical` (closed "Technical details": the
// formulas, model names and figures, for reviewers). `caveat` is a short
// badge. Page names are the sidebar's. The words follow src/labels.js.
const entries = {
  'category-trends': [
    {
      // analytics/forecasting/category_trend.py (Theil–Sen, Mann–Kendall).
      term: 'Growing, Declining and No clear trend',
      definition: 'Which way a category’s revenue has been moving over the last two years.',
      plain: 'A straight trend line is drawn through the last 24 months of sales. Growing or Declining is shown only when the direction is unlikely to be chance; otherwise the category shows No clear trend.',
      technical: 'A Theil–Sen line through the last 24 months of revenue with data, starting at the category’s first sale. The direction counts as real only when a Mann–Kendall test gives p < 0.05. The line is extended 12 months as the projection; its likely range uses the slope’s 95% confidence bounds. A trend projection, not a validated forecast.',
    },
    {
      term: 'How sure is this trend?',
      definition: 'Whether a category’s direction is unlikely to be chance.',
      plain: 'Sure means the rise or fall has been steady enough to trust. Not sure means it could be normal ups and downs.',
      technical: 'Sure when the Mann–Kendall test gives p < 0.05; Not sure otherwise. Each category’s p-value is in Show details on the Category Trends page.',
    },
    {
      term: 'Projected change (% and ₱)',
      definition: 'How much the trend line’s next 12 months differ from its last 12 months.',
      plain: 'Shown only for Growing or Declining categories. The ₱ figure is the same comparison in pesos.',
      technical: 'The trend line’s total over the next 12 months minus its total over the last 12 months on the same line; the % divides that by the last-12-month total, so the % and the ₱ always agree. The range in brackets uses the slope’s 95% confidence bounds.',
    },
    {
      term: 'Small category',
      definition: 'A category that earned under 1% of the principal’s revenue over the last 12 months.',
      plain: 'A large % change on such a small base is a small amount of money, so the tag warns against over-reading it.',
      technical: 'The category’s revenue over the last 12 months ÷ the revenue of all the principal’s categories over the same months, under 1%.',
    },
    {
      term: 'Not yet categorised',
      definition: 'Products that could not be matched to a category safely and wait for SSM to confirm.',
      plain: 'They are not a category, so no chart ranks them or draws a trend for them. Their sales still count in every total.',
      technical: 'Stored as the category value “UNCLASSIFIED”. Category Trends lists their sales on a last row of its own, with no trend or projection.',
    },
    {
      term: 'Why some categories have no projection',
      definition: 'A category shows no projected change when it doesn’t have enough history, or when its trend line has reached zero.',
      plain: 'A category needs 12 months with sales, counted from its first sale, before its trend is projected. A category whose trend line has fallen to ₱0 has nothing to compare against, so it shows its direction but no change.',
      technical: 'At least 12 months with data from the first sale. No % (and no ₱) when the trend line’s total over the last 12 months is 0.',
    },
  ],
  forecasts: [
    {
      // analytics/forecasting/router.py (LIVE_MODEL, the history-length bins);
      // backend/routers/forecast.py (Unilever Tier A only).
      term: 'Forecast',
      caveat: 'Unilever top sellers only',
      definition: 'The number of pieces a top seller is expected to sell in the planning month. It is an estimate of what customers will buy, not a sales target.',
      plain: 'Each top seller’s own sales history is used to estimate next month. Products with a longer history use a more detailed method, and every forecast’s error in testing is checked against the average month-to-month change in the product’s sales before the test months.',
      technical: 'Made for Unilever’s top sellers (Class A) only; Del Monte’s sales have no product column, so it has no product forecasts. The model depends on how many months of sales the product has: under 3 months, a provisional trailing average; 3 to 11 months, a 3-month moving average (MA3); 12 to 23 months, TSB, a method for products that do not sell every month; 24 months or more, the average of a machine-learning model (XGBoost) and MA3. MA3 is the benchmark every model is scored against and the fallback when another cannot be used. On SSM’s data the other models tie with MA3; they are used because they draw on the product’s full history, not because they proved more accurate.',
    },
    {
      // scripts/run_baseline_forecast.py (_confidence_band, CONFIDENCE_Z =
      // analytics.params.FORECAST_INTERVAL_Z = 1.645).
      // "Meant to cover", not "will": 9 in 10 is what z = 1.645 is built for
      // (2026-10-22). Tested on past months the 90% band covered fewer months
      // than that (docs/MANUSCRIPT_CHANGES_2026-12-02.md section 9.4, measured
      // 2026-12-02), so the entry says so (2026-12-05, audit FC-1).
      term: 'Most likely between X and Y',
      definition: 'The range meant to cover actual sales in about 9 in 10 months; tested on past months, it covered fewer.',
      plain: 'The range is set by how far this product’s forecasts have missed on recent months: a product whose forecasts missed more gets a wider range.',
      technical: 'The forecast plus or minus 1.645 times the product’s own forecast error (RMSE) on its most recent months held back for testing, for the model actually used. The 9 in 10 is what the 1.645 multiplier is designed for; tested on past months, the range covered fewer months than that. It is an approximate band from a short test window. When that error cannot be measured, no band is drawn rather than an invented one.',
    },
    {
      // analytics/forecasting/diagnostic_metrics.py (mase, naive_scale);
      // analytics/params.MASE_GATE = 1.0; scripts/run_lp.py (candidate pool).
      // The order-plan cut-off is an open question to the adviser
      // (reports/ADVISER_QUESTIONS_SIRCG.md §3, no recorded decision).
      term: 'Suitable / Not yet suitable for ordering',
      caveat: 'Order-plan cut-off adopted by the team; not confirmed by SSM or the adviser',
      definition: 'Whether a product’s forecast is reliable enough for the order plan to use.',
      plain: 'Suitable means the forecast’s error in testing was below the average month-to-month change in the product’s sales before the test months. Only suitable products are put in the order plan.',
      technical: 'MASE (forecast error score): the average absolute error on the held-back months, divided by the average month-to-month change in the product’s real sales history. Below 1 means the forecast beats that simple guess (Suitable); 1 or more, Not yet suitable. Only products scoring below 1 go into the order plan; using this cut-off for that is a team decision, not confirmed by SSM or the adviser. It is computed on real months only, never on sample data.',
    },
    {
      // PagePieces.jsx ForecastVsActualCard; backend/marts.py POOLED_WAPE_RULE (2026-11-30).
      term: 'Test error (WAPE)',
      definition: 'How far the forecasts were from what sold in the tested months, as a share of the pieces sold. The tested months were held back from fitting the model.',
      plain: 'All the misses are added up, ignoring whether a forecast was too high or too low, and divided by the pieces sold. Lower is better. The SKU Forecast page sets it beside what repeating last month’s sales would have missed.',
      technical: 'WAPE = the sum of |forecast − actual| ÷ the sum of actual over the tested months; a month with net returns counts as 0 sold. Each tested month’s forecast was made from the months before it only. “Repeat last month” uses the month before’s sales as the forecast: the simple guess the error is compared with. Which model a product uses was picked from its whole history, tested months included, so this checks today’s model on past months; it can read better than a test run before those months happened.',
    },
    {
      // backend/other_models.py (_scores and overall; SKU Forecast model comparisons).
      term: 'Test error (MAPE)',
      definition: 'The average monthly forecast miss, as a share of each month’s sales, across the tested months.',
      plain: 'For each tested month, divide the absolute miss by sales, then average those percentages. Lower is better.',
      technical: 'MAPE = the mean of |forecast − actual| ÷ actual over the tested months. A month with zero net sales makes MAPE undefined for that product. Model comparisons include only products with a valid score for both models; each forecast uses only data available before its test month.',
    },
    {
      // SKUForecast.jsx productAccuracy (share_of_forecast); RangeCards.jsx
      // and analytics/forecasting/diagnostic_metrics.py (wape: sum|a-p| / sum|a|).
      term: 'Usually off by about X%',
      definition: 'How far a product’s past forecasts were from actual sales, as a percentage.',
      plain: 'Past forecasts are compared with what actually sold, month by month. The misses are added up and shown as a percentage: 0% is a perfect forecast, and lower is better.',
      technical: 'WAPE (weighted absolute percentage error): the sum of the gaps between forecast and actual sales (each gap counted as positive). In a selected product’s view on SKU Forecast it is divided by the total forecast over the months scored in the date range; on the company-wide accuracy card (SKU Forecast with no product picked, since 2026-11-06; it was on the Dashboard before), by the total actual sales, per product (weighted by sales) and for the company total, which is lower because misses on different products partly cancel out. On the card a month with more returns than sales counts as 0 sold, and its pooled figure covers every product scored in the range, so it covers more products than the card’s MAPE. Uses the forecasts as they were made at the time.',
    },
    {
      // SkuDemandPatternPanel.jsx CV_BAND_META; backend/routers/segment.py.
      term: 'How steady are sales? (Steady, Up and down, Very unpredictable)',
      definition: 'How much a product’s monthly sales swing around its average month.',
      plain: 'Steady: a typical month stays within about half of the average. Up and down: between half and the full average. Very unpredictable: more than that.',
      technical: 'The coefficient of variation (CV) of monthly pieces: under 0.5 is low volatility (Steady), 0.5 to under 1.0 medium (Up and down), 1.0 or more high (Very unpredictable).',
    },
    {
      // analytics/forecasting/calendar.py (calendar_factor), the wording of
      // utils/calendarAdjustment's CALENDAR_METHOD_FALLBACK; not yet signed
      // off (analytics.params.CALENDAR_FACTOR_SIGNED_OFF = False). Added
      // 2026-10-22 (Technical Adviser, 2 Oct 2026: no unexplained jargon;
      // methods awaiting sign-off flagged).
      term: 'Calendar adjustment',
      caveat: 'Team decision',
      definition: 'An adjustment for the time of year, applied to the stored forecast and shown beside it as ×factor.',
      plain: 'Each forecast is raised or lowered by how that month has usually sold compared with the months before it in earlier years. The SKU Forecast page and the order plan both use the adjusted figure; the page shows the figure before the adjustment in “Show details”.',
      technical: 'Computed for each product (since 2026-11-13): for every earlier year, the calendar month over the mean of the 3 months before it, for the product itself and for the typical product (the middle of every product that sold in all four months). The product’s own years count n / (n + 2) against the typical product’s; the result is moved halfway toward no change. December takes last December’s typical-product dip in full when last December was a dip. A month with no earlier year on record is left as it is; only months before the forecast month are read. It was the company total until 2026-11-13, which a few large products could move against most products (March 2024).',
    },
  ],
  'reorder-planning': [
    {
      // backend/stock_status.py; labels.js STOCK_STATUS_LABEL; PagePieces.jsx StatusRulesCard (2026-11-30).
      term: 'Stock labels: Could run out, Running low, Stocked enough',
      definition: 'Each label compares a product’s stock on hand with its own safety stock and target stock.',
      plain: 'Could run out: below safety stock. Running low: at or above safety stock, below target stock. Stocked enough: at or above target stock. The Reorder page shows the same rules under Critical, Urgent and Planned.',
      technical: 'Could run out: on hand < safety stock. Running low: safety stock ≤ on hand < target stock. Stocked enough: on hand ≥ target stock. No target stock: the product is not in this month’s plan, so there is nothing to compare with. Not in stock count: missing from the latest count. The ABC page judges the latest count; the Reorder page judges the count that opens the plan, and reads a Unilever product missing from it as 0 on hand.',
      where: { label: 'ABC Classification', to: '/abc', perm: P.ABC_VIEW },
    },
    {
      // backend/stock_status.py; utils/urgency.js (the pills' hover text).
      term: 'CRITICAL, URGENT, PLANNED and NO DATA',
      definition: 'How pressing each suggested order is.',
      plain: 'CRITICAL: below safety stock, order now. URGENT: below target stock, order soon. PLANNED: at or above target stock, can wait. NO DATA: no usable pack size for this product, so its stock can’t be read.',
      technical: 'CRITICAL: stock is below the product’s safety stock. URGENT: stock is at or above safety stock but below the target stock. PLANNED: stock is at or above the target stock. NO DATA: the stock row has no pack size to turn cases into pieces. Stock is the count that opens the planning month, in pieces (cases × pack size + loose pieces).',
    },
    // scripts/run_lp.py (_sigma_d_for_product, safety_stock_for): the figures from the stored plan, safetyStockEntry.
    SAFETY_STOCK_ENTRY,
    {
      // analytics/optimization/lp.py (target_stock: T_i = w_i x (R + L) / 5 + SS_i).
      term: 'Target stock',
      definition: 'The stock a product should still hold at the end of the month, after that month’s sales.',
      plain: 'Enough stock to cover the sales expected before the next delivery arrives, plus the safety stock.',
      technical: 'The weekly forecast times (review days plus lead days) divided by 5, plus the safety stock: the sales expected before the next delivery arrives, plus the safety buffer. In pieces.',
    },
    {
      // backend/stock_status.py, analytics/optimization/lp.py: the plan
      // orders up to target stock; no reorder-point trigger is computed.
      term: 'Reorder point (ROP)',
      definition: 'The stock level at which a product should be reordered.',
      plain: 'The plan is made once a month, so instead of a separate reorder level, each product’s order covers the month’s forecast and brings it back to its target stock by the end of the month. Below target stock it is marked URGENT; below safety stock, CRITICAL.',
      technical: 'This dashboard plans once a month rather than reordering whenever stock falls to a set level, so it does not compute a separate reorder point: each product orders the month’s forecast plus its target stock, minus its stock on hand, instead. The database column named “rop” holds that target stock. A product below its target stock is marked Urgent, and below its safety stock Critical.',
    },
    {
      // analytics/optimization/lp.py (need_i, the three layers, stage 1).
      term: 'Suggested order',
      definition: 'How many pieces to order for the month: one quantity per product. Nothing in the system divides it into weekly purchase orders.',
      plain: 'Enough to cover next month’s expected sales and bring stock back up to the target, minus what is already on hand. If the supplier’s allocation is short, the extra buffer is cut first and this month’s expected sales last.',
      technical: 'The need is the month’s forecast plus the target stock, minus the stock on hand, and never below zero, so an overstocked product orders nothing. The plan orders the whole need when the supplier allocation allows. When it does not, it cuts in this order: the rest of the target first, then the safety stock, and this month’s expected sales last.',
    },
    {
      // analytics/optimization/lp.py (solved in stages, PuLP);
      // scripts/run_lp.py (candidate pool: Class A, status ok, MASE < 1).
      term: 'Order plan optimizer (LP)',
      caveat: 'Product cut-off adopted by the team; not confirmed by SSM or the adviser',
      definition: 'The calculation that turns forecasts, stock on hand and the supplier allocation into the suggested orders.',
      plain: 'It works out how much of each top seller to order so stock gets back to its target, without going over what the supplier will allow.',
      technical: 'A linear program (LP), a standard method for choosing quantities within limits. It orders each product the month’s forecast plus its target stock, minus the stock on hand. If the supplier allocation cannot cover every order, SSM’s 3-week stock rule and then the order weights decide which products are cut. Only Class A products whose forecast test error is below the average month-to-month change in their sales before the test months are planned (that cut-off is a team decision, not confirmed by SSM or the adviser). Quantities are in pieces.',
    },
    // The weights come from the stored plan (GET /recommendations lp_model.weights), as on the Reorder page: never typed
    // in here (2026-11-13; this entry said "45 / 35 / 20" and "Cost 45%, need met 35%" as literals). orderWeightsEntry
    // fills it in once the plan is read.
    ORDER_WEIGHTS_ENTRY,
    // analytics/allocation.monthly_allocation; scripts/run_lp.py (allocation_ceilings): the percentage from the stored
    // plan, allocationEntry.
    ALLOCATION_ENTRY,
    {
      // backend/stock_status.py (COUNT_OMITS_ZERO_STOCK); scripts/run_lp.py
      // (stock on hand: no row counts as 0).
      term: OUT_OF_STOCK_NOT_COUNTED,
      definition: 'A planned product that does not appear in the stock count that opens the plan, so it is treated as 0 on hand.',
      plain: 'Unilever’s stock files never list a product with zero stock, so a missing product is most likely out of stock. Nobody counted that 0, which is why it says “not counted”: a product counted at 0 is just “Out of stock”. For Del Monte, a missing product says nothing about its stock, so it is shown as no data.',
      technical: 'The plan reads a missing Unilever product as 0 pieces on hand, so it is usually CRITICAL. The Reorder Recommendations page marks it “Out of stock: not in the [day] count (counted as 0)” and lists it first under Act now. On the Act Now card it is “Out of stock”: the first tile when it is in the plan (order ready, do first), the third when it is not (manual order). Each product is counted once.',
    },
    {
      // SKUForecast.jsx (togglePinSKU, PINNED_FILTER, planRows): browser
      // localStorage only.
      term: 'Pinned',
      // No "Where you see it" link (2026-11-30): SKU Forecast no longer shows
      // pins since its 2026-11-25 redesign, though this entry describes them.
      where: null,
      definition: 'A product you marked on the SKU Forecast page so it is easy to find again.',
      plain: 'On the SKU Forecast page, pinned products have their own “Pinned products” list at the top of the search suggestions, come first in the “Products in the current order plan” table, and “Show: Pinned” lists only them. Pin or unpin with the pin button on a product, in the search list or at the start of a table row.',
      technical: 'Pins are saved in this web browser only, not on the server: they don’t follow you to another computer, and people who share a browser share the same pins. They stay after you sign out.',
    },
  ],
  summary: [
    {
      // DashboardPieces.jsx HowFastCard (GET /dashboard pieces_series), 2026-11-30.
      term: 'Weeks of cover (pieces)',
      caveat: 'Unilever’s stock and sales come from different places',
      definition: 'How many weeks the stock on hand would last at this month’s rate of sales, in pieces.',
      plain: 'The stock counted at the end of the month, divided by the pieces sold in an average week of that month. Above SSM’s 3-week rule there is more stock than the rule asks; below it, less.',
      technical: 'Weeks of cover = stock on hand (pieces) ÷ pieces sold per week, where pieces sold per week = the month’s net pieces sold ÷ the weeks in that month. It is a speed, not an amount: it changes when sales speed up even if the stock stays the same. A stock count flagged unusual is drawn but never used as the headline. Unilever’s stock is the Ilocos Sur warehouse count and its sales are La Union’s; that the two match has not been checked.',
    },
    {
      // DashboardPieces.jsx HowFastCard, the turnover box (2026-11-30).
      term: 'Turnover',
      definition: 'How many times the stock sold through in a month.',
      plain: 'Higher means the stock moves faster. It needs the stock counts at the end of the month and of the month before.',
      technical: 'Turnover = the month’s pieces sold ÷ average stock on hand, where average stock on hand = (the count at the end of the month before + the count at the end of this month) ÷ 2.',
    },
    {
      // backend/dashboard_pieces.plan_gaps (D3, the mockup's default, Kelvin 2026-11-30, pending Audrey).
      term: 'More than needed (proposed)',
      caveat: 'A proposed label, pending the team’s confirmation',
      definition: 'Stock on hand above what the plan needs for the month: this month’s forecast plus the target stock.',
      plain: 'Those extra pieces tie up money until they sell. Below target stock a product is running low; below safety stock it could run out.',
      technical: 'More than needed = stock on hand − (this month’s forecast + target stock), counted only when above zero, product by product, for the products in the current plan. Its value is those pieces at the last purchase price, an estimate: SSM has not confirmed a cost per piece.',
    },
    {
      // backend/dashboard_pieces.shelf_life_risk (2026-11-30): grouping by category, the team's assumption.
      term: 'Could the extra stock spoil? (shelf life)',
      caveat: 'Grouping by category is a team assumption; SSM has not sent shelf lives',
      definition: 'The plan’s products holding more than SSM’s 3-week rule, split by whether their goods expire.',
      plain: 'Food products (condiments, cooking aids, dressings, beverages) can expire, so a lot of extra stock there is watched first. Household and personal-care products keep, so extra stock there ties up money but rarely spoils.',
      technical: 'Weeks of cover per product = stock on hand ÷ (this month’s forecast ÷ weeks in a month). Pieces above the rule = stock on hand minus 3 weeks of that forecast. SSM sends no spoilage figure per product, so the food group is the team’s grouping by category (Condiments, Cooking Aids, Dressings, Scratch Cooking Aids, Mini Meals, Other Foods, Other Nutrition, Beverages), pending SSM’s shelf-life list.',
    },
    {
      term: 'Annual sales and allocation',
      definition: 'Calendar-year sales so far, next to that year’s supplier-allocation reference based on the previous year’s sales.',
      // The levels are the card's own, served as allocation_levels by GET /dashboard (2026-12-05, audit FE-6: no longer typed in).
      plain: 'Each year’s allocation comes from the previous calendar year’s sales times the level you choose from those the card lists. The card labels both years.',
      technical: 'The target is the prior calendar year’s sales multiplied by the selected level (SSM’s minimum, middle or maximum). The pace compares average monthly sales so far with that level’s monthly amount. Year-to-date sales are compared with the same months in the prior year; if the months on record differ, the page marks the comparison as not like-for-like. Years are calendar years.',
    },
    {
      term: 'Inventory value',
      definition: 'The value of stock in the latest available count on or before the selected date range ends.',
      plain: 'The stock counted, valued at what SSM last paid for each product.',
      technical: 'Stock is valued using each product’s last purchase price. This is a stock snapshot, not the value of purchases or sales during the selected range.',
    },
    {
      term: 'Weeks of stock (Stock cover card)',
      caveat: 'Provisional for Unilever',
      // The count month's own sales since D2 (backend/routers/dashboard.py cover_at, 2026-12-02); updated 2026-12-05,
      // audit UI-6: this entry still described the 12-month average in pesos.
      definition: 'An estimate of how long the counted stock would last at the sales rate of the count’s own month.',
      plain: 'The counted stock is compared with that month’s weekly sales, and with SSM’s 3-week rule.',
      technical: 'Unilever: pieces in stock ÷ pieces sold per week in the count’s month (its pieces sold ÷ (its days ÷ 7)); both sides are in pieces, so no price enters it. Del Monte has no pack size, so its figure is in pesos: stock at last purchase price ÷ sales at selling price, which reads lower than one price basis would. A month with no sales recorded has no figure. Unilever’s figure is marked provisional because its stock and sales sources do not yet have a confirmed location match.',
    },
    {
      term: 'Could run out (Below safety stock card)',
      definition: 'Top sellers whose counted stock is below their safety stock.',
      plain: 'Only products with both a stock count and a safety stock can be checked, so the total is not a count of every product.',
      technical: 'The plan’s safety stock against the latest stock count. A planned product missing from the count is left out here; the Reorder Recommendations page reads it as 0 on hand, so its CRITICAL count can be higher.',
    },
    {
      term: 'Reorder Recommendations',
      definition: 'Products in the current plan grouped by stock status and suggested quantity.',
      plain: 'Below Target Stock means stock is below the plan target; Other Planned Orders are not flagged below target (some stock status may be unavailable); Zero Suggested Quantity means the plan quantity is 0.',
      technical: 'The current reorder-plan cycle groups products as below target stock, other open plan orders not flagged below target, or zero suggested quantity. Other open rows can lack rankable stock data. These plan groupings are separate from the number of products below safety stock.',
    },
  ],
  'sales-stock': [
    {
      term: 'Sales',
      definition: 'Recorded sales value for the selected principal and period, shown in pesos.',
      plain: 'The selling value recorded in SSM’s sales files. Totals and comparisons count only the months that have sales on record.',
      technical: 'Sales use the source’s recorded selling values. The comparison and range totals only cover months with sales on record; gaps are not silently treated alike for both principals (see Missing months).',
    },
    {
      term: 'Stock on hand',
      definition: 'The value of stock recorded in an inventory count for a month.',
      plain: 'The value of the stock counted for the month, at what SSM last paid for each product.',
      technical: 'The chart labels stock by its count date when available. Del Monte’s records may identify only the count month, not the exact day. Inventory value uses last purchase price; this is not a unit count.',
    },
    {
      term: 'Purchases received',
      caveat: 'May be estimated',
      definition: 'The value of recorded stock receipts for a month, shown in the Purchases view.',
      plain: 'What arrived in the month. Where SSM’s purchase records are missing, it is estimated from the stock counts and sales, and the chart marks it as estimated.',
      technical: 'The estimate is the closing count minus the opening count plus the month’s sales. Estimated receipts are never a summary card figure.',
    },
    {
      term: 'Returns',
      definition: 'The value of returns present in the source records.',
      plain: 'Only returns recorded in SSM’s files are shown; missing returns are never estimated.',
      technical: 'The Returns view uses recorded returns only. It does not fill missing return data with an estimate.',
    },
    {
      term: 'Annual sales',
      definition: 'Sales for each year, January to December.',
      plain: 'Each bar is one year’s total sales. A year with only some months on record is labelled with those months.',
      technical: 'Years are calendar years, the same as on the Annual sales and allocation card. With sample data on, sample-data months are hatched and are not presented as real results.',
    },
    {
      term: 'Missing months and estimates',
      caveat: 'Means different things per principal',
      definition: 'A missing data point can mean different things depending on the source.',
      plain: 'For Unilever, a month without a sales row is zero sales. For Del Monte, a missing category month means the data was not collected, not that sales were zero.',
      technical: 'Sample data, when it is on, is labelled; it does not feed the summary cards, forecasts, ABC classes, or the real order plan.',
    },
    {
      // The Summary's "Weeks of cover" card (DashboardPieces.jsx), in pieces. Updated 2026-12-05, audit UI-6: this entry
      // described the pesos bars of Charts.jsx, off the Dashboard since 2026-12-03.
      term: 'Weeks of cover (month by month)',
      definition: 'How many weeks each month’s closing stock would last at that month’s own sales rate, in pieces.',
      plain: 'Each month’s stock on hand is divided by that month’s pieces sold per week. Months above SSM’s 3-week rule sit in the band marked “money tied up”, months below it in the band marked “could run out”.',
      technical: 'Weeks of cover = stock on hand at month end ÷ pieces sold per week, where weekly sales = the month’s pieces sold ÷ (days in that month ÷ 7): SSM’s rule as applied to past months, from actual sales (the plan’s rule uses the forecast instead). Unilever only, both sides in pieces. A month with no stock count or no sales recorded has no point, and a count flagged unusual is marked grey.',
    },
    {
      term: 'SSM’s 3-week rule',
      definition: 'SSM’s practice of keeping about 3 weeks of sales in stock.',
      plain: 'The Dashboard compares stock with this rule so overstock and shortfalls stand out. The order plan sets its own level for each product instead (see Target stock).',
      technical: 'The rule is set at 3 weeks of sales. The Dashboard’s “plan vs SSM’s 3-week rule” card compares how much stock each would hold across the planned products.',
    },
    {
      term: 'Sample data',
      definition: 'Generated figures for months SSM has no data for, shown only when “Include sample data” is on.',
      plain: 'They fill 2021–22 and other gaps so the charts can be shown in full. They are always marked, and never used for the summary cards, forecasts, top-seller ranking or the real order plan.',
      technical: 'Kept apart from SSM’s own data. Four kinds, never mixed: copied from a real month, filled between two real months, carried across Del Monte’s January 2025 category change, and back-cast before 2023. No accuracy figures are worked out for sample data.',
    },
  ],
  'top-products': [
    {
      term: 'ABC classification',
      definition: 'A ranking that groups products into top, middle and low sellers by their share of recorded revenue.',
      plain: 'Products are sorted from highest to lowest revenue. Those making up the first 80% of revenue are top sellers, the next 15% middle sellers, and the rest low sellers.',
      technical: 'Items are sorted from highest to lowest revenue and assigned using cumulative revenue share: Class A through 80%, Class B from 80% to 95%, and Class C from 95% onward. These are ranking cutoffs, not a promise that a fixed number of items falls into each class.',
    },
    {
      term: 'Top, middle and low sellers (Class A / B / C)',
      caveat: TO_BE_CONFIRMED,
      definition: 'The three groups of the ABC ranking: top sellers (Class A), middle sellers (Class B) and low sellers (Class C).',
      plain: 'Top sellers bring in most of the revenue, and only they get forecasts and order plans. Middle and low sellers are watched on the Dashboard only.',
      technical: 'Unilever uses Class A over the latest 12 months, plus products first sold within 12 months that are Class A over the latest three months. This basis is to be confirmed. Del Monte remains classified on the single-month basis; its ranked items are categories, not individual products.',
    },
    {
      term: 'Classification period',
      definition: 'The month the ABC classes were calculated up to: for Unilever, the last of the 12 months ranked; for Del Monte, the one month ranked.',
      plain: 'The month the classes were worked out up to. Unilever’s are based on the 12 months ending then, Del Monte’s on that month alone. It can differ from the Dashboard’s date range.',
      technical: 'The classification period is shown separately from the dashboard’s selected sales range because a saved ABC run may be for a different period. A Unilever product not ranked in the latest run is shown as C with “no sales in the last 12 months”, and its last class on hover; a Del Monte category keeps its last class, shown faded with that month.',
    },
    {
      term: 'Revenue share and cumulative share',
      definition: 'Revenue share is one item’s portion of total ranked revenue; cumulative share is the running total down the revenue ranking.',
      plain: 'These shares set the classes. They describe past revenue, not a forecast, a stock risk or an order quantity.',
      technical: 'Share = the item’s revenue ÷ total ranked revenue; cumulative share is the running sum from the top of the ranking. A month where returns exceeded sales counts as 0.',
    },
  ],
};

const ALL = 'all';
const keyOf = (sectionId, term) => `${sectionId}:${term}`;
const norm = (text) => String(text || '').toLocaleLowerCase();

// The text with each occurrence of the query marked (case-insensitive).
function Highlight({ text, query }) {
  if (!query) return text;
  const lower = norm(text);
  const parts = [];
  let from = 0;
  let at = lower.indexOf(query, from);
  while (at !== -1) {
    if (at > from) parts.push(text.slice(from, at));
    parts.push(<mark key={at}>{text.slice(at, at + query.length)}</mark>);
    from = at + query.length;
    at = lower.indexOf(query, from);
  }
  if (from < text.length) parts.push(text.slice(from));
  return <>{parts}</>;
}

// Where each topic's words appear (2026-11-30, the mockup's "Where you see
// it" link): the page the section's own blurb is about. An entry can name
// another page with `where`, or none with `where: null`.
const WHERE = {
  'category-trends': { label: 'Category Trends', to: '/category-trends', perm: P.CATEGORY_TRENDS_VIEW },
  forecasts: { label: 'SKU Forecast', to: '/forecast', perm: P.FORECAST_VIEW },
  'reorder-planning': { label: 'Reorder Recommendations', to: '/reorder', perm: P.LP_VIEW },
  'sales-stock': { label: 'Dashboard', to: '/', perm: P.DASHBOARD_VIEW },
  summary: { label: 'Dashboard', to: '/', perm: P.DASHBOARD_VIEW },
  'top-products': { label: 'ABC Classification', to: '/abc', perm: P.ABC_VIEW },
};

// The words people ask about most (the mockup's "Most asked" chips, 2026-11-30), with a short name for the chip.
const MOST_ASKED = ['Safety stock', 'Target stock', 'Stock labels: Could run out, Running low, Stocked enough', 'Forecast',
  'Weeks of cover (pieces)', 'ABC classification'];
const CHIP_NAME = {
  'Stock labels: Could run out, Running low, Stocked enough': 'Stock labels',
  'Weeks of cover (pieces)': 'Weeks of cover',
};

// What a search finds in an entry: the term, its meaning or caveat, the plain method, or the technical text (which
// then opens the technical details).
const matchOf = (entry, q) => {
  if (!q) return { hit: true, techHit: false };
  const head = [entry.term, entry.definition, entry.caveat].some((t) => norm(t).includes(q));
  const techHit = norm(entry.technical).includes(q);
  return { hit: head || techHit || norm(entry.plain).includes(q), techHit };
};

// One word, open (2026-11-30, ReferenceGuide-v2): what it means, how it is worked out, a picture where one helps
// (rules only; the pages hold the real figures), what to keep in mind, the technical details folded, and the words
// before and after it in the list as filtered.
function WordDetail({ word, query, techHit, where, canOpen, prev, next, onPick }) {
  const { entry, id, label } = word;
  return (
    <article className="dict-word" aria-labelledby="dict-word-title">
      <div className="dict-word-head">
        <span className={`dict-tag is-${id}`}>{label}</span>
        <h2 id="dict-word-title" className="dict-word-term"><Highlight text={entry.term} query={query} /></h2>
        {where && (canOpen ? (
          <Link className="dict-card-where" to={where.to}>Seen on {where.label} <ArrowRight size={13} aria-hidden="true" /></Link>
        ) : (
          <span className="dict-card-where is-static">Seen on {where.label}</span>
        ))}
      </div>
      <p className="dict-word-def"><Highlight text={entry.definition} query={query} /></p>
      <div className="dict-word-box">
        <span className="dict-word-box-label">How it&apos;s worked out</span>
        <p><Highlight text={entry.plain} query={query} /></p>
      </div>
      <ReferencePicture term={entry.term} />
      {entry.caveat && (
        <p className="dict-card-note">
          <AlertTriangle size={13} aria-hidden="true" />
          <span>Keep in mind: <Highlight text={entry.caveat} query={query} /></span>
        </p>
      )}
      <details className="dict-tech" key={techHit ? 'hit' : 'closed'} open={techHit || undefined}>
        <summary>Technical details</summary>
        {shortParagraphs(entry.technical).map((part, i) => (
          <p key={i}><Highlight text={part} query={query} /></p>
        ))}
      </details>
      <nav className="dict-word-nav" aria-label="The words before and after">
        {prev ? (
          <button type="button" className="dict-word-step" onClick={() => onPick(prev)}>
            <ArrowLeft size={14} aria-hidden="true" /> <span>{prev.entry.term}</span>
          </button>
        ) : <span />}
        {next ? (
          <button type="button" className="dict-word-step is-next" onClick={() => onPick(next)}>
            <span>{next.entry.term}</span> <ArrowRight size={14} aria-hidden="true" />
          </button>
        ) : <span />}
      </nav>
    </article>
  );
}

const DataDictionary = () => {
  const { hasPermission } = usePermissions();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(ALL);
  // The open word's key; when it is filtered out, the first word shown opens instead.
  const [picked, setPicked] = useState(null);
  const searchRef = useRef(null);
  const detailRef = useRef(null);
  const q = norm(query.trim());

  // The order weights, safety-stock inputs and allocation percentage, from the stored plan (as the Reorder page reads
  // them), never typed in here.
  const [lpModel, setLpModel] = useState({ model: null, failed: false });
  useEffect(() => {
    let cancelled = false;
    getRecommendations({ principal: 'unilever', cycle: 'current' })
      .then((res) => { if (!cancelled) setLpModel({ model: res?.lp_model || null, failed: !res?.lp_model }); })
      .catch(() => { if (!cancelled) setLpModel({ model: null, failed: true }); });
    return () => { cancelled = true; };
  }, []);
  const liveEntries = useMemo(() => {
    const { model, failed } = lpModel;
    const fill = (entry) => {
      if (entry.orderWeights) return orderWeightsEntry(model?.weights || null, failed || (model != null && !model.weights), model?.service_level_pct ?? null);
      if (entry.fromPlan === 'safety') return safetyStockEntry(model, failed);
      if (entry.fromPlan === 'allocation') return allocationEntry(model, failed);
      return entry;
    };
    return Object.fromEntries(Object.entries(entries).map(([id, list]) => [id, list.map(fill)]));
  }, [lpModel]);

  // The search bar and pills stay where they are on screen when a topic or the search changes the list under them
  // (Audrey: clicking Top Products made the page jump): the toolbar's position is noted before the change and the
  // scroll corrected after it.
  const toolbarRef = useRef(null);
  const anchorRef = useRef(null);
  const holdToolbar = () => {
    anchorRef.current = toolbarRef.current?.getBoundingClientRect().top ?? null;
  };
  useLayoutEffect(() => {
    const before = anchorRef.current;
    anchorRef.current = null;
    if (before == null || !toolbarRef.current) return;
    const scroller = toolbarRef.current.closest('.main-content');
    const shift = toolbarRef.current.getBoundingClientRect().top - before;
    if (scroller && Math.abs(shift) > 0.5) scroller.scrollTop += shift;
  }, [category, q]);
  const pickCategory = (id) => {
    holdToolbar();
    setCategory(id);
  };
  const search = (text) => {
    holdToolbar();
    setQuery(text);
  };
  const clearSearch = () => {
    search('');
    searchRef.current?.focus();
  };

  const words = useMemo(
    () => sections.flatMap(({ id, label }) => liveEntries[id].map((entry) => ({ id, label, entry, key: keyOf(id, entry.term) }))),
    [liveEntries]
  );
  const shownWords = useMemo(
    () => words.map((w) => ({ ...w, ...matchOf(w.entry, q) })).filter((w) => w.hit && (category === ALL || category === w.id)),
    [words, q, category]
  );
  const found = useMemo(() => words.filter((w) => matchOf(w.entry, q).hit).length, [words, q]);
  const asked = MOST_ASKED.map((t) => words.find((w) => w.entry.term === t)).filter(Boolean);
  // Nothing picked, no search, every topic: the first most-asked word opens, not the first topic's first word.
  const opening = !q && category === ALL && asked[0] ? shownWords.find((w) => w.key === asked[0].key) : null;
  const current = shownWords.find((w) => w.key === picked) || opening || shownWords[0] || null;
  const at = current ? shownWords.indexOf(current) : -1;
  const prev = at > 0 ? shownWords[at - 1] : null;
  const next = at >= 0 && at < shownWords.length - 1 ? shownWords[at + 1] : null;
  const pick = (w) => {
    setPicked(w.key);
    // On a narrow screen the word opens under the list: bring it into view.
    if (typeof window !== 'undefined' && window.matchMedia?.('(max-width: 900px)').matches) {
      requestAnimationFrame(() => detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  };
  const askFor = (w) => {
    if (q) search('');
    if (category !== ALL && category !== w.id) pickCategory(ALL);
    pick(w);
  };

  const sectionOf = (id) => sections.find((s) => s.id === id);
  const statusText = q
    ? `${shownWords.length} of ${words.length} words match “${query.trim()}”${category !== ALL ? ` in ${sectionOf(category).label}` : ''}`
    : category !== ALL
      ? `${sectionOf(category).label}: ${sectionOf(category).blurb} ${shownWords.length} ${shownWords.length === 1 ? 'word' : 'words'}.`
      : `${words.length} words`;
  const where = current ? (current.entry.where === undefined ? WHERE[current.id] : current.entry.where) : null;

  return (
    <main className="data-dictionary-page">
      <PageHeader
        title="Reference"
        accent="Guide"
        subtitle="Every figure on the pages, in plain words. Pick a word to see what it means and how it is worked out."
      />
      <p className="dict-note">
        <Info size={15} aria-hidden="true" />
        <span>
          Figures depend on the selected principal, date range, and whether sample data is on. Where data is unavailable or a
          basis is still provisional, the dashboard labels the limitation rather than treating it as a measured value.
        </span>
      </p>

      <div className="dict-toolbar" ref={toolbarRef}>
        <label className="dict-search">
          <Search size={15} aria-hidden="true" />
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape' && query) { e.preventDefault(); search(''); } }}
            placeholder="Search a word, e.g. safety stock"
            aria-label="Search the reference guide"
          />
          {query && (
            <button type="button" className="dict-search-clear" onClick={clearSearch} aria-label="Clear search">
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </label>
        <div className="dict-asked" role="group" aria-label="Most asked">
          <span className="dict-asked-label">Most asked</span>
          {asked.map((w) => (
            <button
              key={w.key}
              type="button"
              className={`dict-chip${current?.key === w.key ? ' is-active' : ''}`}
              aria-pressed={current?.key === w.key}
              onClick={() => askFor(w)}
            >
              {CHIP_NAME[w.entry.term] || w.entry.term}
            </button>
          ))}
        </div>
        <div className="dict-pills" role="group" aria-label="Topics">
          {[{ id: ALL, label: 'All' }, ...sections].map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className={`dict-pill${category === id ? ' is-active' : ''}`}
              aria-pressed={category === id}
              onClick={() => pickCategory(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="dict-status" role="status"><span>{statusText}</span></div>

      <div className="dict-results">
      {shownWords.length === 0 ? (
        <div className="dict-empty ui-card">
          <SearchX size={28} aria-hidden="true" />
          <h3>No word matches “{query.trim()}”{category !== ALL ? ` in ${sectionOf(category).label}` : ''}</h3>
          <p>Try a shorter word, such as “stock”, “ABC” or “sales”.</p>
          <div className="dict-empty-actions">
            {category !== ALL && found > 0 && (
              <button type="button" className="btn btn-secondary" onClick={() => pickCategory(ALL)}>
                Show {found} {found === 1 ? 'match' : 'matches'} in all topics
              </button>
            )}
            <button type="button" className="btn btn-primary" onClick={clearSearch}>Clear search</button>
          </div>
        </div>
      ) : (
        <div className="dict-split">
          {/* The word list, grouped by topic in the pills' order; the open word is marked. */}
          <nav className="dict-list" aria-label="Words">
            {sections.filter(({ id }) => shownWords.some((w) => w.id === id)).map(({ id, label }) => (
              <div key={id} className="dict-list-group">
                <span className="dict-list-title">{label}</span>
                <ul>
                  {shownWords.filter((w) => w.id === id).map((w) => (
                    <li key={w.key}>
                      <button
                        type="button"
                        className={`dict-list-item${current?.key === w.key ? ' is-active' : ''}`}
                        aria-current={current?.key === w.key ? 'true' : undefined}
                        onClick={() => pick(w)}
                      >
                        <Highlight text={w.entry.term} query={q} />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
          {/* Keyed on the word, so opening another plays the entrance again. */}
          <div className="dict-detail" ref={detailRef} key={current.key}>
            <WordDetail
              word={current}
              query={q}
              techHit={Boolean(q) && current.techHit}
              where={where}
              canOpen={Boolean(where) && hasPermission(where.perm)}
              prev={prev}
              next={next}
              onPick={pick}
            />
          </div>
        </div>
      )}
      </div>
    </main>
  );
};

export default DataDictionary;
