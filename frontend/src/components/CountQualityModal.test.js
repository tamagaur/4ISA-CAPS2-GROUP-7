import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));
let server;
let renderModal;
let renderTile;

const ENTRY = 'virtual:count-quality-render';
const ENTRY_SOURCE = [
  "import React from 'react';",
  "import { renderToStaticMarkup } from 'react-dom/server';",
  "import CountQualityModal from '/src/components/CountQualityModal.jsx';",
  "import { KpiTile } from '/src/components/KpiTiles.jsx';",
  'export const renderModal = (props) => renderToStaticMarkup(React.createElement(CountQualityModal, props));',
  'export const renderTile = (props) => renderToStaticMarkup(React.createElement(KpiTile, props));',
].join(String.fromCharCode(10));
const entryPlugin = {
  name: 'count-quality-render',
  resolveId: (id) => (id === ENTRY ? ENTRY : null),
  load: (id) => (id === ENTRY ? ENTRY_SOURCE : null),
};

before(async () => {
  server = await createServer({
    root, configFile: false, logLevel: 'silent', appType: 'custom', plugins: [entryPlugin],
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  ({ renderModal, renderTile } = await server.ssrLoadModule(ENTRY));
});
after(async () => { await server?.close(); });

const textOf = (html) => html
  .replace(/<!-- -->/g, '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&#x27;/g, "'")
  .replace(/\s+/g, ' ');

const data = {
  available: true,
  previous_period: '2026-01',
  previous_count_date: '2026-02-03',
  current_period: '2026-02',
  current_count_date: '2026-03-02',
  counts: { previous_products: 2, current_products: 3 },
  comparison: {
    matched_products: 2,
    compared_products: 2,
    unmatched_products: 1,
    missing_previous_count: 1,
    missing_current_count: 0,
    excluded_nonpositive_or_missing_pieces: 0,
    median_ratio: 1.25,
    ratio_bands: { '1_8_to_2_2': 1, below_1_2: 1, above_3: 0 },
    ratio_distribution: [
      { key: 'below_1_2', label: '<1.2x', count: 1 },
      { key: '1_2_to_1_8', label: '1.2x–<1.8x', count: 0 },
      { key: '1_8_to_2_2', label: '1.8x–2.2x', count: 1 },
      { key: '2_2_to_3', label: '>2.2x–3x', count: 0 },
      { key: 'above_3', label: '>3x', count: 0 },
    ],
  },
  duplicate_codes: [{ sku_code: 'SKU-1', rows: 2 }],
  location: {
    status: 'unavailable',
    field: 'region',
    reason: 'The source records region, not a physical count-location identifier.',
    rows: 3,
    rows_without_region: 3,
    products_multiple_locations: null,
    products_multiple_regions: [],
  },
  unit: { status: 'unavailable', reason: 'No unit is recorded for each count row.' },
  implied_receipts_note: 'Estimated from stock and sales; not a delivery log.',
  implied_receipts: [
    { period: '2026-01', net_pieces: 250, negative_products: 1, products: 3, negative_month: false },
    { period: '2026-02', net_pieces: -25, negative_products: 2, products: 3, negative_month: true },
  ],
  verdict: { text: 'unresolved', reason: 'Location and unit data are incomplete.' },
};

test('Stock on hand can expose an accessible count-quality action', () => {
  const html = renderTile({
    label: 'Stock on hand',
    value: '800,000',
    unit: 'pcs',
    qualityAction: { label: 'Count quality · unresolved', onClick: () => {} },
  });
  assert.match(html, /aria-haspopup="dialog"/);
  assert.match(textOf(html), /Count quality · unresolved/);
});

test('the dialog shows ratio checks, data limitations, and signed receipt months', () => {
  const text = textOf(renderModal({ isOpen: true, onClose: () => {}, data }));
  assert.match(text, /Feb 2026 ÷ Jan 2026|x1\.25/);
  assert.match(text, /1\.8x–2\.2x/);
  assert.match(text, /Feb ÷ Jan ratio distribution/);
  assert.match(text, /1\.2x–&lt;1\.8x|1\.2x–<1\.8x/);
  assert.match(text, /SKU-1 · 2 rows/);
  assert.match(text, /Could not verify physical locations: The source records region, not a physical count-location identifier\. 3 of 3 February count rows have no region recorded/);
  assert.match(text, /No unit is recorded for each count row/);
  assert.match(text, /Feb 2026 · negative month/);
  assert.match(text, /not a delivery log/);
});
