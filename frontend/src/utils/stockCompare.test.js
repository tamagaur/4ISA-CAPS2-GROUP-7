import test from 'node:test';
import assert from 'node:assert/strict';
import { compareLabel, comparePeriod } from './stockCompare.js';

test('a skipped flagged count is named beside the month compared against', () => {
  const prev = { period: '2026-01', label: 'Jan 2026', skipped_flagged: [{ period: '2026-02', label: 'Feb 2026' }] };
  assert.equal(compareLabel(prev), 'Jan 2026 (Feb 2026 count flagged, skipped)');
  assert.equal(comparePeriod(prev, '2026-02'), '2026-01');
});

test('no skip leaves the label as it is; two skips are both named', () => {
  assert.equal(compareLabel({ label: 'Feb 2026', skipped_flagged: [] }), 'Feb 2026');
  assert.equal(compareLabel({ label: 'Dec 2025', skipped_flagged: [{ label: 'Jan 2026' }, { label: 'Feb 2026' }] }),
    'Dec 2025 (Jan 2026 and Feb 2026 counts flagged, skipped)');
  assert.equal(compareLabel(null), null);
});
