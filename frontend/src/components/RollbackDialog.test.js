// components/MonthlyBatchDialogs.jsx RollbackDialog, rendered to HTML through Vite's SSR loader, as HowFastCard.test.js
// does. Run: npm test
//
// Why (2026-12-04): since d051bee a rollback leaves accounts, sign-ins, one-time links, two-step set-ups, permissions
// and direct-apply grants as they are (scripts/demo_revert.py ACCOUNT_TABLES), and keeps the audit log, the uploaded
// files and the run records (EXCLUDED_TABLES). The dialog said accounts and passwords go back. It now gives two plain
// lists and the reason (adviser consultation of 2026-11-29: say of what, and why). The plan figures below are FIXTURES, not SSM data.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));
let server;
let render;

// React, the renderer and the dialog come from ONE module Vite loads, so they share one React (see HowFastCard.test.js).
const ENTRY = 'virtual:rollback-dialog-render';
const ENTRY_SOURCE = [
  "import React from 'react';",
  "import { renderToStaticMarkup } from 'react-dom/server';",
  "import { RollbackDialog } from '/src/components/MonthlyBatchDialogs.jsx';",
  'export const render = (props) => renderToStaticMarkup(React.createElement(RollbackDialog, props));',
].join(String.fromCharCode(10));
const entryPlugin = {
  name: 'rollback-dialog-render',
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

const textOf = (html) => html
  .replace(/<!-- -->/g, '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&#x27;/g, "'")
  .replace(/\s+/g, ' ');

const props = (extra = {}) => ({
  month: '2026-03',
  alsoRemoves: [],
  restoresTo: { cycle: '2026-03', rows: 100, pieces: 300_000 },
  onConfirm: () => {},
  onClose: () => {},
  ...extra,
});

// The text between one list's heading and the next part of the dialog.
const section = (text, head, next) => text.slice(text.indexOf(head), next ? text.indexOf(next) : undefined);

test('accounts, passwords, sign-ins, permissions and the audit log are listed as staying, not going back', () => {
  const text = textOf(render(props()));
  const back = section(text, 'Goes back to before', 'Stays as it is');
  const kept = section(text, 'Stays as it is', 'Accounts, passwords, two-step sign-in');
  assert.match(kept, /User accounts, passwords, profiles and sign-ins/);
  assert.match(kept, /Invitations, password reset links and two-step sign-in/);
  assert.match(kept, /What each person is allowed to do/);
  assert.match(kept, /The Audit Log, which records this rollback too/);
  assert.match(kept, /The uploaded files and the record of each run/);
  assert.doesNotMatch(back, /account|password|two-step|permission|invitation|audit/i);
});

test('what goes back is named: the month and what was made from it, the Reorder and SKU pages, notifications', () => {
  const back = section(textOf(render(props())), 'Goes back to before', 'Stays as it is');
  assert.match(back, /'s sales, and the forecasts, ABC classes, order plan and dashboard figures made from them/);
  assert.match(back, /Everything saved on Reorder Recommendations since then: decisions, quantity changes, staff requests and stock counts reported/);
  assert.match(back, /Products added or edited on SKU Management since then/);
  assert.match(back, /Notifications since then/);
});

test('it says why those stay, and that nothing changes unless every part matches the saved copy', () => {
  const text = textOf(render(props()));
  // The sentence Kelvin's tests/test_demo_revert.py also reads (2026-12-04, f6743d5).
  assert.match(text, /Accounts, passwords, two-step sign-in, permissions and invitations stay as they are\. They are not part of a month's data/);
  assert.match(text, /If any part differs, the rollback is cancelled and nothing changes\./);
});

test('a later month loaded on top is named as going too, and the plan it returns to is in pieces', () => {
  const text = textOf(render(props({ month: '2026-03', alsoRemoves: ['2026-04'] })));
  assert.match(text, /was loaded after it, so it goes too\./);
  assert.match(text, /The order plan goes back to .*: 100 products, 300,000 pieces/);
});
