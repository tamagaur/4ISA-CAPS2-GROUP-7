import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePoints, smoothPath, straightPath } from './smoothPath.js';

test('the path passes through every point, as a curve', () => {
  const d = smoothPath([[0, 10], [10, 0], [20, 6], [30, 2]]);
  assert.match(d, /^M0,10C/);
  for (const end of ['10,0', '20,6', '30,2']) assert.ok(d.includes(`,${end}`), `${end} is on the line`);
  assert.equal((d.match(/C/g) || []).length, 3, 'one curve per segment');
});

test('monotone: a rising run never dips between its points', () => {
  const d = smoothPath([[0, 0], [10, 5], [20, 10]]);
  const ys = d.replace(/^M[^C]*/, '').split('C').filter(Boolean)
    .flatMap((seg) => seg.split(',').map(Number).filter((_, i) => i % 2 === 1));
  assert.ok(ys.every((y) => y >= 0 && y <= 10), 'control points stay within the data range');
});

test('few points and bad input', () => {
  assert.equal(smoothPath([]), '');
  assert.equal(smoothPath([[1, 2]]), 'M1,2');
  assert.equal(smoothPath([[0, 0], [5, 5]]), 'M0,0L5,5');
  assert.equal(smoothPath([[0, 0], [Number.NaN, 3], [5, 5]]), 'M0,0L5,5', 'a point with no figure is left out');
  assert.deepEqual(parsePoints('0,1 2,3'), [[0, 1], [2, 3]]);
});

test('straightPath draws straight segments through every point, skipping a point with no figure', () => {
  assert.equal(straightPath([[0, 10], [10, 0], [20, 6]]), 'M0,10L10,0L20,6');
  assert.equal(straightPath([[0, 0], [Number.NaN, 3], [5, 5]]), 'M0,0L5,5');
  assert.equal(straightPath([]), '');
});
