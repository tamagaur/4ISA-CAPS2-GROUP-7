// Wording for rows the plan does not order, products missing from the stock count, and the SKU list's two dashes
// (2026-12-05). Words only: no quantity, total or order of rows depends on any of this. Run: npm test
// The row figures are FIXTURES, not SSM data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { notInCountLabel } from '../labels.js';
import { URGENCY_RULE, notOrdered, urgencyHoverFor, urgencyRuleFor } from './statusRules.js';
import { noOrderReason, recommendationReasons } from './reorderView.js';
import { NO_CATEGORY, categoryText, noClassTitle, staleClassTitle } from './skuLabels.js';

const source = (name) => readFileSync(new URL(`../components/${name}`, import.meta.url), 'utf8');

// A product missing from the count with a forecast of 0: target 0, order 0, which the backend grades PLANNED.
const NO_DEMAND = {
  urgency: 'PLANNED', stock: 0, stockNotInCount: true, forecast: 0, safetyStock: 0, rop: 0, orderQty: 0, planQty: 0,
  shortUnits: 0, zeroOrderReason: null, planningCycleDate: '2026-03-01',
};
// A row the server explains: below nothing, but 0 because accepted orders are on the way (zero_order_reason).
const ON_THE_WAY = {
  ...NO_DEMAND, stock: 500, stockNotInCount: false, forecast: 900, safetyStock: 100, rop: 400,
  zeroOrderReason: '0 because 4,704 pieces are already on the way (1 accepted order of an earlier plan, not yet received).',
};
const COVERED = { ...NO_DEMAND, stock: 900, stockNotInCount: false, forecast: 100, safetyStock: 100, rop: 300 };

test('a row with target 0 and stock not counted says it has no forecast demand, never At or above target stock', () => {
  assert.deepEqual(notOrdered(NO_DEMAND), {
    headline: 'No forecast demand this cycle: not ordered',
    reason: 'The Mar 2026 forecast is 0 pieces, so safety stock and target stock are 0.',
  });
  assert.equal(urgencyRuleFor(NO_DEMAND), null);
  assert.equal(urgencyHoverFor(NO_DEMAND), 'No forecast demand this cycle: not ordered');
  const reasons = recommendationReasons(NO_DEMAND).join(' ');
  assert.match(reasons, /No forecast demand this cycle: not ordered\. The Mar 2026 forecast is 0 pieces/);
  assert.doesNotMatch(reasons, /meets target stock/);
  assert.equal(noOrderReason(NO_DEMAND),
    'No forecast demand this cycle: not ordered. The Mar 2026 forecast is 0 pieces, so safety stock and target stock are 0. '
    + 'There is nothing to accept or dismiss.');
});

test('a 0 the server explains gives its own reason, without claiming there is no demand', () => {
  assert.deepEqual(notOrdered(ON_THE_WAY), { headline: 'Not ordered this cycle', reason: ON_THE_WAY.zeroOrderReason });
  assert.equal(urgencyRuleFor(ON_THE_WAY), null);
  assert.match(noOrderReason(ON_THE_WAY), /4,704 pieces are already on the way/);
  assert.doesNotMatch(noOrderReason(ON_THE_WAY), /No forecast demand|Stock already covers/);
  // A Critical row keeps its own rule line, and its drawer keeps why it is Critical, beside the reason.
  const critical = { ...ON_THE_WAY, urgency: 'CRITICAL', stock: 50 };
  assert.equal(urgencyRuleFor(critical), 'Could run out · below safety stock');
  const reasons = recommendationReasons(critical).join(' ');
  assert.match(reasons, /below safety stock/);
  assert.match(reasons, /Not ordered this cycle\. 0 because 4,704 pieces/);
});

test('rows that are covered by stock, or that order, read as before', () => {
  assert.equal(notOrdered(COVERED), null);
  assert.equal(urgencyRuleFor({ ...COVERED, stock: 350 }), URGENCY_RULE.PLANNED);
  assert.equal(urgencyHoverFor(COVERED), 'At or above target stock: can wait');
  assert.match(noOrderReason(COVERED), /^Stock already covers/);
  assert.equal(notOrdered({ ...NO_DEMAND, planQty: 24 }), null, 'a planner who set a quantity did order');
  assert.equal(urgencyRuleFor({ ...NO_DEMAND, planQty: 24 }), null, 'a target of 0 is never "at or above target"');
});

test('a product missing from the count names the count and says it was counted as 0', () => {
  assert.equal(notInCountLabel('2026-03-02'), 'Out of stock: not in the 2 Mar count (counted as 0)');
  assert.equal(notInCountLabel(null), 'Out of stock: not in the stock count (counted as 0)');
  for (const name of ['ReorderRecommendations.jsx', 'ReorderNotPlanned.jsx', 'ReorderReviewDrawer.jsx', 'ReorderTableControls.jsx']) {
    const text = source(name);
    assert.ok(text.includes('notInCountLabel('), name);
    assert.ok(!/OUT_OF_STOCK_NOT_COUNTED|out of stock \(not counted\)/i.test(text), name);
  }
});

test('a SKU with no class says why, by principal; a stale class names its run', () => {
  assert.equal(noClassTitle({ principal: 'unilever', grain: 'sku' }), 'Not classified: no sales in the last 12 months');
  assert.equal(noClassTitle({ principal: 'delmonte', grain: 'sku' }), 'Not classified: Del Monte is ranked by category, not by item code');
  assert.equal(noClassTitle({ principal: 'delmonte', grain: 'category' }), 'Not classified: no ABC run has ranked this category');
  assert.equal(staleClassTitle({ cat: 'C', catPeriod: '2025-03' }, '2026-02'),
    'Class C comes from the Mar 2025 ABC run; the Feb 2026 run does not rank this product.');
});

test('a product with no category says so', () => {
  assert.equal(NO_CATEGORY, 'Not yet categorised');
  assert.equal(categoryText('UNCLASSIFIED'), NO_CATEGORY);
  assert.equal(categoryText(null), NO_CATEGORY);
  assert.equal(categoryText('COOKING AIDS'), 'COOKING AIDS');
  const page = source('SKUManagement.jsx');
  for (const used of ['categoryText(', 'noClassTitle(', 'staleClassTitle(']) assert.ok(page.includes(used), used);
});
