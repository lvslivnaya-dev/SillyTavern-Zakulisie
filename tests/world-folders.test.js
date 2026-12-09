import test from 'node:test';
import assert from 'node:assert/strict';
import { addLibraryCharacter, emptyLibrary, normalizeLibrary } from '../src/core/index.js';
import { addWorldFolder, moveToWorldFolder, removeWorldFolder, worldFolders } from '../src/core/world-folders.js';
import { JSDOM } from 'jsdom';

const world = { id: 'w', name: 'Йорлуг' };
const reload = library => normalizeLibrary(JSON.parse(JSON.stringify(library)));

function two() {
  let library = emptyLibrary();
  const ids = [];
  for (const name of ['Эрлин', 'Тарук']) { const made = addLibraryCharacter(library, { name, worldId: 'w' }); library = made.library; ids.push(made.character.id); }
  return { library, ids };
}

test('a folder of a world sits under the world’s own folder, takes cards and gives them back', () => {
  let { library, ids } = two();
  assert.deepEqual(worldFolders(library, world, library.characters), { folders: [], loose: ids });
  const made = addWorldFolder(library, world, 'Волглоу');
  library = reload(made.library);
  const root = library.folders.find(folder => folder.worldId === 'w');
  assert.equal(root.name, 'Йорлуг');
  assert.equal(made.folder.parentId, root.id);
  assert.throws(() => addWorldFolder(library, world, 'волглоу'), /уже есть/);
  library = moveToWorldFolder(library, world, [ids[0]], made.folder.id).library;
  let tree = worldFolders(library, world, library.characters);
  assert.deepEqual(tree.folders.map(folder => [folder.name, folder.count]), [['Волглоу', 1]]);
  assert.deepEqual(tree.loose, [ids[1]]);
  // a renamed world keeps its folders
  assert.equal(worldFolders(library, { id: 'w', name: 'Иначе' }, library.characters).folders.length, 1);
  const gone = removeWorldFolder(library, world, made.folder.id);
  assert.equal(gone.removed, true);
  assert.equal(gone.library.characters.length, 2);
  tree = worldFolders(gone.library, world, gone.library.characters);
  assert.deepEqual([tree.folders.length, tree.loose.length], [0, 2]);
});

test('the shelf of a world shows the folders, filters by them and makes a new character inside the open one', async () => {
  const dom = new JSDOM('<!doctype html><body></body>');
  globalThis.window = dom.window; globalThis.document = dom.window.document;
  for (const name of ['Node', 'Element', 'HTMLElement', 'Event']) globalThis[name] = dom.window[name];
  const { createWorldPeoplePane } = await import('../src/ui/pages/encyclopedia-people.js');
  let { library, ids } = two();
  const made = addWorldFolder(library, world, 'Волглоу');
  library = moveToWorldFolder(made.library, world, [ids[0]], made.folder.id).library;
  const asked = [];
  const data = { worlds: [world] };
  const pane = createWorldPeoplePane({ ctx: { snapshot: { locationLibrary: library, linkedCharacterIds: [], tavernAvatars: [] }, render() {}, renderEmbeddedCard: () => document.createElement('div') }, enc: () => ({ data }), attempt: run => run(), setStatus() {}, invoke: async (name, payload) => { asked.push([name, payload]); return {}; }, openArchive() {} });
  pane.open('w', 'characters');
  const draw = () => pane.render(data, world);
  const press = (node, text) => [...node.querySelectorAll('button')].find(item => item.textContent === text).click();
  let page = draw();
  assert.deepEqual([...page.querySelectorAll('.ke-folders .ke-chip')].map(node => node.textContent), ['Все · 2', '📁 Волглоу · 1', 'Без папки · 1']);
  press(page, '📁 Волглоу · 1');
  page = draw();
  assert.deepEqual([...page.querySelectorAll('.ke-nm')].map(node => node.textContent), ['Эрлин']);
  // the button of adding stands in the toolbar of the world
  const bar = document.createElement('div');
  bar.append(...pane.addButtons(world));
  press(bar, '＋ Персонаж');
  assert.deepEqual(asked.at(-1), ['onLibraryAddCharacter', { folderId: made.folder.id, worldId: 'w' }]);
  press(page, 'Без папки · 1');
  assert.deepEqual([...draw().querySelectorAll('.ke-nm')].map(node => node.textContent), ['Тарук']);
});
