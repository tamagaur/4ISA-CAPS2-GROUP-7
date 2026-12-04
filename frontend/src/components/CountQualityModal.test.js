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
  review: [{ period: '2026-02', kind: 'flagged', note: 'About twice the stock counted the month before and after.' }],
  counts: { previous_products: 2, current_products: 3 },
  comparison: {
    matched_products: 2,
    compared_products: 2,
    missing_previous_count: 1,
    missing_current_count: 0,
    excluded_nonpositive_or_missing_pieces: 0,
    rose: 1,
    fell: 1,
    same: 0,
    median_ratio: 1.25,
  },
  duplicate_codes: [{ sku_code: 'SKU-1', rows: 2 }],
  regions: { rows: 3, rows_without_region: 3, products_in_more_than_one: [] },
  limits: [
    { key: 'location', text: 'The source records a region on each count row, not where in the warehouse the stock was counted.' },
    { key: 'unit', text: 'The count rows do not record a unit per product.' },
  ],
  implied_receipts_note: 'Worked out as closing stock − opening stock + pieces sold; this is not a delivery log.',
  implied_receipts: [
    { period: '2026-01', net_pieces: 250, negative_products: 1, products: 3, negative_month: false },
    { period: '2026-02', net_pieces: -25, negative_products: 2, products: 3, negative_month: true },
  ],
};

test('Stock on hand can expose an accessible count-check action', () => {
  const html = renderTile({
    label: 'Stock on hand',
    value: '800,000',
    unit: 'pcs',
    qualityAction: { label: 'Count check · Feb 2026 against Jan 2026', onClick: () => {} },
  });
  assert.match(html, /aria-haspopup="dialog"/);
  assert.match(textOf(html), /Count check · Feb 2026 against Jan 2026/);
});

test('the dialog names its two counts, the team review, what was measured and what it cannot show', () => {
  const text = textOf(renderModal({ isOpen: true, onClose: () => {}, data }));
  assert.match(text, /Jan 2026 count, taken 2026-02-03 → Feb 2026 count, taken 2026-03-02/);
  assert.match(text, /Team review Feb 2026 count flagged: About twice the stock counted/);
  assert.match(text, /Feb 2026 against Jan 2026/);
  assert.match(text, /In Feb 2026, 1 counted more pieces than in Jan 2026, 1 fewer and 0 the same/);
  assert.match(text, /Typical product \(median\), Feb 2026 ÷ Jan 2026 ×1\.25/);
  assert.match(text, /SKU-1 · 2 rows/);
  assert.match(text, /3 of 3 count rows have no region/);
  assert.match(text, /What this check cannot show/);
  assert.match(text, /not where in the warehouse the stock was counted/);
  assert.match(text, /Feb 2026 · negative month/);
  assert.match(text, /not a delivery log/);
  // No verdict of its own, no unsourced ratio bands, no month written into the words.
  assert.doesNotMatch(text, /unresolved|systematic|concentrated|1\.8x|Above 3x|Feb ÷ Jan ratio/);
});

test('with no review note and no earlier count it says so instead of guessing', () => {
  const lone = { ...data, review: [], previous_period: null, previous_count_date: null, comparison: null,
    counts: { previous_products: null, current_products: 3 } };
  const text = textOf(renderModal({ isOpen: true, onClose: () => {}, data: lone }));
  assert.match(text, /The team's review has not flagged this count/);
  assert.match(text, /No earlier count is loaded, so there is nothing to compare Feb 2026 with/);
});
