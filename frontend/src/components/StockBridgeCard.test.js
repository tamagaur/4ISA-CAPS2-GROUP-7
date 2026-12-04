import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));
let server;
let render;

const ENTRY = 'virtual:stock-bridge-render';
const ENTRY_SOURCE = [
  "import React from 'react';",
  "import { renderToStaticMarkup } from 'react-dom/server';",
  "import { StockBridgeCard } from '/src/components/DashboardPieces.jsx';",
  'export const render = (props) => renderToStaticMarkup(React.createElement(StockBridgeCard, props));',
].join(String.fromCharCode(10));
const entryPlugin = {
  name: 'stock-bridge-render',
  resolveId: (id) => (id === ENTRY ? ENTRY : null),
  load: (id) => (id === ENTRY ? ENTRY_SOURCE : null),
};

before(async () => {
  server = await createServer({
    root, configFile: false, logLevel: 'silent', appType: 'custom', plugins: [entryPlugin],
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  ({ render } = await server.ssrLoadModule(ENTRY));
});
after(async () => { await server?.close(); });

const textOf = (html) => html
  .replace(/<!-- -->/g, '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g, ' ');

const data = (generated) => ({
  available: true,
  receipts_source: 'implied',
  receipts_note: 'Implied receipts are not confirmed deliveries.',
  territory_note: 'Stock is Ilocos Sur; sales are La Union only. Unexplained may include returns.',
  product_ranking_basis: 'Ranked by absolute month-to-month stock change.',
  months: [{
    period: '2026-03',
    label: 'Mar 2026',
    available: true,
    generated_sales_month: generated,
    opening_stock: 1000,
    implied_receipts: 200,
    pieces_sold: 100,
    closing_stock: 1100,
    top_products: Array.from({ length: 5 }, (_, index) => ({
      product_key: index + 1,
      sku_id: `SKU-${index + 1}`,
      product_name: `Product ${index + 1}`,
      stock_change: (index + 1) * 10,
      opening_stock: 100,
      implied_receipts: 30,
      pieces_sold: 10,
      closing_stock: 120,
    })),
  }],
});

test('the selected sample-data month hatches its waterfall and shows the top five bridges', () => {
  const html = render({ data: data(true) });
  const text = textOf(html);

  assert.match(text, /Mar 2026 · sample data/);
  assert.match(text, /Sample-data sales are included for Mar 2026; the bars are hatched/);
  assert.match(text, /Implied receipts are not confirmed deliveries/);
  assert.match(text, /Top products by stock change/);
  assert.match(text, /SKU-5 · Product 5/);
  assert.match(html, /patternTransform="rotate\(45\)"/);
  assert.match(html, /fill="url\(#stock-bridge-hatch-/);
});

test('a real-sales month has no sample-data hatch', () => {
  const html = render({ data: data(false) });
  assert.doesNotMatch(textOf(html), /Sample-data sales are included/);
  assert.doesNotMatch(html, /fill="url\(#stock-bridge-hatch-/);
});
