// components/DashboardSteps.jsx GoDeeper, the row that ends the Summary tab, rendered to HTML through Vite's SSR loader
// as HowFastCard.test.js does. Run: npm test
//
// Why (2026-12-04): a reviewer's note on the block that used to close Summary said it repeated the top cards, and to
// either make it the way into the tabs, called "Go deeper", or delete it. This row is the first option, so it must lead
// to every other tab, in the page's order, and hold no figure (a digit here would be a figure repeated from above).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));
let server;
let render;
let steps;

const ENTRY = 'virtual:go-deeper-render';
const ENTRY_SOURCE = [
  "import React from 'react';",
  "import { renderToStaticMarkup } from 'react-dom/server';",
  "import { DASH_STEPS, GoDeeper } from '/src/components/DashboardSteps.jsx';",
  'export const steps = DASH_STEPS;',
  'export const render = () => renderToStaticMarkup(React.createElement(GoDeeper, { onPick: () => {} }));',
].join(String.fromCharCode(10));
const entryPlugin = {
  name: 'go-deeper-render',
  resolveId: (id) => (id === ENTRY ? ENTRY : null),
  load: (id) => (id === ENTRY ? ENTRY_SOURCE : null),
};

before(async () => {
  server = await createServer({
    root, configFile: false, logLevel: 'silent', appType: 'custom', plugins: [entryPlugin],
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  ({ render, steps } = await server.ssrLoadModule(ENTRY));
});
after(async () => { await server?.close(); });

const textOf = (html) => html
  .replace(/<!-- -->/g, '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&#x27;/g, "'")
  .replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ')
  .trim();

test('Go deeper leads to every tab after Summary, in the page order, each with what it answers', () => {
  const html = render();
  const text = textOf(html);
  assert.match(text, /^Go deeper /);
  const others = steps.filter((s) => s.key !== 'summary');
  assert.equal((html.match(/<button/g) || []).length, others.length);
  let at = 0;
  others.forEach((s) => {
    const i = text.indexOf(`${s.label} ${s.hint}`, at);
    assert.ok(i > at, `${s.label} and its hint, after the one before`);
    at = i;
  });
  assert.doesNotMatch(text, /Summary/, 'Summary does not point to itself');
});

test('Go deeper holds no figure, so it repeats nothing from the cards above', () => {
  // The What to order hint names SSM's 3-week rule; that is the rule's name, not a measured figure.
  assert.doesNotMatch(textOf(render()).replace(/3-week rule/g, ''), /\d/);
});
