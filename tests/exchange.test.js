import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addEdge, addEntry, addLink, addMember, addWorld, emptyWorlds, updateEntry, updateWorld } from '../src/core/worlds.js';
import { addLibraryCharacter, emptyLibrary } from '../src/core/location-library.js';
import { packWorld, picturePaths, readWorldFile, unpackWorld } from '../src/integration/worlds-file.js';
import { createExchange } from '../src/integration/exchange.js';
import { createEncyclopedia } from '../src/integration/encyclopedia.js';
import { createWorldsStore } from '../src/integration/worlds-store.js';
import { draftFromPersonaNote } from '../src/integration/character-import.js';

function build() {
  let data = addWorld(emptyWorlds(), { name: 'Порт', kind: 'original' }).data;
  const worldId = data.worlds[0].id;
  data = updateWorld(data, worldId, { au: { world: 'Магии нет.' }, image: 'user/images/kulisy-library/world.png' }).data;
  const add = spec => { const made = addEntry(data, { worldId, ...spec }); data = made.data; return made.entry; };
  const city = add({ type: 'city', name: 'Гавань', essence: 'Порт.', image: 'user/images/kulisy-library/city.png' });
  const clan = add({ type: 'clan', name: 'Дом Соль', sections: [{ kind: 'essence', text: 'Род.' }, { kind: 'text', title: 'Тайна', text: 'Долги.', when: 'secret', knows: ['Лео'] }] });
  data = addLink(data, clan.id, city.id, 'правит');
  data = addEdge(data, { fromId: city.id, toId: clan.id, km: 3 }).data;
  let library = addLibraryCharacter(emptyLibrary(), { name: 'Лео', worldId, sections: [{ title: 'Voice', text: 'Тихий.' }] }).library;
  const card = library.characters[0];
  data = addMember(data, clan.id, { cardId: card.id, role: 'глава' });
  return { data, library, worldId, city, clan, card };
}

test('a whole world goes into a file and comes back as a new world with new ids, everything tied as it was', () => {
  const { data, library, worldId, clan } = build();
  const pack = readWorldFile(JSON.stringify(packWorld(data, library, worldId)));
  assert.deepEqual(picturePaths(pack).sort(), ['user/images/kulisy-library/city.png', 'user/images/kulisy-library/world.png']);
  const done = unpackWorld(data, library, pack, { paths: new Map([['user/images/kulisy-library/city.png', 'user/images/new.png'], ['user/images/kulisy-library/world.png', '']]) });
  assert.equal(done.world.name, 'Порт (2)');
  assert.equal(done.world.image, undefined);
  assert.deepEqual(done.world.au.world, 'Магии нет.');
  assert.equal(done.entries, 2);
  assert.equal(done.cards, 1);
  const mine = done.data.entries.filter(entry => entry.worldId === done.world.id);
  const city = mine.find(entry => entry.name === 'Гавань');
  const house = mine.find(entry => entry.name === 'Дом Соль');
  assert.notEqual(house.id, clan.id);
  assert.equal(city.image, 'user/images/new.png');
  assert.deepEqual(house.sections[1].knows, ['Лео']);
  assert.ok(done.data.links.some(link => link.fromId === house.id && link.toId === city.id && link.rel === 'правит'));
  assert.ok(done.data.edges.some(edge => edge.worldId === done.world.id && edge.fromId === city.id && edge.km === 3));
  const copy = done.library.characters.find(card => card.worldId === done.world.id);
  assert.ok(done.data.members.some(member => member.clanId === house.id && member.cardId === copy.id));
  assert.equal(done.data.entries.filter(entry => entry.worldId === worldId).length, 2, 'the old world is untouched');
  assert.throws(() => readWorldFile('{"a":1}'), /не файл мира/);
});

function harness() {
  const files = new Map();
  const fetchImpl = async (url, options = {}) => {
    if (url === '/api/files/upload') { const { name, data } = JSON.parse(options.body); files.set(name, Buffer.from(data, 'base64').toString('utf8')); return { ok: true, status: 200 }; }
    const name = String(url).replace('/user/files/', '');
    return files.has(name) ? { ok: true, status: 200, text: async () => files.get(name) } : { ok: false, status: 404 };
  };
  const ctx = { chatMetadata: {}, saveMetadata: async () => {}, getRequestHeaders: () => ({}) };
  let books = emptyLibrary();
  const library = { get: () => books, set: next => { books = next; } };
  const encyclopedia = createEncyclopedia({ store: createWorldsStore({ context: ctx, fetchImpl, setTimer: fn => { fn(); return 1; } }), context: () => ctx, onChange() {}, library, settings: () => ({}), saveSettings() {} });
  const news = [];
  const exchange = createExchange({ encyclopedia, library, context: () => ctx, upload: async () => 'user/images/x.png', imageUrl: path => `/${path}`, fetchImpl, onNews: text => news.push(text) });
  return { files, encyclopedia, library, exchange, news };
}

const tool = fileURLToPath(new URL('../tools/zk.mjs', import.meta.url));

test('the inbox: what an AI sends is added at once, a change of a card waits for the word of the person, and the file empties', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'zk-'));
  try {
    mkdirSync(join(dir, 'user', 'files'), { recursive: true });
    const notes = join(dir, 'notes');
    mkdirSync(join(notes, 'Персоны'), { recursive: true });
    writeFileSync(join(notes, 'Гавань.md'), '---\nтип: город\nкратко: "Порт."\n---\n## Положение и дорога\nУ моря.\n');
    writeFileSync(join(notes, 'Лео.md'), '---\naliases: []\n---\n### Voice\nТихий.\n');
    writeFileSync(join(notes, 'Персоны', 'Тёру.md'), '### Visual\nВысокая.\n');
    const run = (...args) => execFileSync(process.execPath, [tool, ...args, '--data', dir], { encoding: 'utf8', stdio: 'pipe' });
    run('send', notes, '--world', 'Новый мир');

    const h = harness();
    const take = () => h.files.set('zakulisie-inbox.md', readFileSync(join(dir, 'user', 'files', 'zakulisie-inbox.md'), 'utf8'));
    take();
    const first = await h.exchange.check();
    assert.equal(first.added.length, 3);
    assert.deepEqual(first.worlds, ['Новый мир']);
    assert.deepEqual(h.library.get().characters.map(card => [card.name, Boolean(card.persona)]).sort(), [['Лео', false], ['Тёру', true]]);
    assert.doesNotMatch(h.files.get('zakulisie-inbox.md'), /=== ФАЙЛ/);
    assert.equal(h.news.length, 1);

    // the AI reads the world and sends a change
    writeFileSync(join(dir, 'user', 'files', 'zakulisie-worlds.json'), h.files.get('zakulisie-worlds.json'));
    writeFileSync(join(dir, 'settings.json'), JSON.stringify({ extension_settings: { kulisy: { locationLibrary: h.library.get() } } }));
    assert.match(run('worlds'), /Новый мир — записей: 1, персонажей: 1, персон: 1/);
    assert.match(run('card', 'новый мир', 'Гавань'), /У моря\./);
    const whole = join(dir, 'world.md');
    run('read', 'Новый мир', '--out', whole);
    for (const part of [/У моря\./, /### Голос\nТихий\./, /Высокая\./]) assert.match(readFileSync(whole, 'utf8'), part);
    writeFileSync(join(notes, 'Гавань.md'), '---\nтип: город\nкратко: "Порт на юге."\n---\n');
    writeFileSync(join(notes, 'Лео.md'), '### Relationships\n- **Тёру:** дружат.\n');
    run('send', join(notes, 'Гавань.md'), join(notes, 'Лео.md'), '--world', 'Новый мир');
    take();
    const second = await h.exchange.check();
    assert.equal(second.added.length, 0);
    assert.equal(h.exchange.pending.length, 2);
    assert.equal(h.encyclopedia.data.entries[0].sections[0].text, 'Порт.', 'nothing is changed before the word');
    const result = await h.exchange.decide(new Set(h.exchange.pending.flatMap(item => item.changes.map(change => change.id))));
    assert.equal(result.failed.length, 0);
    assert.equal(h.encyclopedia.data.entries[0].sections[0].text, 'Порт на юге.');
    const leo = h.library.get().characters.find(card => card.name === 'Лео');
    assert.equal(leo.sections.length, 2, 'the other section stays');
    assert.equal(h.exchange.pending.length, 0);
    assert.doesNotMatch(h.files.get('zakulisie-inbox.md'), /=== ФАЙЛ/);

    // a note with an error is not sent at all
    writeFileSync(join(notes, 'Плохо.md'), '---\nтип: планета\nкратко: "x"\n---\n');
    assert.throws(() => run('send', join(notes, 'Плохо.md'), '--world', 'Новый мир'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a persona note that starts with a section is named by its file', () => {
  assert.equal(draftFromPersonaNote('П/Тёру.md', '### Visual\nВысокая.\n').name, 'Тёру');
  assert.equal(draftFromPersonaNote('П/файл.md', 'Тёру Сато\n### Visual\nВысокая.\n').name, 'Тёру Сато');
});

test('the file of a world saved and loaded through the exchange', async () => {
  const h = harness();
  await h.encyclopedia.load();
  const { data, library, worldId } = build();
  h.encyclopedia.apply(() => data);
  h.library.set(library);
  const saved = await h.exchange.saveWorld(worldId, { pictures: false });
  const done = await h.exchange.loadWorld(saved.text);
  assert.equal(done.entries, 2);
  assert.equal(done.lost, 2, 'pictures that are neither in the file nor on this computer are dropped');
  assert.equal(h.encyclopedia.data.worlds.length, 2);
});
