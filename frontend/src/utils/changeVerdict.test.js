import test from 'node:test';
import assert from 'node:assert/strict';
import { changeTone, changeVerdict, daysInMonth, perDayChangePct } from './changeVerdict.js';

test('the tone follows the measure, not the sign alone', () => {
  assert.equal(changeTone(-6.2, 'up'), 'worse', 'fewer pieces sold is worse');
  assert.equal(changeTone(4.4, 'up'), 'better');
  assert.equal(changeTone(5100, 'down'), 'worse', 'more pieces above the plan is worse');
  assert.equal(changeTone(-300, 'down'), 'better');
  assert.equal(changeTone(0, 'up'), 'same');
});

test('no change or no direction draws no verdict', () => {
  assert.equal(changeTone(null, 'up'), null);
  assert.equal(changeTone(Number.NaN, 'up'), null);
  assert.equal(changeTone(3, undefined), null, 'a measure with no agreed direction gets no colour');
  assert.equal(changeVerdict(3, null, 'Jan 2026'), null);
});

test('the verdict names what it compares with', () => {
  assert.equal(changeVerdict(-6.2, 'up', 'Jan 2026'), 'Down on Jan 2026 (worse)');
  assert.equal(changeVerdict(4.4, 'up', 'Feb 2025'), 'Up on Feb 2025 (better)');
  assert.equal(changeVerdict(0, 'up', 'Feb 2025'), 'Same as Feb 2025');
});

test('pieces sold compare per day: flat daily sales read the same from January to February (audit AN-2)', () => {
  assert.equal(daysInMonth('2026-02'), 28);
  assert.equal(daysInMonth('2024-02'), 29);
  assert.equal(daysInMonth('2026-01'), 31);
  assert.equal(perDayChangePct(28000, '2026-02', 31000, '2026-01'), 0);
  assert.equal(changeVerdict(perDayChangePct(28000, '2026-02', 31000, '2026-01'), 'up', 'Jan 2026'), 'Same as Jan 2026');
  assert.equal(Number(perDayChangePct(268400, '2026-02', 286200, '2026-01').toFixed(1)), 3.8);
  assert.equal(perDayChangePct(5, '2026-02', 0, '2026-01'), null);
  assert.equal(perDayChangePct(null, '2026-02', 10, '2026-01'), null);
});

test('a comparison month that carries a note keeps one pair of brackets', () => {
  assert.equal(changeVerdict(-2.9, 'down', 'Jan 2026 (Feb 2026 count flagged, skipped)'),
    'Down on Jan 2026, better (Feb 2026 count flagged, skipped)');
});
