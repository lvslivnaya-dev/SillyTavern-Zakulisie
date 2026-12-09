/** A card finds its character by an exact name only; several candidates wait for the user's choice. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { addFolder, addLibraryCharacter, applyOperation, createDefaultState, createEntity, createOperation, emptyLibrary } from '../src/core/index.js';
import { cardLinks, entityForCard, linkCards, syncCardLinks, unlinkCards } from '../src/integration/card-links.js';

function chat(...names) {
  let state = createDefaultState();
  const ids = [];
  for (const name of names) {
    const entity = createEntity(name);
    ids.push(entity.id);
    state = applyOperation(state, createOperation('entity.upsert', entity, { transactionId: 't', reason: 'test', timestamp: '2026-01-01T00:00:00Z' }));
  }
  return { state, ids };
}

test('only an exact name finds the character: a similar sound is not enough, and two candidates are not guessed between', () => {
  const { library, folder } = addFolder(emptyLibrary(), { name: 'Бонтен' });
  const card = addLibraryCharacter(library, { folderId: folder.id, name: 'Ран Хайтани', aliases: ['Ран'] }).character;
  const lib = { ...library, characters: [card] };
  const alike = chat('Ран Хаитани');
  assert.equal(entityForCard(alike.state, card), '', 'Хаитани sounds like Хайтани, but it is not the name');
  const linkedAlike = linkCards(alike.state, lib, [card.id]);
  assert.equal(linkedAlike.linked[0].created, true, 'nobody is taken by sound: a new character is made');

  const twins = chat('Ран', 'Ран Хайтани');
  const waiting = linkCards(twins.state, lib, [card.id]);
  assert.equal(waiting.linked.length, 0, 'two characters have the name: the card waits');
  assert.match(waiting.skipped[0].why, /несколько героев/);
  assert.equal(Object.keys(waiting.state.entities).length, 2, 'and nobody new is made');
  const chosen = linkCards(twins.state, lib, [card.id], { [card.id]: twins.ids[1] });
  assert.equal(chosen.linked[0].entityId, twins.ids[1], 'the user picks');
  const fresh = linkCards(twins.state, lib, [card.id], { [card.id]: '__new' });
  assert.equal(fresh.linked[0].created, true);
});

test('карточки одной папки с общей фамилией или кличкой не склеиваются в одного героя при массовом включении', () => {
  const { library, folder } = addFolder(emptyLibrary(), { name: 'Бонтен' });
  let lib = library;
  const ids = [];
  for (const name of ['Ран Хайтани', 'Рин Хайтани', 'Кокуджо Такэоми']) {
    const made = addLibraryCharacter(lib, { folderId: folder.id, name, aliases: ['Хайтани', 'Бонтен'] });
    lib = made.library;
    ids.push(made.character.id);
  }
  const result = linkCards(chat().state, lib, ids);
  assert.equal(result.linked.length, 3);
  assert.equal(new Set(result.linked.map(item => item.entityId)).size, 3, 'у каждой карточки свой герой');
  assert.deepEqual(result.replaced, [], 'ни одна карточка никого не вытеснила');
});

test('карточка, вставшая на место другой у того же героя, называется в итоге, а не теряется молча', () => {
  const { library, folder } = addFolder(emptyLibrary(), { name: 'АУ' });
  const one = addLibraryCharacter(library, { folderId: folder.id, name: 'Ран Хайтани (канон)', aliases: ['Ран'] });
  const two = addLibraryCharacter(one.library, { folderId: folder.id, name: 'Ран Хайтани (АУ)', aliases: ['Ран'] });
  const start = chat('Ран');
  const result = linkCards(start.state, two.library, [one.character.id, two.character.id]);
  assert.equal(result.linked.length, 2);
  assert.equal(result.replaced.length, 1, 'у героя одна карточка: вытесненная названа');
});


test('a renamed card renames the hero it made, not a hero it was attached to or one named by hand', () => {
  const { library, folder } = addFolder(emptyLibrary(), { name: 'Бонтен' });
  const card = addLibraryCharacter(library, { folderId: folder.id, name: 'Хайтани Риндо (бонтен)', aliases: ['Риндо'] }).character;
  const lib = { ...library, characters: [card] };
  const renamed = { ...library, characters: [{ ...card, name: 'Риндо' }] };
  const made = linkCards(chat().state, lib, [card.id]);
  const id = made.linked[0].entityId;
  const after = syncCardLinks(made.state, renamed);
  assert.equal(after.entities[id].name, 'Риндо');
  assert.deepEqual(after.entities[id].aliases, []);
  assert.equal(syncCardLinks(after, renamed), after);

  const had = chat('Хайтани Риндо (бонтен)');
  const attached = linkCards(had.state, lib, [card.id]).state;
  assert.equal(syncCardLinks(attached, renamed), attached);

  const byHand = applyOperation(made.state, createOperation('entity.upsert', { ...made.state.entities[id], name: 'Рин' }, { transactionId: 'manual:name:x', reason: 'test', timestamp: '2026-01-01T00:00:00Z' }));
  assert.equal(syncCardLinks(byHand, renamed), byHand);

  const busy = applyOperation(made.state, createOperation('entity.upsert', createEntity('Риндо', { id: 'entity:other' }), { transactionId: 't', reason: 'test', timestamp: '2026-01-01T00:00:00Z' }));
  assert.equal(syncCardLinks(busy, renamed), busy);
});
