import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFilesToFolder, canWriteFolder } from '../src/integration/folder-write.js';

/** A folder in memory, as much of the File System Access API as the writer uses. */
function memoryFolder(name = 'Хранилище') {
  const node = { name, dirs: new Map(), files: new Map() };
  const handle = target => ({
    name: target.name,
    async getDirectoryHandle(part, { create } = {}) {
      if (!target.dirs.has(part)) { if (!create) throw new Error('NotFound'); target.dirs.set(part, { name: part, dirs: new Map(), files: new Map() }); }
      return handle(target.dirs.get(part));
    },
    async getFileHandle(part, { create } = {}) {
      if (!target.files.has(part)) { if (!create) throw new Error('NotFound'); target.files.set(part, ''); }
      return { async createWritable() { let text = ''; return { async write(chunk) { text += chunk; }, async close() { target.files.set(part, text); } }; } };
    },
  });
  return { node, picker: async options => { assert.equal(options.mode, 'readwrite'); return handle(node); } };
}
const flat = (node, prefix = '') => [...node.files].map(([name, text]) => [`${prefix}${name}`, text]).concat([...node.dirs].flatMap(([name, dir]) => flat(dir, `${prefix}${name}/`)));

test('files are written into folders that are made on the way; what is already there stays as it is', async () => {
  const { node, picker } = memoryFolder();
  node.files.set('ЧИТАЙ-МЕНЯ.md', 'моё');
  const result = await writeFilesToFolder([
    { path: 'ЧИТАЙ-МЕНЯ.md', text: 'новое' },
    { path: 'Закулисье/Шаблоны/Карточка страны.md', text: 'шаблон' },
    { path: 'Мир\\География\\Город.md', text: 'город' },
  ], { picker });
  assert.deepEqual(flat(node).sort(), [['ЧИТАЙ-МЕНЯ.md', 'моё'], ['Закулисье/Шаблоны/Карточка страны.md', 'шаблон'], ['Мир/География/Город.md', 'город']].sort());
  assert.equal(result.written, 2);
  assert.deepEqual(result.skipped, ['ЧИТАЙ-МЕНЯ.md']);
  assert.equal(result.folder, 'Хранилище');
});

test('a path that leaves the folder is refused, the rest is written', async () => {
  const { node, picker } = memoryFolder();
  const result = await writeFilesToFolder([{ path: '../вне.md', text: 'x' }, { path: 'C:/диск.md', text: 'x' }, { path: 'ок.md', text: 'x' }], { picker });
  assert.deepEqual(flat(node), [['ок.md', 'x']]);
  assert.deepEqual(result.skipped, ['../вне.md', 'C:/диск.md']);
});

test('a browser without the folder picker says so in words', async () => {
  assert.equal(canWriteFolder({}), false);
  assert.equal(canWriteFolder({ showDirectoryPicker() {} }), true);
  await assert.rejects(() => writeFilesToFolder([{ path: 'a.md', text: 'x' }], { picker: null }), /не умеет записывать в папку/);
});
