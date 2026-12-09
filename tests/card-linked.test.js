import test from 'node:test';
import assert from 'node:assert/strict';
import { addLibraryCharacter, addFolder, emptyLibrary, exportLibrary, importLibrary, normalizeLibrary, removeLibraryCharacter, updateLibraryCharacter } from '../src/core/index.js';
import { cleanCardLinks } from '../src/core/location-library.js';
import { mentionedRecords } from '../src/core/mentions.js';

function cast() {
  const folder = addFolder(emptyLibrary(), { name: 'Тосва' });
  let library = folder.library;
  const ids = {};
  for (const [name, text] of [['Таиджу', 'Старший.'], ['Юдзуха', 'Сестра.'], ['Хаккай', 'Младший.'], ['Мицуя', 'Швец.']]) {
    const made = addLibraryCharacter(library, { name, folderId: folder.folder.id, sections: [{ kind: 'basic', title: 'Базовая информация', text }] });
    library = made.library;
    ids[name] = made.character.id;
  }
  return { library, ids, folderId: folder.folder.id };
}

test('links are kept once, never to oneself, and go with a removed card', () => {
  assert.deepEqual(cleanCardLinks([{ id: 'a', note: ' брат ' }, { id: 'a' }, { id: 'me' }, { note: 'x' }], 'me'), [{ id: 'a', note: 'брат' }]);
  let { library, ids } = cast();
  library = updateLibraryCharacter(library, ids['Таиджу'], { links: [{ id: ids['Юдзуха'], note: 'сестра' }, { id: 'nobody' }] });
  library = normalizeLibrary(JSON.parse(JSON.stringify(library)));
  const mine = () => library.characters.find(card => card.id === ids['Таиджу']);
  assert.deepEqual(mine().links, [{ id: ids['Юдзуха'], note: 'сестра' }]);
  library = updateLibraryCharacter(library, ids['Таиджу'], { gender: 'male' });
  assert.equal(mine().links.length, 1);
  library = removeLibraryCharacter(library, ids['Юдзуха']);
  assert.equal(mine().links, undefined);
});

test('a linked card reads its links and the cards that linked it, and no other people, named or not', () => {
  let { library, ids, folderId } = cast();
  library = updateLibraryCharacter(library, ids['Хаккай'], { links: [{ id: ids['Таиджу'], note: 'старший брат' }] });
  const self = { id: ids['Таиджу'], folderId, name: 'Таиджу', links: [{ id: ids['Юдзуха'], note: 'сестра' }] };
  const out = mentionedRecords({ text: 'Дружит с Мицуей', self, library });
  assert.deepEqual(out.names, ['Юдзуха', 'Хаккай']);
  assert.match(out.block, /To Таиджу this person is: сестра/);
  assert.match(out.block, /To Хаккай, Таиджу is: старший брат/);
  assert.doesNotMatch(out.block, /Мицуя/);
  assert.deepEqual(mentionedRecords({ text: '', self, library }).names, ['Юдзуха', 'Хаккай']);
});

test('a card with no links still finds whom the text names', () => {
  const { library, ids, folderId } = cast();
  assert.deepEqual(mentionedRecords({ text: 'Дружит с Мицуей', self: { id: ids['Таиджу'], folderId, name: 'Таиджу', links: [] }, library }).names, ['Мицуя']);
});

test('links point at the new cards after an export is imported', () => {
  let { library, ids, folderId } = cast();
  library = updateLibraryCharacter(library, ids['Таиджу'], { links: [{ id: ids['Юдзуха'], note: 'сестра' }] });
  const result = importLibrary(emptyLibrary(), exportLibrary(library, folderId));
  const get = name => result.library.characters.find(card => card.name === name);
  assert.deepEqual(get('Таиджу').links, [{ id: get('Юдзуха').id, note: 'сестра' }]);
});

test('a card of a world knows only that world; outside the worlds — its own top folder', async () => {
  const { circleOf } = await import('../src/core/world-cards.js');
  let { library, ids, folderId } = cast();
  const other = addFolder(library, { name: 'Ван Пис' });
  const made = addLibraryCharacter(other.library, { name: 'Зоро', folderId: other.folder.id });
  library = made.library;
  const find = id => library.characters.find(card => card.id === id);
  assert.equal(circleOf(library, find(ids['Таиджу']))(made.character), false);
  assert.equal(circleOf(library, find(ids['Таиджу']))(find(ids['Мицуя'])), true);
  assert.deepEqual(mentionedRecords({ text: 'Зоро и Мицуя', self: { id: ids['Таиджу'], folderId, name: 'Таиджу' }, library }).names, ['Мицуя']);
  library = updateLibraryCharacter(library, ids['Таиджу'], { worldId: 'w1' });
  library = updateLibraryCharacter(library, made.character.id, { worldId: 'w2' });
  assert.equal(circleOf(library, find(ids['Таиджу']))(find(made.character.id)), false);
  assert.equal(circleOf(library, find(ids['Таиджу']))(find(ids['Мицуя'])), false);
  assert.deepEqual(mentionedRecords({ text: 'Зоро и Мицуя', self: { id: ids['Таиджу'], folderId, name: 'Таиджу' }, library }).names, []);
  library = updateLibraryCharacter(library, ids['Мицуя'], { worldId: 'w1' });
  assert.deepEqual(mentionedRecords({ text: 'Зоро и Мицуя', self: { id: ids['Таиджу'], folderId, name: 'Таиджу' }, library }).names, ['Мицуя']);
});

test('a closet keeps more than a hundred and twenty things and forty sets', () => {
  const { library, ids } = cast();
  const cardIds = Array.from({ length: 300 }, (_, index) => `wc-${index}`);
  const lookIds = Array.from({ length: 90 }, (_, index) => `look-${index}`);
  const saved = normalizeLibrary(JSON.parse(JSON.stringify(updateLibraryCharacter(library, ids['Таиджу'], { closet: { cardIds, lookIds, ownIds: cardIds.slice(0, 200) } }))));
  const closet = saved.characters.find(card => card.id === ids['Таиджу']).closet;
  assert.equal(closet.cardIds.length, 300);
  assert.equal(closet.lookIds.length, 90);
  assert.equal(closet.ownIds.length, 200);
});
