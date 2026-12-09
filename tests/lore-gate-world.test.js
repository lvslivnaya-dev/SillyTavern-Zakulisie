import test from 'node:test';
import assert from 'node:assert/strict';
import { entryKeysHit } from '../src/integration/lore-gate.js';

const rx = word => `/(?<![\\p{L}\\p{M}\\p{N}_-])${word}(?![\\p{L}\\p{M}\\p{N}_-])/iu`;

test('section keys as SillyTavern writes them: regex with flags or plain words, primary keys only', () => {
  const regexEntry = { key: [rx('кухн(?:я|и|е)')] };
  assert.equal(entryKeysHit(regexEntry, 'Пойдём на Кухне'), true);
  assert.equal(entryKeysHit(regexEntry, 'кухонный нож'), false);
  assert.equal(entryKeysHit({ key: ['Бассейн'] }, 'в бассейне тихо'), true);
  assert.equal(entryKeysHit({ key: ['/(/'] }, 'скобка'), false, 'сломанный регекс не роняет шлюз');
  assert.equal(entryKeysHit({ key: [] }, 'что угодно'), false);
});
