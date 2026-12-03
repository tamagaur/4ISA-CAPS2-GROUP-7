// components/DashboardPieces.jsx HowFastCard ("How fast is stock moving?"), rendered to HTML through Vite's SSR loader, as
// ForecastErrorSummaryCard.test.js does. Run: npm test
//
// Why (2026-12-03, Kelvin, the card rebuilt from the system-vs-mockup comparison with the adviser's comments of
// 2026-11-29): the card must say good or bad on the headline month (A3), compare it with the month before and the same
// month a year earlier and say better or worse (A5), show turnover as times and days to sell out (A6), never call a
// month shown as 3.0 weeks "under" a 3-week rule, and stop its axis at the last month with a value. The figures below
// are FIXTURES chosen to make round results, not SSM data.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));
let server;
let render;

// React, the renderer and the card come from ONE module Vite loads, so they share one React (see the other card test).
const ENTRY = 'virtual:how-fast-card-render';
const ENTRY_SOURCE = [
  "import React from 'react';",
  "import { renderToStaticMarkup } from 'react-dom/server';",
  "import { HowFastCard } from '/src/components/DashboardPieces.jsx';",
  'export const render = (props) => renderToStaticMarkup(React.createElement(HowFastCard, props));',
].join(String.fromCharCode(10));
const entryPlugin = {
  name: 'how-fast-card-render',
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

// The page's text: React's text separators dropped, every tag read as a space, spaces collapsed.
const textOf = (html) => html
  .replace(/<!-- -->/g, '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&#x27;/g, "'")
  .replace(/\s+/g, ' ');

const FLAG = 'About twice the stock counted the month before and after';
const point = (period, label, sold, stock, extra = {}) => ({ period, label, sold, stock, unusual: null, ...extra });

// Weeks of cover = stock / (sold / (days in month / 7)).
//   Dec 2025 (31 days): 280,000 / (310,000 / 4.4286) = 4.0 weeks, above
//   Jan 2026 (31 days): 296,000 / (443,000 / 4.4286) = 2.96, shown 3.0: ON the rule, not under it
//   Feb 2026 (28 days): 860,000 / (400,000 / 4) = 8.6 weeks, flagged; turnover 400,000 / ((296,000 + 860,000) / 2) = 0.69
//   Mar 2026: a count but no sales, so no value and not drawn
//   Feb 2025 (the comparison request's point): 500,000 / (400,000 / 4) = 5.0 weeks
const series = () => ({
  available: true,
  policy_weeks: 3,
  count_before_range: { period: '2025-11', label: 'Nov 2025', stock: 250_000, unusual: null },
  points: [
    point('2025-12', 'Dec 2025', 310_000, 280_000),
    point('2026-01', 'Jan 2026', 443_000, 296_000),
    point('2026-02', 'Feb 2026', 400_000, 860_000, { unusual: FLAG }),
    point('2026-03', 'Mar 2026', null, 300_000),
  ],
});
const earlier = [point('2025-02', 'Feb 2025', 400_000, 500_000)];

test('the headline says good or bad, with the flag behind a chip', () => {
  const text = textOf(render({ series: series(), earlier }));
  assert.match(text, /8\.6 weeks of sales in stock in Feb 2026/);
  assert.match(text, /stock sold through 0\.69 times that month/);
  assert.match(text, /Above the rule by 5\.6 weeks/);
  assert.match(text, /If the flagged count is right, more stock than the rule asks: money tied up/);
  assert.match(text, /Count flagged/);
  assert.match(text, new RegExp(`The Feb 2026 count is flagged: ${FLAG}`));
});

test('the month before and the same month last year are each said better or worse', () => {
  const text = textOf(render({ series: series(), earlier }));
  assert.match(text, /Month over month Jan 2026 3\.0 → Feb 2026 8\.6 weeks · \+5\.6 · worse: further from the rule/);
  assert.match(text, /Same month last year Feb 2025 5\.0 → Feb 2026 8\.6 weeks · \+3\.6 · worse: further from the rule/);
  assert.match(text, /Last unflagged month Jan 2026: 3\.0 weeks · on the rule \(3 weeks\)/);
});

// 2026-12-03 (Kelvin): the two sides of the rule are labelled bands, both always named (A3: what above and below the
// line mean), in place of an up / down triangle on each month, which read as "went up / down". A month shown as 3.0
// weeks still reads "on the rule" (the comparison test above).
test('the legend names both sides of the rule, always, and the flagged count', () => {
  const text = textOf(render({ series: series(), earlier }));
  assert.match(text, /More than SSM’s rule asks: money tied up/);
  assert.match(text, /Less than SSM’s rule asks: could run out/, 'named even though no month drawn is below the rule');
  assert.doesNotMatch(text, /Above the rule \(overstock\)|Below the rule \(may run out\)/, 'the per-month marker legend is gone');
  assert.match(text, /Count flagged \(Feb 2026\)/);
});

test('turnover is shown as times and as days to sell out, with the figures it uses', () => {
  const text = textOf(render({ series: series(), earlier }));
  assert.match(text, /Turnover · days to sell out/);
  assert.match(text, /Feb 2026: 400,000 ÷ 578,000 = 0\.69 times that month/);
  assert.match(text, /Days to sell out: 28 days ÷ 0\.69 = 40 days of stock on hand/);
  assert.match(text, /Feb 2026: 860,000 ÷ 100,000 = 8\.6 weeks/);
});

test('the axis stops at the last month with a value', () => {
  const text = textOf(render({ series: series(), earlier }));
  assert.match(text, /Weeks of cover · Dec 2025 – Feb 2026/);
});

test('without the comparison request, the same month last year says where to find it', () => {
  const text = textOf(render({ series: series() }));
  assert.match(text, /Same month last year Feb 2025: not in this view/);
});

test('no card without a served series', () => {
  assert.equal(render({ series: { available: false } }), '');
});
