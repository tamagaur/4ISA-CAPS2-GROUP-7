import test from 'node:test';
import assert from 'node:assert/strict';
import { couldRunOutNotCountedPill } from './notCountedLabels.js';
import { actNowGroups, notInCountPill } from './reorderView.js';

test('the Summary pill names the tile it is a part of', () => {
  assert.equal(couldRunOutNotCountedPill(11, 66), '11 of the 66 that could run out are not in the stock count');
  assert.equal(couldRunOutNotCountedPill(1, 66), '1 of the 66 that could run out is not in the stock count');
  assert.equal(couldRunOutNotCountedPill(0, 66), null);
});

test('the Reorder pill keeps the open orders and adds the not-counted rows that order nothing', () => {
  const row = (sku, notInCount, qty, extra = {}) => ({ sku, stockNotInCount: notInCount, planQty: qty, urgency: 'CRITICAL', ...extra });
  const rows = [row(1, true, 120), row(2, true, 24), row(3, true, 0), row(4, true, 0, { urgency: 'PLANNED' }),
    row(5, false, 50), row(6, true, 0, { actionStatus: 'accepted' })];
  const g = actNowGroups(rows, []);
  assert.equal(g.orderFirst.length, 2);
  assert.equal(g.notCountedNoOrder.length, 2, 'decided rows are not counted; target-0 rows are');
  assert.equal(notInCountPill(g.orderFirst.length, g.notCountedNoOrder.length), '2 not in the count +2 not counted with no order');
  assert.equal(notInCountPill(9, 0), '9 not in the count');
  assert.equal(notInCountPill(0, 0), null);
});
