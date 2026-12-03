// components/DashboardHighlights.jsx, the second rows of the Summary tab's "Each section at a glance" cards, rendered to
// HTML through Vite's SSR loader, as HowFastCard.test.js does. Run: npm test
//
// Why (2026-12-03, Kelvin, "go with your recommendation"): Sales & stock shows each comparison with its size and says
// better or worse (adviser A5, principle 3), then the stock count against SSM's rule (A3); Forecast lists its largest
// products (D1, I1). A change that cannot be judged is left out, never shown as 0. The figures below are FIXTURES chosen
// to make round results, not SSM data.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));
let server;
let render;

// React, the renderer and the parts come from ONE module Vite loads, so they share one React (see HowFastCard.test.js).
const ENTRY = 'virtual:dashboard-highlights-render';
const ENTRY_SOURCE = [
  "import React from 'react';",
  "import { renderToStaticMarkup } from 'react-dom/server';",
  "import * as parts from '/src/components/DashboardHighlights.jsx';",
  'export const render = (name, props) => renderToStaticMarkup(React.createElement(parts[name], props));',
].join(String.fromCharCode(10));
const entryPlugin = {
  name: 'dashboard-highlights-render',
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

test('each change shows its size, the month it is against and better or worse', () => {
  const html = render('MiniChanges', {
    items: [
      { key: 'previous', change: -4.1, against: 'Nov 2025', better: 'up' },
      { key: 'year', change: 2, against: 'Dec 2024', better: 'up' },
    ],
  });
  const text = textOf(html);
  assert.match(text, /−4\.1% vs Nov 2025 · worse/);
  assert.match(text, /\+2\.0% vs Dec 2024 · better/);
  assert.match(html, /dash-hl-change is-worse/);
  assert.match(html, /dash-hl-change is-better/);
});

test('a change that cannot be judged is left out, not shown as 0', () => {
  assert.equal(render('MiniChanges', { items: [{ key: 'year', change: null, against: 'Dec 2024', better: 'up' }] }), '');
  const one = textOf(render('MiniChanges', {
    items: [
      { key: 'previous', change: -4.1, against: 'Nov 2025', better: 'up' },
      { key: 'year', change: null, against: 'Dec 2024', better: 'up' },
    ],
  }));
  assert.doesNotMatch(one, /Dec 2024/);
});

test('the stock count says how far it is from SSM’s rule, in pieces, either way', () => {
  const above = textOf(render('MiniStockLine', { label: 'Dec 2025', stock: 1_200_000, rule: 1_000_000, weeks: 3 }));
  assert.match(above, /1,200,000 pcs in the Dec 2025 count · \+200,000 pcs more than SSM’s 3-week rule needs/);
  const below = textOf(render('MiniStockLine', { label: 'Dec 2025', stock: 950_000, rule: 1_000_000, weeks: 3 }));
  assert.match(below, /−50,000 pcs less than SSM’s 3-week rule needs/);
});

test('no rule for the month gives the count alone; a flagged count says so', () => {
  const alone = textOf(render('MiniStockLine', { label: 'Dec 2025', stock: 1_200_000, rule: null, weeks: 3 }));
  assert.match(alone, /1,200,000 pcs in the Dec 2025 count/);
  assert.doesNotMatch(alone, /rule/);
  const flagged = textOf(render('MiniStockLine', { label: 'Feb 2026', stock: 860_000, rule: 800_000, weeks: 3, flagged: true }));
  assert.match(flagged, /count flagged/);
});

test('the forecast list names each product and its pieces, in the order served', () => {
  const text = textOf(render('MiniForecastList', {
    rows: [
      { product_key: 1, sku_id: 'A1', product_name: 'Product One', pieces: 84_000.4 },
      { product_key: 2, sku_id: 'B2', product_name: null, pieces: 61_000 },
    ],
  }));
  assert.match(text, /Product One 84,000 pcs B2 61,000 pcs/);
  assert.equal(render('MiniForecastList', { rows: [] }), '');
});
