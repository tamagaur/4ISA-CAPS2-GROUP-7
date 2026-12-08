// frontend/src/utils/reorderView.js — what the Reorder page lists and offers
// (2026-11-02): which rows a filter or search shows, which actions a row has
// for this user, and what a bulk accept would submit. Kept apart from the
// components so node --test can check it (reorderView.test.js).
//
// Nothing here works out a quantity. Every figure comes from GET
// /recommendations; a filter only chooses which rows are listed, and the
// server still checks every action.
import { formatDate, formatMonth } from './formatDate.js';
import { wholeUnits } from './formatNumber.js';
import { REVIEW_REASON_TEXT } from './reviewReasons.js';
import { notOrdered } from './statusRules.js';
import { localeOrDash } from './formatNumber.js';

// ── How old the page's figures are ──────────────────────────────────────────
// The planning panel's Last Update, worded like the top bar's DataFreshness.
export function formatUpdatedAgo(fetchedAt, now) {
  if (!fetchedAt) return '—';
  const seconds = Math.max(0, Math.round((now - fetchedAt) / 1000));
  if (seconds < 60) return 'Just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  return new Date(fetchedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

// ── What the figures are measured over ──────────────────────────────────────
// Days of cover, as GET /recommendations serves it (pieces over pieces since
// 2026-10-28, D3).
export const COVER_BASIS_NOTE = 'Stock in pieces ÷ average daily sales in pieces over the last 3 sales months; a month '
  + 'with no sales counts as 0. In pieces like the Dashboard’s weeks of cover, which averages 12 months of sales, so the '
  + 'two can differ.';

// A row's revenue share comes from the ABC run of `month`. Unilever's run ranks
// the 12 months ending then, and a product added as new keeps its 12-month share
// (analytics/classification/orchestrate_abc.py classify_unilever_t12m_new); Del
// Monte's ranks that one month.
export function revenueShareBasis(principal, month) {
  return principal === 'unilever' ? `of revenue over the 12 months to ${month}` : `of ${month} revenue`;
}

// The suggested order is the month's need (forecast + target stock − opening
// stock), not one delivery. Worded as the Data Dictionary's Suggested Order.
export const MONTH_TOTAL_NOTE = 'This is the total for the month: one quantity per product. Nothing in the system divides it into weekly purchase orders.';

// How a plan's opening stock was obtained (GET /recommendations stock_counts[]
// .opening_basis, backend/stock_units.py with_opening_basis). A plan made before
// its opening count was loaded starts from a projection, and `period` is then the
// earlier count it started from: never worded as a count of the opening month.
export const isProjectedOpening = (count) => count?.opening_basis === 'projected';
export const projectedLabel = (count) => `projected from the ${formatMonth(count.period)} count`;
export function projectedNote(count) {
  const counted = count.counted_on ? `, counted ${formatDate(count.counted_on)}` : '';
  return `PROJECTED opening stock (from the ${formatMonth(count.period)} count${counted}, plus orders on the way, less `
    + 'sales): this plan was made before its opening count was loaded.'
    + `${count.count_now_loaded ? ' That count has arrived since, so the plan can be re-run from it.' : ''}`;
}

// ── How much of the plan orders ─────────────────────────────────────────────
// The quantity a row adds to the plan is the accepted one, else the plan's (GET
// /recommendations plan_q_i and order_count). 0 pieces, or no quantity, orders nothing.
export const ordersNothing = (row) => !((wholeUnits(row.planQty ?? row.orderQty) || 0) > 0);

// Over the whole plan, decided rows too, so the count sits beside the total it
// describes.
export function planOrderCounts(rows) {
  const none = rows.filter(ordersNothing).length;
  return { ordering: rows.length - none, none };
}

// What still waits for someone: a row with something to order and no decision.
export const awaitsDecision = (row) => !row.actionStatus && !ordersNothing(row);

// Below-target group: every row below its target stock, Critical and Urgent by the one rule
// (backend/stock_status.py), so the list follows the urgency rather than a number.
export const isBelowTarget = (row) => row.urgency === 'CRITICAL' || row.urgency === 'URGENT';

// Act Now's figures, worked out in one place so the card and the table's heading
// can't drift apart (adviser feedback, 2026-11-09). Each row is counted once: a
// row missing from the stock count is one of the below-target rows, never added
// to them (8 not in the count + 23 below target is 23, not 31).
//   belowTarget     every row below its target stock (Critical or Urgent)
//   open            those still awaiting a decision: the card's figure, and the
//                   rule backend/routers/dashboard.py _action_counts mirrors
//   notInCountOpen  the open rows missing from the opening stock count
export function actNowSummary(rows) {
  const below = rows.filter(isBelowTarget);
  const open = below.filter(awaitsDecision);
  return {
    belowTarget: below.length,
    open: open.length,
    notInCountOpen: open.filter((row) => row.stockNotInCount === true).length,
  };
}

// The table's Act Now heading, from the same summary as the card.
export function actNowHeading({ belowTarget, open }) {
  if (belowTarget === 0) return 'Act now — no SKU is below its target stock';
  const skus = `${localeOrDash(belowTarget)} ${belowTarget === 1 ? 'SKU' : 'SKUs'}`;
  const toDecide = open !== belowTarget ? `, ${localeOrDash(open)} still to decide` : '';
  return `Act now — ${skus} below target stock, by revenue at risk${toDecide}`;
}

// The Act Now card's red line: how many of its SKUs the plan reads as 0 on hand
// because the stock count does not list them. Nothing when there are none.
export function actNowNotInCountNote(notInCountOpen) {
  if (!(notInCountOpen > 0)) return null;
  return notInCountOpen === 1
    ? 'Of which 1 is not in the stock count (treated as 0).'
    : `Of which ${localeOrDash(notInCountOpen)} are not in the stock count (treated as 0).`;
}

// Where the Not in Stock Count card's SKUs sit against Act Now. The card counts
// the whole plan, decided rows too, so some may be outside Act Now's figure.
//   context  the card's short line after "Treated as 0 on hand"
//   tip      a sentence for its tooltip
export function notInCountVsActNow(total, inActNow) {
  if (!(total > 0)) return { context: null, tip: null };
  if (inActNow === total) {
    return {
      context: total === 1 ? 'in Act Now' : 'all in Act Now',
      tip: `${total === 1 ? 'It is' : 'All are'} below target stock and still await${total === 1 ? 's' : ''} a decision, `
        + `so Act Now counts ${total === 1 ? 'it too' : 'them too, once each'}.`,
    };
  }
  if (inActNow === 0) {
    return { context: 'none in Act Now', tip: 'None is below target stock and still awaiting a decision, so Act Now counts none of them.' };
  }
  return {
    context: `${localeOrDash(inActNow)} in Act Now`,
    tip: `${localeOrDash(inActNow)} of the ${localeOrDash(total)} ${inActNow === 1 ? 'is' : 'are'} below target stock and `
      + `still await${inActNow === 1 ? 's' : ''} a decision, so Act Now counts ${inActNow === 1 ? 'it too' : 'them too, once each'}; `
      + 'the rest are decided, order nothing, or are not below target.',
  };
}
// ── Likely out of stock ─────────────────────────────────────────────────────
// A row missing from the opening stock count (stock_not_in_count), which the plan
// reads as 0 on hand (2026-11-09, adviser feedback). Such a row is normally below
// its target stock already, so it is in Act Now once, never added to it twice; one
// that isn't (a target stock of 0) still joins Act Now.
export const isLikelyOutOfStock = (row) => row.stockNotInCount === true;
export const isActNow = (row) => isBelowTarget(row) || isLikelyOutOfStock(row);

// Likely out of stock first, then the order the rows came in (the plan's rank).
export const likelyOutFirst = (rows) => [...rows].sort((a, b) => isLikelyOutOfStock(b) - isLikelyOutOfStock(a));

// A forecast under 1 piece is no sale expected, yet the row can still order: with
// no forecast the target stock is the safety stock, so the order only buys that
// buffer. Someone should look, so it stays out of Accept all. The review flag means
// something else (a large miss is likely), and the plan's quantity doesn't change.
export const forecastsNoSales = (row) => !ordersNothing(row) && row.forecast != null && Number(row.forecast) < 1;
// A fact, not advice (2026-11-28, Audrey: no suggestions written into the page).
export const NO_SALES_FORECAST_NOTE = 'The forecast for this month is under 1 piece, so this order only buys safety stock.';

export function recommendationReasons(row) {
  const reasons = [];
  const hasLevels = row.stock != null && row.safetyStock != null && row.rop != null;

  if (row.stockNotInCount) {
    reasons.push('This product is missing from the opening stock count; the plan treats stock as 0, which is an assumption rather than a counted quantity.');
  }
  if (!hasLevels) {
    reasons.push('A stock-level trigger cannot be determined because opening stock, safety stock, or target stock is unavailable.');
  } else if (row.stock < row.safetyStock) {
    reasons.push('Opening stock is below safety stock, the plan’s required buffer.');
  } else if (row.stock < row.rop) {
    reasons.push('Opening stock is below target stock. The target covers expected demand over the review and delivery period plus safety stock.');
  } else if (!notOrdered(row)) {
    reasons.push('Opening stock meets target stock; the plan has no below-target stock trigger for this cycle.');
  }
  // Why it orders nothing, where that is not simply stock covering it (2026-12-05).
  const zero = notOrdered(row);
  if (zero) reasons.push(`${zero.headline}. ${zero.reason}`);

  reasons.push(row.forecast == null
    ? 'The cycle forecast is unavailable, so the displayed quantity cannot be checked against forecast demand.'
    : 'The plan quantity uses cycle forecast demand plus target stock, net of opening stock; supplier allocation may reduce it.');
  reasons.push('Incoming PO Qty is informational and is not subtracted because its meaning is unconfirmed; allocated or committed stock is not supplied to this response.');
  if (row.shortUnits > 0) {
    reasons.push(`The supplier allocation cut ${wholeUnits(row.shortUnits).toLocaleString()} pieces from the amount needed to reach target stock.`);
  }
  if (row.needsReview) {
    const flags = (row.reviewReasons || []).map((code) => REVIEW_REASON_TEXT[code] || code);
    reasons.push(`Forecast review flag: ${flags.length ? flags.join('; ') : 'forecast requires review'}.`);
  }

  return reasons;
}

// Why a row with nothing to order has nothing to decide. A row reaches 0 pieces
// either because its stock covers the month, or because the ceilings left it none.
// The first is only as good as the count behind it, so a flagged count is named.
export function noOrderReason(row, { countLabel, countFlag } = {}) {
  if (row.shortUnits > 0) return 'The allocation left nothing for this product, so there is nothing to accept or dismiss.';
  const zero = notOrdered(row);
  if (zero) return `${zero.headline}. ${zero.reason} There is nothing to accept or dismiss.`;
  const covered = 'Stock already covers the month’s forecast and the target stock, so there is nothing to accept or dismiss.';
  return countFlag ? `${covered} This depends on the stock ${countLabel}, ${countFlag.replace(/\.$/, '')}.` : covered;
}

// ── What the plan leaves out ────────────────────────────────────────────────
// GET /recommendations' not_planned, in words from its own rows: how many, as of
// which ABC run, and why. Any other reason the server gives is counted, not dropped.
const NOT_PLANNED_REASONS = [
  ['mase_gate', 'with a forecast that did not pass the accuracy check'],
  ['insufficient_data', 'with too little sales history'],
  ['dead', 'with no sale in the last 6 months'],
];

// Lowest cover first, then the larger revenue share. A row with no cover figure goes
// last, since its risk is unknown rather than high. The server sends its own order.
export function notPlannedByCover(items) {
  return [...items].sort((a, b) => (
    (a.days_of_cover == null) - (b.days_of_cover == null)
    || (a.days_of_cover ?? 0) - (b.days_of_cover ?? 0)
    || (b.revenue_share ?? 0) - (a.revenue_share ?? 0)
    || String(a.sku_id).localeCompare(String(b.sku_id))
  ));
}

// One row's reason, short enough for a table of 80: the server's full sentence
// (reason_text) goes in the row's hover text. A reason not named here shows that sentence.
const NOT_PLANNED_WHY = {
  mase_gate: 'Forecast accuracy check not passed',
  insufficient_data: 'Too little sales history to forecast',
  dead: 'No sale in the last 6 months',
};

export function notPlannedWhy(item) {
  const short = NOT_PLANNED_WHY[item.reason];
  if (!short) return item.reason_text;
  if (item.reason !== 'mase_gate' || item.mase == null) return short;
  // Three decimals right at the gate, as GET /abc gives it, so 1.004 doesn't read
  // "1.00" beside a "below 1" rule.
  const mase = Number(item.mase);
  return `${short} (MASE ${mase.toFixed(Math.abs(mase - 1) < 0.01 ? 3 : 2)})`;
}

// The top sellers outside the plan that are also missing from the stock count
// (not_planned[].stock_not_in_count): out of stock (not counted), with no order suggested.
export const notPlannedLikelyOut = (items = []) => items.filter((item) => item.stock_not_in_count === true);

const NOT_PLANNED_SHORT = {
  mase_gate: 'forecast not reliable yet',
  insufficient_data: 'too little sales history',
  dead: 'no sale in the last 6 months',
};

// The reasons of a group of not-planned rows, in words: one reason alone, several counted.
function reasonWords(items) {
  const counts = new Map();
  items.forEach((item) => {
    const words = NOT_PLANNED_SHORT[item.reason] ?? 'another reason';
    counts.set(words, (counts.get(words) || 0) + 1);
  });
  return counts.size === 1
    ? [...counts.keys()][0]
    : [...counts].map(([words, count]) => `${localeOrDash(count)} ${words}`).join(', ');
}

// ── The Act Now card ────────────────────────────────────────────────────────
// Every top seller that needs someone now, in priority order, each SKU in one
// group only (2026-11-09, adviser feedback: two cards read as separate items):
//   orderFirst     in the plan, likely out of stock, awaiting a decision
//   orderNow       in the plan, below target stock, the rest of Act Now, awaiting a decision
//   checkManually  not in the plan because no forecast can be trusted for it yet
//                  (accuracy check not passed, or too little sales history), and
//                  likely out of stock
//   confirm        not in the plan for any other reason (no sale in 6 months), and
//                  likely out of stock: maybe discontinued, so outside the total
// total = orderFirst + orderNow + checkManually. The plan's groups drop as rows are
// decided; the not-planned ones have no decision to make. A not-planned row whose
// SKU is also in the plan is left to the plan, so nothing is counted twice.
const CHECK_MANUALLY_REASONS = new Set(['mase_gate', 'insufficient_data']);

export function actNowGroups(rows = [], notPlanned = []) {
  const pending = rows.filter((row) => isActNow(row) && awaitsDecision(row));
  const planned = new Set(rows.map((row) => String(row.sku)));
  const seen = new Set();
  const outside = notPlannedLikelyOut(notPlanned).filter((item) => {
    const sku = String(item.sku_id);
    if (planned.has(sku) || seen.has(sku)) return false;
    seen.add(sku);
    return true;
  });
  const groups = {
    orderFirst: pending.filter(isLikelyOutOfStock),
    orderNow: pending.filter((row) => !isLikelyOutOfStock(row)),
    checkManually: outside.filter((item) => CHECK_MANUALLY_REASONS.has(item.reason)),
    confirm: outside.filter((item) => !CHECK_MANUALLY_REASONS.has(item.reason)),
    // In the plan, not in the stock count, still open, and ordering nothing (target stock 0): outside the total, as
    // backend/act_now.py's out_of_stock_no_order, so the "not in the count" pill can say how many it leaves out.
    notCountedNoOrder: rows.filter((row) => isLikelyOutOfStock(row) && !row.actionStatus && ordersNothing(row)),
  };
  return { ...groups, total: groups.orderFirst.length + groups.orderNow.length + groups.checkManually.length };
}

// Act now's "not in the count" pill (2026-12-04): the open orders not in the stock count, and beside them the ones
// not counted that order nothing, so the pill never reads as every product missing from the count.
export function notInCountPill(notCountedOrdering, notCountedNoOrder = 0) {
  if (!(notCountedOrdering > 0) && !(notCountedNoOrder > 0)) return null;
  const head = `${localeOrDash(notCountedOrdering)} not in the count`;
  return notCountedNoOrder > 0 ? `${head} +${localeOrDash(notCountedNoOrder)} not counted with no order` : head;
}

// Tile 2's hint: "Below target stock. 10 critical, 5 urgent." Any other urgency is counted too.
export function belowTargetHint(rows) {
  const critical = rows.filter((row) => row.urgency === 'CRITICAL').length;
  const urgent = rows.filter((row) => row.urgency === 'URGENT').length;
  const other = rows.length - critical - urgent;
  const parts = [
    critical && `${localeOrDash(critical)} critical`,
    urgent && `${localeOrDash(urgent)} urgent`,
    other && `${localeOrDash(other)} other`,
  ].filter(Boolean);
  return `Below target stock.${parts.length ? ` ${parts.join(', ')}.` : ''}`;
}

// Tile 3's hint: why these aren't in the plan, in their own reasons.
export function checkManuallyNote(items) {
  const why = items.length ? reasonWords(items) : 'forecast not reliable yet';
  return `Not in the plan. ${why.charAt(0).toUpperCase()}${why.slice(1)}.`;
}

// The grey line under the rows, or null with none. Worded for the usual reason (no
// sale in 6 months); any other reason is named.
export function confirmLine(items = []) {
  const n = items.length;
  if (n === 0) return null;
  const sellers = `${localeOrDash(n)} more top seller${n === 1 ? '' : 's'}`;
  if (items.every((item) => item.reason === 'dead')) {
    return `${sellers} may be discontinued: not in the count, no sale in 6 months. Confirm with SSM`;
  }
  return `${sellers} not in the count or the plan: ${reasonWords(items)}. Confirm with SSM`;
}

export function notPlannedLede(items, month) {
  const named = new Set(NOT_PLANNED_REASONS.map(([code]) => code));
  const parts = NOT_PLANNED_REASONS
    .map(([code, words]) => [items.filter((item) => item.reason === code).length, words])
    .filter(([count]) => count > 0)
    .map(([count, words]) => `${localeOrDash(count)} ${words}`);
  const other = items.filter((item) => !named.has(item.reason)).length;
  if (other > 0) parts.push(`${localeOrDash(other)} for another reason`);
  const one = items.length === 1;
  return `${items.length.toLocaleString()} top seller${one ? '' : 's'} (Class A${month ? ` as of ${month}` : ''}) `
    + `${one ? 'has' : 'have'} no suggested order: ${parts.join(', ')}.`;
}

// ── What SSM has not confirmed ──────────────────────────────────────────────
// The detail behind the page's provisional notice, from the run's own recorded
// inputs (lp_model.inputs), its stock count flag and its data notes. Anything
// the run didn't record is left out, never filled in.
export function provisionalDetail({ inputs = {}, countLabel, countFlag, notes = [] } = {}) {
  const money = (v) => `₱${Number(v).toFixed(2)}`;
  return [
    inputs.warehouse_capacity != null && `Warehouse capacity: ${Number(inputs.warehouse_capacity).toLocaleString()} pieces.`,
    inputs.allocation_pct != null && `Supplier allocation: ${inputs.allocation_pct}% of last year’s sales.`,
    inputs.storage_cost_per_unit != null && `Storage cost: ${money(inputs.storage_cost_per_unit)} a piece a month.`,
    inputs.default_procurement_cost_per_unit != null
      && `Procurement cost: from the stock file, or ${money(inputs.default_procurement_cost_per_unit)} a piece where it gives none.`,
    countFlag && `Stock ${countLabel}: ${countFlag}.`,
    ...notes,
  ].filter(Boolean).join(' ');
}

// ── Cases ───────────────────────────────────────────────────────────────────
// Pieces as a case count from the row's pack size (pieces per case, GET
// /recommendations' pack_size): "131 cases × 360" when the quantity is whole
// cases, as every order of a run made since migration 0066 is (the LP rounds
// to case packs), "≈ 363 cases of 288" when it isn't (an older run, a target
// stock, a stock count). null with no pack size (pieces only) or nothing to
// count.
export function casesNote(pieces, packSize) {
  const whole = wholeUnits(pieces); // the figure the table shows
  if (!whole || !(packSize > 0)) return null;
  const cases = whole / packSize;
  const size = localeOrDash(packSize);
  if (cases < 1) return `under 1 case of ${size}`;
  const n = Math.round(cases);
  const word = `case${n === 1 ? '' : 's'}`;
  return Number.isInteger(cases)
    ? `${localeOrDash(n)} ${word} × ${size}`
    : `≈ ${localeOrDash(n)} ${word} of ${size}`;
}

// The same count for a column already headed Cases: "131 × 360", "≈ 3 of 288".
export const casesCell = (note) => (note ? note.replace(/ cases? /, ' ') : null);

// ── Which rows are listed ───────────────────────────────────────────────────
// One view at a time. The three urgencies keep the address the dashboard
// already links to (?urgency=critical); the other two read the row's own flags:
//   review        needs_review is true (null, "not assessed", is not listed)
//   not_in_count  stock_not_in_count is true
//   below_target  below target stock and in the stock count
//   review_later  not in Act Now, with something to order
//   no_order      not in Act Now, with nothing to order
const URGENCY_VIEWS = { critical: 'CRITICAL', urgent: 'URGENT', planned: 'PLANNED' };
const FLAG_VIEWS = {
  review: (row) => row.needsReview === true,
  not_in_count: (row) => row.stockNotInCount === true,
  // The Act Now card's second tile: below target stock and in the stock count.
  below_target: (row) => isBelowTarget(row) && !isLikelyOutOfStock(row),
  // The strip under it: not in Act Now, with an order to decide / with nothing to order.
  review_later: (row) => !isActNow(row) && !ordersNothing(row),
  no_order: (row) => !isActNow(row) && ordersNothing(row),
};

export function parseView(params) {
  const urgency = (params.get('urgency') || '').toLowerCase();
  if (URGENCY_VIEWS[urgency]) return urgency;
  const view = params.get('view');
  return FLAG_VIEWS[view] ? view : 'all';
}

// A copy of the address's parameters with this view set, and every other
// parameter left as it was.
export function paramsWithView(params, view) {
  const next = new URLSearchParams(params);
  next.delete('urgency');
  next.delete('view');
  if (URGENCY_VIEWS[view]) next.set('urgency', view);
  else if (FLAG_VIEWS[view]) next.set('view', view);
  return next;
}

export function matchesView(row, view) {
  if (URGENCY_VIEWS[view]) return row.urgency === URGENCY_VIEWS[view];
  return FLAG_VIEWS[view] ? FLAG_VIEWS[view](row) : true;
}

// Each word typed must appear in the product name, SKU or brand, in any case
// and any order: "surf 360" finds SURF FABCON ... 360X28ML.
export function matchesSearch(row, query, brand) {
  const words = String(query ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const text = [row.product, row.sku, brand].filter((v) => v != null).join(' ').toLowerCase();
  return words.every((word) => text.includes(word));
}

// The rows a view and a search leave, in the order they came (the plan's rank).
export function filterRows(rows, { view = 'all', query = '', brandOf = () => null } = {}) {
  return rows.filter((row) => matchesView(row, view) && matchesSearch(row, query, brandOf(row)));
}

// How many rows each view holds, for the filter chips. Search doesn't change them.
export function viewCounts(rows) {
  const counts = { all: rows.length };
  [...Object.keys(URGENCY_VIEWS), ...Object.keys(FLAG_VIEWS)].forEach((view) => {
    counts[view] = rows.filter((row) => matchesView(row, view)).length;
  });
  return counts;
}

// ── Which columns fit ───────────────────────────────────────────────────────
// By the width the table actually has, so closing the sidebar gives columns
// back. Anything a tier leaves out is in the review drawer.
export function tableTier(width) {
  if (width >= 1060) return 'full';
  if (width >= 920) return 'compact'; // cases move under the pieces
  if (width >= 620) return 'tablet'; // badges move under the product; cover and rank to the drawer
  return 'cards';
}

// ── Which actions a row has ─────────────────────────────────────────────────
// The one place the table and the review drawer ask, so neither can offer a
// way around the other. It only decides what is offered: the server checks
// every request (lp.decide on PATCH, lp.propose on a request, role admin on
// settling one) whatever a page sends.
//
// ctx: { canDecide, canPropose, isAdmin, approvalReady, requestsReady,
//        canSeeHistory, appliesDirectly, whatIf, openRequest, bulkRunning }
//
// Returns { state, primary, secondary }. state is what the row is doing:
// loading | decided | what_if | open_request | no_order | actionable | view_only.
export function rowActions(row, ctx) {
  const {
    canDecide = false, canPropose = false, isAdmin = false, approvalReady = false, requestsReady = false,
    canSeeHistory = false, appliesDirectly = false, whatIf = false, openRequest = null, bulkRunning = false,
  } = ctx;
  const review = { id: 'review_order', label: 'Review order' };
  // A what-if row was never saved, so it has no history to read.
  const history = canSeeHistory && !whatIf ? [{ id: 'history', label: 'History' }] : [];

  if (row.loadingAction) return { state: 'loading', primary: null, secondary: [] };
  if (row.actionStatus) {
    // Undo accept (2026-12-08): the reverse route's own rule, the admin role AND
    // lp.decide (reorder_approval.py require_lp_admin). Accept and Dismiss need
    // lp.decide alone, so a non-admin who holds it decides but cannot undo.
    const undo = row.actionStatus === 'ACCEPTED' && isAdmin && canDecide
      ? [{ id: 'undo_accept', label: 'Undo accept', disabled: bulkRunning }]
      : [];
    return { state: 'decided', primary: null, secondary: [review, ...undo, ...history] };
  }
  if (whatIf) return { state: 'what_if', primary: null, secondary: [review] };

  // A request is waiting: the server refuses any other decision (409) until
  // an admin settles it, so nothing else is offered.
  if (openRequest) {
    return isAdmin
      ? { state: 'open_request', primary: { id: 'review_request', label: 'Review request' }, secondary: [review, ...history] }
      : { state: 'open_request', primary: review, secondary: history };
  }

  const canSeeRequests = canDecide || canPropose;
  const quantity = canSeeRequests && approvalReady
    ? [{
      id: 'quantity',
      label: appliesDirectly ? 'Change quantity' : 'Request quantity change',
      disabled: bulkRunning,
    }]
    : [];

  // Nothing to order: nothing to accept or dismiss, and no dismissal to ask for.
  // A quantity stays on offer, for someone who doubts the stock figure behind the 0.
  if (ordersNothing(row)) return { state: 'no_order', primary: null, secondary: [review, ...quantity, ...history] };

  if (canDecide) {
    return {
      state: 'actionable',
      // A flagged row is still confirmed before it is accepted, and the
      // confirmation is what sends reviewed=true (the server's 409 otherwise).
      primary: { id: 'accept', label: 'Accept', disabled: bulkRunning, confirmReview: row.needsReview === true },
      secondary: [review, ...quantity, { id: 'dismiss', label: 'Dismiss', disabled: bulkRunning }, ...history],
    };
  }

  if (canPropose) {
    // Asking for a dismissal is for someone who can't dismiss.
    const dismissal = !isAdmin && requestsReady ? [{ id: 'request_dismissal', label: 'Request dismissal' }] : [];
    return { state: 'actionable', primary: review, secondary: [...quantity, ...dismissal, ...history] };
  }

  return { state: 'view_only', primary: review, secondary: history };
}

// ── Undo accept (2026-12-08) ────────────────────────────────────────────────
// POST /recommendations/{key}/reverse returns the row to pending. Only the
// decision changes, so only those fields are taken from the answer: replacing
// the page's loaded rows would drop what was decided since they were read.
export function rowAfterReversal(row, saved) {
  return { ...row, loadingAction: null, actionStatus: null, planQty: saved?.plan_q_i ?? saved?.q_i ?? row.orderQty };
}

// The server first, the row only once it has said yes. A refusal is thrown on,
// so the dialog shows the server's own sentence and the row stays accepted.
export async function undoAccept({ item, reason, reverse, setRows }) {
  const saved = await reverse(item.id, reason);
  setRows((rows) => rows.map((row) => (row.id === item.id ? rowAfterReversal(row, saved) : row)));
  return saved;
}

// ── The footer note for an account that can't accept or dismiss ─────────────
// What follows "Only an admin can accept or dismiss an order, since that
// changes what SSM orders." where an admin
// has "Accept all in view" (2026-12-04). It names only what rowActions offers
// the same account, with the same labels, so the note and a row's menu (the
// arrow beside "Review order") can't disagree. `dismissalsReady` is rowActions'
// requestsReady.
export function staffNoteText({ canPropose = false, approvalReady = false, appliesDirectly = false, dismissalsReady = false } = {}) {
  const quantity = canPropose && approvalReady;
  const dismissal = canPropose && dismissalsReady;
  if (!quantity && !dismissal) return 'Your account can view the plan. Ask an admin if an order should change.';
  const where = 'use the arrow beside Review order on its row';
  if (quantity && appliesDirectly) {
    return `To change one, ${where}: Change quantity applies at once${dismissal ? ', and Request dismissal waits for an admin' : ''}.`;
  }
  const asks = [quantity && 'Request quantity change', dismissal && 'Request dismissal'].filter(Boolean).join(' or ');
  return `To ask for a change, ${where} and choose ${asks}. An admin approves or rejects it; follow it under My requests.`;
}

// ── What a bulk accept submits ──────────────────────────────────────────────
// Splits the rows in view into what "Accept all in view" submits and what it
// leaves out, and why. The dialog keeps `eligible` and submits that same list,
// so what it previews is what it sends. Flagged rows are accepted one at a time
// (they need reviewed=true), a row with a request open would answer 409, a row
// that orders nothing has nothing to accept, and a row forecast to sell nothing
// needs someone to look at it.
export function splitBulkRows(rows, hasOpenRequest = () => false) {
  const eligible = [];
  const excluded = { decided: [], openRequest: [], noOrder: [], flagged: [], noSalesForecast: [] };
  rows.forEach((row) => {
    if (row.actionStatus) excluded.decided.push(row);
    else if (hasOpenRequest(row)) excluded.openRequest.push(row);
    else if (ordersNothing(row)) excluded.noOrder.push(row);
    else if (row.needsReview) excluded.flagged.push(row);
    else if (forecastsNoSales(row)) excluded.noSalesForecast.push(row);
    else if (!row.loadingAction) eligible.push(row);
  });
  return { eligible, excluded };
}

// The figures the bulk dialog shows, counted from the list it will submit.
export function bulkSummary(rows) {
  return {
    count: rows.length,
    totalPieces: rows.reduce((sum, row) => sum + (wholeUnits(row.orderQty) || 0), 0),
    critical: rows.filter((row) => row.urgency === 'CRITICAL').length,
    notInCount: rows.filter((row) => row.stockNotInCount === true).length,
  };
}
