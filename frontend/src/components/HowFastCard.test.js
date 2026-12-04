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
//   Feb 2026 (28 days): 860,000 / (400,000 / 4) = 8.6 weeks, flagged; turnover is not worked out, and says why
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

// 2026-12-04 (Audrey: the card took too much space; adviser 9 Nov, "Para makita"): the flagged count's reason is on the
// card's face once, under the verdict, in place of a chip that hid it; turnover points to it rather than repeating it.
const timesIn = (text, needle) => text.split(needle).length - 1;

test('the headline says good or bad, and the flagged count\'s reason is said once, on the face', () => {
  const text = textOf(render({ series: series(), earlier }));
  assert.match(text, /8\.6 weeks of sales in stock in Feb 2026/);
  assert.doesNotMatch(text, /stock sold through/);
  assert.match(text, /Above the rule by 5\.6 weeks/);
  // The badge names the side and the gap; the text says what it means (adviser 29 Nov: money tied up, not optimized).
  assert.match(text, /If the flagged count is right: money tied up, not optimized unless it was bought ahead on purpose/);
  assert.match(text, new RegExp(`Feb 2026 count flagged: ${FLAG}\\.`));
  assert.equal(timesIn(text, FLAG), 1, 'the reason is not repeated in turnover or How this is measured');
});

test('the month before and the same month last year are each said better or worse', () => {
  const text = textOf(render({ series: series(), earlier }));
  assert.match(text, /Month over month Jan 2026 3\.0 → Feb 2026 8\.6 weeks · \+5\.6 · worse: further from the rule/);
  assert.match(text, /Same month last year Feb 2025 5\.0 → Feb 2026 8\.6 weeks · \+3\.6 · worse: further from the rule/);
  // Jan 2026 is both the month before and the last unflagged month: said once, in month over month (2026-12-04).
  assert.doesNotMatch(text, /Last unflagged month/);
});

test('the last unflagged month is named when month over month cannot show it', () => {
  const data = series();
  // Jan 2026 has no count, so month over month has no figure; Dec 2025 (31 days): 280,000 / (310,000 / 4.4286) = 4.0.
  data.points[1] = point('2026-01', 'Jan 2026', 443_000, null);
  const text = textOf(render({ series: data, earlier }));
  assert.match(text, /Month over month Jan 2026: no stock count that month/);
  assert.match(text, /Last unflagged month Dec 2025: 4\.0 weeks · 1\.0 weeks above the rule/);
});

// 2026-12-03 (Kelvin): the two sides of the rule are labelled bands, both always named (A3: what above and below the
// line mean), in place of an up / down triangle on each month, which read as "went up / down". A month shown as 3.0
// weeks still reads "on the rule" (the comparison test above).
// 2026-12-04: the bands are named on the graph itself (drawn by the chart, which is not rendered here) and in the
// chart's text for screen readers; the legend keeps only what the graph does not label, so neither name is said twice.
test('both sides of the rule are named, always, once; the legend keeps the line, the flagged count and the rule', () => {
  const text = textOf(render({ series: series(), earlier }));
  assert.match(text, /Shaded above the rule: More than SSM’s rule asks: money tied up/);
  assert.match(text, /Shaded below it: Less than SSM’s rule asks: could run out/, 'named even though no month drawn is below the rule');
  assert.equal(timesIn(text, 'More than SSM’s rule asks'), 1);
  assert.equal(timesIn(text, 'Less than SSM’s rule asks'), 1);
  assert.doesNotMatch(text, /Above the rule \(overstock\)|Below the rule \(may run out\)/, 'the per-month marker legend is gone');
  assert.match(text, /Count flagged \(Feb 2026\)/);
  assert.match(text, /SSM's 3-week rule \(aim: stock near this line\)/);
});

// 2026-12-04: turnover is not worked out on a flagged count (Maica: it averages two counts), and the card says so with
// the count and its reason, then shows the latest month whose two counts are both unflagged (the adviser: a missing
// figure says why; A6: times and days to sell out). Jan 2026: 443,000 / ((280,000 + 296,000) / 2) = 1.54 times;
// 31 days / 1.54 = 20 days, beside the rule's 3 x 7 = 21 days.
test('turnover is not worked out on a flagged count: the card says why and shows the last month with two unflagged counts', () => {
  const text = textOf(render({ series: series(), earlier }));
  assert.match(text, /Turnover · days to sell out/);
  assert.match(text, /Not worked out for Feb 2026: turnover averages two counts, and the Feb 2026 count is flagged \(why: above\)\./);
  assert.doesNotMatch(text, /400,000 ÷ 578,000|Days to sell out: 28 days ÷/);
  assert.match(text, /Last month with both counts unflagged, Jan 2026: 443,000 ÷ 288,000 = 1\.54 times that month/);
  assert.match(text, /Days to sell out: 31 days ÷ 1\.54 = 20 days of stock on hand · SSM's rule: 21 days/);
  assert.match(text, /Feb 2026: 860,000 ÷ 100,000 = 8\.6 weeks/, 'weeks of cover still uses the flagged month');
});

test('turnover remains available when both counts are unflagged, beside the rule in days', () => {
  const data = series();
  data.points = data.points.slice(0, 2);
  const text = textOf(render({ series: data, earlier }));
  assert.match(text, /Jan 2026: 443,000 ÷ 288,000 = 1\.54 times that month/);
  assert.match(text, /Days to sell out: 31 days ÷ 1\.54 = 20 days of stock on hand · SSM's rule: 21 days/);
  assert.doesNotMatch(text, /Not worked out|Last month with both counts unflagged/);
});

test('a flagged opening count also stops the following month\'s turnover, and says which count', () => {
  const data = series();
  data.points = [
    ...data.points.slice(0, 3),
    point('2026-03', 'Mar 2026', 100_000, 300_000),
  ];
  const text = textOf(render({ series: data, earlier }));
  // The opening count is not the headline month's, so its reason is said here, in full.
  assert.match(text, new RegExp(`Not worked out for Mar 2026: turnover averages two counts, and the Feb 2026 count is flagged: ${FLAG}\\.`));
  assert.doesNotMatch(text, /Mar 2026: 100,000 ÷/);
  assert.match(text, /Last month with both counts unflagged, Jan 2026: 443,000 ÷ 288,000 = 1\.54 times/);
});

test('a partial count stops turnover too, with its own reason', () => {
  const data = series();
  // Served with its own full stop, as live's reasons are: said once, not "test.. Turnover".
  data.points[2] = point('2026-02', 'Feb 2026', 400_000, 860_000, { partial: 'Partial count for test.' });
  const text = textOf(render({ series: data, earlier }));
  assert.match(text, /Feb 2026 count flagged: Partial count for test\. /);
  assert.doesNotMatch(text, /test\.\./);
  assert.match(text, /the Feb 2026 count is flagged \(why: above\)\./);
});

test('a flagged count before the visible range stops its first month\'s turnover; with no clean month, only the reason', () => {
  const data = {
    available: true,
    policy_weeks: 3,
    count_before_range: {
      period: '2026-01', label: 'Jan 2026', stock: 296_000, partial: 'Partial opening count',
    },
    points: [point('2026-02', 'Feb 2026', 400_000, 860_000)],
  };
  const text = textOf(render({ series: data, earlier }));
  assert.match(text, /Not worked out for Feb 2026: turnover averages two counts, and the Jan 2026 count is flagged: Partial opening count\./);
  assert.doesNotMatch(text, /count flagged:/, 'no flag note: the headline month\'s own count is not flagged');
  assert.doesNotMatch(text, /400,000 ÷/);
  assert.doesNotMatch(text, /Last month with both counts unflagged/);
});

// 2026-12-04: month over month skips a flagged month to the last unflagged one, as the Stock on hand tile does.
// Fixture: Jan 2026 3.0 weeks, Feb 2026 flagged, Mar 2026 (31 days) 434,000 / (434,000 / 4.4286) = 4.4 weeks.
const afterFlag = () => ({
  ...series(),
  points: [
    point('2026-01', 'Jan 2026', 443_000, 296_000),
    point('2026-02', 'Feb 2026', 400_000, 860_000, { unusual: FLAG }),
    point('2026-03', 'Mar 2026', 434_000, 434_000),
  ],
});

test('month over month skips a flagged month to the last unflagged one, as the Stock on hand tile does', () => {
  const text = textOf(render({ series: afterFlag() }));
  assert.match(text, /Month over month Jan 2026 3\.0 \(Feb 2026 count flagged, skipped\) → Mar 2026 4\.4 weeks · \+1\.4 · worse: further from the rule/);
  assert.doesNotMatch(text, /Feb 2026 8\.6 \(flagged count\) →/);
});

test('the axis stops at the last month with a value', () => {
  const text = textOf(render({ series: series(), earlier }));
  assert.match(text, /Weeks of cover · Dec 2025 – Feb 2026/);
});

test('without the comparison request, the same month last year says where to find it', () => {
  const text = textOf(render({ series: series() }));
  assert.match(text, /Same month last year Feb 2025: not in this view/);
});

// 2026-12-04: the spread across products (Maica) sits in a closed toggle named with its month, so it costs one line.
test('the spread across products is in a closed toggle, named with its count month', () => {
  const html = render({
    series: series(),
    earlier,
    productDetail: { count_period: '2026-02', policy_weeks: 3, items: [{ weeks_of_cover: 1.2 }, { weeks_of_cover: 4.5 }] },
  });
  assert.match(html, /<details class="how-measured"><summary>Weeks of cover across products · Feb 2026<\/summary>/);
  assert.doesNotMatch(html, /<details[^>]* open/);
  assert.doesNotMatch(html, /<h3[^>]*>Weeks of cover across products<\/h3>/, 'the toggle names it; no second heading inside');
  assert.match(textOf(html), /2 of 2 counted products have usable cover/);
});

test('no card without a served series', () => {
  assert.equal(render({ series: { available: false } }), '');
});
