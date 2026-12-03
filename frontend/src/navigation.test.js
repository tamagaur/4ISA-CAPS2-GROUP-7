import test from 'node:test';
import assert from 'node:assert/strict';
import { P } from './permissions/keys.js';
import { nextNavItem } from './navigation.js';

test('next page follows the sidebar order', () => {
  const canOpen = () => true;
  assert.equal(nextNavItem('/category-trends', canOpen).path, '/forecast');
  assert.equal(nextNavItem('/forecast', canOpen).path, '/abc');
  assert.equal(nextNavItem('/abc', canOpen).path, '/reorder');
  assert.equal(nextNavItem('/reorder', canOpen).path, '/sku-management');
});

test('next page skips tabs the current user cannot open', () => {
  const canOpen = (permission) => permission !== P.SKU_VIEW;
  // From /reorder the next item is /sku-management; skipping it lands on the
  // following tab in sidebar order.
  assert.equal(nextNavItem('/reorder', canOpen).path, '/data-dictionary');
});

test('there is no next page after the last visible tab', () => {
  assert.equal(nextNavItem('/users', () => true), null);
});
