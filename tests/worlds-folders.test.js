import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addEntry, addWorld, addWorldFolder, attachCard, detachCard, emptyWorlds, moveToWorldFolder, normalizeWorlds, removeEntry, removeWorldFolder, removeWorlds, renameWorldFolder, updateWorld,
} from '../src/core/worlds.js';

const world = (data, name) => addWorld(data, { name, kind: 'original' });

test('a world has a description and lies in a folder; folders lie in folders; nothing is lost when a folder goes', () => {
  let data = emptyWorlds();
  const a = world(data, 'Тарантрис'); data = a.data;
  const b = world(data, 'Токийские мстители'); data = b.data;
  const top = addWorldFolder(data, { name: 'Свои' }); data = top.data;
  const inner = addWorldFolder(data, { name: 'Старые', parentId: top.folder.id }); data = inner.data;
  assert.equal(inner.folder.parentId, top.folder.id);
  data = updateWorld(data, a.world.id, { description: 'Мир магии.\n\nЛетающие острова.', folderId: inner.folder.id }).data;
  assert.equal(data.worlds[0].description, 'Мир магии.\n\nЛетающие острова.');
  assert.equal(data.worlds[0].folderId, inner.folder.id);
  assert.throws(() => updateWorld(data, a.world.id, { name: '  ' }), /название/);
  assert.equal(updateWorld(data, a.world.id, { folderId: 'нет такой' }).data.worlds[0].folderId, undefined, 'an unknown folder is no folder');
  assert.equal(updateWorld(data, a.world.id, { description: '' }).data.worlds[0].description, undefined);
  // a folder goes: its worlds and folders rise one level
  const gone = removeWorldFolder(data, top.folder.id);
  assert.equal(gone.worldFolders.length, 1);
  assert.equal(gone.worldFolders[0].parentId, undefined, 'the inner folder is at the top now');
  assert.equal(gone.worlds.length, 2, 'no world is lost');
  const gone2 = removeWorldFolder(data, inner.folder.id);
  assert.equal(gone2.worlds[0].folderId, top.folder.id, 'the world rose into the folder above');
  assert.equal(renameWorldFolder(data, top.folder.id, 'Мои').data.worldFolders[0].name, 'Мои');
  assert.throws(() => renameWorldFolder(data, top.folder.id, ''), /название/);
});

test('worlds and folders go into a folder together; a folder cannot go into itself or into what lies in it', () => {
  let data = emptyWorlds();
  const a = world(data, 'А'); data = a.data;
  const b = world(data, 'Б'); data = b.data;
  const one = addWorldFolder(data, { name: 'Раз' }); data = one.data;
  const two = addWorldFolder(data, { name: 'Два', parentId: one.folder.id }); data = two.data;
  const moved = moveToWorldFolder(data, { worldIds: [a.world.id, b.world.id] }, two.folder.id);
  assert.deepEqual(moved.worlds.map(item => item.folderId), [two.folder.id, two.folder.id]);
  assert.equal(moveToWorldFolder(moved, { worldIds: [a.world.id] }, '').worlds[0].folderId, undefined, 'to the top');
  assert.throws(() => moveToWorldFolder(data, { folderIds: [one.folder.id] }, two.folder.id), /нельзя/, 'a folder into what is inside it');
  assert.throws(() => moveToWorldFolder(data, { folderIds: [one.folder.id] }, one.folder.id), /нельзя/);
  assert.throws(() => moveToWorldFolder(data, { worldIds: [a.world.id] }, 'нет'), /не найдена/);
  const nested = moveToWorldFolder(data, { folderIds: [two.folder.id] }, '');
  assert.equal(nested.worldFolders.find(folder => folder.id === two.folder.id).parentId, undefined);
});

test('several worlds go with everything in them', () => {
  let data = emptyWorlds();
  const a = world(data, 'А'); data = a.data;
  const b = world(data, 'Б'); data = b.data;
  data = addEntry(data, { worldId: a.world.id, type: 'city', name: 'Город' }).data;
  data = addEntry(data, { worldId: b.world.id, type: 'city', name: 'Другой' }).data;
  const rest = removeWorlds(data, [a.world.id]);
  assert.deepEqual(rest.worlds.map(item => item.name), ['Б']);
  assert.deepEqual(rest.entries.map(item => item.name), ['Другой']);
});

test('a broken file is cleaned: a folder that points at a gone one or makes a loop goes to the top, a world of a gone folder too', () => {
  const clean = normalizeWorlds({
    worlds: [{ id: 'w1', name: 'А', folderId: 'f-gone', description: '  Текст  ' }, { id: 'w2', name: 'Б', folderId: 'f1' }],
    worldFolders: [{ id: 'f1', name: 'Один', parentId: 'f2' }, { id: 'f2', name: 'Два', parentId: 'f1' }, { id: 'f3', name: 'Три', parentId: 'нет' }, { id: 'f1', name: 'Повтор' }, { id: 'f4', name: '' }],
  });
  assert.equal(clean.worldFolders.length, 3);
  assert.ok(clean.worldFolders.every(folder => !folder.parentId || clean.worldFolders.some(other => other.id === folder.parentId && other.parentId !== folder.id)), 'no loop and no gone parent');
  assert.equal(clean.worlds[0].folderId, undefined);
  assert.equal(clean.worlds[0].description, 'Текст');
  assert.equal(clean.worlds[1].folderId, 'f1');
  assert.deepEqual(normalizeWorlds(null).worldFolders, []);
});

test('a card is put into a section of another card (the same world); it goes off when the card is removed or taken out', () => {
  let data = emptyWorlds();
  const w = world(data, 'А'); data = w.data;
  const city = addEntry(data, { worldId: w.world.id, type: 'city', name: 'Город' }); data = city.data;
  const bar = addEntry(data, { worldId: w.world.id, type: 'room', name: 'Бар', parentId: city.entry.id }); data = bar.data;
  const other = world(data, 'Другой мир'); data = other.data;
  const stranger = addEntry(data, { worldId: other.world.id, type: 'city', name: 'Чужой' }); data = stranger.data;
  const sectionId = data.entries.find(entry => entry.id === city.entry.id).sections[0].id;
  const put = attachCard(data, city.entry.id, sectionId, bar.entry.id);
  assert.deepEqual(put.data.entries.find(entry => entry.id === city.entry.id).sections[0].cards, [bar.entry.id]);
  assert.deepEqual(attachCard(put.data, city.entry.id, sectionId, bar.entry.id).data.entries.find(entry => entry.id === city.entry.id).sections[0].cards, [bar.entry.id], 'once');
  assert.throws(() => attachCard(data, city.entry.id, sectionId, stranger.entry.id), /разных миров/);
  assert.throws(() => attachCard(data, city.entry.id, sectionId, city.entry.id), /самой себе/);
  assert.throws(() => attachCard(data, city.entry.id, 'нет', bar.entry.id), /Раздел не найден/);
  const out = detachCard(put.data, city.entry.id, sectionId, bar.entry.id);
  assert.equal(out.entries.find(entry => entry.id === city.entry.id).sections[0].cards, undefined, 'an empty list is not kept');
  // the card is removed: nothing points at it any more
  const without = removeEntry(put.data, bar.entry.id);
  assert.equal(without.entries.find(entry => entry.id === city.entry.id).sections[0].cards, undefined);
  // and a file with a pointer to a card that is not there is cleaned
  const dirty = JSON.parse(JSON.stringify(put.data));
  dirty.entries.find(entry => entry.id === city.entry.id).sections[0].cards = [bar.entry.id, 'нет-такой'];
  assert.deepEqual(normalizeWorlds(dirty).entries.find(entry => entry.id === city.entry.id).sections[0].cards, [bar.entry.id]);
});
