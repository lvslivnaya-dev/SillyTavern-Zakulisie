/** Персонажи и персоны миров: мир карточки, клоны, одна персона на мир, Архив. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { addLibraryCharacter, emptyLibrary, normalizeLibrary, updateLibraryCharacter } from '../src/core/location-library.js';
import { activePersona, archivedCards, cardFitsWorld, cardsOfWorld, cloneToWorlds, moveToWorld, personaAvatarsInChat, setWorldPersona } from '../src/core/world-cards.js';
import { autoLinkWorldCards, unlinkCards } from '../src/integration/card-links.js';
import { applyOperation, createDefaultState, createEntity, createOperation } from '../src/core/index.js';

const add = (library, fields) => { const made = addLibraryCharacter(library, fields); return [made.library, made.character]; };

test('a card without a world is in the Archive; moving it changes nothing but the world', () => {
  let [library, card] = add(emptyLibrary(), { name: 'Майки', sections: [{ kind: 'visual', title: 'Внешность', text: 'Невысокий' }] });
  assert.deepEqual(archivedCards(library, ['w1']).map(item => item.id), [card.id]);
  library = moveToWorld(library, [card.id], 'w1');
  library = normalizeLibrary(library);
  assert.equal(cardsOfWorld(library, 'w1')[0].sections.find(section => section.title === 'Внешность').text, 'Невысокий');
  assert.deepEqual(archivedCards(library, ['w1']), []);
  assert.equal(archivedCards(library, []).length, 1, 'the world was removed: the card is back in the Archive');
  assert.equal(moveToWorld(library, [card.id], '').characters[0].worldId, undefined);
});

test('clones: the same name in every chosen world, their own sections, no tavern persona of the original', () => {
  let [library, card] = add(emptyLibrary(), { name: 'Ая', persona: true, avatar: 'aya.png', worldId: 'w1' });
  const made = cloneToWorlds(library, card.id, ['w2', 'w3', 'w2']);
  assert.deepEqual(made.cards.map(item => [item.name, item.worldId, item.avatar]), [['Ая', 'w2', undefined], ['Ая', 'w3', undefined]]);
  const copy = made.cards[0];
  assert.notEqual(copy.sections[0].id, made.library.characters[0].sections[0].id);
  library = updateLibraryCharacter(made.library, copy.id, { sections: [{ kind: 'visual', title: 'Внешность', text: 'Только в этом мире' }] });
  assert.doesNotMatch(JSON.stringify(library.characters.find(item => item.id === card.id)), /Только в этом мире/);
  assert.throws(() => cloneToWorlds(library, card.id, ['w2']), /уже есть карточка/, 'twice into one world is a namesake');
});

test('one world, one persona switched on; moving it away switches it off', () => {
  let [library, first] = add(emptyLibrary(), { name: 'Первая', persona: true, worldId: 'w1' });
  let second;
  [library, second] = add(library, { name: 'Вторая', persona: true, worldId: 'w1' });
  library = setWorldPersona(library, 'w1', first.id);
  library = setWorldPersona(library, 'w1', second.id);
  assert.equal(activePersona(normalizeLibrary(library), 'w1').id, second.id);
  assert.equal(library.characters.filter(item => item.active).length, 1);
  library = moveToWorld(library, [second.id], 'w2');
  assert.equal(activePersona(library, 'w1'), null);
  assert.equal(activePersona(library, 'w2'), null);
  assert.throws(() => setWorldPersona(library, 'w1', second.id), /не персона этого мира/);
});

test('a chat of a world: every character of the world comes in by itself, once; one switched off stays off; foreign cards do not fit', () => {
  let [library, mine] = add(emptyLibrary(), { name: 'Майки', worldId: 'w1' });
  [library] = add(library, { name: 'Дракен', worldId: 'w1' });
  const state = applyOperation(createDefaultState(), createOperation('entity.upsert', createEntity('Майки'), { id: 't', reason: 't', timestamp: new Date().toISOString() }));
  const result = autoLinkWorldCards(state, library, 'w1');
  assert.equal(result.linked.length, 2, 'the one in the chat and the one who was not');
  assert.deepEqual(Object.values(result.state.entities).map(entity => entity.name).sort(), ['Дракен', 'Майки']);
  assert.equal(autoLinkWorldCards(result.state, library, 'w1').state, result.state);
  const off = unlinkCards(result.state, [mine.id], library);
  assert.equal(autoLinkWorldCards(off, library, 'w1').state, off, 'switched off by hand: it stays off');
  // an old note of the narrator ties does not keep a card of the world out
  const old = { ...state, ui: { ...state.ui, cardsAuto: [mine.id] } };
  assert.ok(autoLinkWorldCards(old, library, 'w1').linked.some(item => item.cardId === mine.id));
  // a card moved into the world later comes too
  const [more] = add(library, { name: 'Баджи', worldId: 'w1' });
  assert.equal(autoLinkWorldCards(result.state, more, 'w1').linked.length, 1);
  assert.equal(cardFitsWorld(mine, 'w1'), true);
  assert.equal(cardFitsWorld(mine, 'w2'), false);
});

test('the personas a chat was written under are read from its messages', () => {
  assert.deepEqual(personaAvatarsInChat([
    { is_user: true, force_avatar: '/thumbnail?type=persona&file=17-Aya.png' }, { is_user: true, force_avatar: 'User Avatars/old%20one.png' },
    { is_user: false, force_avatar: '/thumbnail?type=persona&file=no.png' }, { is_user: true },
  ]), ['17-Aya.png', 'old one.png']);
});
test('cards removed from the Archive: one question for all; refusing keeps them, a picture a clone shares stays', async () => {
  const { createLibraryCallbacks, createLocationLibraryStore } = await import('../src/integration/location-library-actions.js');
  const settings = {};
  const store = createLocationLibraryStore({ settings: () => settings, save: () => {}, onChange: () => {} });
  let [library, first] = add(emptyLibrary(), { name: 'Первая', image: '/user/images/a.png' });
  let second;
  [library, second] = add(library, { name: 'Вторая', image: '/user/images/b.png' });
  library = cloneToWorlds(library, first.id, ['w1']).library;
  store.set(library);
  const removed = [];
  const asked = [];
  let answer = false;
  const callbacks = createLibraryCallbacks({
    library: store, getState: () => createDefaultState(), commitOperations: async () => {},
    confirm: async (title, text) => { asked.push(text); return answer; }, removeImage: async path => { removed.push(path); },
  });
  assert.equal(await callbacks.onWorldCardsRemove({ cardIds: [first.id, second.id] }), 0);
  assert.equal(store.get().characters.length, 3);
  answer = true;
  assert.equal(await callbacks.onWorldCardsRemove({ cardIds: [first.id, second.id] }), 2);
  assert.equal(asked.length, 2, 'one question per press');
  assert.match(asked[1], /Первая, Вторая/);
  assert.deepEqual(store.get().characters.map(card => card.worldId), ['w1']);
  assert.deepEqual(removed, ['/user/images/b.png']);
});

test('cards offered for tying: this world first, then no world, then the others; personas removed in the tavern are left out', async () => {
  const { cardChoices } = await import('../src/core/world-cards.js');
  const cards = [
    { id: 'a', name: 'Чужой', worldId: 'w2' }, { id: 'b', name: 'Свой', worldId: 'w1' }, { id: 'c', name: 'Уно', worldId: 'w1', persona: true, avatar: 'uno.png' },
    { id: 'd', name: 'Удалённая', persona: true, avatar: 'old.png' }, { id: 'e', name: 'Новая', persona: true, avatar: 'new.png' }, { id: 'f', name: 'Ждёт таверну', worldId: 'w1', persona: true },
  ];
  const worlds = [{ id: 'w2', name: 'Другой' }, { id: 'w1', name: 'Этот' }];
  assert.deepEqual(cardChoices(cards, worlds, 'w1', ['uno.png', 'new.png']).map(group => [group.label, group.cards.map(card => card.id)]), [
    ['Этот: персоны', ['f', 'c']], ['Этот: персонажи', ['b']], ['Без мира (Архив): персоны', ['e']], ['Другой: персонажи', ['a']],
  ]);
  assert.equal(cardChoices(cards, worlds, 'w1', null).flatMap(group => group.cards).length, 6, 'the list of the tavern is unknown: nobody is hidden');
});
