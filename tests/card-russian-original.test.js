import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSection, normalizeSections } from '../src/core/character-cards.js';
import { withRussianKept } from '../src/integration/location-library-actions.js';

test('a section keeps the Russian original, an empty one is dropped', () => {
  assert.equal(makeSection({ kind: 'basic', text: 'Hello', ru: 'Привет' }).ru, 'Привет');
  assert.equal('ru' in makeSection({ kind: 'basic', text: 'Hello', ru: '   ' }), false);
  assert.equal(normalizeSections([{ id: 'a', kind: 'basic', text: 'Hello', ru: 'Привет' }])[0].ru, 'Привет');
});

test('a translation puts the Russian text into `ru` and keeps an earlier original', () => {
  const russian = { id: 's1', kind: 'basic', title: 'Базовая информация', text: 'Он живёт в доме у реки.' };
  const first = withRussianKept(russian, new Map([['s1', 'He lives in a house by the river.']]));
  assert.equal(first.text, 'He lives in a house by the river.');
  assert.equal(first.ru, 'Он живёт в доме у реки.');
  // a later pass over English text does not overwrite the original
  const again = withRussianKept({ ...first, text: 'He lives by the river.' }, new Map([['s1', 'He dwells by the river.']]));
  assert.equal(again.ru, 'Он живёт в доме у реки.');
  // a section that was not translated is left as it is
  assert.equal(withRussianKept(russian, new Map()), russian);
});
