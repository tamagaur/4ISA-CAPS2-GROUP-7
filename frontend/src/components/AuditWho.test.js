// The Audit Log "Who" cell (2026-12-06): a failed sign-in's actor is stored as "sha256:<hex>"; the page shows
// "Unrecognised email" and keeps the full value in the tooltip. A named user is unchanged. The entries are FIXTURES.
// Rendered through Vite's SSR loader. Run: npm test
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));
const ENTRY = 'virtual:audit-who-render';
const ENTRY_SOURCE = [
  "import React from 'react';",
  "import { renderToStaticMarkup } from 'react-dom/server';",
  "import { WhoCell } from '/src/components/AuditLog.jsx';",
  "export { isHashedActor } from '/src/utils/auditActor.js';",
  'export const render = (entry) => renderToStaticMarkup(React.createElement(WhoCell, { entry }));',
].join(String.fromCharCode(10));
let server;
let render;
let isHashedActor;

before(async () => {
  server = await createServer({
    root, configFile: false, logLevel: 'silent', appType: 'custom',
    plugins: [{ name: 'audit-who-render', resolveId: (id) => (id === ENTRY ? ENTRY : null), load: (id) => (id === ENTRY ? ENTRY_SOURCE : null) }],
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  ({ render, isHashedActor } = await server.ssrLoadModule(ENTRY));
});
after(async () => { await server?.close(); });

const HASH = `sha256:${'ab12cd34'.repeat(8)}`;

test('a hashed actor shows "Unrecognised email" and no hash in the cell text', () => {
  const html = render({ user_name: null, user_email: HASH, action: 'Sign-in Failed' });
  const visible = html.replace(/<[^>]+>/g, ' ');
  assert.ok(visible.includes('Unrecognised email'));
  assert.ok(!visible.includes('sha256'), 'the hash is not visible text');
  assert.ok(!visible.includes('ab12cd34'));
  assert.ok(html.includes('audit-user-unrecognised'), 'muted style');
});

test('the full hash stays available in the tooltip', () => {
  const html = render({ user_name: null, user_email: HASH, action: 'Sign-in Failed' });
  assert.ok(html.includes(`title="Recorded as ${HASH}"`));
});

test('a named actor still shows the name and no "Unrecognised"', () => {
  const html = render({ user_name: 'Test Admin', user_email: 'admin@example.test', action: 'Edit User' });
  const visible = html.replace(/<[^>]+>/g, ' ');
  assert.ok(visible.includes('Test Admin'));
  assert.ok(!visible.includes('Unrecognised'));
  assert.ok(html.includes('audit-user-name'));
});

test('an entry with no actor still shows a dash, and only the sha256: prefix counts as a hash', () => {
  assert.equal(render({ user_name: null, user_email: null }), '—');
  assert.equal(isHashedActor(HASH), true);
  assert.equal(isHashedActor('system'), false);
  assert.equal(isHashedActor('sha256'), false);
  assert.equal(isHashedActor(null), false);
});
