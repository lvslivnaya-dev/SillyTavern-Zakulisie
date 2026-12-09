import test from 'node:test';
import assert from 'node:assert/strict';
import { addEdge, addEntry, addMember, addWorld, emptyWorlds, updateEntry } from '../src/core/worlds.js';
import { describeTrip, normalizeTrip, rideModes } from '../src/core/worlds-travel.js';

test('a beast: a speed alone is not transport; marked species is; a companion only for its owners; a begun trip is read', () => {
  const made = addWorld(emptyWorlds({}), { name: 'Мир' });
  let data = made.data;
  const worldId = made.world.id;
  const add = (type, name) => { const r = addEntry(data, { worldId, type, name }); data = r.data; return r.entry.id; };
  const a = add('city', 'А'); const b = add('city', 'Б');
  const beast = add('creature', 'Грифон'); const pet = add('companion', 'Ветер');
  data = addEdge(data, { fromId: a, toId: b, km: 100 }).data;
  data = updateEntry(data, beast, { ride: { speed: 50 } }).data;
  assert.deepEqual(rideModes(data, worldId, []), []);
  data = updateEntry(data, pet, { ride: { speed: 40, speciesId: beast } }).data;
  data = addMember(data, pet, { name: 'Аля' });
  assert.deepEqual(rideModes(data, worldId, ['Боря']), []);
  assert.deepEqual(rideModes(data, worldId, ['аля']).map(m => m.name), ['Ветер']);
  const info = describeTrip(data, normalizeTrip({ worldId, fromId: a, toId: b, modeId: `ride:${pet}` }));
  assert.ok(info.ok, info.reason);
  assert.match(info.line, /rare companion/);
  data = updateEntry(data, beast, { ride: { speed: 50, used: true } }).data;
  assert.deepEqual(rideModes(data, worldId, []).map(m => m.name), ['Грифон']);
});
