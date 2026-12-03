// node --test (npm test): a null or missing number shows a dash, never a crash (the SKU Forecast page's "Cannot read properties of
// null (reading 'toLocaleString')" of 2026-12-03: the entry test's counts are withheld as null while live holds generated sales).
import test from 'node:test';
import assert from 'node:assert/strict';
import { localeOrDash } from './formatNumber.js';

test('null, undefined and NaN show the dash', () => {
  assert.equal(localeOrDash(null), '—');
  assert.equal(localeOrDash(undefined), '—');
  assert.equal(localeOrDash(Number.NaN), '—');
});

test('the caller may name its own empty wording', () => {
  assert.equal(localeOrDash(null, 'withheld'), 'withheld');
});

test('a number is formatted as before, zero included', () => {
  assert.equal(localeOrDash(0), (0).toLocaleString());
  assert.equal(localeOrDash(1004464), (1004464).toLocaleString());
});
