import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));
let server;
let render;

const ENTRY = 'virtual:dashboard-confidence-strip-render';
const ENTRY_SOURCE = [
  "import React from 'react';",
  "import { renderToStaticMarkup } from 'react-dom/server';",
  "import DashboardConfidenceStrip from '/src/components/DashboardConfidenceStrip.jsx';",
  'export const render = (items) => renderToStaticMarkup(React.createElement(DashboardConfidenceStrip, { items }));',
].join(String.fromCharCode(10));
const entryPlugin = {
  name: 'dashboard-confidence-strip-render',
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

test('every data note shows its text on the page, with no click-to-open trigger', () => {
  // 2026-12-04: adviser 9 Nov asked that generated data be labelled where it is seen ("Para makita").
  const html = render([
    { key: 'sales', label: 'Sales coverage', title: 'Sales data coverage', detail: 'Some months are missing or generated.' },
    { key: 'plan', label: 'Plan freshness', title: 'Plan freshness', detail: 'The plan predates the latest forecast.' },
  ]);
  assert.equal((html.match(/class="dash-confidence-strip"/g) || []).length, 1);
  assert.match(html, /Data notes/);
  assert.equal((html.match(/class="dash-confidence-item"/g) || []).length, 2);
  assert.match(html, /Sales coverage<\/strong><div class="dash-confidence-detail">Some months are missing or generated\.<\/div>/);
  assert.match(html, /Plan freshness<\/strong><div class="dash-confidence-detail">The plan predates the latest forecast\.<\/div>/);
  assert.doesNotMatch(html, /info-tip|aria-expanded|<button/);
});

test('the confidence strip is omitted when there are no notices', () => {
  assert.equal(render([]), '');
});
