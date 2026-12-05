import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  classLine, className, missingClassesNote, orderStatus, pctText, planVsRuleVerdict, ruleDirection, ruleSidesVerdict, sideLines,
  sideName,
} from './planVsRule.js';

test('the direction follows the served sign: positive is less, negative is more', () => {
  assert.equal(ruleDirection(16), 'less');
  assert.equal(ruleDirection(-12), 'more');
  assert.equal(ruleDirection(0), 'same');
  assert.equal(ruleDirection(null), null);
  assert.equal(ruleDirection(undefined), null);
});

test('percent: whole from 10 up, one decimal below, never signed', () => {
  assert.equal(pctText(-12.04), '12%');
  assert.equal(pctText(4.5), '4.5%');
  assert.equal(pctText(-3), '3%');
});

test('the verdict says good or bad and where the difference sits', () => {
  const more = planVsRuleVerdict({ pct: -12, above: 30, count: 108, weeks: 3 });
  // Pieces only on this card, so no money words and no why sentence (2026-12-05, audit UI-4).
  assert.match(more, /^More stock than the rule asks\. 30 of 108/);
  assert.doesNotMatch(more, /money|swing/);
  assert.match(more, /30 of 108 products get more than 3 weeks/);
  assert.match(more, /The other 78 get 3 weeks or less\./);
  assert.match(planVsRuleVerdict({ pct: 5, above: 0, count: 10, weeks: 3 }), /^Less stock .* No product gets more than 3 weeks\.$/);
  assert.equal(planVsRuleVerdict({ pct: 0, above: 1, count: 2 }), 'The same stock as the rule asks.');
  assert.equal(planVsRuleVerdict({ pct: null }), null);
  // Without the counts, no split sentence is invented.
  assert.equal(planVsRuleVerdict({ pct: -1 }), 'More stock than the rule asks.');
});

test('a class line names its products and its own direction', () => {
  assert.equal(classLine({ sku_count: 47, target_vs_rule_pct: -12.3 }), '47 products · 12% more');
  assert.equal(classLine({ sku_count: 1, target_vs_rule_pct: 2 }), '1 product · 2% less');
  assert.equal(classLine({ sku_count: 3, target_vs_rule_pct: null }), '3 products');
  assert.equal(className('A'), 'Class A');
  assert.equal(className(null), 'No class');
});

test('statuses use the Summary tile words, one per rule', () => {
  assert.equal(orderStatus('CRITICAL').label, 'Could run out');
  assert.equal(orderStatus('URGENT').label, 'Running low');
  assert.equal(orderStatus('PLANNED').label, 'Stocked enough');
  assert.equal(orderStatus('CRITICAL').tone, 'danger');
  assert.equal(orderStatus('ODD').label, 'ODD');
});

test('a product missing from the count reads out of stock, whatever its urgency', () => {
  for (const u of ['CRITICAL', 'URGENT', 'PLANNED', 'NO DATA']) {
    assert.equal(orderStatus(u, true).label, 'Out of stock (not counted)');
    assert.equal(orderStatus(u, true).tone, 'danger');
  }
  assert.equal(orderStatus('CRITICAL', false).label, 'Could run out');
});

test('the two sides of the rule: names and the lines under their bars', () => {
  assert.equal(sideName('above', 3), 'More than 3 weeks');
  assert.equal(sideName('at_or_below', 3), '3 weeks or less');
  assert.deepEqual(sideLines({ sku_count: 59, target_vs_rule_pct: -18.2, safety_stock_share_pct: 52.4 }),
    ['59 products · 18% more than the rule', 'safety stock 52% of target']);
  assert.deepEqual(sideLines({ sku_count: 1, target_vs_rule_pct: 7.5, safety_stock_share_pct: null }),
    ['1 product · 7.5% less than the rule']);
});

test('the two-side verdict states figures only: no money words, no why sentence (2026-12-05, audit UI-4)', () => {
  const above = { key: 'above', sku_count: 59, safety_stock_share_pct: 52.4 };
  const below = { key: 'at_or_below', sku_count: 49, safety_stock_share_pct: 21.0 };
  const v = ruleSidesVerdict({ pct: -11.8, sides: [above, below], weeks: 3 });
  assert.match(v, /^More stock than the rule asks\. 59 of 108 products get more than 3 weeks: /);
  assert.match(v, /their safety stock is 52% of their target, against 21% for the other 49, which get 3 weeks or less\./);
  assert.match(v, /which get 3 weeks or less\.$/);
  assert.doesNotMatch(v, /money|swing/);
  assert.match(ruleSidesVerdict({ pct: -11.8, sides: [{ ...above, safety_stock_share_pct: null }, below], weeks: 3 }),
    /59 of 108 products get more than 3 weeks\. The other 49 get 3 weeks or less\.$/);
  assert.match(ruleSidesVerdict({ pct: 5, sides: [below], weeks: 3 }), /No product gets more than 3 weeks\.$/);
  assert.equal(ruleSidesVerdict({ pct: null, sides: [above, below] }), null);
});

test('the card says which classes the plan holds when it is not all three', () => {
  assert.equal(missingClassesNote([{ class: 'A' }], 'Feb 2026'),
    'The plan covers Class A products only (ABC run of Feb 2026): Classes B and C have no plan target, so no bars.');
  assert.equal(missingClassesNote([{ class: 'A' }, { class: 'B' }]),
    'The plan covers Classes A and B products only: Class C has no plan target, so no bars.');
  assert.equal(missingClassesNote([{ class: 'A' }, { class: 'B' }, { class: 'C' }]), null);
  assert.equal(missingClassesNote([{ class: null }]), null);
  assert.equal(missingClassesNote([]), null);
});
