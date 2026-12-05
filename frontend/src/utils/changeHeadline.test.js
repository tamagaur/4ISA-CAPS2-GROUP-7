import test from 'node:test';
import assert from 'node:assert/strict';
import { causeShort, changeCause, excludedAhead, excludedAheadRows, moveTag, netPiecesText, NO_SALES_NOTE, pesoPrice, pickLead, skippedRowsText } from './changeHeadline.js';

const rows = [
  { key: 'recode', value: -106680, excluded: true },
  { key: 'gone', value: -86313 },
  { key: 'rise', value: 60099 },
  { key: 'recode-rise', value: 70000, excluded: true },
  { key: 'small', value: -10 },
];

test('the lead is the first row the list shows, skipping possible code changes', () => {
  assert.equal(pickLead(rows, 'size').key, 'gone', 'largest either way, a product with no sale on one side included');
  assert.equal(pickLead(rows, 'up').key, 'rise');
  assert.equal(pickLead(rows, 'down').key, 'gone');
  assert.equal(pickLead(rows.filter((r) => r.value < 0), 'up'), null, 'nothing rose: no lead');
  assert.equal(pickLead([{ key: 'x', value: null }], 'size'), null, 'a row with no figure never leads');
});

test('the rows skipped above the lead are counted in the same order', () => {
  assert.equal(excludedAhead(rows, pickLead(rows, 'size'), 'size'), 1, 'the -106,680 code change sits above it');
  assert.equal(excludedAhead(rows, pickLead(rows, 'up'), 'up'), 1, 'the +70,000 code change sits above the rise');
  assert.equal(excludedAhead(rows, pickLead(rows, 'down'), 'down'), 1);
  assert.equal(excludedAhead(rows, null, 'size'), 0);
});

test('sold in both periods: the prices and which moved more', () => {
  // Knorr Singles on live, 2026-12-03: 606 pieces for P42,078.52 in Jan-Mar 2025, 21,659 for P1,525,141.61 in Jan-Mar 2026.
  const knorr = { pieces: 21659, compare_pieces: 606, price_per_piece: 70.416, compare_price_per_piece: 69.436, change_price_pct: 1.4 };
  assert.deepEqual(changeCause(knorr), { kind: 'price', before: 69.436, now: 70.416, pct: 1.4, driver: 'quantity' });
  const dearer = { pieces: 1000, compare_pieces: 1050, price_per_piece: 60, compare_price_per_piece: 40, change_price_pct: 50 };
  assert.equal(changeCause(dearer).driver, 'price', 'pieces -5%, price +50%: price moved more');
});

test('no sale in a period: all of the change is quantity', () => {
  assert.deepEqual(changeCause({ pieces: 0, compare_pieces: 86313, class_note: NO_SALES_NOTE }), { kind: 'no_sale_now' });
  assert.deepEqual(changeCause({ pieces: 55169, compare_pieces: 0, compare_class_note: NO_SALES_NOTE }), { kind: 'no_sale_before' });
  assert.equal(changeCause({ pieces: 0, compare_pieces: 50, class_note: 'returns matched or exceeded sales in every month it has, so it is not ranked' }), null,
    'net 0 pieces from returns is not called "no sale"');
});

test('returns at or above sales, or pieces not served: no cause claimed beyond what the figures say', () => {
  assert.deepEqual(changeCause({ pieces: 0, compare_pieces: 40, change_price_reason: 'n/a: this period: returns at or above sales (net pieces or pesos at or below 0)' }),
    { kind: 'returns' });
  assert.equal(changeCause({ pieces: null, compare_pieces: 40, change_price_reason: 'n/a: this period: no data (not collected)' }), null);
  assert.equal(changeCause(null), null);
});

test('a price per piece reads to the centavo', () => {
  assert.equal(pesoPrice(69.436), '₱69.44');
  assert.equal(pesoPrice(1234.5), '₱1,234.50');
  assert.equal(pesoPrice(null), '—');
});

test('the tag names the other class, or that nothing sold', () => {
  assert.equal(moveTag({ compare_class: 'B' }, 'entered'), 'Joined from Class B');
  assert.equal(moveTag({ compare_class: null, compare_class_note: NO_SALES_NOTE }, 'entered'), 'Joined · no sale a year earlier');
  assert.equal(moveTag({ class: 'C' }, 'left'), 'Left for Class C');
  assert.equal(moveTag({ class: null, class_note: NO_SALES_NOTE }, 'left'), 'Left · no sale this period');
  assert.equal(moveTag({ class: null, class_note: 'a month with a blank sales amount, so it is not ranked' }, 'left'), 'Left',
    'another reason is not called "no sale"');
});

// 2026-12-04: the headline names the rows it skips with the labels they carry, so a "Replaced by a new size" row is not
// called a code change. FIXTURES.
test('the skipped rows are named by their own labels', () => {
  const lead = { value: 100, excluded: false, tag: 'Joined from Class B' };
  const list = [
    { value: -500, excluded: true, tag: 'Possible code change' },
    { value: 300, excluded: true, tag: 'Replaced by a new size' },
    { value: 200, excluded: true, tag: 'Possible code change' },
    lead,
  ];
  const skipped = excludedAheadRows(list, lead, 'size');
  assert.equal(skipped.length, 3);
  assert.equal(excludedAhead(list, lead, 'size'), 3);
  assert.equal(skippedRowsText(skipped), 'the 3 rows above it are marked “Possible code change” or “Replaced by a new size”');
  assert.equal(skippedRowsText(skipped.slice(1, 2)), 'the row above it is marked “Replaced by a new size”');
  assert.equal(skippedRowsText([]), '');
});

test('the short why says whether pieces or price drove the change, in words, with no figures', () => {
  const sold = (pieces, before, price, beforePrice) => ({ pieces, compare_pieces: before, price_per_piece: price, compare_price_per_piece: beforePrice });
  assert.equal(causeShort(sold(50, 100, 10, 10.5)), 'mostly fewer pieces sold');
  assert.equal(causeShort(sold(200, 100, 10, 9.5)), 'mostly more pieces sold');
  assert.equal(causeShort(sold(100, 102, 5, 10)), 'mostly a lower price per piece');
  assert.equal(causeShort(sold(100, 102, 20, 10)), 'mostly a higher price per piece');
  assert.equal(causeShort(sold(200, 100, 20, 10)), 'pieces and price moved about equally');
  assert.equal(causeShort({ pieces: 0, compare_pieces: 40, class_note: NO_SALES_NOTE }), 'no sale this period');
  assert.equal(causeShort({ pieces: 40, compare_pieces: 0, compare_class_note: NO_SALES_NOTE }), 'no sale a year earlier');
  assert.equal(causeShort({ pieces: -22, compare_pieces: 9, change_price_reason: 'returns met or exceeded sales' }),
    'price not comparable: returns met or exceeded sales');
  assert.equal(causeShort({ change_pesos: -500 }), '', 'no pieces served (Del Monte): nothing to say');
});

test('net pieces below 0 say returns exceeded sales, in words', () => {
  assert.equal(netPiecesText(196_194), '196,194 pcs');
  assert.equal(netPiecesText(-18), 'returns 18 pcs above sales');
  assert.equal(netPiecesText(null), '—');
});
