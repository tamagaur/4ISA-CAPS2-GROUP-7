import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));
let server;
let renderCover;
let renderTiedUp;

const ENTRY = 'virtual:dashboard-visuals-render';
const ENTRY_SOURCE = [
  "import React from 'react';",
  "import { renderToStaticMarkup } from 'react-dom/server';",
  "import { ProductCoverDistribution, TiedUpCard } from '/src/components/DashboardPieces.jsx';",
  'export const renderCover = (props) => renderToStaticMarkup(React.createElement(ProductCoverDistribution, props));',
  'export const renderTiedUp = (props) => renderToStaticMarkup(React.createElement(TiedUpCard, props));',
].join(String.fromCharCode(10));
const entryPlugin = {
  name: 'dashboard-visuals-render',
  resolveId: (id) => (id === ENTRY ? ENTRY : null),
  load: (id) => (id === ENTRY ? ENTRY_SOURCE : null),
};

before(async () => {
  server = await createServer({
    root, configFile: false, logLevel: 'silent', appType: 'custom', plugins: [entryPlugin],
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  ({ renderCover, renderTiedUp } = await server.ssrLoadModule(ENTRY));
});
after(async () => { await server?.close(); });

const textOf = (html) => html
  .replace(/<!-- -->/g, '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&#x27;/g, "'")
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ');

test('product cover distribution shows the rule and excludes unavailable products', () => {
  const html = renderCover({
    detail: {
      count_period: '2026-02',
      policy_weeks: 3,
      rests_on_generated_sales: true,
      items: [
        { weeks_of_cover: 0.2 },
        { weeks_of_cover: 1.3 },
        { weeks_of_cover: 2.4 },
        { weeks_of_cover: 3.2 },
        { weeks_of_cover: 4.2 },
        { weeks_of_cover: 5.9 },
        { weeks_of_cover: null },
      ],
    },
  });
  const text = textOf(html);
  assert.match(html, /class="fast-cover-rule"/);
  assert.match(html, /aria-label="Weeks of cover for 6 products in Feb 2026/);
  assert.match(text, /0–<1/);
  assert.match(text, /≥5/);
  assert.match(text, /6 of 7 counted products have usable cover/);
  assert.match(text, /Sample data/);
});

test('excess concentration separates piece shares from priced-value shares', () => {
  const row = (sku, pieces, value) => ({ sku_id: sku, product_name: sku, pieces_above: pieces, value });
  const html = renderTiedUp({
    gaps: {
      available: true,
      products: 7,
      more_than_needed: { products: 7, pieces: 1000, value: 1000, valued_products: 6 },
      rows_all: [{ gap_plan: 250 }, { gap_plan: 200 }, { gap_plan: 150 }, { gap_plan: 100 },
        { gap_plan: 100 }, { gap_plan: 100 }, { gap_plan: 100 }],
      tied_up: {
        total: 1000,
        top: [row('A', 250, 300), row('B', 200, 200), row('C', 150, 150), row('D', 100, 150), row('E', 100, 100)],
        items: [row('A', 250, 300), row('B', 200, 200), row('C', 150, 150), row('D', 100, 150),
          row('E', 100, 100), row('F', 100, 100)],
        unpriced_products: 1,
        others: { products: 1, pieces: 100, value: 100 },
      },
    },
  });
  const text = textOf(html);
  assert.match(text, /Top 5 by pieces hold 80% of excess pieces/);
  assert.match(text, /Top 5 by priced value hold 90% of valued excess/);
  assert.match(text, /Value share excludes 1 unpriced product\./);
});
