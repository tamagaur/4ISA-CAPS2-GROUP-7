// node --test src/utils (npm test): which rows the Reorder page lists, which
// actions a row offers, and what a bulk accept submits.
// Figures here are made-up inputs for the logic, not plan data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  COVER_BASIS_NOTE, MONTH_TOTAL_NOTE, actNowHeading, actNowNotInCountNote, actNowSummary, awaitsDecision,
  bulkSummary, casesCell, casesNote, filterRows, formatUpdatedAgo, forecastsNoSales, isBelowTarget,
  isProjectedOpening, matchesSearch, noOrderReason, notInCountVsActNow, notPlannedByCover, notPlannedLede,
  notPlannedWhy, ordersNothing, paramsWithView, parseView, planOrderCounts, projectedLabel, actNowGroups,
  checkManuallyNote, confirmLine, isActNow, likelyOutFirst, notPlannedLikelyOut, belowTargetHint,
  projectedNote, provisionalDetail, recommendationReasons, revenueShareBasis, rowActions, splitBulkRows, staffNoteText, tableTier, viewCounts,
  rowAfterReversal,
} from './reorderView.js';

const source = (name) => readFileSync(new URL(`../components/${name}`, import.meta.url), 'utf8');

const row = (id, over = {}) => ({
  id,
  product: `PRODUCT ${id}`,
  sku: `100${id}`,
  urgency: 'PLANNED',
  needsReview: false,
  stockNotInCount: false,
  orderQty: 100,
  actionStatus: null,
  loadingAction: null,
  ...over,
});

const rows = [
  row(1, { product: 'SURF FABCON 360X28ML', urgency: 'CRITICAL', needsReview: true, stockNotInCount: true, orderQty: 720 }),
  row(2, { product: 'SURF POWDER 65G', urgency: 'CRITICAL', orderQty: 480 }),
  row(3, { product: 'CREAM SILK 13ML', urgency: 'URGENT', needsReview: true }),
  row(4, { product: 'KNORR SINGLES', urgency: 'PLANNED', orderQty: 0 }),
  row(5, { product: 'LADYS MAYO', urgency: 'NO DATA', stockNotInCount: true, orderQty: 96 }),
];
const ids = (list) => list.map((r) => r.id);

// ── Filters ─────────────────────────────────────────────────────────────────

test('Critical, All, Needs Review and Not in stock count list the right rows', () => {
  assert.deepEqual(ids(filterRows(rows, { view: 'critical' })), [1, 2]);
  assert.deepEqual(ids(filterRows(rows, { view: 'all' })), [1, 2, 3, 4, 5]);
  assert.deepEqual(ids(filterRows(rows, { view: 'review' })), [1, 3]);
  assert.deepEqual(ids(filterRows(rows, { view: 'not_in_count' })), [1, 5]);
  assert.deepEqual(ids(filterRows(rows, { view: 'urgent' })), [3]);
  assert.deepEqual(ids(filterRows(rows, { view: 'planned' })), [4]);
});

test('needs_review null (not assessed) is not listed as needing review', () => {
  assert.deepEqual(ids(filterRows([row(1, { needsReview: null })], { view: 'review' })), []);
});

test('the counts are the same rows the filters list, whatever the search', () => {
  assert.deepEqual(viewCounts(rows), { all: 5, critical: 2, urgent: 1, planned: 1, review: 2, not_in_count: 2, below_target: 2,
    review_later: 0, no_order: 1 });
});

test('filtering changes neither the rows nor their order', () => {
  const before = JSON.stringify(rows);
  filterRows(rows, { view: 'critical', query: 'surf' });
  assert.equal(JSON.stringify(rows), before);
  assert.deepEqual(ids(filterRows(rows, { view: 'all', query: 'surf' })), [1, 2]);
});

// ── Search ──────────────────────────────────────────────────────────────────

test('search is case-insensitive and trimmed, over name, SKU and brand', () => {
  assert.equal(matchesSearch(rows[0], '  surf  '), true);
  assert.equal(matchesSearch(rows[0], 'FABCON'), true);
  assert.equal(matchesSearch(rows[0], '1001'), true);
  assert.equal(matchesSearch(rows[3], 'unilever brand', 'UNILEVER BRAND'), true);
  assert.equal(matchesSearch(rows[3], 'surf'), false);
  assert.equal(matchesSearch(rows[3], '   '), true);
});

test('each word must match, in any order', () => {
  assert.equal(matchesSearch(rows[0], '360 surf'), true);
  assert.equal(matchesSearch(rows[0], 'surf powder'), false);
});

test('search narrows the view it is combined with', () => {
  assert.deepEqual(ids(filterRows(rows, { view: 'critical', query: 'powder' })), [2]);
  assert.deepEqual(ids(filterRows(rows, { view: 'review', query: 'powder' })), []);
  const brandOf = (r) => (r.id === 3 ? 'CREAMSILK' : null);
  assert.deepEqual(ids(filterRows(rows, { view: 'urgent', query: 'creamsilk', brandOf })), [3]);
});

// ── The address ─────────────────────────────────────────────────────────────

test('the dashboard links keep working: ?urgency= in either case', () => {
  assert.equal(parseView(new URLSearchParams('urgency=critical')), 'critical');
  assert.equal(parseView(new URLSearchParams('urgency=URGENT')), 'urgent');
  assert.equal(parseView(new URLSearchParams('urgency=nonsense')), 'all');
  assert.equal(parseView(new URLSearchParams('view=review')), 'review');
  assert.equal(parseView(new URLSearchParams('view=nonsense')), 'all');
  assert.equal(parseView(new URLSearchParams('')), 'all');
});

test('changing the view leaves every other parameter alone', () => {
  const params = new URLSearchParams('urgency=critical&sku=123&from=2025-03');
  assert.equal(paramsWithView(params, 'all').toString(), 'sku=123&from=2025-03');
  assert.equal(paramsWithView(params, 'review').toString(), 'sku=123&from=2025-03&view=review');
  assert.equal(paramsWithView(new URLSearchParams('view=review'), 'planned').toString(), 'urgency=planned');
  assert.equal(params.get('urgency'), 'critical'); // the original isn't touched
});

// ── Row actions ─────────────────────────────────────────────────────────────

const ADMIN = {
  canDecide: true, canPropose: true, isAdmin: true, approvalReady: true, requestsReady: true, canSeeHistory: true, appliesDirectly: true,
};
const STAFF = {
  canDecide: false, canPropose: true, isAdmin: false, approvalReady: true, requestsReady: true, canSeeHistory: true, appliesDirectly: false,
};
const VIEWER = { canDecide: false, canPropose: false, isAdmin: false };
const all = (a) => [a.primary?.id, ...a.secondary.map((s) => s.id)].filter(Boolean);
const label = (a, id) => [a.primary, ...a.secondary].find((s) => s?.id === id)?.label;

test('admin, pending row: Accept, with the rest in the menu', () => {
  const a = rowActions(row(1), ADMIN);
  assert.equal(a.state, 'actionable');
  assert.equal(a.primary.id, 'accept');
  assert.deepEqual(a.secondary.map((s) => s.id), ['review_order', 'quantity', 'dismiss', 'history']);
  assert.equal(label(a, 'quantity'), 'Change quantity');
});

test('admin, flagged row: Accept stays, and says it must be confirmed as reviewed', () => {
  assert.equal(rowActions(row(1, { needsReview: true }), ADMIN).primary.confirmReview, true);
  assert.equal(rowActions(row(1), ADMIN).primary.confirmReview, false);
});

test('staff, pending row: Review order and requests, never a direct decision', () => {
  const a = rowActions(row(1), STAFF);
  assert.equal(a.primary.id, 'review_order');
  assert.deepEqual(a.secondary.map((s) => s.id), ['quantity', 'request_dismissal', 'history']);
  assert.equal(label(a, 'quantity'), 'Request quantity change');
  assert.ok(!all(a).includes('accept'));
  assert.ok(!all(a).includes('dismiss'));
});

test('staff with a direct-apply grant: the quantity is worded as a change, and still no Accept', () => {
  const a = rowActions(row(1), { ...STAFF, appliesDirectly: true });
  assert.equal(label(a, 'quantity'), 'Change quantity');
  assert.ok(!all(a).includes('accept'));
});

test('staff, flagged row: a flag gives staff nothing extra', () => {
  assert.deepEqual(all(rowActions(row(1, { needsReview: true }), STAFF)), all(rowActions(row(1), STAFF)));
});

test('the staff footer note names exactly what the row menu offers, with the menu\'s own labels', () => {
  const WRITING = ['Request quantity change', 'Change quantity', 'Request dismissal'];
  const cases = [
    STAFF,
    { ...STAFF, requestsReady: false },
    { ...STAFF, approvalReady: false },
    { ...STAFF, appliesDirectly: true },
    { ...STAFF, appliesDirectly: true, requestsReady: false },
  ];
  cases.forEach((ctx) => {
    const a = rowActions(row(1), ctx);
    const offered = a.secondary.map((s) => s.label).filter((l) => WRITING.includes(l));
    const note = staffNoteText({
      canPropose: ctx.canPropose, approvalReady: ctx.approvalReady, appliesDirectly: ctx.appliesDirectly, dismissalsReady: ctx.requestsReady,
    });
    assert.ok(note.includes(a.primary.label), `names the button the menu sits beside: ${note}`);
    offered.forEach((l) => assert.ok(note.includes(l), `${l} in: ${note}`));
    WRITING.filter((l) => !offered.includes(l)).forEach((l) => assert.ok(!note.includes(l), `${l} not in: ${note}`));
  });
  // nothing to ask for: the note says so, and names no action
  const viewOnly = staffNoteText({ canPropose: false, approvalReady: true, dismissalsReady: true });
  assert.equal(viewOnly, staffNoteText({ canPropose: true, approvalReady: false, dismissalsReady: false }));
  WRITING.forEach((l) => assert.ok(!viewOnly.includes(l)));
});

test('the staff note sits in the footer where an admin has Accept all, not above the table', () => {
  const page = source('ReorderRecommendations.jsx');
  const footer = page.indexOf('className="reorder-table-footer"');
  const tag = 'className="ui-note is-locked reorder-view-only-note"';
  const note = page.indexOf(tag);
  const bulk = page.indexOf('className="btn btn-primary reorder-bulk-btn"');
  assert.ok(footer > 0 && bulk > footer && note > bulk, 'the note follows the Accept-all button inside the footer');
  assert.equal(page.indexOf('reorder-view-only-note', note + tag.length), -1, 'one note only');
});

// ── Undo accept (2026-12-08) ────────────────────────────────────────────────

const accepted = (over = {}) => row(1, { actionStatus: 'ACCEPTED', ...over });

test('admin, accepted row: Undo accept in the menu, beside Review order and History', () => {
  const a = rowActions(accepted(), ADMIN);
  assert.equal(a.state, 'decided');
  assert.equal(a.primary, null);
  assert.deepEqual(a.secondary.map((s) => s.id), ['review_order', 'undo_accept', 'history']);
  assert.equal(label(a, 'undo_accept'), 'Undo accept');
  // History needs the server's request tables; the undo does not.
  assert.deepEqual(all(rowActions(accepted(), { ...ADMIN, canSeeHistory: false })), ['review_order', 'undo_accept']);
});

test('accepted at 0 recommended pieces (a quantity was set): it can still be undone', () => {
  assert.ok(all(rowActions(accepted({ orderQty: 0, planQty: 600 }), ADMIN)).includes('undo_accept'));
});

// The server's own rule for POST /recommendations/{key}/reverse (reorder_approval.py require_lp_admin): the admin role
// AND lp.decide. Either one alone is not enough.
test('no Undo accept for a non-admin who holds lp.decide, though Accept and Dismiss are theirs', () => {
  const holder = { ...STAFF, canDecide: true };
  assert.deepEqual(all(rowActions(accepted(), holder)), ['review_order', 'history']);
  assert.equal(rowActions(row(1), holder).primary.id, 'accept');
});

test('no Undo accept for staff, a viewer, or an admin role without lp.decide', () => {
  [STAFF, { ...STAFF, appliesDirectly: true }, VIEWER, { ...ADMIN, canDecide: false }].forEach((ctx) => {
    assert.ok(!all(rowActions(accepted(), ctx)).includes('undo_accept'));
  });
});

test('no Undo accept on a row that is not accepted: pending, dismissed, no order, request open, what-if', () => {
  const rowsAndContexts = [
    [row(1), ADMIN],
    [row(1, { actionStatus: 'DISMISSED' }), ADMIN],
    [row(1, { orderQty: 0 }), ADMIN],
    [row(1), { ...ADMIN, openRequest: { kind: 'quantity_change', key: 7 } }],
    [row(1), { ...ADMIN, whatIf: true }],
    [row(1, { actionStatus: 'ACCEPTED', loadingAction: 'ACCEPTED' }), ADMIN],
  ];
  rowsAndContexts.forEach(([r, ctx]) => assert.ok(!all(rowActions(r, ctx)).includes('undo_accept')));
});

test('Undo accept waits while a bulk accept is running', () => {
  const a = rowActions(accepted(), { ...ADMIN, bulkRunning: true });
  assert.equal(a.secondary.find((s) => s.id === 'undo_accept').disabled, true);
});

test('after the server reverses it, the row is pending again at the recommended quantity', () => {
  const before = accepted({ orderQty: 100, planQty: 240, loadingAction: null });
  const after = rowAfterReversal(before, { status: 'pending', q_i: 100, plan_q_i: 100 });
  assert.equal(after.actionStatus, null);
  assert.equal(after.loadingAction, null);
  assert.equal(after.planQty, 100);
  assert.equal(after.product, before.product);
  assert.equal(rowActions(after, ADMIN).primary.id, 'accept');
  // A server answer without a plan quantity falls back to the row's recommended one.
  assert.equal(rowAfterReversal(before, {}).planQty, 100);
});

test('view only: Review order and nothing that writes', () => {
  const a = rowActions(row(1), VIEWER);
  assert.equal(a.state, 'view_only');
  assert.deepEqual(all(a), ['review_order']);
});

test('what the server hasn\'t set up isn\'t offered', () => {
  const staff = rowActions(row(1), { ...STAFF, approvalReady: false, requestsReady: false, canSeeHistory: false });
  assert.deepEqual(all(staff), ['review_order']);
  const admin = rowActions(row(1), { ...ADMIN, approvalReady: false, canSeeHistory: false });
  assert.deepEqual(all(admin), ['accept', 'review_order', 'dismiss']);
});

test('a request waiting: no decision on offer; an admin can open the request', () => {
  const openRequest = { kind: 'quantity_change', key: 7 };
  const admin = rowActions(row(1), { ...ADMIN, openRequest });
  assert.equal(admin.state, 'open_request');
  assert.equal(admin.primary.id, 'review_request');
  assert.deepEqual(admin.secondary.map((s) => s.id), ['review_order', 'history']);

  const staff = rowActions(row(1), { ...STAFF, openRequest });
  assert.equal(staff.primary.id, 'review_order');
  assert.deepEqual(staff.secondary.map((s) => s.id), ['history']);

  const viewer = rowActions(row(1), { ...VIEWER, openRequest });
  assert.deepEqual(all(viewer), ['review_order']);
  [admin, staff, viewer].forEach((a) => {
    ['accept', 'dismiss', 'quantity', 'request_dismissal'].forEach((id) => assert.ok(!all(a).includes(id), id));
  });
});

test('an accepted or dismissed row has nothing left to decide, for anyone', () => {
  ['ACCEPTED', 'DISMISSED'].forEach((actionStatus) => {
    [ADMIN, STAFF].forEach((ctx) => {
      const a = rowActions(row(1, { actionStatus }), ctx);
      assert.equal(a.state, 'decided');
      assert.equal(a.primary, null);
      // The one thing left (2026-12-08): an admin can take an accept back. Nothing decides the row again from here.
      const undo = actionStatus === 'ACCEPTED' && ctx === ADMIN ? ['undo_accept'] : [];
      assert.deepEqual(a.secondary.map((s) => s.id), ['review_order', ...undo, 'history']);
    });
  });
});

test('a what-if row was never saved: nothing to decide and no history', () => {
  const a = rowActions(row(1), { ...ADMIN, whatIf: true });
  assert.equal(a.state, 'what_if');
  assert.deepEqual(all(a), ['review_order']);
});

test('a row being saved offers nothing', () => {
  assert.deepEqual(rowActions(row(1, { loadingAction: 'ACCEPTED' }), ADMIN), { state: 'loading', primary: null, secondary: [] });
});

test('while a bulk accept runs, a row\'s own decisions wait', () => {
  const a = rowActions(row(1), { ...ADMIN, bulkRunning: true });
  assert.equal(a.primary.disabled, true);
  assert.equal(a.secondary.find((s) => s.id === 'dismiss').disabled, true);
  assert.equal(a.secondary.find((s) => s.id === 'quantity').disabled, true);
  assert.equal(a.secondary.find((s) => s.id === 'review_order').disabled, undefined);
});

// ── Bulk accept ─────────────────────────────────────────────────────────────

test('bulk: flagged rows, open requests and decided rows are left out, each under its reason', () => {
  const list = [
    row(1, { needsReview: true }),
    row(2),
    row(3, { actionStatus: 'ACCEPTED' }),
    row(4),
    row(5, { loadingAction: 'ACCEPTED' }),
    row(6, { needsReview: true }), // also has a request open: the request is what blocks it first
  ];
  const { eligible, excluded } = splitBulkRows(list, (r) => r.id === 4 || r.id === 6);
  assert.deepEqual(ids(eligible), [2]);
  assert.deepEqual(ids(excluded.flagged), [1]);
  assert.deepEqual(ids(excluded.openRequest), [4, 6]);
  assert.deepEqual(ids(excluded.decided), [3]);
});

test('bulk: the eligible list is the very rows given, in their order', () => {
  const list = [row(1), row(2), row(3)];
  const { eligible } = splitBulkRows(list);
  eligible.forEach((r, i) => assert.equal(r, list[i]));
});

test('bulk: a row not in the stock count but not flagged is submitted, and counted for the warning', () => {
  const list = [row(1, { stockNotInCount: true, needsReview: false }), row(2)];
  const { eligible } = splitBulkRows(list);
  assert.deepEqual(ids(eligible), [1, 2]);
  assert.equal(bulkSummary(eligible).notInCount, 1);
});

test('bulk: the figures are counted from the list that is submitted', () => {
  const list = [
    row(1, { urgency: 'CRITICAL', orderQty: 720 }),
    row(2, { urgency: 'CRITICAL', orderQty: 480.4, stockNotInCount: true }),
    row(3, { orderQty: 0 }),
    row(4, { orderQty: null }),
  ];
  // 480.4 counts as 481, the whole pieces the table shows (formatNumber wholeUnits).
  assert.deepEqual(bulkSummary(list), { count: 4, totalPieces: 1201, critical: 2, notInCount: 1 });
  assert.deepEqual(bulkSummary([]), { count: 0, totalPieces: 0, critical: 0, notInCount: 0 });
});

test('bulk: a row that orders nothing is left out, ahead of being flagged, and has its own reason', () => {
  const list = [
    row(1),
    row(2, { orderQty: 0 }),
    row(3, { orderQty: 0, needsReview: true }),
    row(4, { orderQty: 0, actionStatus: 'ACCEPTED' }), // already decided: said as that
    row(5, { orderQty: 0 }), // a request open: said as that
  ];
  const { eligible, excluded } = splitBulkRows(list, (r) => r.id === 5);
  assert.deepEqual(ids(eligible), [1]);
  assert.deepEqual(ids(excluded.noOrder), [2, 3]);
  assert.deepEqual(ids(excluded.flagged), []);
  assert.deepEqual(ids(excluded.decided), [4]);
  assert.deepEqual(ids(excluded.openRequest), [5]);
});

// ── Rows that order nothing ─────────────────────────────────────────────────

test('a row orders nothing at 0 pieces or no quantity, and an accepted quantity counts', () => {
  assert.equal(ordersNothing(row(1, { orderQty: 0 })), true);
  assert.equal(ordersNothing(row(1, { orderQty: null })), true);
  assert.equal(ordersNothing(row(1, { orderQty: 0.4 })), false); // shows as 1 piece, as the table rounds it
  assert.equal(ordersNothing(row(1, { orderQty: 0, planQty: 600, actionStatus: 'ACCEPTED' })), false);
});

test('only a row with something to order and no decision is waiting for one', () => {
  assert.equal(awaitsDecision(row(1)), true);
  assert.equal(awaitsDecision(row(1, { orderQty: 0 })), false);
  assert.equal(awaitsDecision(row(1, { actionStatus: 'DISMISSED' })), false);
});

test('admin, nothing to order: no Accept or Dismiss, a quantity can still be set', () => {
  const a = rowActions(row(1, { orderQty: 0 }), ADMIN);
  assert.equal(a.state, 'no_order');
  assert.equal(a.primary, null);
  assert.deepEqual(a.secondary.map((s) => s.id), ['review_order', 'quantity', 'history']);
});

test('staff, nothing to order: no dismissal to ask for, a quantity can still be requested', () => {
  const a = rowActions(row(1, { orderQty: 0 }), STAFF);
  assert.equal(a.state, 'no_order');
  assert.deepEqual(a.secondary.map((s) => s.id), ['review_order', 'quantity', 'history']);
  assert.equal(label(a, 'quantity'), 'Request quantity change');
});

test('view only, nothing to order: only the review', () => {
  const a = rowActions(row(1, { orderQty: 0 }), VIEWER);
  assert.equal(a.state, 'no_order');
  assert.deepEqual(all(a), ['review_order']);
});

test('nothing to order does not hide what the row is already doing', () => {
  const zero = { orderQty: 0 };
  assert.equal(rowActions(row(1, { ...zero, actionStatus: 'ACCEPTED' }), ADMIN).state, 'decided');
  assert.equal(rowActions(row(1, { ...zero, loadingAction: 'ACCEPTED' }), ADMIN).state, 'loading');
  assert.equal(rowActions(row(1, zero), { ...ADMIN, whatIf: true }).state, 'what_if');
  // A request to order some of it, still waiting for an admin.
  assert.equal(rowActions(row(1, zero), { ...ADMIN, openRequest: { kind: 'quantity_change', key: 7 } }).state, 'open_request');
});

test('the reason follows why the row reached 0 pieces', () => {
  assert.match(noOrderReason(row(1, { orderQty: 0 })), /Stock already covers/);
  assert.match(noOrderReason(row(1, { orderQty: 0, shortUnits: 480 })), /allocation left nothing/);
});

test('recommendation reasons distinguish a safety-stock breach and a missing count', () => {
  const reasons = recommendationReasons(row(1, {
    stock: 4, safetyStock: 8, rop: 14, stockNotInCount: true, forecast: 6,
    needsReview: true, reviewReasons: ['collapse'], shortUnits: 3,
  }));
  assert.ok(reasons.some((reason) => /missing from the opening stock count/.test(reason)));
  assert.ok(reasons.some((reason) => /below safety stock/.test(reason)));
  assert.ok(reasons.some((reason) => /allocation cut 3 pieces/.test(reason)));
  assert.ok(reasons.some((reason) => /sales over the last 3 months/.test(reason)));
  assert.ok(reasons.some((reason) => /allocated or committed stock is not supplied/.test(reason)));
});

test('recommendation reasons report a below-target stock level and unavailable inputs', () => {
  const belowTarget = recommendationReasons(row(1, { stock: 10, safetyStock: 8, rop: 14, forecast: 7 }));
  assert.ok(belowTarget.some((reason) => /below target stock/.test(reason)));

  const unavailable = recommendationReasons(row(2, { stock: null, safetyStock: 8, rop: 14, forecast: null }));
  assert.ok(unavailable.some((reason) => /cannot be determined/.test(reason)));
  assert.ok(unavailable.some((reason) => /forecast is unavailable/.test(reason)));
});

// ── A plan that started from a projection ───────────────────────────────────

test('only a projected opening is worded as one, and it names the count it started from', () => {
  const projected = { opening_basis: 'projected', period: '2026-03', counted_on: '2026-04-06', count_now_loaded: false };
  assert.equal(isProjectedOpening(projected), true);
  assert.equal(isProjectedOpening({ opening_basis: 'count', period: '2026-02' }), false);
  assert.equal(isProjectedOpening({ opening_basis: null }), false);
  assert.equal(isProjectedOpening(null), false);
  assert.equal(projectedLabel(projected), 'projected from the Mar 2026 count');
  const note = projectedNote(projected);
  assert.match(note, /^PROJECTED opening stock \(from the Mar 2026 count, counted Apr 6, 2026, plus orders on the way, less sales\)/);
  assert.ok(!note.includes('arrived since'));
});

test('a projected opening says when the count it stood in for has arrived, and copes with no count date', () => {
  const note = projectedNote({ opening_basis: 'projected', period: '2026-03', counted_on: null, count_now_loaded: true });
  assert.match(note, /from the Mar 2026 count, plus orders/);
  assert.match(note, /arrived since/);
});

// ── What the page says about a quantity ─────────────────────────────────────

test('the suggested quantity is called the month\'s total on the page and in the drawer, in one set of words', () => {
  assert.match(MONTH_TOTAL_NOTE, /total for the month/);
  assert.match(MONTH_TOTAL_NOTE, /weekly purchase orders/);
  ['ReorderRecommendations.jsx', 'ReorderReviewDrawer.jsx'].forEach((name) => {
    assert.ok(source(name).includes('MONTH_TOTAL_NOTE'), name);
  });
  assert.ok(source('DataDictionary.jsx').includes('Nothing in the system divides it into weekly purchase orders'));
});

test('the planning cycle is a dropdown only when there is more than one to choose', () => {
  const page = source('ReorderRecommendations.jsx');
  assert.ok(page.includes("cycles.length > 1 ? ' has-choice' : ''"));
  assert.match(page, /\{cycles\.length > 1 && \(\s*<select/);
});

// ── Small helpers ───────────────────────────────────────────────────────────

test('cases: whole, not whole, under one, and no pack size', () => {
  assert.equal(casesNote(47160, 360), '131 cases × 360');
  assert.equal(casesNote(360, 360), '1 case × 360');
  assert.equal(casesNote(1000, 288), '≈ 3 cases of 288');
  assert.equal(casesNote(100, 288), 'under 1 case of 288');
  assert.equal(casesNote(100, null), null);
  assert.equal(casesNote(0, 24), null);
  assert.equal(casesNote(null, 24), null);
});

test('a cases column drops the word its heading already says', () => {
  assert.equal(casesCell('131 cases × 360'), '131 × 360');
  assert.equal(casesCell('1 case × 360'), '1 × 360');
  assert.equal(casesCell('≈ 3 cases of 288'), '≈ 3 of 288');
  assert.equal(casesCell('under 1 case of 288'), 'under 1 of 288');
  assert.equal(casesCell(null), null);
});

test('the table\'s tier follows the width it has', () => {
  assert.equal(tableTier(1400), 'full');
  assert.equal(tableTier(1000), 'compact');
  assert.equal(tableTier(700), 'tablet');
  assert.equal(tableTier(360), 'cards');
});

test('last update reads in words', () => {
  const now = 1_000_000_000;
  assert.equal(formatUpdatedAgo(null, now), '—');
  assert.equal(formatUpdatedAgo(now - 5_000, now), 'Just now');
  assert.equal(formatUpdatedAgo(now - 300_000, now), '5 min ago');
});

// ── The plan the page reads ─────────────────────────────────────────────────

test('the page reads the whole plan, so a decided row stays on it after a reload', () => {
  // Manuscript 4.2.3.3: a decided row stays part of the plan. The API's default is the current cycle's plan rows.
  const page = source('ReorderRecommendations.jsx');
  assert.ok(page.includes('getRecommendations({ principal })'));
  assert.ok(!page.includes("status: 'pending'"));
});

test('how much of the plan orders counts decided rows, and an accepted quantity', () => {
  const rows = [
    row(1, { planQty: 720 }),
    row(2, { planQty: 480, actionStatus: 'ACCEPTED' }),
    row(3, { planQty: 96, actionStatus: 'DISMISSED' }),
    row(4, { planQty: 0 }),
    row(5, { planQty: 0, actionStatus: 'ACCEPTED' }),
  ];
  assert.deepEqual(planOrderCounts(rows), { ordering: 3, none: 2 });
  assert.deepEqual(planOrderCounts([]), { ordering: 0, none: 0 });
});

// ── What the labels say ─────────────────────────────────────────────────────

test('cover is described as the API now serves it: pieces over pieces', () => {
  assert.match(COVER_BASIS_NOTE, /Stock in pieces ÷ average daily sales in pieces/);
  ['ReorderRecommendations.jsx', 'ReorderReviewDrawer.jsx'].forEach((file) => {
    const text = source(file);
    assert.ok(!text.includes('peso basis'), file);
    assert.ok(!text.includes('₱ basis'), file);
    assert.ok(!text.includes('Stock at last purchase price'), file);
  });
});

test('revenue share names the window it is measured over', () => {
  assert.equal(revenueShareBasis('unilever', 'Feb 2026'), 'of revenue over the 12 months to Feb 2026');
  assert.equal(revenueShareBasis('delmonte', 'Dec 2025'), 'of Dec 2025 revenue');
});

// ── The provisional notice ──────────────────────────────────────────────────

test('the provisional detail states what the run recorded, and only that', () => {
  const detail = provisionalDetail({
    inputs: { warehouse_capacity: 1000, allocation_pct: 90, storage_cost_per_unit: 1.5, default_procurement_cost_per_unit: 20 },
    countLabel: 'counted Jan 2, 2026',
    countFlag: 'accepted for now',
    notes: ['A data note.'],
  });
  ['1,000 pieces', '90% of last year', '₱1.50 a piece a month', '₱20.00 a piece where it gives none', 'Stock counted Jan 2, 2026: accepted for now.', 'A data note.']
    .forEach((part) => assert.ok(detail.includes(part), part));
  assert.equal(provisionalDetail({ inputs: {} }), '');
  assert.equal(provisionalDetail(), '');
  assert.ok(!provisionalDetail({ inputs: { allocation_pct: 90 } }).includes('Warehouse'));
});

// ── What is below target, what forecasts nothing, what the plan leaves out ───

test('the below-target group contains every row below its target stock', () => {
  const list = [
    row(1, { urgency: 'CRITICAL' }), row(2, { urgency: 'URGENT' }), row(3, { urgency: 'PLANNED' }), row(4, { urgency: 'NO DATA' }),
  ];
  assert.deepEqual(ids(list.filter(isBelowTarget)), [1, 2]);
  const page = source('ReorderRecommendations.jsx');
  assert.ok(page.includes('likelyOutFirst(rankedRows.filter(isActNow))'));
  assert.ok(!page.includes('ACT_NOW_COUNT'), 'no fixed length with no recorded basis');
  assert.ok(!source('Dashboard.jsx').includes('the 20 with'), 'the Dashboard describes the same rule');
});

// ── Act Now's figures (adviser feedback, 2026-11-09) ────────────────────────

test('Act Now counts Critical and Urgent rows, and a row not in the stock count once', () => {
  const list = [
    row(1, { urgency: 'CRITICAL', stockNotInCount: true }),
    row(2, { urgency: 'URGENT' }),
    row(3, { urgency: 'CRITICAL' }),
    row(4, { urgency: 'URGENT', stockNotInCount: true }),
    row(5, { urgency: 'PLANNED', stockNotInCount: true }),
    row(6, { urgency: 'NO DATA' }),
  ];
  const summary = actNowSummary(list);
  assert.deepEqual(summary, { belowTarget: 4, open: 4, notInCountOpen: 2 });
  // Not 4 + 3: a row both below target and missing from the count is one row.
  const notInCount = list.filter((r) => r.stockNotInCount).length;
  assert.notEqual(summary.open, summary.belowTarget + notInCount);
});

test('the adviser\'s case: 23 below target with 8 of them not in the count is 23, never 31', () => {
  const list = [
    ...Array.from({ length: 8 }, (_, i) => row(i + 1, { urgency: 'CRITICAL', stockNotInCount: true })),
    ...Array.from({ length: 10 }, (_, i) => row(i + 9, { urgency: 'CRITICAL' })),
    ...Array.from({ length: 5 }, (_, i) => row(i + 19, { urgency: 'URGENT' })),
    ...Array.from({ length: 4 }, (_, i) => row(i + 24, { urgency: 'PLANNED' })),
  ];
  const summary = actNowSummary(list);
  assert.deepEqual(summary, { belowTarget: 23, open: 23, notInCountOpen: 8 });
  assert.equal(actNowNotInCountNote(summary.notInCountOpen), 'Of which 8 are not in the stock count (treated as 0).');
  assert.equal(actNowHeading(summary), 'Act now — 23 SKUs below target stock, by revenue at risk');
});

test('a decided row leaves Act Now\'s open count but stays below target', () => {
  const list = [
    row(1, { urgency: 'CRITICAL', actionStatus: 'accepted' }),
    row(2, { urgency: 'URGENT', actionStatus: 'dismissed', stockNotInCount: true }),
    row(3, { urgency: 'CRITICAL' }),
  ];
  assert.deepEqual(actNowSummary(list), { belowTarget: 3, open: 1, notInCountOpen: 0 });
});

test('a row that orders nothing has no decision to make, so open leaves it out', () => {
  const list = [
    row(1, { urgency: 'CRITICAL', orderQty: 0 }),
    row(2, { urgency: 'URGENT', orderQty: null }),
    row(3, { urgency: 'CRITICAL', orderQty: 100, planQty: 0 }),
    row(4, { urgency: 'CRITICAL', orderQty: 0, stockNotInCount: true }),
  ];
  assert.deepEqual(actNowSummary(list), { belowTarget: 4, open: 0, notInCountOpen: 0 });
});

test('open is never more than belowTarget, and notInCountOpen never more than open', () => {
  const list = [];
  ['CRITICAL', 'URGENT', 'PLANNED', 'NO DATA'].forEach((urgency) => {
    [null, 'accepted', 'dismissed'].forEach((actionStatus) => {
      [0, 96].forEach((orderQty) => {
        [true, false].forEach((stockNotInCount) => {
          list.push(row(list.length + 1, { urgency, actionStatus, orderQty, stockNotInCount }));
        });
      });
    });
  });
  for (let n = 0; n <= list.length; n += 1) {
    const { belowTarget, open, notInCountOpen } = actNowSummary(list.slice(0, n));
    assert.ok(open <= belowTarget, `open ${open} > belowTarget ${belowTarget} over ${n} rows`);
    assert.ok(notInCountOpen <= open, `notInCountOpen ${notInCountOpen} > open ${open} over ${n} rows`);
  }
  assert.deepEqual(actNowSummary(list), { belowTarget: 24, open: 4, notInCountOpen: 2 });
});

test('the Act Now heading helper words each count', () => {
  assert.equal(actNowHeading({ belowTarget: 23, open: 23 }), 'Act now — 23 SKUs below target stock, by revenue at risk');
  assert.equal(
    actNowHeading({ belowTarget: 23, open: 18 }),
    'Act now — 23 SKUs below target stock, by revenue at risk, 18 still to decide',
  );
  assert.equal(actNowHeading({ belowTarget: 1, open: 1 }), 'Act now — 1 SKU below target stock, by revenue at risk');
  assert.equal(actNowHeading({ belowTarget: 0, open: 0 }), 'Act now — no SKU is below its target stock');
});

// The page's Act Now: since the mockup pass (2026-11-25, table and tiles 2026-11-28)
// the alert, the Act now tile and the numbered Act now card, in place of
// tfibasanc's card (merge of 2026-11-20). Still one set of groups from
// actNowGroups, never a count the page works out on its own.
test('the Act Now tile and card are read from actNowGroups', () => {
  const page = source('ReorderRecommendations.jsx');
  assert.ok(page.includes('const actNow = actNowGroups(rankedRows, meta?.notPlanned || []);'));
  assert.ok(page.includes('value={localeOrDash(actNow.total)}'), 'the Act now tile');
  assert.ok(page.includes('const actRows = [...actNow.orderFirst, ...actNow.orderNow];'), 'the numbered Act now card');
  assert.ok(!page.includes('topRows.filter(awaitsDecision)'), 'no count of its own');
});

test('the Act Now note names the SKUs not in the stock count, and says nothing when there are none', () => {
  assert.equal(actNowNotInCountNote(0), null);
  assert.equal(actNowNotInCountNote(1), 'Of which 1 is not in the stock count (treated as 0).');
  assert.equal(actNowNotInCountNote(8), 'Of which 8 are not in the stock count (treated as 0).');
});

test('the Not in Stock Count card says how many Act Now already counts', () => {
  assert.equal(notInCountVsActNow(8, 8).context, 'all in Act Now');
  assert.equal(notInCountVsActNow(1, 1).context, 'in Act Now');
  assert.equal(notInCountVsActNow(8, 6).context, '6 in Act Now');
  assert.equal(notInCountVsActNow(3, 0).context, 'none in Act Now');
  assert.deepEqual(notInCountVsActNow(0, 0), { context: null, tip: null });
  assert.match(notInCountVsActNow(8, 6).tip, /^6 of the 8 are below target stock/);
});

test('every not-in-count marker wears the critical red, none the amber', () => {
  const css = source('ReorderRecommendations.css');
  const block = (text, selector) => text.slice(text.indexOf(`${selector} {`), text.indexOf('}', text.indexOf(`${selector} {`)));
  assert.ok(block(css, '.reorder-count-flag').includes('var(--color-severity-critical-bg)'));
  assert.ok(block(css, '.reorder-bulk-warning').includes('var(--color-severity-critical-bg)'));
  // The Act Now card's out-of-stock tile is its deepest red (adviser feedback, 2026-11-17).
  assert.ok(css.includes('.reorder-actnow-tile.is-first { --tile-tone: var(--actnow-first); }'));
  assert.ok(!/#C77A0A/i.test(css), 'the old amber accent is gone');
  assert.ok(block(source('ReorderReviewDrawer.css'), '.reorder-drawer-warning.is-critical').includes('var(--color-severity-critical-bg)'));
  assert.ok(source('ReorderReviewDrawer.jsx').includes('<Warning tone="critical">'));
  assert.ok(source('ReorderNotPlanned.jsx').includes('className="reorder-count-flag"'));
});

test('a row forecast to sell nothing stays out of Accept all, under its own reason', () => {
  const list = [
    row(1, { forecast: 0, orderQty: 1104 }),
    row(2, { forecast: 0.08, orderQty: 204, needsReview: true }),
    row(3, { forecast: 0, orderQty: 0 }),
    row(4, { forecast: 1, orderQty: 96 }),
    row(5, { orderQty: 96 }), // no forecast figure: unknown, not a forecast of nothing
  ];
  assert.deepEqual(list.map(forecastsNoSales), [true, true, false, false, false]);
  const { eligible, excluded } = splitBulkRows(list);
  assert.deepEqual(ids(eligible), [4, 5]);
  assert.deepEqual(ids(excluded.noSalesForecast), [1]);
  assert.deepEqual(ids(excluded.flagged), [2], 'a flagged row is counted as flagged');
  assert.deepEqual(ids(excluded.noOrder), [3]);
  // Held out of the bulk accept, not out of the plan: someone can still accept it from its own row.
  assert.equal(rowActions(list[0], { canDecide: true }).primary.id, 'accept');
});

test('a no-order reason names a flagged count, and only where the stock is the reason', () => {
  const count = { countLabel: 'counted Mar 2, 2026', countFlag: 'accepted for planning, pending SSM confirmation (decided 2026-10-03)' };
  assert.match(noOrderReason(row(1, { orderQty: 0 }), count), /depends on the stock counted Mar 2, 2026, accepted for planning, pending SSM confirmation \(decided 2026-10-03\)\.$/);
  assert.ok(!noOrderReason(row(1, { orderQty: 0 }), { countLabel: 'counted Mar 2, 2026' }).includes('depends on'), 'an unflagged count');
  assert.ok(!noOrderReason(row(1, { orderQty: 0, shortUnits: 480 }), count).includes('depends on'), 'cut by the allocation');
  assert.match(noOrderReason(row(1, { orderQty: 0 }), { countLabel: 'x', countFlag: 'ends in a stop.' }), /ends in a stop\.$/);
});

test('the not-planned lede counts every reason and names the ABC month', () => {
  const items = [
    ...Array.from({ length: 3 }, () => ({ reason: 'mase_gate' })),
    { reason: 'insufficient_data' },
    { reason: 'other' },
  ];
  assert.equal(
    notPlannedLede(items, 'Feb 2026'),
    '5 top sellers (Class A as of Feb 2026) have no suggested order: 3 with a forecast that did not pass the accuracy check, '
      + '1 with too little sales history, 1 for another reason.',
  );
  assert.equal(
    notPlannedLede([{ reason: 'dead' }], null),
    '1 top seller (Class A) has no suggested order: 1 with no sale in the last 6 months.',
  );
});

test('a not-planned row gives a short reason, and the sentence for one it does not name', () => {
  assert.equal(notPlannedWhy({ reason: 'mase_gate', mase: 1.25 }), 'Forecast accuracy check not passed (MASE 1.25)');
  assert.equal(notPlannedWhy({ reason: 'mase_gate', mase: 1.004 }), 'Forecast accuracy check not passed (MASE 1.004)');
  assert.equal(notPlannedWhy({ reason: 'mase_gate', mase: null }), 'Forecast accuracy check not passed');
  assert.equal(notPlannedWhy({ reason: 'insufficient_data' }), 'Too little sales history to forecast');
  assert.equal(notPlannedWhy({ reason: 'dead' }), 'No sale in the last 6 months');
  assert.equal(notPlannedWhy({ reason: 'other', reason_text: 'No plan row.' }), 'No plan row.');
});

test('the not-planned list reads lowest cover first, and no figure last', () => {
  const items = [
    { sku_id: 'U-2', days_of_cover: 15.2, revenue_share: 0.02 },
    { sku_id: 'U-3', days_of_cover: 0, revenue_share: 0.02 },
    { sku_id: 'U-4', days_of_cover: null, revenue_share: 0.9 },
    { sku_id: 'U-5', days_of_cover: 15.2, revenue_share: 0.05 },
  ];
  assert.deepEqual(notPlannedByCover(items).map((i) => i.sku_id), ['U-3', 'U-5', 'U-2', 'U-4']);
  assert.equal(items[0].sku_id, 'U-2'); // the server's list is left as it came
});

test('the not-planned list offers no quantity and no decision', () => {
  const list = source('ReorderNotPlanned.jsx');
  ['q_i', 'orderQty', 'decideRecommendation', 'rowActions'].forEach((word) => {
    assert.ok(!list.includes(word), word);
  });
  const page = source('ReorderRecommendations.jsx');
  assert.ok(page.includes("view === 'all' && meta?.notPlanned?.length > 0"));
});

// ── Likely out of stock (adviser feedback, 2026-11-09) ──────────────────────

test('within Act Now, likely out of stock comes first and the rest keep their order', () => {
  const list = [row(1), row(2, { stockNotInCount: true }), row(3), row(4, { stockNotInCount: true })];
  assert.deepEqual(ids(likelyOutFirst(list)), [2, 4, 1, 3]);
  assert.deepEqual(ids(list), [1, 2, 3, 4]); // the list it was given is left as it came
});

const notPlannedRow = (sku, reason, notInCount = true) => ({ sku_id: sku, reason, stock_not_in_count: notInCount });

test('Act Now: three groups in priority order, each SKU counted once, the total their sum', () => {
  const plan = [
    row(1, { sku: 'P1', urgency: 'CRITICAL', stockNotInCount: true }),
    row(2, { sku: 'P2', urgency: 'CRITICAL' }),
    row(3, { sku: 'P3', urgency: 'URGENT' }),
    row(4, { sku: 'P4', urgency: 'PLANNED' }),
    row(5, { sku: 'P5', urgency: 'URGENT', stockNotInCount: true, actionStatus: 'ACCEPTED' }), // decided
    row(6, { sku: 'P6', urgency: 'PLANNED', stockNotInCount: true }), // likely out, not below target: still order first
  ];
  const notPlanned = [
    notPlannedRow('N1', 'mase_gate'),
    notPlannedRow('N2', 'insufficient_data'),
    notPlannedRow('N3', 'mase_gate', false), // in the stock count: not here at all
    notPlannedRow('N4', 'dead'),
    notPlannedRow('P2', 'mase_gate'), // also in the plan: the plan's row counts, this one doesn't
    notPlannedRow('N1', 'mase_gate'), // the same SKU twice
  ];
  const g = actNowGroups(plan, notPlanned);
  assert.deepEqual(ids(g.orderFirst), [1, 6]);
  assert.deepEqual(ids(g.orderNow), [2, 3]);
  assert.deepEqual(g.checkManually.map((i) => i.sku_id), ['N1', 'N2']);
  assert.deepEqual(g.confirm.map((i) => i.sku_id), ['N4']);
  assert.equal(g.total, 6);
  const all = [...g.orderFirst.map((r) => r.sku), ...g.orderNow.map((r) => r.sku), ...g.checkManually.map((i) => i.sku_id),
    ...g.confirm.map((i) => i.sku_id)];
  assert.equal(new Set(all).size, all.length, 'no SKU in two groups');
});

test('Act Now goes down as the plan rows are decided, and reaches 0', () => {
  const plan = [row(1, { urgency: 'CRITICAL', stockNotInCount: true }), row(2, { urgency: 'URGENT' })];
  assert.equal(actNowGroups(plan).total, 2);
  assert.equal(actNowGroups(plan.map((r) => ({ ...r, actionStatus: 'DISMISSED' }))).total, 0);
  // The table's filter still lists every likely-out-of-stock row, decided or not.
  assert.deepEqual(ids(filterRows([{ ...plan[0], actionStatus: 'ACCEPTED' }], { view: 'not_in_count' })), [1]);
  assert.ok(source('ReorderActNowCard.jsx').includes('No top sellers need action right now.'));
});

test('the second row filter lists below-target rows that are in the stock count', () => {
  assert.deepEqual(ids(filterRows(rows, { view: 'below_target' })), [2, 3]);
  assert.equal(parseView(new URLSearchParams('view=below_target')), 'below_target');
});

test('Act Now notes and the grey line, from the rows own figures and reasons', () => {
  assert.equal(belowTargetHint([row(1, { urgency: 'CRITICAL' }), row(2, { urgency: 'URGENT' }), row(3, { urgency: 'CRITICAL' })]),
    'Below target stock. 2 critical, 1 urgent.');
  assert.equal(belowTargetHint([]), 'Below target stock.');
  assert.equal(checkManuallyNote([notPlannedRow('A', 'mase_gate')]), 'Not in the plan. Forecast not reliable yet.');
  assert.equal(checkManuallyNote([notPlannedRow('A', 'mase_gate'), notPlannedRow('B', 'insufficient_data')]),
    'Not in the plan. 1 forecast not reliable yet, 1 too little sales history.');
  const dead = ['A', 'B', 'C', 'D'].map((sku) => notPlannedRow(sku, 'dead'));
  assert.equal(confirmLine(dead), '4 more top sellers may be discontinued: not in the count, no sale in 6 months. Confirm with SSM');
  assert.equal(confirmLine([notPlannedRow('A', 'dead')]),
    '1 more top seller may be discontinued: not in the count, no sale in 6 months. Confirm with SSM');
  assert.equal(confirmLine([]), null);
  assert.deepEqual(notPlannedLikelyOut(dead).length, 4);
});

test('one label for a product missing from the stock count, wherever it is shown', () => {
  // The Reorder page names the count and says 0 was assumed (2026-12-05, zeroOrderLabels.test.js); the other pages
  // keep "Out of stock (not counted)".
  ['ReorderRecommendations.jsx', 'ReorderNotPlanned.jsx', 'ReorderTableControls.jsx', 'ReorderReviewDrawer.jsx',
    'SKUForecast.jsx', 'OrderCards.jsx', 'DataDictionary.jsx'].forEach((name) => {
    const text = source(name);
    assert.ok(text.includes(name.startsWith('Reorder') ? 'notInCountLabel' : 'OUT_OF_STOCK_NOT_COUNTED'), name);
    assert.ok(!/Not in (the )?stock count['<]|>Not in count<|LIKELY_OUT_OF_STOCK|ikely out of stock['<`]/.test(text), name);
  });
  // A counted 0 keeps its own label.
  const labels = readFileSync(new URL('../labels.js', import.meta.url), 'utf8');
  assert.ok(labels.includes("export const OUT_OF_STOCK = 'Out of stock';"));
  assert.ok(labels.includes("export const OUT_OF_STOCK_NOT_COUNTED = 'Out of stock (not counted)';"));
});

// The tiles under the alert (2026-11-28; the strip under the old Act Now card before)
// open the table on their rows; No order needed is in the table's Filter menu.
test('the tiles filter the table to the rest of the plan, every row in one of its two views', () => {
  const list = [
    row(1, { urgency: 'CRITICAL', stockNotInCount: true }),
    row(2, { urgency: 'URGENT' }),
    row(3, { urgency: 'PLANNED', orderQty: 50 }),
    row(4, { urgency: 'PLANNED', orderQty: 0 }),
    row(5, { urgency: 'PLANNED', orderQty: 12, actionStatus: 'ACCEPTED' }), // decided: still listed
  ];
  assert.deepEqual(ids(filterRows(list, { view: 'review_later' })), [3, 5]);
  assert.deepEqual(ids(filterRows(list, { view: 'no_order' })), [4]);
  assert.deepEqual(ids(list.filter((r) => !isActNow(r))), [3, 4, 5]);
  const page = source('ReorderRecommendations.jsx');
  ["filterFromActNow('review_later')", "filterFromActNow('below_target')", "filterFromActNow('not_in_count')", 'onOpen={showWholePlan}'].forEach((call) => {
    assert.ok(page.includes(call), call);
  });
  assert.ok(source('ReorderTableControls.jsx').includes("{ view: 'no_order', label: 'No order needed' }"), 'No order needed, in the Filter menu');
  assert.ok(!page.includes('<KPICard'), 'the old KPI cards are gone');
});

test('the Act Now tiles: their labels, chips and links, and Manual order in the not-planned list', () => {
  const card = source('ReorderActNowCard.jsx');
  ["'Order ready · do first'", "'Order ready'", 'chip: MANUAL_ORDER', 'label: BELOW_TARGET',
    "'Not in the stock count, so treated as 0.'", "onFilterTable('not_in_count')", "onFilterTable('below_target')",
    "onOpenNotPlanned('checkManually')", "onOpenNotPlanned('confirm')"].forEach((part) => {
    assert.ok(card.includes(part), part);
  });
  assert.ok(source('ReorderNotPlanned.jsx').includes('{MANUAL_ORDER}'));
});
