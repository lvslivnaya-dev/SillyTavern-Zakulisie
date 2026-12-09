/** Pieces locked in the closet: on their owner in every chat and told to the model. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { addCard, applyOperations, createOperation, emptyWardrobe, fixedByEntity, missingFixed } from '../src/core/index.js';
import { createDefaultState } from '../src/core/state.js';
import { addLibraryCharacter, emptyLibrary, updateLibraryCharacter } from '../src/core/location-library.js';
import { buildScenePrompt } from '../src/integration/world-prompt.js';

test('the closet keeps locked pieces, only among its own', () => {
  const added = addLibraryCharacter(emptyLibrary(), { name: 'Майки' });
  const library = updateLibraryCharacter(added.library, added.character.id, { closet: { cardIds: ['a', 'b'], lookIds: [], fixedIds: ['b', 'z'] } });
  assert.deepEqual(library.characters[0].closet.fixedIds, ['b']);
});

test('a locked piece is put on whoever lacks it and told every time', () => {
  let wardrobe = emptyWardrobe();
  const make = fields => { const result = addCard(wardrobe, fields); wardrobe = result.wardrobe; return result.card; };
  const mark = make({ name: 'Тату Бонтен', category: 'tattoos', placement: 'затылок', description: 'чёрный знак' });
  const coat = make({ name: 'Пальто', category: 'outerwear', description: 'длинное' });
  let state = applyOperations(createDefaultState(), [createOperation('entity.upsert', { id: 'm', name: 'Майки' })]);
  const fixed = fixedByEntity(new Map([['m', { closet: { fixedIds: [mark.id, 'gone'] } }], ['absent', { closet: { fixedIds: [mark.id] } }]]), wardrobe);
  assert.deepEqual(fixed.m, [mark.id]);
  const wanted = missingFixed(state, fixed);
  assert.deepEqual(wanted, [{ entityId: 'm', cardIds: [mark.id] }]);
  state = applyOperations(state, wanted.map(item => createOperation('wardrobe.set', item)));
  assert.deepEqual(missingFixed(state, fixed), []);
  // other clothes, told without it: it comes back over them
  state = applyOperations(state, [createOperation('wardrobe.set', { entityId: 'm', outfit: 'пальто', cardIds: [coat.id] })]);
  assert.deepEqual(missingFixed(state, fixed)[0].cardIds, [mark.id, coat.id]);
  state = applyOperations(state, [createOperation('scene.set', { presentIds: ['m'] })]);
  const text = buildScenePrompt(state, { wardrobe, fixed, maxCharacters: 4000 });
  assert.match(text, /permanent\[Майки\][^\n]*Тату Бонтен \(затылок\) — чёрный знак/);
  assert.doesNotMatch(text, /looks\[Майки\][^\n]*чёрный знак/);
});
