// components/DashboardPieces.jsx ForecastDetails ("What moves March's forecast") and ForecastByProductTable (the table the
// Forecast card's "By product" button opens), rendered to HTML through Vite's SSR loader, as HowFastCard.test.js does.
// Run: npm test
//
// Why (2026-12-03, Kelvin, from the mockup with the adviser's comments of 2026-11-29): the steps are named by month, the
// models' level carries its change from the latest month's sales, and one line says what drives the forecast (D2: "be
// ready to explain what drives the forecasted increase"); its three parts add up to the change. The table is the
// served rows, Others and the total (D1). The figures below are FIXTURES chosen to make round results, not SSM data.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));
let server;
let render;

// React, the renderer and the parts come from ONE module Vite loads, so they share one React (see HowFastCard.test.js).
const ENTRY = 'virtual:forecast-details-render';
const ENTRY_SOURCE = [
  "import React from 'react';",
  "import { renderToStaticMarkup } from 'react-dom/server';",
  "import * as parts from '/src/components/DashboardPieces.jsx';",
  'export const render = (name, props) => renderToStaticMarkup(React.createElement(parts[name], props));',
].join(String.fromCharCode(10));
const entryPlugin = {
  name: 'forecast-details-render',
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
  .replace(/&#x27;/g, "'")
  .replace(/\s+/g, ' ');

const byProduct = {
  available: true,
  products: 3,
  total: 300_000,
  rows: [
    { product_key: 1, sku_id: 'A1', product_name: 'Product One', pieces: 200_000, share_pct: 66.7, model: 'TSB' },
    { product_key: 2, sku_id: 'B2', product_name: 'Product Two', pieces: 60_000, share_pct: 20, model: '3-month average' },
  ],
  others: { products: 1, pieces: 40_000, share_pct: 13.3 },
  model_mix: [],
  examples: {},
};

// February's sales 250,000 -> models' level 270,000 (+20,000) -> calendar +40,000 -> rules -10,000 -> forecast 300,000.
const movement = {
  available: true,
  latest_month: { period: '2026-02', label: 'Feb 2026', pieces: 250_000 },
  level: 270_000, calendar: 40_000, rules: -10_000, forecast: 300_000,
};

test('the steps are named by month and the models\' level carries its change', () => {
  const text = textOf(render('ForecastDetails', { byProduct, movement, forecastPeriod: '2026-03' }));
  assert.match(text, /What moves March's forecast/);
  assert.match(text, /February's sales 250k/);
  assert.match(text, /Models' level for March 270k \(\+20.0k\)/);
  assert.match(text, /Calendar adjustment \+40.0k/);
  assert.match(text, /Fading and succession rules −10.0k/);
  assert.match(text, /March forecast 300k/);
});

test('one line says what drives the change, and its parts add up to it', () => {
  const text = textOf(render('ForecastDetails', { byProduct, movement, forecastPeriod: '2026-03' }));
  // 300,000 - 250,000 = +50,000 = +20,000 + 40,000 - 10,000
  assert.match(text, /From February's sales to March's forecast: \+50.0k pieces \(\+20.0k from the models' level, \+40.0k from the calendar adjustment, −10.0k from fading and succession\)\./);
});

test('a step that changed nothing reads 0, not +0.0k', () => {
  const text = textOf(render('ForecastDetails', { byProduct, movement: { ...movement, rules: 0, calendar: 30_000 }, forecastPeriod: '2026-03' }));
  assert.match(text, /Fading and succession rules 0 /);
  assert.match(text, /, 0 from fading and succession/);
});

test('no latest month: the steps start at the models\' level and no driver line is drawn', () => {
  const text = textOf(render('ForecastDetails', { byProduct, movement: { ...movement, latest_month: null }, forecastPeriod: '2026-03' }));
  assert.doesNotMatch(text, /February's sales/);
  assert.doesNotMatch(text, /From \w+'s sales/);
  assert.match(text, /Models' level for March 270k/);
});

test('the By product table is no longer in the details; the table lists the rows, Others and the total', () => {
  assert.doesNotMatch(textOf(render('ForecastDetails', { byProduct, movement, forecastPeriod: '2026-03' })), /By product/);
  const table = textOf(render('ForecastByProductTable', { byProduct }));
  assert.match(table, /Product One 200,000 66.7% TSB/);
  assert.match(table, /Others \(1 products\) 40,000 13.3%/);
  assert.match(table, /Total, the sum of 3 products' forecasts 300,000/);
  assert.equal(render('ForecastByProductTable', { byProduct: { available: false } }), '');
});

// 2026-12-04: a generated month (the served generated_sales_month label) is named as generated where the steps start, so
// the forecast's first step is never read as SSM's own figure.
test('a generated latest month is labelled generated in the steps and the driver line', () => {
  const generated = { ...movement, latest_month: { ...movement.latest_month, generated_sales_month: true } };
  const text = textOf(render('ForecastDetails', { byProduct, movement: generated, forecastPeriod: '2026-03' }));
  assert.match(text, /February's sales \(generated\) 250k/);
  assert.match(text, /February's sales are generated: SSM has not sent that month\./);
  assert.doesNotMatch(textOf(render('ForecastDetails', { byProduct, movement, forecastPeriod: '2026-03' })), /generated/);
});

// 2026-12-04 (adviser A1, the mockup): the spoilage card leads with pieces, pesos second, and its category tip (Maica's
// layout, merged 2026-12-04) states facts (which goods expire, what stock above the rule is), not advice. FIXTURES.
const risk = {
  available: true,
  policy_weeks: 3,
  expiring: { products: 4, pieces: 20_000, value: 1_000_000, categories: ['Condiments'] },
  keeping: { products: 6, pieces: 300_000, value: 2_000_000, categories: ['Hair Care'] },
  unknown: { products: 0, pieces: 0, value: null, categories: [] },
  at_risk: [],
  at_risk_more: 0,
  expiring_categories: ['Condiments'],
  keeping_categories: ['Hair Care'],
  product_set: 'The 10 products in the current plan.',
  basis: 'Shelf life assumed from category.',
};

test('the spoilage card leads with pieces, then pesos, and states facts, not advice', () => {
  const text = textOf(render('ShelfLifeCard', { risk, planLabel: 'Apr 2026' }));
  assert.match(text, /20,000 pcs above SSM's rule \(3 weeks of forecast demand\) in 4 food products ?, which expire \(₱1M at the last purchase price\)/);
  assert.match(text, /6 household, personal-care and fabric products are over the rule too \(300,000 pcs, ₱2M\)/);
  assert.match(text, /View category assumptions/);
  assert.match(text, /Food, these goods expire: Condiments\./);
  // Names its baseline, the rule on forecast demand (audit AN-1, 2026-12-05).
  assert.match(text, /Longer shelf life: Hair Care\. Stock above SSM's rule \(3 weeks of forecast demand\) here is cash held in stock\./);
  assert.match(text, /Products: The 10 products in the current plan\. Apr 2026 plan · fixed\./);
  assert.doesNotMatch(text, /watch these first|risks expiry|costs cash|little spoilage risk/);
});
