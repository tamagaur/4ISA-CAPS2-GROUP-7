// utils/partialCount.js. Run: npm test. The reason below is the served wording's shape with FIXTURE figures.
import test from 'node:test';
import assert from 'node:assert/strict';
import { partialCountText } from './partialCount.js';

test('one pair of words, no double brackets and no measured date on the face', () => {
  const text = partialCountText('May 2025',
    "Partial count: products holding 30.0% of the month's sales pesos are not in it (typically 2-6%; measured 2026-01-01).");
  assert.equal(text, "May 2025: products holding 30.0% of the month's sales pesos are not in it, typically 2-6%");
  assert.doesNotMatch(text, /measured|\(|\)/);
});

test('a reason without the prefix or brackets is kept as it is', () => {
  assert.equal(partialCountText('Jan 2026', 'a third of products missing'), 'Jan 2026: a third of products missing');
  assert.equal(partialCountText('Jan 2026', ''), 'Jan 2026');
});
