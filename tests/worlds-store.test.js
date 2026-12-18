import test from 'node:test';
import assert from 'node:assert/strict';
import { addEntry, addWorld, emptyWorlds, entriesOfWorld } from '../src/core/worlds.js';
import { WORLDS_BACKUP_FILE, WORLDS_BROKEN_FILE, WORLDS_FILE, createWorldsStore, toBase64 } from '../src/integration/worlds-store.js';

/** A tiny stand-in for SillyTavern's user-files API. */
function fakeServer() {
  const files = new Map();
  const calls = [];
  async function fetchImpl(url, options = {}) {
    calls.push(url);
    if (url === '/api/files/upload') {
      const { name, data } = JSON.parse(options.body);
      if (!/^[a-zA-Z0-9_\-.]+$/.test(name)) return { ok: false, status: 400 };
      files.set(name, Buffer.from(data, 'base64').toString('utf8'));
      return { ok: true, status: 200 };
    }
    const name = String(url).replace('/user/files/', '');
    if (!files.has(name)) return { ok: false, status: 404, text: async () => 'Not found' };
    return { ok: true, status: 200, text: async () => files.get(name) };
  }
  return { files, calls, fetchImpl };
}

const context = { getRequestHeaders: () => ({ 'Content-Type': 'application/json' }) };
const make = (server, extra = {}) => createWorldsStore({ context, fetchImpl: server.fetchImpl, ...extra });

function sample() {
  const w = addWorld(emptyWorlds(), { name: 'Тарантрис', kind: 'original' });
  const e = addEntry(w.data, { worldId: w.world.id, type: 'city', name: 'Мизарис', essence: 'Портовый город.' });
  return { data: e.data, world: w.world, entry: e.entry };
}

test('Cyrillic survives the trip to base64 and back', () => {
  const text = JSON.stringify({ name: 'Тарантрис', emoji: '🌊' });
  assert.equal(Buffer.from(toBase64(text), 'base64').toString('utf8'), text);
});

test('a missing file is an empty encyclopedia', async () => {
  const server = fakeServer();
  const result = await make(server).load();
  assert.equal(result.status, 'empty');
  assert.equal(result.data.worlds.length, 0);
});

test('what was saved comes back after a reload', async () => {
  const server = fakeServer();
  const { data, entry } = sample();
  await make(server).save(data);
  assert.ok(server.files.has(WORLDS_FILE));
  const loaded = await make(server).load();
  assert.equal(loaded.status, 'ok');
  assert.equal(loaded.data.entries[0].id, entry.id);
  assert.equal(loaded.data.entries[0].name, 'Мизарис');
});

test('the first successful load copies the file to the backup, once per session', async () => {
  const server = fakeServer();
  await make(server).save(sample().data);
  const store = make(server);
  await store.load();
  assert.equal(server.files.get(WORLDS_BACKUP_FILE), server.files.get(WORLDS_FILE));
  server.files.delete(WORLDS_BACKUP_FILE);
  await store.load();
  assert.equal(server.files.has(WORLDS_BACKUP_FILE), false, 'the second load in the same session does not write it again');
});

test('a broken file is not overwritten: it is copied aside and saving is blocked', async () => {
  const server = fakeServer();
  server.files.set(WORLDS_FILE, '{ this is not json');
  const store = make(server);
  const result = await store.load();
  assert.equal(result.status, 'broken');
  assert.equal(server.files.get(WORLDS_BROKEN_FILE), '{ this is not json');
  await assert.rejects(store.save(sample().data), /сохранение остановлено/);
  assert.equal(server.files.get(WORLDS_FILE), '{ this is not json', 'the original is untouched');
  store.allowOverwrite();
  await store.save(sample().data);
  assert.notEqual(server.files.get(WORLDS_FILE), '{ this is not json');
});

test('a server error on loading is an error, not an empty encyclopedia (so nothing gets overwritten with emptiness)', async () => {
  const store = createWorldsStore({ context, fetchImpl: async () => ({ ok: false, status: 500 }) });
  await assert.rejects(store.load(), /HTTP 500/);
});

test('writes go in order and the latest state wins; one failed write does not stop the next', async () => {
  const server = fakeServer();
  let fail = true;
  const inner = server.fetchImpl;
  const store = make({ ...server, fetchImpl: async (url, options) => { if (fail && url === '/api/files/upload') { fail = false; return { ok: false, status: 500 }; } return inner(url, options); } });
  const first = sample();
  const bad = store.save(first.data);
  const second = addEntry(first.data, { worldId: first.world.id, type: 'city', name: 'Кара-Дранал' });
  const good = store.save(second.data);
  await assert.rejects(bad, /не сохранился/);
  await good;
  const loaded = await make(server).load();
  assert.equal(loaded.data.entries.length, 2);
});

test('saveSoon waits, collapses several changes into one write, and flush sends it at once', async () => {
  const server = fakeServer();
  const timers = [];
  const store = make(server, { setTimer: fn => { timers.push(fn); return timers.length; }, clearTimer: id => { timers[id - 1] = null; } });
  const first = sample();
  store.saveSoon(first.data);
  const second = addEntry(first.data, { worldId: first.world.id, type: 'city', name: 'Кара-Дранал' });
  store.saveSoon(second.data);
  assert.equal(server.files.has(WORLDS_FILE), false, 'nothing is written until the pause');
  assert.equal(store.hasPending, true);
  await store.flush();
  assert.equal(store.hasPending, false);
  assert.equal(JSON.parse(server.files.get(WORLDS_FILE)).entries.length, 2);
  assert.equal(timers.filter(Boolean).length, 0, 'the old timer was cancelled');
});

test('speed: 800 cards with several sections each are saved and loaded well under a second', async () => {
  const server = fakeServer();
  let { data, world } = (() => { const w = addWorld(emptyWorlds(), { name: 'Тарантрис', kind: 'original' }); return { data: w.data, world: w.world }; })();
  for (let i = 0; i < 800; i += 1) {
    const made = addEntry(data, {
      worldId: world.id, type: i % 3 ? 'flora' : 'city', name: `Запись ${i}`, essence: 'Короткая суть записи.',
      sections: [1, 2, 3].map(n => ({ title: `Раздел ${n}`, text: 'Длинный текст раздела. '.repeat(40), when: 'near' })),
    });
    data = made.data;
  }
  assert.equal(entriesOfWorld(data, world.id).length, 800);
  const store = make(server);
  const t0 = performance.now();
  await store.save(data);
  const saved = performance.now() - t0;
  const t1 = performance.now();
  const loaded = await make(server).load();
  const read = performance.now() - t1;
  assert.equal(loaded.data.entries.length, 800);
  console.log(`  800 карточек: файл ${(server.files.get(WORLDS_FILE).length / 1024).toFixed(0)} КБ, сохранение ${saved.toFixed(0)} мс, загрузка ${read.toFixed(0)} мс`);
  assert.ok(saved < 1000 && read < 1000);
});

test('the people of the worlds live in the same file: they come back after a reload and survive a save of the encyclopedia', async () => {
  const server = fakeServer();
  const first = make(server);
  await first.load();
  const library = { version: 1, folders: [], locations: [], items: [], characters: [{ id: 'card:1', name: 'Киришима' }] };
  assert.equal(await first.setLibrary(library, { now: true }), true);
  assert.equal(JSON.parse(server.files.get(WORLDS_FILE)).library.characters[0].name, 'Киришима');
  // the encyclopedia is saved on its own afterwards: the people stay in the file
  const { data } = sample();
  await first.save(data);
  assert.equal(JSON.parse(server.files.get(WORLDS_FILE)).library.characters[0].name, 'Киришима');
  assert.equal(JSON.parse(server.files.get(WORLDS_FILE)).entries.length, 1);
  // a new session reads both
  const again = await make(server).load();
  assert.equal(again.library.characters[0].name, 'Киришима');
  assert.equal(again.data.entries.length, 1);
});

test('a change of the people waits for the file to be read, and never goes over a file that cannot be read', async () => {
  const server = fakeServer();
  const early = make(server);
  assert.equal(early.setLibrary({ folders: [] }), false, 'nothing is written before the file was read');
  assert.equal(server.files.has(WORLDS_FILE), false);
  const server2 = fakeServer();
  server2.files.set(WORLDS_FILE, '{ not json');
  const store = make(server2);
  assert.equal((await store.load()).status, 'broken');
  assert.equal(await store.setLibrary({ folders: [] }, { now: true }), false);
  assert.equal(server2.files.get(WORLDS_FILE), '{ not json');
});

test('a later read of the encyclopedia does not roll the people back to what the file held', async () => {
  const server = fakeServer();
  const store = make(server);
  await store.load();
  await store.setLibrary({ folders: [], characters: [{ id: 'card:1', name: 'Новая' }] }, { now: true });
  await store.setLibrary({ folders: [], characters: [{ id: 'card:1', name: 'Правка' }] }, { now: true });
  const reread = await store.load();
  assert.equal(reread.library.characters[0].name, 'Правка');
});
