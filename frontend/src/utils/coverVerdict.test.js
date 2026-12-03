import test from 'node:test';
import assert from 'node:assert/strict';
import { CHANGE_WORDS, coverChange, coverStatus, monthsBack, roundWeeks, weeksFromRule } from './coverVerdict.js';

test('the status reads the value as shown, so 2.96 weeks (shown 3.0) is on a 3-week rule, not under it', () => {
  assert.equal(roundWeeks(2.96), 3);
  assert.equal(coverStatus(2.96, 3), 'on');
  assert.equal(coverStatus(2.94, 3), 'below');
  assert.equal(coverStatus(3.05, 3), 'above');
  assert.equal(coverStatus(8.6, 3), 'above');
});

test('no status without both a value and a rule', () => {
  assert.equal(coverStatus(null, 3), null);
  assert.equal(coverStatus(4, null), null);
  assert.equal(coverStatus(Number.NaN, 3), null);
});

test('the distance from the rule is on the shown value, in weeks', () => {
  assert.equal(weeksFromRule(8.6, 3), 5.6);
  assert.equal(weeksFromRule(2.44, 3), 0.6);
  assert.equal(weeksFromRule(2.96, 3), 0);
  assert.equal(weeksFromRule(null, 3), null);
});

test('a change toward the rule is better, away from it worse', () => {
  assert.deepEqual(coverChange(8.6, 3.0, 3), { now: 8.6, then: 3, delta: 5.6, direction: 'further' });
  assert.equal(coverChange(4.0, 5.2, 3).direction, 'closer');
  assert.equal(coverChange(2.9, 2.5, 3).direction, 'closer');
  assert.equal(coverChange(3.4, 3.4, 3).direction, 'same');
  assert.equal(coverChange(3.5, 2.5, 3).direction, 'as_far');
  assert.equal(coverChange(null, 3, 3), null);
  assert.ok(CHANGE_WORDS.closer.startsWith('better'));
  assert.ok(CHANGE_WORDS.further.startsWith('worse'));
});

test('months back cross the year', () => {
  assert.equal(monthsBack('2026-02', 1), '2026-01');
  assert.equal(monthsBack('2026-01', 1), '2025-12');
  assert.equal(monthsBack('2026-02', 12), '2025-02');
});
