import test from 'node:test';
import assert from 'node:assert/strict';
import { ineligibleLines, lineNote, mapeText, otherModelLines, pointsByMonth, scoreText } from './otherModels.js';

const block = {
  available: true,
  lines: [
    { model: 'ma3', eligible: true, points: [{ month: '2025-03', value: 1 }], mape: 0.2247, mase: 0.6633 },
    { model: 'tsb', eligible: true, chosen_by_history: true, points: [{ month: '2025-03', value: 1 }], mape: 0.1863, mase: 0.5487 },
    { model: 'xgb_ma3_avg', eligible: false, not_eligible_text: 'not eligible: needs 24 months', points: [], mape: null, mase: null, note: null },
  ],
};

test('the switch draws every model the history is long enough for, and names the rest', () => {
  assert.deepEqual(otherModelLines(block).map((l) => l.model), ['ma3', 'tsb']);
  assert.deepEqual(ineligibleLines(block).map((l) => l.not_eligible_text), ['not eligible: needs 24 months']);
  assert.deepEqual(otherModelLines({ available: false }), []);
  assert.deepEqual(otherModelLines(null), []);
});

test('scores read as stored, and a missing one says why', () => {
  assert.equal(scoreText(block.lines[0], 120), 'MAPE 22.5% · MASE 0.66');
  assert.equal(scoreText({ mape: 2.43, mase: null }, null), 'MAPE 243.0% · MASE - (no sales before the tested months to compare with)');
  assert.equal(scoreText({ mape: null, mase: null, accuracy_withheld: 'x' }, 5), 'MAPE withheld · MASE withheld');
  assert.equal(mapeText({ mape: null, mape_reason: 'MAPE is not defined' }), 'MAPE -');
});

test('a model with no tested point is labelled, never silently dropped', () => {
  assert.equal(lineNote(block.lines[2]), 'not enough history to run in any tested month');
  assert.equal(lineNote({ points: [{}], note: "below this model's minimum history (needs 24 months)" }), "below this model's minimum history (needs 24 months)");
  assert.equal(lineNote({ points: [{}], note: null }), null);
  assert.equal(pointsByMonth(block.lines[0]).get('2025-03'), 1);
});
