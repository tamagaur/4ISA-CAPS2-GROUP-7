import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));
let server;
let renderCover;
let renderTiedUp;
let renderShelfLife;
let renderOrderRecipe;
let renderClassChanges;
let renderForecastCard;

const ENTRY = 'virtual:dashboard-visuals-render';
const ENTRY_SOURCE = [
  "import React from 'react';",
  "import { renderToStaticMarkup } from 'react-dom/server';",
  "import { MemoryRouter } from 'react-router-dom';",
  "import { OrderRecipe, ProductCoverDistribution, ShelfLifeCard, TiedUpCard } from '/src/components/DashboardPieces.jsx';",
  "import { ForecastVsActualCard } from '/src/components/PagePieces.jsx';",
  "import { ClassChanges } from '/src/components/RangeCards.jsx';",
  'export const renderCover = (props) => renderToStaticMarkup(React.createElement(ProductCoverDistribution, props));',
  'export const renderTiedUp = (props) => renderToStaticMarkup(React.createElement(TiedUpCard, props));',
  'export const renderShelfLife = (props) => renderToStaticMarkup(React.createElement(ShelfLifeCard, props));',
  'export const renderOrderRecipe = (props) => renderToStaticMarkup(React.createElement(OrderRecipe, props));',
  'export const renderClassChanges = (props) => renderToStaticMarkup(React.createElement(ClassChanges, props));',
  'export const renderForecastCard = (props) => renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(ForecastVsActualCard, props)));',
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
  ({ renderCover, renderTiedUp, renderShelfLife, renderOrderRecipe, renderClassChanges, renderForecastCard } = await server.ssrLoadModule(ENTRY));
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
        { weeks_of_cover: null, no_sale_in_window: true },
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
  // Both axes name their unit, and both sides of the rule are coloured and named (2026-12-04; adviser 2026-11-29, A3).
  assert.match(text, /Products/);
  assert.match(text, /Weeks of cover \(stock on hand ÷ pieces sold per week\)/);
  assert.equal((html.match(/fast-cover-bar is-below/g) || []).length, 3);
  assert.equal((html.match(/fast-cover-bar is-above/g) || []).length, 3);
  assert.match(text, /Less than SSM’s rule asks: may run short/);
  assert.match(text, /More than SSM’s rule asks: cash held in stock/);
  // A product that sold nothing is named as such, not lumped with a missing count.
  assert.match(text, /1 product sold nothing in Feb 2026, so its weeks of cover cannot be worked out/);
  assert.doesNotMatch(text, /no pieces recorded/);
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

test('forecast comparison is concise and links to the Reference Guide', () => {
  const html = renderForecastCard({
    rows: [{ month: '2026-02', actual_pieces: 10, forecast_pieces: 12 }],
    otherModels: {
      overall_line: 'Selected model had lower MAPE than: MA3 in 3/5 products.',
      overall_note: 'Model selection uses history length; only products scored for both models are counted.',
    },
  });
  assert.match(html, /Selected model had lower MAPE than: MA3 in 3\/5 products/);
  assert.match(html, /href="\/data-dictionary"[^>]*>Reference Guide<\/a>/);
});

test('shelf-life category lists are behind a tooltip and only five food rows are shown', () => {
  const rows = Array.from({ length: 8 }, (_, i) => ({
    sku_id: `sku-${i + 1}`,
    product_name: `Food ${i + 1}`,
    category: 'Food',
    weeks_of_cover: 6,
    pieces_above_rule: 100,
    value_above_rule: 200,
  }));
  const html = renderShelfLife({
    risk: {
      available: true,
      expiring: { products: 8, pieces: 800, value: 1600 },
      keeping: { products: 2, pieces: 100, value: 200 },
      unknown: { products: 1, pieces: 50, value: 100, categories: ['MISC'] },
      product_set: 'current',
      expiring_categories: ['BISCUITS', 'CANNED FOOD'],
      keeping_categories: ['DETERGENT', 'SOAP'],
      policy_weeks: 3,
      at_risk: rows,
      at_risk_more: 2,
      cover_formula: 'stock ÷ forecast',
      basis: 'Test basis.',
    },
  });
  const text = textOf(html);
  assert.equal((html.match(/class="pieces-table-name"/g) || []).length, 5);
  assert.match(text, /View category assumptions/);
  assert.match(text, /BISCUITS, CANNED FOOD/);
  assert.match(text, /DETERGENT, SOAP/);
  assert.match(text, /MISC/);
  assert.match(text, /And 5 more food products/);
});

test('order layers are explained by the legend instead of repeated labels inside the bars', () => {
  const html = renderOrderRecipe({
    rows: [{
      sku: 'sku-1',
      product: 'Test product',
      forecast: 100,
      target: 200,
      safetyStock: 50,
      stock: 50,
      orderQty: 150,
    }],
  });
  const text = textOf(html);
  assert.match(text, /Demand 100/);
  assert.match(text, /Safety stock 50/);
  assert.match(text, /Rest of target 150/);
  assert.doesNotMatch(html, /viz-layer is-(?:demand|ss|rest)[^>]*>[^<]+/);
});

test('top-sellers headline is short: the product, better or worse, and whether price or pieces drove it (adviser B1)', () => {
  const html = renderClassChanges({
    compact: true,
    changes: {
      label: 'Feb 2026',
      compare_label: 'Feb 2025',
      principals: [{
        principal: 'unilever',
        grain: 'sku',
        pieces_basis: 'Sales quantities net of returns.',
        class_a_count: 2,
        compare_class_a_count: 2,
        stayed_count: 1,
        revenue_rule: 'Revenue basis.',
        entered: [],
        left: [{
          sku_id: 'sku-1',
          product_name: 'Sample product',
          change_pieces: -254961,
          change_pesos: -1300000,
          change_price_pct: null,
          change_price_reason: 'returns met or exceeded sales',
          pieces: -22,
          compare_pieces: 254939,
        }],
      }],
    },
  });
  const lede = html.match(/<p class="card-lede">([\s\S]*?)<\/p>/)?.[1];
  assert.ok(lede, 'the selected change has a headline');
  const headline = textOf(lede);
  // The shortened headline (2026-12-05 night, Audrey): of what, good or bad, and why, in one line; figures stay in the row.
  assert.match(headline, /−254,961 pcs Largest decrease: Sample product\s?, worse · price not comparable: returns met or exceeded sales/);
  assert.doesNotMatch(headline, /the biggest|₱/);
});
