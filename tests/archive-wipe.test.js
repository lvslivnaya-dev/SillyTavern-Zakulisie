/** Архив по сроку, чаты персоны и уборка всего, что осталось от удалённой карточки. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY, changeArchive, markWarned, normalizeArchive, setKept, tickArchive } from '../src/core/archive-clock.js';
import { classifyChat, deletePersonaChats, scanPersonaChats } from '../src/integration/persona-chats.js';
import { adoptPersonas, createCardWipe, runArchive } from '../src/integration/card-wipe.js';
import { createLibraryCallbacks, createLocationLibraryStore } from '../src/integration/location-library-actions.js';
import { addLibraryCharacter, emptyLibrary, updateLibraryCharacter } from '../src/core/location-library.js';
import { addEntry, addMember, addWorld, archiveEntries, emptyWorlds, forgetCards, liveData, normalizeWorlds, updateEntry, updateWorld } from '../src/core/worlds.js';
import { activeEntries, worldIsOn, worldNarrator } from '../src/core/worlds-chat.js';
import { createDefaultState } from '../src/core/index.js';
import { togglePin } from '../src/core/encyclopedia-pins.js';
import { pinButtons } from '../src/ui/encyclopedia-pins.js';

const NOW = new Date(2027, 0, 10, 15, 0).getTime();

test('nothing goes by itself until a term is chosen', () => {
  const step = tickArchive({}, ['a'], NOW);
  assert.deepEqual([step.remind, step.remove, step.settings.clock], [[], [], {}]);
});

test('a reminder three days before, at the chosen hour; removal only three days after a shown reminder', () => {
  let settings = changeArchive({}, { days: 10, time: '18:00' });
  settings = tickArchive(settings, ['a'], NOW).settings;
  assert.equal(tickArchive(settings, ['a'], NOW + 6 * DAY).remind.length, 0, 'too early');
  assert.equal(tickArchive(settings, ['a'], NOW + 7 * DAY).remind.length, 0, 'the day has come, the hour has not');
  const due = tickArchive(settings, ['a'], NOW + 7 * DAY + 4 * 3600000);
  assert.deepEqual(due.remind.map(item => item.id), ['a']);
  // the page was closed all the while: the term is long past, still a reminder first
  const late = tickArchive(settings, ['a'], NOW + 90 * DAY);
  assert.deepEqual([late.remind.length, late.remove.length], [1, 0]);
  const shown = markWarned(late.settings, ['a'], NOW + 90 * DAY);
  assert.deepEqual(tickArchive(shown, ['a'], NOW + 92 * DAY).remove, []);
  assert.deepEqual(tickArchive(shown, ['a'], NOW + 93 * DAY).remove, ['a']);
});

test('«не удалять» stops the clock; another term asks again; what left the Archive is forgotten', () => {
  let settings = tickArchive(changeArchive({}, { days: 5 }), ['a', 'b'], NOW).settings;
  settings = markWarned(settings, ['a', 'b'], NOW);
  settings = setKept(settings, ['a'], true);
  assert.deepEqual(tickArchive(settings, ['a', 'b'], NOW + 30 * DAY).remove, ['b']);
  assert.equal(changeArchive(settings, { days: 30 }).clock.b.warned, undefined);
  assert.deepEqual(tickArchive(settings, [], NOW).settings.clock, {});
  assert.equal(normalizeArchive({ days: -3, time: '99:99' }).days, 0);
});

const mine = avatar => ({ is_user: true, force_avatar: `/thumbnail?type=persona&file=${avatar}` });

test('a chat is deleted only when every message of the player is under the removed persona', async () => {
  assert.equal(classifyChat([{ is_user: false }, mine('a.png'), mine('a.png')], ['a.png']), 'only');
  assert.equal(classifyChat([mine('a.png'), mine('b.png')], ['a.png']), 'mixed');
  assert.equal(classifyChat([mine('a.png'), { is_user: true }], ['a.png']), 'mixed', 'an unsigned message: not sure, so kept');
  assert.equal(classifyChat([mine('b.png')], ['a.png']), '');
  assert.equal(classifyChat([{ is_user: false }], ['a.png']), '');
  const chats = { one: [mine('a.png')], two: [mine('a.png'), mine('b.png')], three: [mine('b.png')] };
  const fetchImpl = async (url, { body }) => {
    const sent = JSON.parse(body);
    if (url === '/api/characters/chats') return { ok: true, json: async () => ['one', 'two', 'three', 'broken'].map(id => ({ file_id: id })) };
    if (sent.file_name === 'broken') return { ok: false, status: 500 };
    return { ok: true, json: async () => chats[sent.file_name] ?? chats.one };
  };
  const context = { getRequestHeaders: () => ({}), characters: [{ avatar: 'ran.png', name: 'Ран' }], groups: [{ id: 'g', name: 'Все', chats: ['x'] }], chatId: 'one', characterId: 0 };
  const found = await scanPersonaChats({ context, avatars: ['a.png'], fetchImpl });
  assert.deepEqual(found.only.map(item => item.chat), ['one', 'x']);
  assert.deepEqual([found.mixed.map(item => item.chat), found.failed], [['two'], 1]);
  const gone = [];
  const result = await deletePersonaChats({ context, chats: found.only, removers: { character: async (_c, item) => gone.push(item.chat), group: async (_c, item) => gone.push(item.chat) } });
  assert.deepEqual([gone, result], [['x'], { deleted: 1, open: 1, failed: 0 }], 'the open chat is left alone');
});

function wiring({ answers = [true, true], chats = { only: [{ type: 'character', owner: 'ran.png', ownerName: 'Ран', chat: 'c1' }], mixed: [], failed: 0 } } = {}) {
  const settings = { personaPrivate: { 'a.png': 'тайна' } };
  const store = createLocationLibraryStore({ settings: () => settings, save: () => {}, onChange: () => {} });
  let library = addLibraryCharacter(emptyLibrary(), { name: 'Ая', persona: true, avatar: 'a.png', nameId: 'name-1' }).library;
  library = addLibraryCharacter(library, { name: 'Майки', persona: true }).library;
  const [aya, mikey] = library.characters;
  library = updateLibraryCharacter(library, mikey.id, { records: [{ id: 'r1', kind: 'secret', text: 'знает', knowsIds: [aya.id], aboutIds: [aya.id, mikey.id] }] });
  store.set(library);
  let worlds = addWorld(emptyWorlds(), { name: 'Мир' }).data;
  const clan = addEntry(worlds, { worldId: worlds.worlds[0].id, type: 'clan', name: 'Род' });
  worlds = addMember(clan.data, clan.entry.id, { cardId: aya.id });
  worlds = worlds.data ?? worlds;
  const encyclopedia = { status: 'ready', load: async () => {}, get data() { return worlds; }, apply: edit => { const next = edit(worlds); worlds = next.data ?? next; } };
  const removed = { personas: [], chats: [], names: 0 };
  const personas = { 'a.png': 'Ая' };
  const context = { powerUserSettings: { personas }, getRequestHeaders: () => ({}) };
  const wipe = createCardWipe({
    library: store, context: () => context, encyclopedia, settings: () => settings, save: () => {},
    personas: { ready: async () => {}, remove: async avatar => { removed.personas.push(avatar); delete personas[avatar]; } },
    changeNames: () => { removed.names += 1; }, getState: () => createDefaultState(), replaceState: async () => {},
    scan: async () => chats, removeChats: async ({ chats: list }) => { removed.chats.push(...list.map(item => item.chat)); return { deleted: list.length, open: 0, failed: 0 }; },
  });
  const asked = [];
  const callbacks = createLibraryCallbacks({
    library: store, getState: () => createDefaultState(), commitOperations: async () => {},
    confirm: async (title, text) => { asked.push(`${title}\n${text}`); return answers.shift() ?? false; },
    cardTraces: cards => wipe.traces(cards), forgetTraces: (cards, found, options) => wipe.forget(cards, found, options), chatList: list => list.map(item => item.chat).join('\n'),
  });
  return { store, callbacks, asked, removed, aya, mikey, worlds: () => worlds, settings, wipe };
}

test('removing a persona card takes everything with it: the tavern persona, its chats, the clans, the names, what others remember', async () => {
  const t = wiring();
  assert.equal(await t.callbacks.onWorldCardsRemove({ cardIds: [t.aya.id] }), 1);
  assert.equal(t.asked.length, 2);
  assert.match(t.asked[0], /Персоны таверны тоже удалятся: Ая/);
  assert.match(t.asked[1], /c1/);
  assert.deepEqual([t.removed.personas, t.removed.chats, t.removed.names], [['a.png'], ['c1'], 1]);
  assert.deepEqual(t.worlds().members, []);
  assert.deepEqual(t.settings.personaPrivate, {});
  const record = t.store.get().characters[0].records[0];
  assert.deepEqual([record.knowsIds ?? [], record.aboutIds], [[], [t.mikey.id]]);
});

test('«нет» about the chats keeps them; «нет» about the card keeps everything', async () => {
  const keepChats = wiring({ answers: [true, false] });
  await keepChats.callbacks.onLibraryRemoveCharacter({ cardId: keepChats.aya.id });
  assert.deepEqual([keepChats.removed.chats, keepChats.removed.personas], [[], ['a.png']]);
  const keepAll = wiring({ answers: [false] });
  assert.equal(await keepAll.callbacks.onWorldCardsRemove({ cardIds: [keepAll.aya.id] }), 0);
  assert.equal(keepAll.store.get().characters.length, 2);
  assert.deepEqual(keepAll.removed.personas, []);
});

test('the Archive cleans itself after a reminder; a persona with chats waits for the user', async () => {
  const t = wiring({ answers: [] });
  const shown = [];
  let now = NOW;
  t.settings.archive = changeArchive({}, { days: 3 });
  const deps = {
    library: t.store, encyclopedia: { status: 'ready', load: async () => {}, data: t.worlds(), apply: () => {} }, settings: () => t.settings, save: () => {},
    show: async (title, text) => shown.push(text), wipe: t.wipe, currentPersona: () => '', now: () => now,
    removeCards: ids => t.callbacks.onWorldCardsRemove({ cardIds: ids, auto: true }),
  };
  assert.deepEqual(await runArchive(deps), { reminded: 2, removed: 0 });
  assert.match(shown[0], /Ая/);
  now += 4 * DAY;
  assert.deepEqual(await runArchive(deps), { reminded: 0, removed: 1 });
  assert.deepEqual(t.store.get().characters.map(card => card.name), ['Ая']);
  assert.equal(t.asked.length, 0);
});

test('an encyclopedia that could not be read removes nothing', async () => {
  const t = wiring();
  t.settings.archive = markWarned(tickArchive(changeArchive({}, { days: 1 }), [t.mikey.id], NOW - 40 * DAY).settings, [t.mikey.id], NOW - 30 * DAY);
  const result = await runArchive({ library: t.store, encyclopedia: { status: 'error', load: async () => {} }, settings: () => t.settings, save: () => {}, now: () => NOW });
  assert.deepEqual(result, { reminded: 0, removed: 0 });
});

test('tavern personas without a card get one in the Archive, once', () => {
  const library = addLibraryCharacter(emptyLibrary(), { name: 'Ждёт', persona: true }).library;
  const next = adoptPersonas(library, { 'x.png': 'Пелагея', 'y.png': 'Пелагея', 'z.png': 'Ждёт' });
  assert.deepEqual(next.characters.map(card => [card.name, card.avatar ?? '']), [['Ждёт', ''], ['Пелагея', 'x.png'], ['Пелагея (2)', 'y.png']]);
  assert.equal(adoptPersonas(next, { 'x.png': 'Пелагея' }), null);
});

test('a world in the Archive is silent and keeps its narrator for the way back', () => {
  let data = addWorld(emptyWorlds(), { name: 'Мир' }).data;
  const id = data.worlds[0].id;
  data = updateWorld(updateWorld(data, id, { narrators: ['ran.png'] }).data, id, { archived: true }).data;
  const world = normalizeWorlds(data).worlds[0];
  assert.deepEqual([worldNarrator(world), worldIsOn({ worlds: { [id]: true } }, world)], ['', false]);
  assert.equal(worldNarrator(updateWorld(data, id, { archived: false }).data.worlds[0]), 'ran.png');
  assert.deepEqual(forgetCards({ ...data, members: [{ clanId: 'a', cardId: 'c' }, { clanId: 'a', name: 'Кто-то' }] }, ['c']).members.length, 1);
});

test('records are copied into other worlds with what lies in them; the originals stay and the copies are their own', async () => {
  const { cloneEntries } = await import('../src/core/worlds.js');
  let data = addWorld(emptyWorlds(), { name: 'Один' }).data;
  data = addWorld(data, { name: 'Два' }).data;
  data = addWorld(data, { name: 'Три' }).data;
  const [one, two, three] = data.worlds.map(world => world.id);
  const house = addEntry(data, { worldId: one, type: 'room', name: 'Дом', essence: 'Старый дом' });
  const room = addEntry(house.data, { worldId: one, type: 'room', name: 'Комната', parentId: house.entry.id });
  const clan = addEntry(room.data, { worldId: one, type: 'clan', name: 'Род', parentId: room.entry.id });
  data = addMember(clan.data, clan.entry.id, { cardId: 'card-1', role: 'глава' });
  data = data.data ?? data;
  const result = cloneEntries(data, [house.entry.id, room.entry.id], [two, three, one], { member: (_id, worldId) => (worldId === two ? { cardId: 'twin' } : { name: 'Ран' }) });
  assert.equal(result.made, 6, 'three records into two worlds; the own world is not a target');
  const made = normalizeWorlds(result.data);
  const inTwo = made.entries.filter(entry => entry.worldId === two);
  const byName = name => inTwo.find(entry => entry.name === name);
  assert.equal(byName('Комната').parentId, byName('Дом').id);
  assert.equal(byName('Род').parentId, byName('Комната').id);
  assert.notEqual(byName('Дом').sections[0].id, house.entry.sections[0].id);
  assert.equal(byName('Дом').sections[0].text, 'Старый дом');
  assert.deepEqual(made.members.map(item => item.cardId ?? item.name), ['card-1', 'twin', 'Ран']);
  assert.equal(made.entries.filter(entry => entry.worldId === one).length, 3);
  assert.equal(cloneEntries(data, [house.entry.id], [two], { withInside: false }).made, 1);
  assert.throws(() => cloneEntries(data, [house.entry.id], [one]), /другой мир/);
});

test('a record into the Archive: kept whole, out of the world, silent for the model, back with its ties', () => {
  let data = addWorld(emptyWorlds(), { name: 'Первый', kind: 'original' }).data;
  const world = data.worlds[0].id;
  const make = (name, extra = {}) => { const result = addEntry(data, { worldId: world, type: 'city', name, ...extra }); data = result.data; return result.entry.id; };
  const city = make('Город');
  const house = make('Дом', { parentId: city });
  const room = make('Комната', { parentId: house });
  const shelved = archiveEntries(data, [house], true);
  assert.equal(shelved.count, 2);
  const stored = normalizeWorlds(JSON.parse(JSON.stringify(shelved.data)));
  assert.deepEqual(stored.entries.map(entry => Boolean(entry.archived)), [false, true, true], 'the mark survives saving');
  assert.equal(stored.entries.find(entry => entry.id === room).parentId, house);
  assert.deepEqual(liveData(stored).entries.map(entry => entry.id), [city]);
  assert.deepEqual(activeEntries(stored, { worlds: { [world]: true } }).map(entry => entry.id), [city]);
  const alone = archiveEntries(data, [house], true, { withInside: false }).data;
  assert.equal(liveData(alone).entries.find(entry => entry.id === room).parentId, city, 'shows under the nearest holder');
  assert.equal(alone.entries.find(entry => entry.id === room).parentId, house, 'the data keeps the real holder');
  const back = archiveEntries(stored, [house], false).data;
  assert.equal(back.entries.filter(entry => entry.archived).length, 0);
});

test('a record in the Archive goes by the term, with its picture file', async () => {
  let data = addWorld(emptyWorlds(), { name: 'Первый' }).data;
  const made = addEntry(data, { worldId: data.worlds[0].id, type: 'city', name: 'Город' });
  data = updateEntry(made.data, made.entry.id, { image: 'user/images/a.webp' }).data;
  data = archiveEntries(data, [made.entry.id], true).data;
  const encyclopedia = { status: 'ready', data, load: async () => {}, apply(fn) { const result = fn(this.data); this.data = result.data ?? result; } };
  const settings = { archive: markWarned(tickArchive(changeArchive({}, { days: 5 }), [made.entry.id], NOW).settings, [made.entry.id], NOW) };
  const forgotten = [];
  const done = await runArchive({
    library: { get: () => emptyLibrary() }, encyclopedia, settings: () => settings, save() {}, show: async () => {}, wipe: {}, removeCards: async () => 0,
    currentPersona: () => '', forgetImages: async paths => forgotten.push(...paths), now: () => NOW + 30 * DAY,
  });
  assert.equal(done.removed, 1);
  assert.equal(encyclopedia.data.entries.length, 0);
  assert.deepEqual(forgotten, ['user/images/a.webp']);
});

test('the people of a world are pinned too', () => {
  const first = togglePin([], { group: 'cards', type: 'personas' });
  assert.deepEqual(first.pins, [{ group: 'cards', type: 'personas' }]);
  assert.equal(togglePin(first.pins, { group: 'cards', type: 'personas' }).pinned, false);
  assert.throws(() => togglePin([], { group: 'cards', type: 'all' }), RangeError);
  assert.equal(pinButtons(first.pins)[0].title, 'Энциклопедия: Персоны');
});
