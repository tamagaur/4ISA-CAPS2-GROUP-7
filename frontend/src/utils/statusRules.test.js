import test from 'node:test';
import assert from 'node:assert/strict';
import { STOCK_RULE, URGENCY_RULE, isMoreThanNeeded, urgencyRuleFor } from './statusRules.js';

test('each badge carries the rule the backend grades it by', () => {
  assert.equal(urgencyRuleFor({ urgency: 'CRITICAL', stock: 10, forecast: 100, rop: 300 }), 'Could run out · below safety stock');
  assert.equal(urgencyRuleFor({ urgency: 'URGENT', stock: 200, forecast: 100, rop: 300 }), 'Running low · below target stock');
  assert.equal(urgencyRuleFor({ urgency: 'PLANNED', stock: 350, forecast: 100, rop: 300 }), URGENCY_RULE.PLANNED);
  assert.equal(urgencyRuleFor({ urgency: 'NO DATA' }), null, 'no verdict, no rule');
});

test('a planned row above this month\'s demand + target stock reads More than needed (D3)', () => {
  assert.equal(urgencyRuleFor({ urgency: 'PLANNED', stock: 401, forecast: 100, rop: 300 }), 'More than needed · above demand + target');
  assert.equal(urgencyRuleFor({ urgency: 'PLANNED', stock: 400, forecast: 100, rop: 300 }), URGENCY_RULE.PLANNED, 'exactly at the need is not above it');
  assert.equal(urgencyRuleFor({ urgency: 'PLANNED', stock: 900, forecast: null, rop: 300 }), URGENCY_RULE.PLANNED, 'an unknown forecast never reads as more than needed');
  assert.equal(urgencyRuleFor({ urgency: 'PLANNED', stock: 0, forecast: 100, rop: 300, stockNotInCount: true }), URGENCY_RULE.PLANNED,
    'a product missing from the count is read as 0, never as surplus');
});

test('isMoreThanNeeded needs all three figures', () => {
  assert.equal(isMoreThanNeeded(10, 2, 3), true);
  assert.equal(isMoreThanNeeded(5, 2, 3), false);
  assert.equal(isMoreThanNeeded(null, 2, 3), false);
  assert.equal(isMoreThanNeeded(10, 2, undefined), false);
});

test('the ABC labels word the same three thresholds', () => {
  assert.deepEqual(Object.keys(STOCK_RULE), ['CRITICAL', 'LOW', 'IN STOCK']);
  assert.match(STOCK_RULE.CRITICAL, /< safety stock/);
  assert.match(STOCK_RULE.LOW, /safety stock ≤ on hand < target stock/);
  assert.match(STOCK_RULE['IN STOCK'], /≥ target stock/);
});
