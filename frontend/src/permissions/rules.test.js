// node --test src/permissions (npm test): My profile's "What you can change"
// list (rules.js actionAccess, 2026-12-04). The catalog here is the frontend's
// copy of the backend's (keys.js LEGACY_CATALOG), used only as a fixture.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEGACY_CATALOG, LEGACY_STAFF_ACCESS, P, PAGES } from './keys.js';
import { actionAccess } from './rules.js';

const pageKeys = new Set(PAGES.map((page) => page.permission));
const holds = (keys) => (key) => keys.includes(key);

test('staff see every change the catalog lists, with only their own ticked', () => {
  const list = actionAccess(LEGACY_CATALOG.permissions, pageKeys, holds(LEGACY_STAFF_ACCESS));
  // what no page in the sidebar stands for: the actions
  assert.deepEqual(list.map((a) => a.key), [P.SKU_EDIT, P.LP_DECIDE, P.LP_PROPOSE, P.DATA_ROLLBACK]);
  assert.deepEqual(list.filter((a) => a.open).map((a) => a.key), [P.LP_PROPOSE]);
  // in the catalog's own words
  const propose = list.find((a) => a.key === P.LP_PROPOSE);
  const entry = LEGACY_CATALOG.permissions.find((p) => p.key === P.LP_PROPOSE);
  assert.equal(propose.label, entry.label);
  assert.equal(propose.description, entry.description);
});

test('an admin has every change ticked', () => {
  const list = actionAccess(LEGACY_CATALOG.permissions, pageKeys, () => true);
  assert.ok(list.length > 0 && list.every((a) => a.open));
});

test('no catalog (a backend without it, for an account that cannot read the admin one): no list', () => {
  assert.deepEqual(actionAccess(null, pageKeys, () => true), []);
  assert.deepEqual(actionAccess(undefined, pageKeys, () => true), []);
});
