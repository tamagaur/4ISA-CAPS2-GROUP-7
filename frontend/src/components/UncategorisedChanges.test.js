// The Class A changes card with Del Monte's sales that have no category (2026-12-05): the group never heads the card,
// is not one of the sorted bars, and is listed after the categories under its own name. Rendered through Vite's SSR
// loader. The rows are FIXTURES, not SSM data. Run: npm test
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));
const ENTRY = 'virtual:uncategorised-changes-render';
const ENTRY_SOURCE = [
  "import React from 'react';",
  "import { renderToStaticMarkup } from 'react-dom/server';",
  "import { MemoryRouter } from 'react-router-dom';",
  "import { ClassChanges } from '/src/components/RangeCards.jsx';",
  'export const render = (props) => renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(ClassChanges, props)));',
].join(String.fromCharCode(10));
let server;
let render;

before(async () => {
  server = await createServer({
    root, configFile: false, logLevel: 'silent', appType: 'custom',
    plugins: [{ name: 'uncategorised-render', resolveId: (id) => (id === ENTRY ? ENTRY : null), load: (id) => (id === ENTRY ? ENTRY_SOURCE : null) }],
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  ({ render } = await server.ssrLoadModule(ENTRY));
});
after(async () => { await server?.close(); });

const textOf = (html) => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

const row = (path, change) => ({
  product_key: path, sku_id: null, product_name: null, category_path: path, change_pesos: change,
  revenue: 0, compare_revenue: -change, class: null, compare_class: 'A', class_note: 'category_absent', compare_class_note: null,
});
// The group has the biggest change of all: before this rule it led the card.
const changes = {
  label: 'Jan 2025 – Dec 2025', compare_label: 'Jan 2024 – Dec 2024', start_period: '2025-01', end_period: '2025-12',
  compare_start_period: '2024-01', capped_to_12_months: false,
  principals: [{
    principal: 'delmonte', grain: 'category', class_a_count: 0, compare_class_a_count: 3, stayed_count: 0,
    pesos_basis: 'selling price, ex-VAT', revenue_rule: 'rule', entered: [],
    left: [row('UNCLASSIFIED', -9000), row('KETCHUPS', -500), row('JUICES', -100)],
  }],
};

test('the compact card is headlined and drawn with categories only', () => {
  const text = textOf(render({ changes, compact: true }));
  assert.ok(!text.includes('UNCLASSIFIED') && !text.includes('Unclassified'));
  assert.ok(/Largest decrease: Ketchups\s?, worse/.test(text), 'a category leads');
  assert.ok(text.includes('Not yet categorised also left the top sellers; it is not ranked.'));
  assert.equal(text.split('Not yet categorised').length - 1, 1, 'said once, in that note: not a bar');
});

test('the full lists put it after every category', () => {
  const text = textOf(render({ changes, showClassMove: true }));
  assert.ok(text.includes('Left the top sellers (3)'), 'the count is the served one');
  const at = ['Ketchups', 'Juices', 'Not yet categorised'].map((n) => text.indexOf(n));
  assert.ok(at.every((i) => i >= 0) && at[0] < at[1] && at[1] < at[2], String(at));
});

// Del Monte's raw reason code "category_absent": the categories of the other period were not there under these names
// (Jan 2025 renaming). It is not the group with no category, and the code itself is never shown.
test('the changes summary says in words why a side has no sales', () => {
  const side = (extra) => textOf(render({
    changes: { ...changes, principals: [{ ...changes.principals[0], entered: [row('BEVERAGE', 700)], ...extra }] },
    showClassMove: true,
  }));
  const text = side({
    entered_revenue: 700, entered_compare_revenue: null, entered_compare_revenue_reason: 'category_absent',
    left_revenue: null, left_revenue_reason: 'category_absent', left_compare_revenue: 9600,
  });
  assert.ok(!text.includes('category_absent'));
  assert.ok(text.includes('now; a year earlier they had no sales under these category names.'), text);
  assert.ok(text.includes('a year earlier; now they have no sales under these category names.'), text);
  const neither = side({
    entered_revenue: null, entered_revenue_reason: 'category_absent', entered_compare_revenue: null,
    entered_compare_revenue_reason: 'category_absent', left_revenue: null, left_compare_revenue: 9600, left_revenue_reason: 'category_absent',
  });
  assert.ok(neither.includes('have no sales figure on either side (no sales under these category names).'), neither);
});
