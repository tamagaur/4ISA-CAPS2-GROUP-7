// How a class is SHOWN on SKU Management and the ABC page (2026-12-05): a Unilever product the latest run did not rank
// reads "C, no sales in the last 12 months"; the ranked counts do not move; a month before the first classification says
// so instead of showing zeros. Display only. Run: npm test
// The rows are FIXTURES, not SSM data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIRST_RANKING_NOTE, UNILEVER_FIRST_RANKING, isBeforeFirstRanking } from './abcMonth.js';
import {
  NO_CATEGORY, NO_SALES_NOTE, categoryText, classSplit, classSplitText, isTopSeller, noSalesTitle, shownClass,
} from './skuLabels.js';

const source = (name) => readFileSync(new URL(`../components/${name}`, import.meta.url), 'utf8');
const unilever = (tier, tierPeriod) => ({ principal: 'unilever', tier, tierPeriod, currentRun: '2026-02' });

test('a product with no sales in the latest 12 months shows C with the note and its last class', () => {
  assert.deepEqual(shownClass(unilever('A', '2024-12')), { cat: 'C', noSales: true });
  assert.deepEqual(shownClass(unilever(null, null)), { cat: 'C', noSales: true });
  assert.equal(NO_SALES_NOTE, 'no sales in the last 12 months');
  assert.equal(noSalesTitle({ tier: 'A', tierPeriod: '2024-12' }), 'C: no sales in the last 12 months · last class: A, Dec 2024');
  assert.equal(noSalesTitle({ tier: null, tierPeriod: null }), 'C: no sales in the last 12 months');
});

test('a ranked product keeps its class; Del Monte and an unknown run are left as they are', () => {
  for (const tier of ['A', 'B', 'C']) assert.deepEqual(shownClass(unilever(tier, '2026-02')), { cat: tier, noSales: false });
  assert.deepEqual(shownClass({ principal: 'delmonte', tier: null, tierPeriod: null, currentRun: '2025-12' }), { cat: null, noSales: false });
  assert.deepEqual(shownClass({ principal: 'delmonte', tier: 'A', tierPeriod: '2024-02', currentRun: '2025-12' }), { cat: 'A', noSales: false });
  assert.deepEqual(shownClass({ principal: 'unilever', tier: 'B', tierPeriod: '2026-02', currentRun: null }), { cat: 'B', noSales: false });
});

test('the ranked counts do not move; the split says how many C have no sales', () => {
  const rows = [
    ['A', '2026-02'], ['B', '2026-02'], ['C', '2026-02'], ['C', '2026-02'],   // ranked: A 1, B 1, C 2
    ['A', '2024-12'], ['B', '2025-03'], [null, null],                          // not ranked in the latest run
  ].map(([tier, period]) => ({ principal: 'unilever', ...shownClass(unilever(tier, period)) }));
  assert.deepEqual(classSplit(rows), { A: 1, B: 1, C: 5, rankedC: 2, noSales: 3 });
  assert.equal(classSplitText(665, 992), 'C: 665 ranked + 992 no sales');
});

test('a month before December 2023 says when the first classification is', () => {
  assert.equal(UNILEVER_FIRST_RANKING, '2023-12');
  assert.equal(FIRST_RANKING_NOTE, 'The first classification is December 2023: it needs 12 months of sales (January to December 2023).');
  assert.equal(isBeforeFirstRanking('unilever', '2023-06', 0), true);
  assert.equal(isBeforeFirstRanking('unilever', '2023-11', 0), true);
  assert.equal(isBeforeFirstRanking('unilever', '2023-12', 0), false);
  assert.equal(isBeforeFirstRanking('delmonte', '2023-06', 0), false, 'Del Monte is ranked month by month from 2023');
  assert.equal(isBeforeFirstRanking('unilever', '2022-06', 40), false, 'sample months that do have a ranking are shown');
  assert.equal(isBeforeFirstRanking('unilever', null, 0), false);
});

test('a product with no category says Not yet categorised, the category charts\' words', () => {
  assert.equal(NO_CATEGORY, 'Not yet categorised');
  assert.equal(categoryText('UNCLASSIFIED'), 'Not yet categorised');
  assert.equal(categoryText(null), 'Not yet categorised');
  assert.equal(categoryText('HAIR CARE'), 'HAIR CARE');
});

test('the pages use them', () => {
  const sku = source('SKUManagement.jsx');
  for (const used of ['shownClass(', 'noSalesTitle(', 'classSplitText(', 'NO_SALES_NOTE']) assert.ok(sku.includes(used), used);
  assert.ok(!sku.includes('none recorded (Unilever)'));
  const abc = source('ABCClassification.jsx');
  for (const used of ['shownClass(', 'noSalesTitle(', 'NO_SALES_NOTE', 'isBeforeFirstRanking(', 'FIRST_RANKING_NOTE']) {
    assert.ok(abc.includes(used), used);
  }
  assert.ok(source('ViewSKUModal.jsx').includes('NO_SALES_NOTE'));
  // The ranked counts still read the ranked rows; the top-seller count and the stock check read the class shown.
  assert.ok(abc.includes('sourceData.filter((d) => d.cat === cat && d.isCurrent).length'), 'ranked counts unchanged');
  assert.ok(abc.includes('sourceData.filter(isTopSeller).length'), 'top-seller count');
  assert.ok(abc.includes('stockScope.filter(isTopSeller)'), 'stock check');
  assert.ok(!/d\.cat === 'A'\)\.length|stockScope\.filter\(\(d\) => d\.cat === 'A'\)/.test(abc), 'no count by last class');
  assert.ok(!abc.includes('including those {notSoldPhrase}'), 'the page no longer says unsold products are counted');
});

test('a product shown as C for want of sales is not a top seller, so the count equals the ranked Class A', () => {
  const rows = [['A', '2025-06'], ['A', '2025-06'], ['B', '2025-06'], ['A', '2024-12']].map(([tier, period]) => {
    const shown = shownClass({ principal: 'unilever', tier, tierPeriod: period, currentRun: '2025-06' });
    return { cat: tier, isCurrent: period === '2025-06', shownCat: shown.cat };
  });
  assert.equal(rows.filter(isTopSeller).length, rows.filter((r) => r.cat === 'A' && r.isCurrent).length);
  assert.equal(rows.filter(isTopSeller).length, 2);
  // Del Monte shows a carried-over A as A, so it stays counted there.
  assert.equal(isTopSeller({ shownCat: shownClass({ principal: 'delmonte', tier: 'A', tierPeriod: '2024-02', currentRun: '2025-12' }).cat }), true);
});
