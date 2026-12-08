import test from 'node:test';
import assert from 'node:assert/strict';
import { coverageNote, pesosView, testedRows, testedShading, testedStrip } from './forecastTested.js';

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

// Dec 7 #1.7: the gap split into potential shortage (pink) and surplus (green), each ending where the lines cross.
test('testedShading splits the gap and adds a point where the lines cross', () => {
  const rows = [
    { month: '2025-01', forecast_pieces: 100, actual_pieces: 140 },
    { month: '2025-02', forecast_pieces: 120, actual_pieces: 80 },
  ];
  const out = testedShading(rows);
  assert.equal(out.length, 3);
  assert.deepEqual(out[0].shortage, [100, 140]);
  assert.equal(out[0].surplus, null);
  assert.equal(out[1].crossing, true);
  assert.equal(out[1].x, 0.5);
  assert.equal(out[1].actual_pieces, 110);
  assert.deepEqual(out[2].surplus, [80, 120]);
  assert.equal(out[2].shortage, null);
});

// Dec 7 #1.7: GET /forecast-pesos's months; a month with nothing priced has no pesos and is left out, never drawn as 0.
test('the pesos view reads GET /forecast-pesos and leaves an unpriced month out', () => {
  const fp = { available: true, months: [
    { month: '2026-01', forecast_pieces: 15, actual_pieces: 18, forecast_pesos: 25, actual_pesos: 30, products_scored: 2, products_without_price: 1 },
    { month: '2026-02', forecast_pieces: 4, actual_pieces: 3, forecast_pesos: null, actual_pesos: null, products_scored: 1, products_without_price: 1 },
  ] };
  const t = pesosView(fp, { products_in_card: 2 });
  assert.equal(t.months[0].products_priced, 1);
  assert.equal(testedRows(t, 'pesos').length, 1);
  assert.equal(testedStrip(t, 'pesos'), 'Forecast above sales in 0 of 1 months, below in 1 · largest miss −₱5 (Jan 2026)');
  assert.equal(coverageNote(t.months[0], 'pesos'), '1 of 2 had a past forecast and a selling price that month');
  assert.deepEqual(testedShading(testedRows(t, 'pesos'), 'pesos')[0].shortage, [25, 30]);
  assert.equal(pesosView({ available: false }, null).available, false);
});
