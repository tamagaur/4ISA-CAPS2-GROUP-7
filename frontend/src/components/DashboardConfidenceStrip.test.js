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

test('confidence notices share one compact strip and keep details available', () => {
  const html = render([
    { key: 'sales', label: 'Sales coverage', title: 'Sales data coverage', detail: 'Some months are missing or generated.' },
    { key: 'plan', label: 'Plan freshness', title: 'Plan freshness', detail: 'The plan predates the latest forecast.' },
  ]);
  assert.equal((html.match(/class="dash-confidence-strip"/g) || []).length, 1);
  assert.match(html, /Data confidence/);
  assert.match(html, /Sales coverage/);
  assert.match(html, /Some months are missing or generated\./);
  assert.match(html, /Plan freshness/);
});

test('the confidence strip is omitted when there are no notices', () => {
  assert.equal(render([]), '');
});
