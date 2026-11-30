import test from 'node:test';
import assert from 'node:assert/strict';
import { OLD_BACKEND, batchErrorMessage, endSentence, networkErrorMessage } from './batchErrors.js';

// The four refusals the Data Management page must show as readable text (2026-11-30), with the bodies backend/routers/monthly_batch.py sends.
test('a wrong month shows the server reason', () => {
  const body = { detail: 'this file is for 2026-05, which is not the next month (the next month is 2026-03)', code: 'batch_file_not_usable' };
  assert.equal(batchErrorMessage(422, body, 'The file could not be uploaded.'), `${body.detail}.`);
});

test('a duplicate month shows the server reason', () => {
  const body = { detail: '2026-03 is already loaded. Roll it back first if it has to be loaded again', code: 'batch_file_not_usable' };
  assert.match(batchErrorMessage(422, body, 'x'), /already loaded\. Roll it back first if it has to be loaded again\.$/);
});

test('a malformed file shows the server reason, not the fallback', () => {
  const body = { detail: 'no column holds a product code; no column holds a quantity', code: 'batch_file_not_usable' };
  assert.equal(batchErrorMessage(422, body, 'The file could not be uploaded.'), 'no column holds a product code; no column holds a quantity.');
});

test('a missing permission shows the server sentence once, with one full stop', () => {
  const body = { detail: "You don't have access to this. Ask an admin.", code: 'missing_permission', permission: 'upload.run' };
  assert.equal(batchErrorMessage(403, body, 'x'), "You don't have access to this. Ask an admin.");
});

test('a bare 404 Not Found names an old backend, never shows "Not Found" alone', () => {
  assert.equal(batchErrorMessage(404, { detail: 'Not Found' }, 'Could not read the checklist.'), OLD_BACKEND);
  assert.equal(batchErrorMessage(404, null, 'Could not read the checklist.'), OLD_BACKEND);
  assert.match(OLD_BACKEND, /kelvin-be/);
});

test('a 404 with a real reason keeps the reason', () => {
  assert.equal(batchErrorMessage(404, { detail: 'No such user' }, 'x'), 'No such user.');
});

test('a 422 list of validation errors becomes text', () => {
  const body = { detail: [{ loc: ['body', 'month'], msg: "String should match pattern '^[0-9]{4}-(0[1-9]|1[0-2])$'" }] };
  const got = batchErrorMessage(422, body, 'Could not start the batch.');
  assert.match(got, /^The request was not accepted: month: String should match pattern/);
  assert.doesNotMatch(got, /object Object/);
});

test('a gateway page with no JSON says the step may still be running', () => {
  for (const status of [502, 503, 504]) {
    const got = batchErrorMessage(status, null, 'Could not start the batch.');
    assert.match(got, new RegExp(`answered ${status}`));
    assert.match(got, /reload this page/);
  }
});

test('any other bodiless failure keeps the fallback and names the status', () => {
  assert.equal(batchErrorMessage(500, null, 'Could not read the running step.'), 'Could not read the running step (the server answered 500).');
});

test('no answer at all is said in words', () => {
  assert.match(networkErrorMessage(new TypeError('Failed to fetch')), /^The server could not be reached \(Failed to fetch\)\. It may be starting up/);
});

test('endSentence never doubles a full stop', () => {
  assert.equal(endSentence('Ask an admin.'), 'Ask an admin.');
  assert.equal(endSentence('Ask an admin'), 'Ask an admin.');
  assert.equal(endSentence(''), '');
});
