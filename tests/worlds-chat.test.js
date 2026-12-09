import test from 'node:test';
import assert from 'node:assert/strict';
import { addEntry, addWorld, emptyWorlds } from '../src/core/worlds.js';
import { activeEntries, emptySelection, entryIsOn, normalizeSelection, offHolder, pruneSelection, setEntryOn, setWorldOn, worldIsOn } from '../src/core/worlds-chat.js';

function sample() {
  const a = addWorld(emptyWorlds(), { name: 'Тарантрис', kind: 'original' });
  const b = addWorld(a.data, { name: 'Токийские мстители', kind: 'fandom' });
  const x = addEntry(b.data, { worldId: a.world.id, name: 'Мизарис', type: 'city' });
  const y = addEntry(x.data, { worldId: a.world.id, name: 'Кортен', type: 'city' });
  const z = addEntry(y.data, { worldId: b.world.id, name: 'Роппонги', type: 'district' });
  return { data: z.data, mine: a.world, fandom: b.world, miz: x.entry, kor: y.entry, rop: z.entry };
}

test('a world without a narrator card is off until switched on, whatever its kind', () => {
  const { mine, fandom } = sample();
  assert.equal(worldIsOn(emptySelection(), mine), false);
  assert.equal(worldIsOn(emptySelection(), { ...mine, narrators: 'all' }), false);
  assert.equal(worldIsOn(emptySelection(), { ...mine, narrators: ['a.png', 'b.png'] }), true);
  assert.equal(worldIsOn(emptySelection(), fandom), false);
  assert.equal(worldIsOn(setWorldOn(emptySelection(), fandom.id, true), fandom), true);
});

test('a card follows its world; one switched off by hand stays out, switching it on again removes the exception', () => {
  const { data, mine, fandom, miz, rop } = sample();
  assert.deepEqual(activeEntries(data, setWorldOn(emptySelection(), mine.id, true)).map(entry => entry.name), ['Мизарис', 'Кортен']);
  let selection = setEntryOn(setWorldOn(emptySelection(), mine.id, true), miz.id, false);
  assert.deepEqual(activeEntries(data, selection).map(entry => entry.name), ['Кортен']);
  selection = setEntryOn(selection, miz.id, true);
  assert.deepEqual(selection.entries, {});
  selection = setWorldOn(selection, fandom.id, true);
  assert.equal(activeEntries(data, selection).length, 3);
  assert.equal(entryIsOn(setWorldOn(selection, mine.id, false), miz, mine), false, 'a card of an off world is off whatever its own flag');
  assert.ok(rop);
});

test('a place switched off takes what is inside it, and gives it back when switched on', () => {
  const { data, mine, miz } = sample();
  const room = addEntry(data, { worldId: mine.id, name: 'Рынок', type: 'object', parentId: miz.id });
  const stall = addEntry(room.data, { worldId: mine.id, name: 'Лавка', type: 'object', parentId: room.entry.id });
  const off = setEntryOn(setWorldOn(emptySelection(), mine.id, true), miz.id, false);
  assert.deepEqual(activeEntries(stall.data, off).map(entry => entry.name), ['Кортен']);
  assert.equal(offHolder(stall.data, off, stall.entry).id, miz.id);
  assert.deepEqual(activeEntries(stall.data, setEntryOn(off, miz.id, true)).map(entry => entry.name), ['Мизарис', 'Кортен', 'Рынок', 'Лавка']);
});

test('garbage from the chat file is cleaned and forgotten items are pruned', () => {
  const { data, miz } = sample();
  assert.deepEqual(normalizeSelection({ worlds: { a: 'yes', b: true }, entries: [1, 2] }), { worlds: { b: true }, entries: {} });
  const pruned = pruneSelection({ worlds: { gone: true }, entries: { [miz.id]: false, gone: false } }, data);
  assert.deepEqual(pruned, { worlds: {}, entries: { [miz.id]: false } });
  assert.deepEqual(normalizeSelection(null), emptySelection());
});

test('the page of secrets takes nothing from a world or a record of another narrator', async () => {
  const { secretSectionsOf } = await import('../src/core/worlds-chat.js');
  const secret = id => ({ id, type: 'clan', sections: [{ id: `s-${id}`, when: 'secret', text: 'тайна' }] });
  const data = {
    worlds: [{ id: 'ours', narrators: ['ran.png'] }, { id: 'theirs', narrators: ['other.png'] }, { id: 'free', narrators: 'all' }],
    entries: [{ ...secret('a'), worldId: 'ours' }, { ...secret('b'), worldId: 'theirs' }, { ...secret('c'), worldId: 'free' }, { ...secret('d'), worldId: 'ours', narrators: ['other.png'] }],
  };
  const selection = { worlds: { free: true }, entries: {} };
  assert.deepEqual(secretSectionsOf(data, selection, ['ran.png']).map(hit => hit.entry.id), ['a', 'c']);
  assert.deepEqual(secretSectionsOf(data, selection, []).map(hit => hit.entry.id), ['c']);
});
