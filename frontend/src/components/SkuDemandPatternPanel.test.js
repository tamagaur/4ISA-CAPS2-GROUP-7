import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCvVerification } from '../utils/cvVerification.js';

test('CV verification matches the segmentation window and treats blanks and no-row months correctly', () => {
  const result = buildCvVerification([
    { period: '2025-02', quantity: 50, reason: null },
    { period: '2025-03', quantity: 10, reason: null },
    { period: '2025-04', quantity: 0, reason: 'no_sale' },
    { period: '2025-05', quantity: 20, reason: null },
    { period: '2025-06', quantity: null, reason: 'blank_capture' },
    { period: '2025-07', quantity: null, reason: 'outside_product_lifespan' },
    { period: '2025-08', quantity: 99, reason: null },
  ], '2025-03', '2025-07');

  assert.equal(result.complete, true);
  assert.deepEqual(result.rows.map((row) => row.quantity), [10, 0, 20, null, 0]);
  assert.equal(result.knownMonths, 4);
  assert.equal(result.mean, 7.5);
  assert.equal(result.sampleStandardDeviation, Math.sqrt(275 / 3));
  assert.equal(result.cv, Math.sqrt(275 / 3) / 7.5);
});

test('CV verification refuses an incomplete monthly series', () => {
  const result = buildCvVerification([
    { period: '2025-03', quantity: 10, reason: null },
    { period: '2025-05', quantity: 20, reason: null },
  ], '2025-03', '2025-05');

  assert.equal(result.complete, false);
  assert.equal(result.cv, null);
  assert.equal(result.rows[1].reason, 'missing_from_series');
});

test('CV can be rounded to the displayed 136 percent', () => {
  const result = buildCvVerification([
    { period: '2025-03', quantity: 100, reason: null },
    { period: '2025-04', quantity: 0, reason: 'no_sale' },
    { period: '2025-05', quantity: 560, reason: null },
  ], '2025-03', '2025-05');

  assert.equal(Math.round(result.cv * 100), 136);
});
