import test from 'node:test';
import assert from 'node:assert/strict';
import { materializePlace } from '../src/integration/world-analysis.js';

const places = [
  { id: 'entry:house', name: 'Пентхаус Бонтен', aliases: [], parentId: '' },
  { id: 'entry:sanzu', name: 'Комната Санзу (Пентхаус Бонтен)', aliases: [], parentId: 'entry:house' },
];

function run(name) {
  const added = [];
  materializePlace({ place: { new: { name, traits: [] } } }, {
    places, library: null,
    state: () => ({ world: { locations: added.map(item => item.item) } }),
    add: (type, payload) => added.push(payload),
  });
  return added.map(item => item.item.name);
}

test('a room made up inside a house with listed rooms gives the house, not a new card', () => {
  assert.deepEqual(run('Спальня на втором этаже (Пентхаус Бонтен)'), ['Пентхаус Бонтен']);
});

test('a listed room and an unrelated place keep their names', () => {
  assert.deepEqual(run('Комната Санзу (Пентхаус Бонтен)'), ['Пентхаус Бонтен', 'Комната Санзу (Пентхаус Бонтен)']);
  assert.deepEqual(run('Клиника Киришимы'), ['Клиника Киришимы']);
});
