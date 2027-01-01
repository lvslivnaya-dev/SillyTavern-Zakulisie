import test from 'node:test';
import assert from 'node:assert/strict';
import { fixedSections, isRequiredSection, keepCardSections, makeSection } from '../src/core/character-cards.js';
import { createLocationLibraryStore } from '../src/integration/location-library-actions.js';

const titles = list => list.map(section => section.title);
const ORDER = ['Базовая информация', 'Внешность', 'Голос', 'Публичная информация', 'Навыки', 'Бытовые навыки', 'Биография', 'Отношения'];

test('a character card always has the required sections, in order, its texts kept', () => {
  const own = [makeSection({ kind: 'visual', text: 'рыжий' }), makeSection({ kind: 'nsfw', text: 'тайна' }), makeSection({ kind: 'basic', text: 'кто он' }),
    makeSection({ kind: 'relationships', title: 'Отношения: Ран', about: 'card:1', text: 'друг' })];
  const out = fixedSections(own);
  assert.deepEqual(titles(out), [...ORDER, 'Отношения: Ран', 'Характер и психология', 'Интим (NSFW)']);
  assert.equal(out[0].text, 'кто он');
  assert.equal(out[1].text, 'рыжий');
  assert.ok(isRequiredSection(out[0]));
  assert.ok(!isRequiredSection(out.at(-1)));
  assert.ok(!isRequiredSection(own[3]), 'a plate can be taken off');
});

test('personas are left alone, a shaped library stays the same object', () => {
  const persona = { id: 'p', persona: true, sections: [makeSection({ kind: 'visual' })] };
  const card = { id: 'c', sections: [] };
  const shaped = keepCardSections({ folders: [], characters: [persona, card] });
  assert.equal(shaped.characters[0], persona);
  assert.equal(shaped.characters[1].sections.length, 9);
  assert.equal(keepCardSections(shaped), shaped);
});

test('the store brings back a deleted section and writes it down once', () => {
  const settings = { locationLibrary: { folders: [{ id: 'f', name: 'Мир', kind: 'character' }], characters: [{ id: 'c', folderId: 'f', name: 'Ран', sections: [] }] } };
  let saved = 0;
  const store = createLocationLibraryStore({ settings: () => settings, save: () => { saved++; }, shape: keepCardSections });
  store.settle();
  const count = saved;
  store.settle();
  assert.equal(saved, count);
  const library = store.get();
  const next = store.set({ ...library, characters: library.characters.map(card => ({ ...card, sections: [] })) });
  for (const card of next.characters) assert.equal(card.sections.length, 9);
});
