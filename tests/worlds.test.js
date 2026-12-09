import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ENTRY_TYPES, addEdge, addEntry, addLink, addMember, addWorld, childrenOf, clansOfCard, edgeDays, emptyWorlds, entriesFromLibrary,
  entriesOfWorld, entryTokens, essenceOf, kinOfEntry, linksOf, membersOf, normalizeWorlds, pathOf, removeEntry, removeLink, removeMember,
  moveEntries, removeWorld, searchEntries, updateEdge, updateEntry, updateWorld,
} from '../src/core/worlds.js';
import { addFolder, addLocation, emptyLibrary } from '../src/core/location-library.js';

function twoWorlds() {
  let data = emptyWorlds();
  const mine = addWorld(data, { name: 'Тарантрис', kind: 'original' });
  const fandom = addWorld(mine.data, { name: 'Токийские мстители', kind: 'fandom' });
  return { data: fandom.data, mine: mine.world, fandom: fandom.world };
}

test('every card starts with the essence section («Суть»), even when none was given', () => {
  const { data, mine } = twoWorlds();
  const made = addEntry(data, { worldId: mine.id, type: 'city', name: 'Мизарис' });
  const [first] = made.entry.sections;
  assert.equal(first.kind, 'essence');
  assert.equal(first.title, 'Базовая информация');
  assert.equal(first.when, 'mention', 'the essence goes out when the card is merely mentioned');
  assert.equal(made.entry.sections.length, 1);
  const withText = addEntry(made.data, { worldId: mine.id, name: 'Акула', type: 'fauna', essence: 'Хищник рифа.', sections: [{ title: 'Повадки', text: 'Охотится ночью.', when: 'scene' }] });
  assert.equal(withText.entry.sections[0].kind, 'essence');
  assert.equal(withText.entry.sections[0].text, 'Хищник рифа.');
  assert.equal(withText.entry.sections[1].when, 'scene');
});

test('there is only one essence and it cannot be turned into a text section', () => {
  const { data, mine } = twoWorlds();
  const { entry, data: next } = addEntry(data, { worldId: mine.id, name: 'Кара-Дранал', sections: [{ kind: 'essence', text: 'a' }, { kind: 'essence', text: 'b' }, { kind: 'text', title: 'История', text: 'c', when: 'bogus' }] });
  assert.equal(entry.sections.filter(section => section.kind === 'essence').length, 1);
  assert.equal(entry.sections[1].when, 'near', 'an unknown rule falls back to the default one');
  const changed = updateEntry(next, entry.id, { essence: 'Новая суть' });
  assert.equal(essenceOf(changed.entry).text, 'Новая суть');
});

test('worlds are the top level: a card belongs to exactly one world and a parent must be from the same world', () => {
  const { data, mine, fandom } = twoWorlds();
  const country = addEntry(data, { worldId: mine.id, type: 'country', name: 'Палдиум' });
  assert.throws(() => addEntry(country.data, { worldId: fandom.id, name: 'Бар', parentId: country.entry.id }), /Родитель/);
  assert.throws(() => addEntry(country.data, { worldId: 'nope', name: 'Бар' }), /Сначала выберите мир/);
  assert.throws(() => addEntry(country.data, { worldId: mine.id, name: '   ' }), /название/);
  assert.equal(entriesOfWorld(country.data, mine.id).length, 1);
  assert.equal(entriesOfWorld(country.data, fandom.id).length, 0);
});

test('nesting is geography; a card cannot enter itself or its own descendant', () => {
  const { data, mine } = twoWorlds();
  const a = addEntry(data, { worldId: mine.id, type: 'country', name: 'Палдиум' });
  const b = addEntry(a.data, { worldId: mine.id, type: 'city', name: 'Столица', parentId: a.entry.id });
  const c = addEntry(b.data, { worldId: mine.id, type: 'district', name: 'Порт', parentId: b.entry.id });
  assert.deepEqual(pathOf(c.data, c.entry.id).map(entry => entry.name), ['Палдиум', 'Столица', 'Порт']);
  assert.deepEqual(childrenOf(c.data, a.entry.id).map(entry => entry.name), ['Столица']);
  assert.throws(() => updateEntry(c.data, a.entry.id, { parentId: c.entry.id }), /в саму себя/);
  assert.throws(() => updateEntry(c.data, a.entry.id, { parentId: a.entry.id }), /в саму себя/);
});

test('removing a card lifts its children one level and cleans links, members, roads and pins', () => {
  const { data, mine } = twoWorlds();
  const country = addEntry(data, { worldId: mine.id, type: 'country', name: 'Палдиум' });
  const city = addEntry(country.data, { worldId: mine.id, type: 'city', name: 'Столица', parentId: country.entry.id });
  const port = addEntry(city.data, { worldId: mine.id, type: 'district', name: 'Порт', parentId: city.entry.id });
  const road = addEdge(port.data, { fromId: city.entry.id, toId: port.entry.id, km: 3 });
  let next = addLink(road.data, city.entry.id, port.entry.id, 'входит в');
  next = addMember(next, city.entry.id, { name: 'Старый Бен' });
  next.maps = [{ id: 'm', worldId: mine.id, image: 'x.png', pixelsPerGrid: 256, size: { cols: 10, rows: 10 }, pins: [{ entryId: city.entry.id, x: 1, y: 2 }, { entryId: port.entry.id, x: 3, y: 4 }] }];
  const after = removeEntry(next, city.entry.id);
  assert.equal(after.entries.find(entry => entry.id === port.entry.id).parentId, country.entry.id, 'the district steps up to the country');
  assert.equal(after.links.length, 0);
  assert.equal(after.members.length, 0);
  assert.equal(after.edges.length, 0);
  assert.deepEqual(after.maps[0].pins.map(pin => pin.entryId), [port.entry.id]);
  assert.equal(next.entries.length, 3, 'the input is not mutated');
});

test('removing a world removes everything inside it and nothing else', () => {
  const { data, mine, fandom } = twoWorlds();
  const a = addEntry(data, { worldId: mine.id, name: 'Палдиум', type: 'country' });
  const b = addEntry(a.data, { worldId: fandom.id, name: 'Роппонги', type: 'district' });
  const gone = removeWorld(b.data, mine.id);
  assert.deepEqual(gone.worlds.map(world => world.id), [fandom.id]);
  assert.deepEqual(gone.entries.map(entry => entry.name), ['Роппонги']);
});

test('links are directed, unique, never to itself, and found from both ends', () => {
  const { data, mine } = twoWorlds();
  const a = addEntry(data, { worldId: mine.id, name: 'Мизарис', type: 'city' });
  const b = addEntry(a.data, { worldId: mine.id, name: 'Палдиум', type: 'country' });
  let next = addLink(b.data, a.entry.id, b.entry.id, 'входит в');
  next = addLink(next, a.entry.id, b.entry.id, 'входит в');
  assert.equal(next.links.length, 1);
  assert.throws(() => addLink(next, a.entry.id, a.entry.id, 'x'), /саму с собой/);
  assert.deepEqual(linksOf(next, b.entry.id), [{ entryId: a.entry.id, rel: 'входит в', direction: 'in' }]);
  assert.equal(removeLink(next, a.entry.id, b.entry.id).links.length, 0);
});

test('a clan holds character cards and plain names; one person can sit in many clans', () => {
  const { data, mine } = twoWorlds();
  const one = addEntry(data, { worldId: mine.id, name: 'Дом Мизарис', type: 'clan' });
  const two = addEntry(one.data, { worldId: mine.id, name: 'Дом Вестар', type: 'clan' });
  let next = addMember(two.data, one.entry.id, { cardId: 'card:ran', role: 'наследник', branch: 'старшая' });
  next = addMember(next, one.entry.id, { cardId: 'card:ran' });
  next = addMember(next, two.entry.id, { cardId: 'card:ran', role: 'супруг' });
  next = addMember(next, two.entry.id, { name: 'Безымянный стражник' });
  assert.equal(membersOf(next, one.entry.id).length, 1, 'the same card is not added twice');
  assert.deepEqual(clansOfCard(next, 'card:ran').map(entry => entry.name).sort(), ['Дом Вестар', 'Дом Мизарис']);
  assert.throws(() => addMember(next, one.entry.id, {}), /карточка или имя/i);
  assert.equal(removeMember(next, two.entry.id, { name: 'Безымянный стражник' }).members.length, 2);
});

test('roads connect two cards of one world and keep days by transport, with days derived from km otherwise', () => {
  const { data, mine, fandom } = twoWorlds();
  const a = addEntry(data, { worldId: mine.id, name: 'Мизарис', type: 'city' });
  const b = addEntry(a.data, { worldId: mine.id, name: 'Палдиум', type: 'city' });
  const other = addEntry(b.data, { worldId: fandom.id, name: 'Токио', type: 'city' });
  assert.throws(() => addEdge(other.data, { fromId: a.entry.id, toId: other.entry.id, km: 5 }), /разные миры/);
  assert.throws(() => addEdge(other.data, { fromId: a.entry.id, toId: a.entry.id }), /в другое место/);
  const road = addEdge(other.data, { fromId: a.entry.id, toId: b.entry.id, km: 240, days: { horse: 3, foot: 'abc' }, mult: { rain: 1.5, bad: 'x' }, hazards: ['разбойники', 'разбойники'], kind: 'weird' });
  assert.equal(road.edge.kind, 'road');
  assert.deepEqual(road.edge.days, { horse: 3 });
  assert.deepEqual(road.edge.mult, { rain: 1.5 });
  assert.deepEqual(road.edge.hazards, ['разбойники']);
  assert.equal(edgeDays(road.edge, 'horse'), 3, 'a number set by hand wins');
  assert.equal(edgeDays(road.edge, 'foot'), 8, '240 km at 30 km/day');
  const fixed = updateEdge(road.data, road.edge.id, { km: 300, source: 'map' });
  assert.equal(fixed.edge.source, 'map');
  assert.equal(edgeDays(fixed.edge, 'foot'), 10);
});

test('moving a card to another world drops its parent, children links and roads', () => {
  const { data, mine, fandom } = twoWorlds();
  const a = addEntry(data, { worldId: mine.id, name: 'Страна', type: 'country' });
  const b = addEntry(a.data, { worldId: mine.id, name: 'Город', type: 'city', parentId: a.entry.id });
  const c = addEntry(b.data, { worldId: mine.id, name: 'Деревня', type: 'village', parentId: b.entry.id });
  let next = addEdge(c.data, { fromId: b.entry.id, toId: c.entry.id }).data;
  next = updateEntry(next, b.entry.id, { worldId: fandom.id }).data;
  const moved = next.entries.find(entry => entry.id === b.entry.id);
  assert.equal(moved.worldId, fandom.id);
  assert.equal(moved.parentId, undefined);
  assert.equal(next.entries.find(entry => entry.id === c.entry.id).parentId, undefined);
  assert.equal(next.edges.length, 0);
});

test('search finds by name first, then aliases, then the essence line, and narrows by world and type', () => {
  const { data, mine, fandom } = twoWorlds();
  let next = addEntry(data, { worldId: mine.id, name: 'Акулий риф', type: 'region', essence: 'Тёплый риф.' }).data;
  next = addEntry(next, { worldId: mine.id, name: 'Акула', type: 'fauna', essence: 'Хищник.' }).data;
  next = addEntry(next, { worldId: mine.id, name: 'Хищная лоза', type: 'flora', aliases: ['акулья лоза'], essence: 'Душит добычу.' }).data;
  next = addEntry(next, { worldId: fandom.id, name: 'Бар «Хаос»', type: 'object', essence: 'В нём иногда видели акулу.' }).data;
  const found = searchEntries(next, 'акул').map(entry => entry.name);
  assert.deepEqual(found.slice(0, 2), ['Акула', 'Акулий риф'], 'a name that starts with the query beats an alias match');
  assert.deepEqual(found.slice(2), ['Хищная лоза', 'Бар «Хаос»'], 'alias match, then the essence line');
  assert.deepEqual(searchEntries(next, 'акул', { worldIds: [mine.id], type: 'fauna' }).map(entry => entry.name), ['Акула']);
  assert.equal(searchEntries(next, '').length, 4, 'an empty query lists everything');
});

test('normalize survives garbage: broken cards, links to nowhere, loops, unknown types', () => {
  const messy = {
    worlds: [{ id: 'w', name: 'Мир', kind: 'weird' }, { id: 'w', name: 'Дубль' }, { name: 'Без id' }],
    entries: [
      { id: 'a', worldId: 'w', name: 'А', type: 'nonsense', parentId: 'b', sections: [{ text: 'без сути' }] },
      { id: 'b', worldId: 'w', name: 'Б', parentId: 'b' },
      { id: 'c', worldId: 'ghost', name: 'В чужом мире' },
      { id: 'a', worldId: 'w', name: 'Повтор' },
      { worldId: 'w', name: 'Без id' },
    ],
    links: [{ fromId: 'a', toId: 'b', rel: 'x' }, { fromId: 'a', toId: 'a' }, { fromId: 'a', toId: 'zzz' }],
    members: [{ clanId: 'a', name: 'Кто-то' }, { clanId: 'a' }, { clanId: 'zzz', name: 'Никто' }],
    edges: [{ id: 'e', worldId: 'w', fromId: 'a', toId: 'b', km: '12', days: { foot: 2 } }, { id: 'e2', worldId: 'w', fromId: 'a', toId: 'zzz' }],
    maps: [{ id: 'm', worldId: 'w', image: 'm.png', pins: [{ entryId: 'a', x: 1, y: 2 }, { entryId: 'zzz', x: 3, y: 4 }] }],
  };
  const data = normalizeWorlds(messy);
  assert.equal(data.worlds.length, 1);
  assert.equal(data.worlds[0].kind, 'fandom');
  assert.deepEqual(data.entries.map(entry => entry.id), ['a', 'b']);
  assert.equal(data.entries[0].type, 'object', 'an unknown type falls back');
  assert.equal(data.entries[0].sections[0].kind, 'essence', 'the essence is created');
  assert.equal(data.entries[0].sections[1].text, 'без сути');
  assert.equal(data.entries[1].parentId, undefined, 'a card cannot be its own parent');
  assert.deepEqual(data.links, [{ fromId: 'a', toId: 'b', rel: 'x' }]);
  assert.equal(data.members.length, 1);
  assert.equal(data.edges.length, 1);
  assert.equal(data.edges[0].km, 12);
  assert.equal(data.maps[0].pins.length, 1);
  assert.deepEqual(normalizeWorlds(null), emptyWorlds());
  assert.deepEqual(normalizeWorlds(data), data, 'normalizing twice changes nothing');
});

test('every card type belongs to a group and the list has no duplicates', () => {
  assert.equal(new Set(ENTRY_TYPES).size, ENTRY_TYPES.length);
  for (const type of ['country', 'city', 'flora', 'fauna', 'race', 'clan', 'organization', 'system', 'event', 'clothing']) assert.ok(ENTRY_TYPES.includes(type), type);
});

test('worlds can be renamed and keep narrators; an empty name is refused', () => {
  const { data, mine } = twoWorlds();
  assert.throws(() => updateWorld(data, mine.id, { name: ' ' }), /название/);
  const changed = updateWorld(data, mine.id, { name: 'Тарантрис v2', narrators: ['narrator:1'] });
  assert.equal(changed.world.name, 'Тарантрис v2');
  assert.deepEqual(changed.world.narrators, ['narrator:1']);
  assert.equal(updateWorld(changed.data, mine.id, { narrators: 'all' }).world.narrators, 'all');
  assert.throws(() => addWorld(emptyWorlds(), { name: '' }), /название/);
});

test('the size badge counts tokens roughly from all sections', () => {
  const { data, mine } = twoWorlds();
  const made = addEntry(data, { worldId: mine.id, name: 'Акула', essence: 'а'.repeat(90), sections: [{ title: 'Повадки', text: 'б'.repeat(300) }] });
  assert.ok(entryTokens(made.entry) >= 130 && entryTokens(made.entry) <= 140);
});

test('the old locations library moves into one world: names, aliases, parents, folder names as tags, first sentence as the essence', () => {
  let library = emptyLibrary();
  const shelf = addFolder(library, { name: 'Токийские мстители' });
  const tokyo = addLocation(shelf.library, { folderId: shelf.folder.id, name: 'Токио', description: 'Огромный город. Здесь живут все.' });
  const bar = addLocation(tokyo.library, { folderId: shelf.folder.id, name: 'Бар «Хаос»', aliases: ['Хаос'], parentId: tokyo.location.id, traits: ['камин'], description: 'Тесный бар.' });
  const { data, worldId, idMap } = entriesFromLibrary(bar.library, { worldName: 'Токийские мстители', kind: 'fandom' });
  assert.equal(data.worlds.length, 1);
  assert.equal(data.entries.length, 2);
  const newBar = data.entries.find(entry => entry.id === idMap.get(bar.location.id));
  const newTokyo = data.entries.find(entry => entry.id === idMap.get(tokyo.location.id));
  assert.equal(newBar.worldId, worldId);
  assert.equal(newBar.parentId, newTokyo.id);
  assert.deepEqual(newBar.aliases, ['Хаос']);
  assert.deepEqual(newBar.tags, ['Токийские мстители', 'камин']);
  assert.equal(essenceOf(newTokyo).text, 'Огромный город.');
  assert.equal(newTokyo.sections[1].text, 'Огромный город. Здесь живут все.');
  assert.equal(newBar.sections.length, 1, 'a one-sentence description is only the essence');
  assert.deepEqual(normalizeWorlds(data), data, 'the migrated document is valid as is');
});

test('declensions are kept per word, only words with something written are stored, and they follow the name', () => {
  const { data, mine } = twoWorlds();
  const made = addEntry(data, { worldId: mine.id, type: 'city', name: 'Аспенвич', aliases: ['Академический город'] });
  assert.equal(made.entry.words, undefined, 'nothing written: nothing stored');
  const forms = { word: 'Аспенвич', same: false, gen: 'Аспенвича', dat: 'Аспенвичу', acc: 'Аспенвич', ins: 'Аспенвичем', pre: 'Аспенвиче' };
  const filled = updateEntry(made.data, made.entry.id, { words: [forms, { word: 'Академический город', same: true }, { word: 'Лишнее', same: true }] });
  assert.deepEqual(filled.entry.words.map(word => word.word), ['Аспенвич', 'Академический город'], 'a word that is not in the name or nicknames is dropped');
  assert.equal(filled.entry.words[0].ins, 'Аспенвичем');
  const renamed = updateEntry(filled.data, made.entry.id, { name: 'Аспенвич Новый' });
  assert.equal(renamed.entry.words[0].gen, 'Аспенвича', 'forms of the words that stayed are kept');
  const gone = updateEntry(renamed.data, made.entry.id, { name: 'Другой', aliases: [] });
  assert.equal(gone.entry.words, undefined);
  assert.equal(normalizeWorlds(JSON.parse(JSON.stringify(filled.data))).entries[0].words.length, 2, 'survives a save and load');
});

test('the language mark: English only when told so, and it can be taken off', () => {
  const { data, mine } = twoWorlds();
  const made = addEntry(data, { worldId: mine.id, name: 'Мизарис', lang: 'en' });
  assert.equal(made.entry.lang, 'en');
  assert.equal(updateEntry(made.data, made.entry.id, { lang: 'ru' }).entry.lang, undefined);
  assert.equal(normalizeWorlds(JSON.parse(JSON.stringify(made.data))).entries[0].lang, 'en');
  assert.equal(addEntry(data, { worldId: mine.id, name: 'X', lang: 'de' }).entry.lang, undefined);
});

test('moving a card to another world takes what is inside along; ties to what stays behind and pins on the old map are dropped', () => {
  const { data, mine, fandom } = twoWorlds();
  const a = addEntry(data, { worldId: mine.id, name: 'Дом', type: 'room' });
  const b = addEntry(a.data, { worldId: mine.id, name: 'Коридор', type: 'room', parentId: a.entry.id });
  const c = addEntry(b.data, { worldId: mine.id, name: 'Ванная', type: 'room', parentId: a.entry.id });
  const d = addEntry(c.data, { worldId: mine.id, name: 'Город', type: 'city' });
  let next = addEdge(d.data, { fromId: b.entry.id, toId: c.entry.id }).data;
  next = addEdge(next, { fromId: a.entry.id, toId: d.entry.id }).data;
  next = addLink(next, b.entry.id, c.entry.id, 'рядом');
  next = addLink(next, b.entry.id, d.entry.id, 'в городе');
  next.maps = [{ id: 'm', worldId: mine.id, image: 'x.png', pixelsPerGrid: 256, size: { cols: 10, rows: 10 }, pins: [{ entryId: b.entry.id, x: 1, y: 2 }, { entryId: d.entry.id, x: 3, y: 4 }] }];
  const result = moveEntries(next, a.entry.id, fandom.id);
  assert.equal(result.moved, 3);
  const by = id => result.data.entries.find(entry => entry.id === id);
  assert.deepEqual([a, b, c].map(item => by(item.entry.id).worldId), [fandom.id, fandom.id, fandom.id]);
  assert.equal(by(d.entry.id).worldId, mine.id);
  assert.equal(by(b.entry.id).parentId, a.entry.id, 'the tree inside stays');
  assert.equal(by(a.entry.id).parentId, undefined);
  assert.equal(result.data.edges.length, 1);
  assert.equal(result.data.edges[0].worldId, fandom.id, 'a road inside the moved group goes with it');
  assert.deepEqual(result.data.links.map(link => link.rel), ['рядом']);
  assert.deepEqual(result.data.maps[0].pins.map(pin => pin.entryId), [d.entry.id]);
  // without the inside: the children step up and stay
  const alone = moveEntries(next, a.entry.id, fandom.id, { withInside: false });
  assert.equal(alone.moved, 1);
  assert.equal(alone.data.entries.find(entry => entry.id === b.entry.id).worldId, mine.id);
  assert.equal(alone.data.entries.find(entry => entry.id === b.entry.id).parentId, undefined);
  assert.equal(moveEntries(next, a.entry.id, mine.id).moved, 0);
  assert.throws(() => moveEntries(next, a.entry.id, 'nope'), /Мир не найден/);
});

test('a world is renamed with updateWorld; an empty name is refused', () => {
  const { data, mine } = twoWorlds();
  assert.equal(updateWorld(data, mine.id, { name: '  Тарантрис-2 ' }).world.name, 'Тарантрис-2');
  assert.throws(() => updateWorld(data, mine.id, { name: '   ' }), /название/);
});

test('related species: a variant points at its base species, loops and other worlds are refused, moving and removing keep the rest in order', () => {
  const { data, mine, fandom } = twoWorlds();
  const hare = addEntry(data, { worldId: mine.id, type: 'fauna', name: 'Заяц' });
  const white = addEntry(hare.data, { worldId: mine.id, type: 'fauna', name: 'Заяц-беляк', kinOf: hare.entry.id });
  const sand = addEntry(white.data, { worldId: mine.id, type: 'fauna', name: 'Пустынный заяц' });
  let next = updateEntry(sand.data, sand.entry.id, { kinOf: hare.entry.id }).data;
  const kin = kinOfEntry(next, white.entry.id);
  assert.equal(kin.base.name, 'Заяц');
  assert.deepEqual(kin.siblings.map(item => item.name), ['Пустынный заяц']);
  assert.deepEqual(kinOfEntry(next, hare.entry.id).variants.map(item => item.name), ['Заяц-беляк', 'Пустынный заяц']);
  assert.throws(() => updateEntry(next, hare.entry.id, { kinOf: white.entry.id }), /самого себя/, 'a base cannot be a variant of its own variant');
  const other = addEntry(next, { worldId: fandom.id, type: 'fauna', name: 'Кролик' });
  assert.throws(() => updateEntry(other.data, white.entry.id, { kinOf: other.entry.id }), /другом мире/);
  // moving only the base leaves its variants without a base; moving all of them together keeps the tie
  const alone = moveEntries(next, hare.entry.id, fandom.id).data;
  assert.equal(alone.entries.find(item => item.id === white.entry.id).kinOf, undefined);
  next = updateEntry(next, white.entry.id, { kinOf: '' }).data;
  assert.equal(next.entries.find(item => item.id === white.entry.id).kinOf, undefined);
  // removing the base: the variants become species of their own
  const gone = removeEntry(updateEntry(next, white.entry.id, { kinOf: hare.entry.id }).data, hare.entry.id);
  assert.equal(gone.entries.find(item => item.id === white.entry.id).kinOf, undefined);
});

test('a road keeps the line drawn on a map; the line goes when the map goes or the road moves to another world', async () => {
  const { addMap, removeMap, writeRoadKm, clearRoadLine } = await import('../src/core/worlds-maps.js');
  const { data, mine, fandom } = twoWorlds();
  const a = addEntry(data, { worldId: mine.id, name: 'Аспенвич', type: 'city' });
  const b = addEntry(a.data, { worldId: mine.id, name: 'Морталия', type: 'city' });
  const map = addMap(b.data, { worldId: mine.id, name: 'Мир', image: 'x.png', width: 1000, height: 1000 });
  const points = [{ x: 10, y: 10 }, { x: 10, y: 90 }, { x: 90, y: 90 }];
  const made = writeRoadKm(map.data, a.entry.id, b.entry.id, 160, { kind: 'pass', mapId: map.map.id, points });
  const road = made.data.edges[0];
  assert.equal(road.kind, 'pass');
  assert.deepEqual(road.path, { mapId: map.map.id, points });
  // written again without a line: the line stays; a new line replaces it
  assert.deepEqual(writeRoadKm(made.data, a.entry.id, b.entry.id, 170).data.edges[0].path.points, points);
  assert.equal(clearRoadLine(made.data, road.id).edges[0].path, undefined);
  assert.equal(removeMap(made.data, map.map.id).edges[0].path, undefined, 'no map, no line');
  const moved = moveEntries(made.data, a.entry.id, fandom.id, { withInside: true });
  assert.equal(moved.data.edges.length, 0, 'a road to a card left behind is dropped');
});
