import test from 'node:test';
import assert from 'node:assert/strict';
import { lineNote, otherModelLines, scoreText } from './otherModels.js';

const block = {
  available: true,
  lines: [
    { model: 'ma3', chosen_by_history: false, points: [{ month: '2025-03', value: 1 }], wape: 0.2086, mase: 0.6633 },
    { model: 'tsb', chosen_by_history: true, points: [{ month: '2025-03', value: 1 }], wape: 0.1725, mase: 0.5487 },
    { model: 'xgb_ma3_avg', chosen_by_history: false, points: [], wape: null, mase: null, note: null },
  ],
};

test('the switch adds every model but the one chosen by history length', () => {
  assert.deepEqual(otherModelLines(block).map((l) => l.model), ['ma3', 'xgb_ma3_avg']);
  assert.deepEqual(otherModelLines({ available: false }), []);
  assert.deepEqual(otherModelLines(null), []);
});

test('scores read as stored, and a missing one says why', () => {
  assert.equal(scoreText(block.lines[0], 120), 'WAPE 20.9% · MASE 0.66');
  assert.equal(scoreText({ wape: 2.43, mase: null }, null), 'WAPE 243.0% · MASE — (no sales before the tested months to compare with)');
  assert.equal(scoreText({ wape: null, mase: null, accuracy_withheld: 'x' }, 5), 'WAPE withheld · MASE withheld');
});

test('a model with no tested point is labelled, never silently dropped', () => {
  assert.equal(lineNote(block.lines[2]), 'not enough history to run in any tested month');
  assert.equal(lineNote({ points: [{}], note: "below this model's minimum history (needs 24 months)" }), "below this model's minimum history (needs 24 months)");
  assert.equal(lineNote({ points: [{}], note: null }), null);
});
