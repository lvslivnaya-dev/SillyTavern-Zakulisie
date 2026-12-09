import test from 'node:test';
import assert from 'node:assert/strict';
import { addFolder, addLocation, emptyLibrary } from '../src/core/location-library.js';
import { addWorld, emptyWorlds } from '../src/core/worlds.js';
import { createWorldsStore, WORLDS_FILE } from '../src/integration/worlds-store.js';
import { migrateLocations } from '../src/integration/worlds-migrate.js';

function server() {
  const files = new Map();
  return { files, fetchImpl: async (url, options = {}) => {
    if (url === '/api/files/upload') { const { name, data } = JSON.parse(options.body); files.set(name, Buffer.from(data, 'base64').toString('utf8')); return { ok: true, status: 200 }; }
    const name = String(url).replace('/user/files/', '');
    return files.has(name) ? { ok: true, status: 200, text: async () => files.get(name) } : { ok: false, status: 404 };
  } };
}

function oldLibrary() {
  let lib = emptyLibrary();
  const f = addFolder(lib, { name: 'Тарантрис' });
  lib = f.library ?? f;
  const folderId = (lib.folders[0] || {}).id;
  const city = addLocation(lib, { folderId, name: 'Мизарис', description: 'Портовый город. Здесь много чаек.' });
  lib = city.library ?? city;
  return lib;
}

function deps(lib, srv, settings = { worldsMigrated: '' }) {
  const saved = { n: 0 };
  return {
    d: { library: { get: () => lib }, store: createWorldsStore({ context: { getRequestHeaders: () => ({}) }, fetchImpl: srv.fetchImpl }), settings: () => settings, saveSettings: () => { saved.n += 1; }, now: () => '2026-11-20T00:00:00Z' },
    settings, saved,
  };
}

test('old locations are copied into one world, the old library is untouched, the flag is set', async () => {
  const lib = oldLibrary();
  const before = JSON.stringify(lib);
  const srv = server();
  const { d, settings, saved } = deps(lib, srv);
  const result = await migrateLocations(d);
  assert.equal(result.status, 'migrated');
  assert.equal(result.entries, lib.locations.length);
  assert.equal(JSON.stringify(lib), before, 'the old library is not changed');
  assert.equal(settings.worldsMigrated, '2026-11-20T00:00:00Z');
  assert.equal(saved.n, 1);
  const stored = JSON.parse(srv.files.get(WORLDS_FILE));
  assert.equal(stored.worlds[0].name, 'Мой мир');
  assert.equal(stored.entries[0].name, 'Мизарис');
  assert.equal(stored.entries[0].sections[0].text, 'Портовый город.');
});

test('it runs only once', async () => {
  const lib = oldLibrary();
  const srv = server();
  const { d } = deps(lib, srv);
  await migrateLocations(d);
  assert.equal((await migrateLocations(d)).status, 'done');
});

test('nothing to copy: no file, no flag', async () => {
  const srv = server();
  const { d, settings } = deps(emptyLibrary(), srv);
  assert.equal((await migrateLocations(d)).status, 'nothing');
  assert.equal(srv.files.size, 0);
  assert.equal(settings.worldsMigrated, '');
});

test('an encyclopedia that already has worlds is never overwritten', async () => {
  const lib = oldLibrary();
  const srv = server();
  const { d, settings } = deps(lib, srv);
  await d.store.save(addWorld(emptyWorlds(), { name: 'Уже есть', kind: 'original' }).data);
  const kept = srv.files.get(WORLDS_FILE);
  assert.equal((await migrateLocations(d)).status, 'has-worlds');
  assert.equal(srv.files.get(WORLDS_FILE), kept);
  assert.equal(settings.worldsMigrated, '');
});

test('a broken file stops the copy', async () => {
  const lib = oldLibrary();
  const srv = server();
  srv.files.set(WORLDS_FILE, 'oops');
  const { d } = deps(lib, srv);
  assert.equal((await migrateLocations(d)).status, 'broken');
  assert.equal(srv.files.get(WORLDS_FILE), 'oops');
});
