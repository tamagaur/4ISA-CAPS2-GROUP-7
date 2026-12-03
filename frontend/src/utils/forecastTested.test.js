import test from 'node:test';
import assert from 'node:assert/strict';
import { coverageNote, testedRows, testedStrip } from './forecastTested.js';

const tested = {
  available: true,
  months: [
    { month: '2025-12', forecast_pieces: 653011.29, actual_pieces: 644473, products_scored: 108, products_in_card: 126, net_miss_pieces: 8538.29, direction: 'above' },
    { month: '2026-01', forecast_pieces: 1173744.36, actual_pieces: 1547445, products_scored: 111, products_in_card: 126, net_miss_pieces: -373700.64, direction: 'below' },
    { month: '2026-02', forecast_pieces: 1094450.63, actual_pieces: 990091, products_scored: 126, products_in_card: 126, net_miss_pieces: 104359.63, direction: 'above' },
  ],
};

test('the strip counts the months each way and names the largest miss', () => {
  assert.equal(testedStrip(tested), 'Forecast above sales in 2 of 3 months, below in 1 · largest miss −373,701 pcs (Jan 2026)');
  assert.equal(testedStrip({ available: false, months: [] }), null);
  assert.equal(testedStrip(null), null);
});

test('the gap band runs from the lower to the higher of forecast and actual', () => {
  const rows = testedRows(tested);
  assert.deepEqual(rows[1].gap, [1173744.36, 1547445]);
  assert.equal(rows[0].label, 'Dec 2025');
});

test('the coverage note appears only where fewer than the card\'s products had a past forecast', () => {
  assert.equal(coverageNote(tested.months[0]), '108 of 126 had a past forecast that month');
  assert.equal(coverageNote(tested.months[2]), null);
});
