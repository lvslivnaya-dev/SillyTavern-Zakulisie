import test from 'node:test';
import assert from 'node:assert/strict';
import { repairPlates } from '../src/integration/card-bonds.js';
import { makeSection } from '../src/core/index.js';

const card = (id, name, sections = []) => ({ id, name, worldId: 'w', aliases: [], sections });

test('loose plates get their person and the gallery section back', () => {
  const cards = [
    card('a', 'Нахоя', [makeSection({ kind: 'voice', title: 'Голос', text: 'x' }), makeSection({ kind: 'relationships', title: 'Отношения: Соуя', text: 'брат' })]),
    card('b', 'Соуя'),
  ];
  const [mended, other] = repairPlates(cards);
  assert.deepEqual(mended.sections.map(section => [section.title, section.about ?? '']), [['Голос', ''], ['Отношения', ''], ['Отношения: Соуя', 'b']]);
  assert.equal(other, cards[1]);
  const again = repairPlates([mended, other]);
  assert.equal(again[0], mended, 'a mended card is left alone');
});
