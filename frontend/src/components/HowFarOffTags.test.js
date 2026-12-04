import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));
let server;
let render;

const ENTRY = 'virtual:how-far-off-render';
const ENTRY_SOURCE = [
  "import React from 'react';",
  "import { renderToStaticMarkup } from 'react-dom/server';",
  "import { HowFarOffCard } from '/src/components/DashboardPieces.jsx';",
  'export const render = (props) => renderToStaticMarkup(React.createElement(HowFarOffCard, props));',
].join(String.fromCharCode(10));
const entryPlugin = {
  name: 'how-far-off-render',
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

const product = (sku_id, gap_plan, status, status_rule) => ({
  sku_id,
  product_name: `Product ${sku_id}`,
  class: 'A',
  on_hand: 100 + gap_plan,
  in_count: true,
  need: 100,
  safety_stock: 60,
  gap_plan,
  status,
  rule: 90,
  gap_rule: gap_plan,
  status_rule,
});

const gaps = {
  available: true,
  products: 3,
  product_set: '3 products in the current plan',
  basis: 'Compared with the current plan.',
  more_than_needed: { products: 1, pieces: 20 },
  below_required: { products: 1 },
  could_run_out: { products: 1, pieces_short: 20 },
  above_rule: { products: 1, pieces: 20 },
  below_rule: { products: 1, pieces: 20 },
  by_plan: [
    product('SKU-OVER', 20, 'more_than_needed', 'above_rule'),
    product('SKU-SHORT', -10, 'below_required', 'below_rule'),
    product('SKU-LOW', -20, 'could_run_out', 'below_rule'),
  ],
  by_rule: [
    product('SKU-OVER', 20, 'more_than_needed', 'above_rule'),
    product('SKU-SHORT', -10, 'below_required', 'below_rule'),
    product('SKU-AT', 0, 'below_required', 'at_rule'),
  ],
};

test('How far off uses the shared status badges for product-level gap categories', () => {
  const html = render({ gaps, planLabel: 'Mar 2026' });

  assert.match(html, /class="badge badge-info">Above requirement<\/span>/);
  assert.match(html, /class="badge badge-warning">Below requirement<\/span>/);
  assert.match(html, /class="badge badge-critical">Below safety stock<\/span>/);
});
