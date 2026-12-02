import test from 'node:test';
import assert from 'node:assert/strict';
import { sameMonthLastYear, yearEarlier } from './collectedMonths.js';

const collected = new Set(['2025-01', '2025-02', '2025-03', '2026-01', '2026-02']);

test('a year earlier keeps the month', () => {
  assert.equal(yearEarlier('2026-02'), '2025-02');
});

test('D7: a collected month with no sales row is 0 pieces', () => {
  const q = new Map([['2025-02', 40]]);
  assert.equal(sameMonthLastYear('2026-01', q, collected), 0);
  assert.equal(sameMonthLastYear('2026-02', q, collected), 40);
});

test('D7: a month that was not collected is no data (null), never 0', () => {
  assert.equal(sameMonthLastYear('2025-02', new Map(), collected), null);
});

test('a blank capture in a collected month stays blank, never 0', () => {
  assert.equal(sameMonthLastYear('2026-02', new Map([['2025-02', null]]), collected), null);
});
