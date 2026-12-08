// DivergingBars with no sort row (2026-12-06, Category Trends' "Growing or slowing"): `sorts={null}` draws no sort
// buttons and the rows follow the fixed `sort` passed in. Rendered through Vite's SSR loader. The rows are FIXTURES,
// not SSM data. Run: npm test
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../../..', import.meta.url));
const ENTRY = 'virtual:diverging-bars-render';
const ENTRY_SOURCE = [
  "import React from 'react';",
  "import { renderToStaticMarkup } from 'react-dom/server';",
  "import { DivergingBars } from '/src/components/ui/cardParts.jsx';",
  'export const render = (props) => renderToStaticMarkup(React.createElement(DivergingBars, props));',
].join(String.fromCharCode(10));
let server;
let render;

before(async () => {
  server = await createServer({
    root, configFile: false, logLevel: 'silent', appType: 'custom',
    plugins: [{ name: 'diverging-render', resolveId: (id) => (id === ENTRY ? ENTRY : null), load: (id) => (id === ENTRY ? ENTRY_SOURCE : null) }],
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  ({ render } = await server.ssrLoadModule(ENTRY));
});
after(async () => { await server?.close(); });

const items = [
  { key: 'b', name: 'Bravo', value: 20.9 },
  { key: 'd', name: 'Delta', value: -25 },
  { key: 'a', name: 'Alpha', value: 57.5 },
  { key: 'c', name: 'Charlie', value: 19.2 },
];
const order = (html) => ['Alpha', 'Bravo', 'Charlie', 'Delta'].sort((x, y) => html.indexOf(x) - html.indexOf(y));

test('with sorts={null} there are no sort buttons and the rows run largest rise to largest drop', () => {
  const html = render({ items, sort: 'up', sorts: null });
  assert.ok(!html.includes('diverging-sorts') && !html.includes('Biggest first'), 'no sort row');
  assert.deepEqual(order(html), ['Alpha', 'Bravo', 'Charlie', 'Delta']);
});

test('without the option the sort row is still drawn, biggest change first', () => {
  const html = render({ items });
  assert.ok(html.includes('Biggest first') && html.includes('Rises first') && html.includes('Drops first'));
  assert.deepEqual(order(html), ['Alpha', 'Delta', 'Bravo', 'Charlie']);
});
