// node --test src (npm test): when "sign out after inactivity" warns and
// when it signs out (src/inactivity.js). Times are made-up inputs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { IDLE_CHOICES, IDLE_DEFAULT, IDLE_OFF, IDLE_OPTIONS, idlePhase, parseIdleMinutes } from './inactivity.js';

const MIN = 60 * 1000;

test('a stored choice is kept only when it is one of the options; nothing stored starts at 60', () => {
  assert.equal(IDLE_DEFAULT, 60);
  IDLE_OPTIONS.forEach((m) => assert.equal(parseIdleMinutes(String(m)), m));
  assert.equal(parseIdleMinutes('off'), IDLE_OFF);
  assert.equal(parseIdleMinutes(null), IDLE_DEFAULT);
  assert.equal(parseIdleMinutes('7'), IDLE_DEFAULT);
  assert.equal(parseIdleMinutes('abc'), IDLE_DEFAULT);
});

test('Off is offered first and never warns or signs out', () => {
  assert.equal(IDLE_CHOICES[0], IDLE_OFF);
  assert.deepEqual(idlePhase(0, 10 * 60 * MIN, IDLE_OFF), { phase: 'active', secondsLeft: null });
});

test('active until the last minute, then a warning that counts down, then sign-out', () => {
  const start = 1_000_000;
  assert.deepEqual(idlePhase(start, start, 15), { phase: 'active', secondsLeft: null });
  assert.deepEqual(idlePhase(start, start + 14 * MIN - 1, 15), { phase: 'active', secondsLeft: null });
  assert.deepEqual(idlePhase(start, start + 14 * MIN, 15), { phase: 'warning', secondsLeft: 60 });
  assert.deepEqual(idlePhase(start, start + 14 * MIN + 30_500, 15), { phase: 'warning', secondsLeft: 30 });
  assert.deepEqual(idlePhase(start, start + 15 * MIN, 15), { phase: 'expired', secondsLeft: 0 });
  assert.deepEqual(idlePhase(start, start + 60 * MIN, 15), { phase: 'expired', secondsLeft: 0 });
});

test('activity in the future (another tab, a clock step) never reads as idle', () => {
  assert.deepEqual(idlePhase(2_000_000, 1_000_000, 5), { phase: 'active', secondsLeft: null });
});
