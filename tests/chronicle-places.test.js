import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultState } from '../src/core/index.js';
import { buildWorldBlock, materializePlace } from '../src/integration/world-analysis.js';

const places = [
  { id: 'e1', name: 'Общий дом', aliases: ['дом парней', 'дом'], parentId: '', about: 'Здесь живут братья Кавата.' },
  { id: 'e2', name: 'Дом Изаны', aliases: ['дом'], parentId: '', about: '' },
  { id: 'e3', name: 'Гостиная (Общий дом)', aliases: ['гостиная'], parentId: 'e1', about: '' },
];

test('the chronicler is told the places of the world, houses with what is inside them', () => {
  const block = buildWorldBlock(createDefaultState(), 'текст', null, null, null, null, places);
  assert.match(block, /Общий дом — Здесь живут братья Кавата\./);
  assert.match(block, /inside «Общий дом»: Гостиная \(Общий дом\)/);
  assert.doesNotMatch(buildWorldBlock(createDefaultState(), 'текст'), /Known places/);
});

function run(name) {
  const cards = [];
  const api = { state: () => ({ world: { locations: cards } }), add: (type, payload) => cards.push(payload.item), library: null, places };
  const id = materializePlace({ place: { new: { name, traits: [] } } }, api);
  return { cards, id };
}

test('a room of the encyclopedia gets the name of its record, inside its house', () => {
  const { cards, id } = run('гостиная (общий дом)');
  assert.deepEqual(cards.map(card => card.name), ['Общий дом', 'Гостиная (Общий дом)']);
  assert.equal(cards[1].parentId, cards[0].id);
  assert.equal(id, cards[1].id);
});

test('another name counts when only one place has it; a shared one and an unknown one stay as said', () => {
  assert.equal(run('дом парней').cards[0].name, 'Общий дом');
  assert.equal(run('дом').cards[0].name, 'дом');
  assert.equal(run('аэропорт').cards[0].name, 'аэропорт');
});
