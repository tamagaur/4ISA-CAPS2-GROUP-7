// Sales with no category (2026-12-05): "Not yet categorised", never ranked, headlined or given a trend, and listed last.
// Real categories whose names contain "Other" (Other Foods, Other Sauces) are categories like any other. Run: npm test
// The rows are FIXTURES, not SSM data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { categoryLabel } from './categoryLabel.js';
import {
  UNCATEGORISED_NAME, UNCATEGORISED_TIP, isUncategorised, rankCategoriesOnly, splitUncategorised, uncategorisedLabel,
} from './categoryNames.js';

const source = (name) => readFileSync(new URL(`../components/${name}`, import.meta.url), 'utf8');

test('which groups are not categories', () => {
  for (const name of ['UNCLASSIFIED', 'Unclassified', 'unclassified', '', '   ', null, undefined]) {
    assert.equal(isUncategorised(name), true, String(name));
  }
  for (const name of ['OTHER FOODS', 'OTHER NUTRITION', '/KETCHUPS/OTHER SAUCES - BASE', 'HAIR CARE']) {
    assert.equal(isUncategorised(name), false, name);
  }
});

test('the name, the real count and the explanation', () => {
  assert.equal(UNCATEGORISED_NAME, 'Not yet categorised');
  assert.equal(uncategorisedLabel(53), 'Not yet categorised (53 products)');
  assert.equal(uncategorisedLabel(1), 'Not yet categorised (1 product)');
  assert.equal(uncategorisedLabel(null), 'Not yet categorised', 'no count rather than a guessed one');
  assert.equal(UNCATEGORISED_TIP,
    'These products could not be matched to a category safely and wait for SSM to confirm. They are kept out of the trend ranking.');
  assert.equal(categoryLabel('UNCLASSIFIED'), 'Not yet categorised');
  assert.equal(categoryLabel('OTHER FOODS'), 'Other Foods');
});

test('the group is taken out of anything ranked and kept apart', () => {
  const rows = [{ category: 'UNCLASSIFIED', v: 99 }, { category: 'HAIR CARE', v: 5 }, { category: 'OTHER FOODS', v: 1 }];
  const { named, other } = splitUncategorised(rows, 'category');
  assert.deepEqual(named.map((r) => r.category), ['HAIR CARE', 'OTHER FOODS']);
  assert.deepEqual(other.map((r) => r.category), ['UNCLASSIFIED']);
});

test('the pages that rank or headline categories use it, and no page says Unclassified', () => {
  const trends = source('CategoryTrends.jsx');
  for (const used of ['splitUncategorised(', 'uncategorisedLabel(', 'UNCATEGORISED_TIP', 'ct-uncat-row']) assert.ok(trends.includes(used), used);
  assert.ok(trends.includes('const moving = named.filter('), 'the growing or slowing chart reads categories only');
  assert.ok(trends.includes('const rows = [...named].sort('), 'the sort reads categories only');
  assert.ok(source('AbcBreakdowns.jsx').includes('splitUncategorised('), 'the ABC categories chart');
  assert.ok(source('SKUForecast.jsx').includes('splitUncategorised('), 'misses by category');
  for (const file of ['CategoryTrends.jsx', 'SKUManagement.jsx', 'AbcBreakdowns.jsx', 'DashboardPieces.jsx', 'DataDictionary.jsx', 'SKUForecast.jsx']) {
    assert.ok(!/['>“(]Unclassified|Unclassified[)'<”]/.test(source(file)), `${file} still shows Unclassified`);
  }
});

test('in a ranked list of categories the group is last, with no rank; products are left as they are', () => {
  const items = [
    { rank: 1, product_name: 'Culinary', category_path: 'CULINARY' },
    { rank: 2, product_name: null, category_path: 'UNCLASSIFIED' },
    { rank: 3, product_name: 'BEVERAGE', category_path: 'BEVERAGE' },
  ];
  assert.deepEqual(rankCategoriesOnly(items).map((i) => [i.rank, i.product_name]),
    [[1, 'Culinary'], [2, 'BEVERAGE'], [null, UNCATEGORISED_NAME]]);
  assert.equal(rankCategoriesOnly(items.map((i) => ({ ...i, cumulative_share: 0.5 }))).at(-1).cumulative_share, null);
  const skus = [{ rank: 4, sku_id: '1', product_name: 'KNORR SPS', category_path: 'UNCLASSIFIED' }];
  assert.deepEqual(rankCategoriesOnly(skus), skus, 'a product with no category is still a product');
});

test('the class list and the range ranking use it', () => {
  for (const file of ['AbcRangeView.jsx', 'ClassProductsModal.jsx']) assert.ok(source(file).includes('rankCategoriesOnly('), file);
});

test('someone who can edit SKUs is offered to assign them; the link opens the products with no category', () => {
  const trends = source('CategoryTrends.jsx');
  assert.ok(trends.includes('hasPermission(P.SKU_EDIT)'));
  assert.ok(trends.includes("'Assign them in Products'"));
  assert.ok(trends.includes('new URLSearchParams({ category: UNCLASSIFIED })'));
});
