import test from 'node:test';
import assert from 'node:assert/strict';
import { stillDescribed } from '../src/integration/world-analysis.js';

const card = { name: 'Комбез', description: 'Комбинезон из черной бархатной ткани с лифом с вырезом в форме сердца' };

test('a piece the new outfit still describes is not taken off', () => {
  assert.equal(stillDescribed(card, 'чёрный бархатный комбинезон с вырезом в форме сердца, высокие платформы'), true);
  assert.equal(stillDescribed(card, 'чёрные бархатные перчатки и кожаные штаны'), false);
  assert.equal(stillDescribed(card, 'серый рабочий комбинезон'), false);
  assert.equal(stillDescribed(undefined, 'комбинезон'), false);
});
