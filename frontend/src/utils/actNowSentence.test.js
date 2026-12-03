import test from 'node:test';
import assert from 'node:assert/strict';
import { actNowSentence } from './actNowSentence.js';

test('the Act now count adds up the same way on every page', () => {
  assert.equal(actNowSentence({ belowTarget: 78, notCounted: 9, outside: 6 }),
    '78 below target + 9 not in the stock count = 87 waiting for a decision, + 6 outside the plan = 93');
  assert.equal(actNowSentence({ belowTarget: 78, notCounted: 9, outside: 0 }),
    '78 below target + 9 not in the stock count = 87 waiting for a decision');
  assert.equal(actNowSentence({ belowTarget: null, notCounted: 9 }), null);
});
