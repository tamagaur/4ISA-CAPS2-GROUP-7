import test from 'node:test';
import assert from 'node:assert/strict';
import { evenTicks, tickText } from './evenTicks.js';

const steps = (t) => new Set(t.slice(1).map((v, i) => v - t[i]));

test('the ticks are evenly spaced, include zero and cover every bar', () => {
  const t = evenTicks([-148, 1136, 650, -1401]);
  assert.equal(steps(t).size, 1);
  assert.ok(t.includes(0) && t[0] <= -1401 && t[t.length - 1] >= 1136, String(t));
  assert.equal(new Set(t.map(tickText)).size, t.length, 'no two ticks read the same');
});

test('all above zero, or nothing at all', () => {
  assert.deepEqual(evenTicks([100, 200]), [0, 50, 100, 150, 200]);
  assert.deepEqual(evenTicks([]).slice(0, 1), [0]);
});
