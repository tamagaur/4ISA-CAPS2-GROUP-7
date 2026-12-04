// utils/salesStockVerdict.js, the adviser's sales-vs-inventory-value test (2026-11-29, 35:13–38:36). Run: npm test.
// The figures are FIXTURES, not SSM data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { salesStockSentence, salesStockVerdict } from './salesStockVerdict.js';

const fmt = (v) => `₱${(v / 1e6).toFixed(1)}M`;

test('sales above inventory value is good; inventory value above sales is bad', () => {
  assert.deepEqual(salesStockVerdict({ sales: 30e6, stock: 20e6 }), { tone: 'good', text: 'good' });
  assert.deepEqual(salesStockVerdict({ sales: 20e6, stock: 30e6 }), { tone: 'bad', text: 'bad' });
  assert.equal(salesStockVerdict({ sales: 25e6, stock: 25e6 }).tone, 'same');
});

test('a month not on SSM\'s own figures gets no verdict, and says why', () => {
  assert.deepEqual(salesStockVerdict({ sales: 30e6, stock: 20e6, salesGenerated: true }), { tone: null, text: 'generated' });
  assert.deepEqual(salesStockVerdict({ sales: 30e6, stock: 20e6, salesSynthetic: true }), { tone: null, text: 'sample data' });
  assert.deepEqual(salesStockVerdict({ sales: 30e6, stock: 50e6, stockFlagged: true }), { tone: null, text: 'count flagged' });
  assert.deepEqual(salesStockVerdict({ sales: 30e6, stock: 10e6, stockPartial: 'Partial count: …' }), { tone: null, text: 'partial count' });
  assert.deepEqual(salesStockVerdict({ sales: null, stock: 10e6 }), { tone: null, text: 'no sales' });
  assert.deepEqual(salesStockVerdict({ sales: 10e6, stock: null }), { tone: null, text: 'no count' });
});

test('the sentence names both figures and the verdict, never profit', () => {
  assert.equal(salesStockSentence({ sales: 30e6, stock: 20e6 }, fmt), 'sales ₱30.0M above inventory value ₱20.0M: good, stock is turning into sales');
  assert.equal(salesStockSentence({ sales: 20e6, stock: 30e6 }, fmt), 'inventory value ₱30.0M above sales ₱20.0M: bad, money tied up in stock');
  assert.equal(salesStockSentence({ sales: 30e6, stock: 20e6, stockFlagged: true }, fmt), null);
  assert.doesNotMatch(salesStockSentence({ sales: 30e6, stock: 20e6 }, fmt), /profit/);
});
