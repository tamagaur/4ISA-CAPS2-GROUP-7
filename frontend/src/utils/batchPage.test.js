import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inputsAreLocked, isRefreshing, startTogether } from './batchPage.js';

const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

// ---- the buttons: off while the status is still being refreshed ----

test('nothing running, nothing in flight, nothing refreshing: the buttons are on', () => {
  assert.equal(inputsAreLocked({ running: false, busy: false, refreshing: false }), false);
  assert.equal(inputsAreLocked(), false);
});

test('while the status is refreshing the buttons are off, whatever else is true', () => {
  assert.equal(inputsAreLocked({ running: false, busy: false, refreshing: true }), true);
  assert.equal(inputsAreLocked({ refreshing: true }), true);
});

test('a running step or a request in flight still turns them off', () => {
  assert.equal(inputsAreLocked({ running: true }), true);
  assert.equal(inputsAreLocked({ busy: true }), true);
});

test('the page counts as refreshing until BOTH the status and the checklist have answered; the runs list does not count', () => {
  assert.equal(isRefreshing({ status: true, checklist: true }), true);
  assert.equal(isRefreshing({ status: false, checklist: true }), true);
  assert.equal(isRefreshing({ status: true, checklist: false }), true);
  assert.equal(isRefreshing({ status: false, checklist: false }), false);
  assert.equal(isRefreshing({ status: false, checklist: false, runs: true }), false);
  assert.equal(isRefreshing(undefined), false);
});

test('the panel wires every button that acts through that rule: Run, Validate, Rollback, upload, remove and Close', () => {
  const panel = source('../components/MonthlyBatchPanel.jsx');
  assert.match(panel, /const inputsLocked = inputsAreLocked\(\{ running, busy, refreshing \}\);/);
  // No button or list is disabled by `busy` on its own: each goes through inputsLocked, or through inputsAreLocked with `refreshing`.
  const bare = panel.split('\n').filter((line) => /(disabled|busy)=\{[^}]*\bbusy\b/.test(line) && !/inputsLocked|inputsAreLocked/.test(line));
  assert.deepEqual(bare, []);
  assert.match(panel, /busy=\{inputsLocked\}\s*\n\s*onRollback=/, 'the Rollback buttons');
  assert.match(panel, /<MonthFiles monthFiles=\{monthFiles\} disabled=\{inputsLocked\}/, 'upload and remove');
  assert.match(panel, /disabled=\{inputsLocked \|\| finished\}\s*\n\s*onClick=\{validate\}/, 'Validate');
  assert.match(panel, /disabled=\{inputsLocked \|\| !runAllowed\}/, 'Run analytics');
  assert.match(panel, /inputsAreLocked\(\{ busy, refreshing \}\)/, 'Close');
});

test('act(), the one door every POST goes through, refuses while the status is refreshing', () => {
  const panel = source('../components/MonthlyBatchPanel.jsx');
  assert.match(panel, /if \(inFlight\.current \|\| refreshingNow\.current\) return;/);
  assert.match(panel, /useEffect\(\(\) => \{ refreshingNow\.current = refreshing; \}, \[refreshing\]\);/);
});

test('the page says Refreshing… while it is refreshing', () => {
  const panel = source('../components/MonthlyBatchPanel.jsx');
  assert.match(panel, /\{refreshing && \(\s*<p className="mb-refreshing" role="status">[\s\S]*?Refreshing…/);
});

test('DataUpload hands the panel the refreshing state from the two reads that say where the month stands', () => {
  const page = source('../components/DataUpload.jsx');
  assert.match(page, /refreshing=\{isRefreshing\(pending\)\}/);
  assert.match(page, /started\.status\.then/);
  assert.match(page, /started\.checklist\.then/);
  // A failed status read replaces the kept page with the error: an old status is never left to act on.
  assert.match(page, /setBatch\(status\);/);
});

// ---- the three reads start together ----

test('startTogether starts every read before any has answered: none waits for another', async () => {
  const log = [];
  const gates = {};
  const read = (name) => () => { log.push(`start ${name}`); return new Promise((resolve) => { gates[name] = () => { log.push(`end ${name}`); resolve(name); }; }); };
  const started = startTogether({ status: read('status'), checklist: read('checklist'), runs: read('runs') });
  // All three are in flight and none has finished.
  assert.deepEqual(log, ['start status', 'start checklist', 'start runs']);
  assert.deepEqual(Object.keys(started), ['status', 'checklist', 'runs']);
  // The slowest one can finish first or last: the others are not held up by it.
  gates.runs(); gates.checklist(); gates.status();
  assert.deepEqual(await Promise.all(Object.values(started)), ['status', 'checklist', 'runs']);
  assert.deepEqual(log.slice(3), ['end runs', 'end checklist', 'end status']);
});

test('the page starts its reads through startTogether, all three, and the panel no longer starts its own on mount', () => {
  const api = source('../api/monthlyBatch.js');
  assert.match(api, /startTogether\(\{\s*status: \(\) => getBatchAvailable\(\),\s*checklist: \(\) => settle\(getBatchChecklist\(\)\),\s*runs: \(\) => settle\(getBatchRuns\(10\)\),\s*\}\)/);
  const panel = source('../components/MonthlyBatchPanel.jsx');
  assert.doesNotMatch(panel, /getBatchChecklist\(initialStatus\.month\)/);
  assert.doesNotMatch(panel, /useEffect\(\(\) => \{ readRuns\(\); \}, \[readRuns\]\);/);
  const page = source('../components/DataUpload.jsx');
  assert.equal((page.match(/startBatchPage\(\)/g) || []).length, 1);
});

// ---- the existing cache is reused, not changed ----

test('only the three GETs ask the cache to keep an answer; api/cache.js is untouched in its default', () => {
  const api = source('../api/monthlyBatch.js');
  assert.match(api, /cachedRequest\(key, fetcher, \{ ttlMs: BATCH_KEEP_MS, force: true \}\)/);
  const cache = source('../api/cache.js');
  assert.match(cache, /const DEFAULT_TTL_MS = 0;/);
});
