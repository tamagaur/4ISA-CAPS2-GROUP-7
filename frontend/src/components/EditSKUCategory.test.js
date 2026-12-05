// The Category field of the Edit SKU modal (2026-12-05): under Brand, the existing categories plus "Not yet categorised",
// the current one preselected, and what changing it reaches. Rendered through Vite's SSR loader. FIXTURES, not SSM data.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { CATEGORY_REACH_NOTE, categoryNotSaved, categoryOptions, categoryPatch } from '../utils/skuEdit.js';

const root = fileURLToPath(new URL('../..', import.meta.url));
const ENTRY = 'virtual:edit-sku-category-render';
const ENTRY_SOURCE = [
  "import React from 'react';",
  "import { renderToStaticMarkup } from 'react-dom/server';",
  "import EditSKUModal from '/src/components/EditSKUModal.jsx';",
  'export const render = (props) => renderToStaticMarkup(React.createElement(EditSKUModal, props));',
].join(String.fromCharCode(10));
let server;
let render;

before(async () => {
  server = await createServer({
    root, configFile: false, logLevel: 'silent', appType: 'custom',
    plugins: [{ name: 'edit-sku-render', resolveId: (id) => (id === ENTRY ? ENTRY : null), load: (id) => (id === ENTRY ? ENTRY_SOURCE : null) }],
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  ({ render } = await server.ssrLoadModule(ENTRY));
});
after(async () => { await server?.close(); });

const sku = (over) => ({
  id: 1, code: '12345678', principal: 'unilever', grain: 'sku', product: 'FIXTURE SHAMPOO 12X1', brand: 'FIXTURE',
  categoryPath: 'SKIN CARE', status: 'ACTIVE', ...over,
});
const field = (over) => {
  const html = render({ isOpen: true, sku: sku(over), categories: ['HAIR CARE', 'SKIN CARE'], onClose: () => {}, onSave: () => {} });
  const at = html.indexOf('name="category"');
  if (at < 0) return { html, options: null };
  const select = html.slice(at, html.indexOf('</select>', at));
  const options = [...select.matchAll(/<option value="([^"]*)"( selected="")?>([^<]*)<\/option>/g)]
    .map((m) => ({ value: m[1], selected: Boolean(m[2]), text: m[3] }));
  return { html, options };
};

test('the existing categories and Not yet categorised, with the current one picked', () => {
  const { html, options } = field();
  assert.deepEqual(options.map((o) => [o.value, o.text, o.selected]), [
    ['HAIR CARE', 'Hair Care', false], ['SKIN CARE', 'Skin Care', true], ['UNCLASSIFIED', 'Not yet categorised', false],
  ]);
  assert.ok(html.indexOf('>BRAND<') < html.indexOf('name="category"') && html.indexOf('name="category"') < html.indexOf('UNIT PRICE'), 'under Brand');
  assert.ok(html.includes('Changes Category Trends and the category charts straight away.'));
});

test('a product with no category opens on Not yet categorised', () => {
  for (const categoryPath of [null, 'UNCLASSIFIED']) {
    assert.deepEqual(field({ categoryPath }).options.filter((o) => o.selected).map((o) => o.value), ['UNCLASSIFIED']);
  }
});

test('Del Monte has no category field', () => {
  assert.equal(field({ principal: 'delmonte', categoryPath: null }).options, null);
});

test('the options are the categories Unilever products already have', () => {
  const rows = [
    sku({ categoryPath: 'SKIN CARE' }), sku({ categoryPath: 'HAIR CARE' }), sku({ categoryPath: 'SKIN CARE' }),
    sku({ categoryPath: 'UNCLASSIFIED' }), sku({ categoryPath: null }),
    sku({ principal: 'delmonte', categoryPath: 'DAIRY' }),
  ];
  assert.deepEqual(categoryOptions(rows), ['HAIR CARE', 'SKIN CARE']);
});

test('only a changed category is sent', () => {
  assert.deepEqual(categoryPatch(sku(), sku({ categoryPath: 'HAIR CARE' })), { category: 'HAIR CARE' });
  assert.deepEqual(categoryPatch(sku(), sku({ categoryPath: 'UNCLASSIFIED' })), { category: 'UNCLASSIFIED' });
  assert.deepEqual(categoryPatch(sku(), sku()), {});
  assert.deepEqual(categoryPatch(sku({ categoryPath: null }), sku({ categoryPath: 'UNCLASSIFIED' })), {}, 'none stays none');
  assert.deepEqual(categoryPatch(sku({ principal: 'delmonte' }), sku({ principal: 'delmonte', categoryPath: 'X' })), {});
});

test('what the note says', () => {
  assert.equal(CATEGORY_REACH_NOTE, 'Changes Category Trends and the category charts straight away. Forecasts and the order plan use it from the '
    + 'next planning run; accuracy by category, after the next data refresh. A later stock-on-hand file that lists this product replaces it.');
});

// A server that does not know the field answers 200 and changes nothing (Render is deployed by hand, after Vercel).
test('a save the server did not apply to the category is not reported as saved', () => {
  assert.equal(categoryNotSaved({ category: 'HAIR CARE' }, { category_path: 'HAIR CARE' }), null);
  assert.equal(categoryNotSaved({ brand: 'X' }, { category_path: 'SKIN CARE' }), null, 'no category was sent');
  assert.match(categoryNotSaved({ category: 'HAIR CARE' }, { category_path: 'SKIN CARE' }), /category was not saved/);
});
