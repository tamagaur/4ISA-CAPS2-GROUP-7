import test from 'node:test';
import assert from 'node:assert/strict';
import { stockDayText, stockDayWhy } from './orderStatusText.js';

// Dec 7 #1.11: GET /stock-days's rows as the orders card words them.
test('could run out reads days_left in whole days, 0 as under a day, null as not worked out', () => {
  assert.equal(stockDayText(null), null);
  assert.equal(stockDayText({ status: 'could_run_out', days_left: 0 }), 'under 1 day left');
  assert.equal(stockDayText({ status: 'could_run_out', days_left: 1 }), '1 day left');
  assert.equal(stockDayText({ status: 'could_run_out', days_left: 27 }), '27 days left');
  assert.equal(stockDayText({ status: 'could_run_out', days_left: null, days_left_reason: 'zero_forecast' }), 'days left: not worked out');
  assert.equal(stockDayWhy({ status: 'could_run_out', days_left: null, days_left_reason: 'zero_forecast' }, { zero_forecast: 'The forecast is 0.' }), 'The forecast is 0.');
});

test('out of stock names the last count with stock and never a number of days', () => {
  const item = { status: 'out_of_stock', days_left: null, days_left_reason: 'out_of_stock',
    out_of_stock_since: { month: '2025-12', label: 'out of stock since the December 2025 count' } };
  assert.equal(stockDayText(item), 'out of stock since the December 2025 count');
  assert.equal(stockDayText({ status: 'out_of_stock', out_of_stock_since: null, out_of_stock_since_reason: 'no_count_with_stock' }),
    'no stock count on record shows it above 0');
  assert.equal(stockDayWhy({ status: 'out_of_stock', out_of_stock_since_reason: 'no_count_with_stock' }, { no_count_with_stock: 'None.' }), 'None.');
});
