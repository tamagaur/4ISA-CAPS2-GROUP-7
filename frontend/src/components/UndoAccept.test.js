// "Undo accept" on the Reorder page (2026-12-08): the call to the existing POST /recommendations/{key}/reverse, what the
// row does with the answer, and the dialog and drawer. Rendered through Vite's SSR loader, as RollbackDialog.test.js does.
// Run: npm test. The products and quantities below are FIXTURES, not SSM data.
//
// There is no DOM here, so nothing is clicked. The dialog's saving state is the one thing replaced (useSaveResult), to
// render what it shows after the server answered; the page's own wiring is read from its source.
import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));
let server;
let app;

const ENTRY = 'virtual:undo-accept';
const SAVE_STUB = 'virtual:undo-accept-save';
const ENTRY_SOURCE = [
  "import React from 'react';",
  "import { renderToStaticMarkup } from 'react-dom/server';",
  "import OverrideReasonModal from '/src/components/OverrideReasonModal.jsx';",
  "import ReorderReviewDrawer from '/src/components/ReorderReviewDrawer.jsx';",
  "export { reverseDecision } from '/src/api/recommendations.js';",
  "export { rowActions, undoAccept } from '/src/utils/reorderView.js';",
  'export const dialog = (props) => renderToStaticMarkup(React.createElement(OverrideReasonModal, props));',
  'export const drawer = (props) => renderToStaticMarkup(React.createElement(ReorderReviewDrawer, props));',
].join(String.fromCharCode(10));
const entryPlugin = {
  name: 'undo-accept',
  enforce: 'pre',
  resolveId: (id) => {
    if (id === ENTRY) return ENTRY;
    return id.endsWith('utils/useSaveResult') ? SAVE_STUB : null;
  },
  load: (id) => {
    if (id === ENTRY) return ENTRY_SOURCE;
    if (id === SAVE_STUB) {
      return 'export const useSaveResult = () => ({ saving: false, result: globalThis.undoSaveResult ?? null, run() {}, reset() {} });';
    }
    return null;
  },
};

// What the page sent, and what the server answers next.
let sent = [];
let answer;
const realFetch = globalThis.fetch;
const storage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

before(async () => {
  globalThis.localStorage = storage;
  globalThis.sessionStorage = storage;
  server = await createServer({
    root, configFile: false, logLevel: 'silent', appType: 'custom', plugins: [entryPlugin],
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  app = await server.ssrLoadModule(ENTRY);
  globalThis.fetch = async (url, options) => {
    sent.push({ url: String(url), method: options?.method, body: options?.body });
    return new Response(JSON.stringify(answer.body), { status: answer.status, headers: { 'Content-Type': 'application/json' } });
  };
});
after(async () => {
  globalThis.fetch = realFetch;
  await server?.close();
});
beforeEach(() => {
  sent = [];
  answer = { status: 200, body: { status: 'pending', q_i: 100, plan_q_i: 100 } };
  globalThis.undoSaveResult = null;
});

const textOf = (html) => html
  .replace(/<!-- -->/g, '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&#x27;/g, "'")
  .replace(/\s+/g, ' ');

const ADMIN = {
  canDecide: true, canPropose: true, isAdmin: true, approvalReady: true, requestsReady: true, canSeeHistory: true, appliesDirectly: true,
};
const STAFF = {
  canDecide: false, canPropose: true, isAdmin: false, approvalReady: true, requestsReady: true, canSeeHistory: true, appliesDirectly: false,
};

const item = (over = {}) => ({
  id: 41, product: 'FIXTURE SOAP 100G', sku: '1001', urgency: 'PLANNED', orderQty: 100, planQty: 240,
  planningCycleDate: '2026-03-01', actionStatus: 'ACCEPTED', loadingAction: null, needsReview: false, reviewReasons: [],
  stockNotInCount: false, stock: 20, rop: 130, safetyStock: 30, cases: {}, ...over,
});

// The page's rows and its setState, without the page.
const pageRows = () => {
  const state = { rows: [item(), item({ id: 42, product: 'FIXTURE OIL 1L' })] };
  state.set = (update) => { state.rows = update(state.rows); };
  return state;
};

test('it calls the existing reverse route with the trimmed reason', async () => {
  const state = pageRows();
  await app.undoAccept({ item: state.rows[0], reason: '  clicked by mistake  ', reverse: app.reverseDecision, setRows: state.set });
  assert.equal(sent.length, 1);
  assert.match(sent[0].url, /\/recommendations\/41\/reverse$/);
  assert.equal(sent[0].method, 'POST');
  assert.deepEqual(JSON.parse(sent[0].body), { reason: 'clicked by mistake' });
});

test('on success that row is pending again and offers Accept; the others are untouched', async () => {
  const state = pageRows();
  const other = state.rows[1];
  await app.undoAccept({ item: state.rows[0], reason: 'clicked by mistake', reverse: app.reverseDecision, setRows: state.set });
  assert.equal(state.rows[0].actionStatus, null);
  assert.equal(state.rows[0].planQty, 100);
  assert.equal(app.rowActions(state.rows[0], ADMIN).primary.id, 'accept');
  assert.equal(state.rows[1], other);
});

const REFUSALS = [
  [409, { detail: 'This recommendation is still pending; there is no decision to reverse.' }],
  [403, { detail: 'Only an admin can do this.', code: 'admin_required' }],
];

REFUSALS.forEach(([status, body]) => {
  test(`a ${status} throws the server's own sentence and leaves the rows as they were`, async () => {
    answer = { status, body };
    const state = pageRows();
    const before = state.rows;
    await assert.rejects(
      app.undoAccept({ item: state.rows[0], reason: 'clicked by mistake', reverse: app.reverseDecision, setRows: state.set }),
      (err) => err.message === body.detail && err.status === status,
    );
    assert.equal(state.rows, before);
  });
});

const dialogProps = () => ({ isOpen: true, item: item(), mode: 'undo', onCancel: () => {}, onConfirm: () => {} });
const confirmButton = (html) => html.match(/<button[^>]*>Confirm undo<\/button>/)?.[0];

test('the dialog names the accepted quantity and cannot be confirmed without a reason', () => {
  const html = app.dialog(dialogProps());
  const text = textOf(html);
  assert.match(text, /Undo accept/);
  assert.match(text, /FIXTURE SOAP 100G/);
  assert.match(text, /240 pieces/); // what was accepted, not the 100 recommended
  assert.match(text, /goes back to pending/);
  assert.match(text, /REASON \*/);
  assert.match(html, /<textarea[^>]*id="override-reason"/);
  assert.match(confirmButton(html), /disabled=""/);
});

test("a refused undo shows the server's sentence in the dialog", () => {
  const message = REFUSALS[0][1].detail;
  globalThis.undoSaveResult = { ok: false, message };
  const text = textOf(app.dialog(dialogProps()));
  assert.match(text, /Couldn't undo the accept/);
  assert.ok(text.includes(message), text);
});

test('a saved undo says the row is pending again', () => {
  globalThis.undoSaveResult = { ok: true };
  const text = textOf(app.dialog(dialogProps()));
  assert.match(text, /Accept undone/);
  assert.match(text, /pending again/);
});

test('the Dismiss dialog is unchanged by the new mode', () => {
  const text = textOf(app.dialog({ ...dialogProps(), mode: 'direct' }));
  assert.match(text, /Dismiss recommendation/);
  assert.match(text, /Confirm dismiss/);
  assert.doesNotMatch(text, /Undo/);
});

const drawerText = (row, ctx) => textOf(app.drawer({
  isOpen: true, onClose: () => {}, data: row, actions: app.rowActions(row, ctx), onAction: () => {},
}));

test('the review drawer has the button for an admin on an accepted row, and not otherwise', () => {
  assert.match(drawerText(item(), ADMIN), /Undo accept/);
  assert.doesNotMatch(drawerText(item(), STAFF), /Undo accept/);
  assert.doesNotMatch(drawerText(item(), { ...STAFF, canDecide: true }), /Undo accept/); // lp.decide, not an admin
  assert.doesNotMatch(drawerText(item({ actionStatus: null }), ADMIN), /Undo accept/);
  assert.doesNotMatch(drawerText(item({ actionStatus: 'DISMISSED' }), ADMIN), /Undo accept/);
});

test('the page opens the dialog from the menu and the drawer, and runs it through undoAccept', () => {
  const page = readFileSync(new URL('./ReorderRecommendations.jsx', import.meta.url), 'utf8');
  assert.match(page, /id === 'undo_accept'\) setPendingUndo\(item\)/);
  assert.match(page, /mode="undo"/);
  assert.match(page, /onConfirm=\{handleConfirmUndo\}/);
  assert.match(page, /undoAccept\(\{[^}]*reverse: reverseDecision, setRows: setLocalData/);
  // The drawer steps aside while the dialog is up, and comes back after.
  assert.match(page, /const dialogOpen = Boolean\([^)]*pendingUndo/);
});
