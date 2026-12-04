// components/OrderCards.jsx PlanOrdersCard (the Summary tab's "Orders for <month>, product by product"), rendered to HTML
// through Vite's SSR loader inside a MemoryRouter, as HowFastCard.test.js renders its card. Run: npm test
//
// Why (2026-12-04): the counts on the card must reconcile on its face with the Could run out tile and with Act now. The
// rules line counts each product once (out of stock first), so Could run out there left out the not-counted products the
// tile counts; it now gives both. Act now counts only rows that wait for a decision, so the plan products it leaves out
// (already decided, or ordering 0 pieces) are named beside it. The figures are FIXTURES, not SSM data.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));
let server;
let render;

const ENTRY = 'virtual:plan-orders-card-render';
const ENTRY_SOURCE = [
  "import React from 'react';",
  "import { renderToStaticMarkup } from 'react-dom/server';",
  "import { MemoryRouter } from 'react-router-dom';",
  "import { PlanOrdersCard } from '/src/components/OrderCards.jsx';",
  'export const render = (props) => renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(PlanOrdersCard, props)));',
].join(String.fromCharCode(10));
const entryPlugin = {
  name: 'plan-orders-card-render',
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
  .replace(/&quot;/g, '"')
  .replace(/\s+/g, ' ');

// A plan of 100: 10 not counted (8 of them below safety stock), 40 more below safety stock, 20 below target.
const row = { sku: 'A1', product: 'Product One', urgency: 'CRITICAL', notInCount: false, stock: 10, safetyStock: 50, forecast: 100, target: 60, orderQty: 150 };
const props = {
  rows: [row],
  planCount: 100,
  criticalCount: 40,
  urgentCount: 20,
  outOfStockCount: 10,
  notCountedBy: { critical: 8, urgent: 0 },
  actNowText: '57 below target + 7 not in the stock count = 64 waiting for a decision',
  actNowRest: { belowTarget: 3, notCounted: 3 },
};

test('Could run out gives the tile\'s total too, with the not-counted products inside it', () => {
  const text = textOf(render(props));
  assert.match(text, /on hand below safety stock · 40 of 100 products; 48 with the 8 not in the stock count, as on the Could run out tile/);
  assert.doesNotMatch(text, /below target stock · 20 of 100 products;/, 'no not-counted row inside Running low, so nothing added');
});

test('Act now names the plan products it leaves out, so the counts add up', () => {
  const text = textOf(render(props));
  assert.match(text, /Act now: 57 below target \+ 7 not in the stock count = 64 waiting for a decision/);
  assert.match(text, /64 waiting for a decision ?\. Not waiting: 3 below target and 3 not in the stock count, in the plan but already decided or ordering 0 pieces\./);
});

test('nothing left out: no "Not waiting" line', () => {
  const text = textOf(render({ ...props, actNowRest: { belowTarget: 0, notCounted: 0 } }));
  assert.doesNotMatch(text, /Not waiting/);
});
