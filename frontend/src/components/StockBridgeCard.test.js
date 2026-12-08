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
  receipts_label: 'Receipts, worked out',
  receipts_note: 'Receipts here are not recorded: they are worked out as closing count − opening count + pieces sold.',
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

test('the selected sample-data month hatches its waterfall; products are checked one at a time, not as a top five', () => {
  const html = render({ data: data(true) });
  const text = textOf(html);

  assert.match(text, /Mar 2026 · sample data/);
  assert.match(text, /Sample-data sales are included for Mar 2026; the bars are hatched/);
  assert.match(text, /Receipts here are not recorded/);
  // Dec 7 #1.2: the served top_products are not drawn; the card points to the product picker instead.
  assert.doesNotMatch(text, /Top products by stock change/);
  assert.doesNotMatch(text, /SKU-5/);
  assert.match(text, /To check one product’s bridge, pick it in “Stock on hand and pieces sold, by product” above/);
  assert.match(html, /patternTransform="rotate\(45\)"/);
  assert.match(html, /fill="url\(#stock-bridge-hatch-/);
});

test('every waterfall offers a hover preview and sample hatches have unique ids', () => {
  const html = render({ data: data(true) });
  const hatchIds = Array.from(html.matchAll(/id="(stock-bridge-hatch-[^"]+)"/g), (match) => match[1]);

  assert.equal((html.match(/aria-label="Preview full view \(click to keep open\):/g) || []).length, 1);
  assert.equal((html.match(/title="Hover to preview; click to keep open"/g) || []).length, 1);
  assert.equal(hatchIds.length, 1);
  assert.equal(new Set(hatchIds).size, hatchIds.length);
});

test('a real-sales month has no sample-data hatch', () => {
  const html = render({ data: data(false) });
  assert.doesNotMatch(textOf(html), /Sample-data sales are included/);
  assert.doesNotMatch(html, /fill="url\(#stock-bridge-hatch-/);
});

test('receipts read as worked out, not recorded, and no cause is guessed', () => {
  // 2026-12-04: the receipts bar is closing − opening + sold, so the bridge adds up by construction and says so.
  const html = render({ data: data(false) });
  const text = textOf(html);
  assert.match(text, /Receipts \(worked out\)/);
  assert.match(text, /Receipts, worked out: closing − opening \+ sold/);
  assert.match(text, /Opening and closing stock \(counted\)/);
  assert.match(text, /Pieces sold \(recorded\)/);
  assert.match(html, /stroke-dasharray="4 3"/);
  assert.doesNotMatch(text, /Implied receipts|Unexplained|returns|bad orders/);
});

test('a range with no bridge shows the needs-data card with the served reason', () => {
  const html = render({ data: { available: false, reason: 'No months are available for this range.' } });
  const text = textOf(html);
  assert.match(html, /needs-data-card/);
  assert.match(text, /Why it is not drawn: No months are available for this range\./);
});
