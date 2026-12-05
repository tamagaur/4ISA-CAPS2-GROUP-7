import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sparkSegments } from './sparkSegments.js';

test('a month with no figure breaks the line, and the months keep their places (audit FE-5)', () => {
  const { known, segments } = sparkSegments([
    { period: '2025-01', value: 5 }, { period: '2025-02', value: 6 }, { period: '2025-03', value: null },
    { period: '2025-04', value: 4 }, { period: '2025-05', value: 7 },
  ]);
  assert.equal(known.length, 4);
  assert.deepEqual(segments.map((s) => s.length), [2, 2]);
  assert.equal(segments[1][0].x - segments[0][1].x, 2, 'March is a gap of one month, not squeezed out');
});

test('a month left out is a gap too, and a month alone between gaps is its own segment', () => {
  const { segments } = sparkSegments([{ period: '2025-01', value: 1 }, { period: '2025-03', value: 2 }, { period: '2025-04', value: 3 }]);
  assert.deepEqual(segments.map((s) => s.length), [1, 2]);
});

test('without periods a null keeps its slot', () => {
  const { segments } = sparkSegments([{ value: 1 }, { value: 2 }, { value: null }, { value: 3 }]);
  assert.deepEqual(segments.map((s) => s.map((p) => p.v)), [[1, 2], [3]]);
});

test('a year boundary is one month apart, not a gap', () => {
  const { segments } = sparkSegments([{ period: '2024-12', value: 1 }, { period: '2025-01', value: 2 }]);
  assert.equal(segments.length, 1);
});
