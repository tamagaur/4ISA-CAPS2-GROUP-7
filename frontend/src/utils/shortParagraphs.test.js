import test from 'node:test';
import assert from 'node:assert/strict';
import { shortParagraphs } from './shortParagraphs.js';

const LONG = 'The first sentence is here. A second one follows, e.g. with an abbreviation and 0.45 inside. '
  + 'Then a third sentence. ₱1.4M starts the fourth. "Quoted" starts the fifth. (Bracketed) starts the sixth.';

test('same words: the paragraphs joined with a space give the text back', () => {
  const parts = shortParagraphs(LONG, 80);
  assert.ok(parts.length > 1, 'a long text is split');
  assert.equal(parts.join(' '), LONG);
});

test('no split inside a decimal or after "e.g."', () => {
  const parts = shortParagraphs(LONG, 1);
  assert.ok(parts.some((p) => p.includes('e.g. with an abbreviation and 0.45 inside.')));
});

test('a short text stays one paragraph; empty gives none', () => {
  assert.deepEqual(shortParagraphs('One sentence. Two sentences.'), ['One sentence. Two sentences.']);
  assert.deepEqual(shortParagraphs(''), []);
  assert.deepEqual(shortParagraphs(undefined), []);
});
