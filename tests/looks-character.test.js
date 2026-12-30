import test from 'node:test';
import assert from 'node:assert/strict';
import { addFolder, addLibraryCharacter, updateLibraryCharacter, normalizeLibrary } from '../src/core/location-library.js';

test('a character card keeps the three looks after saving and reading again', () => {
  let { library, folder } = addFolder(normalizeLibrary({}), { name: 'Мир' });
  const folderId = folder.id;
  library = addLibraryCharacter(library, { name: 'Санзу', folderId }).library;
  const id = library.characters.at(-1).id;
  const changed = c => c.library ?? c;
  library = changed(updateLibraryCharacter(library, id, { looks: { seenByIds: ['a'], then: { text: 'child' }, after: { text: 'short hair', byIds: ['b'] } } }));
  const card = normalizeLibrary(JSON.parse(JSON.stringify(library))).characters.at(-1);
  assert.equal(card.looks.then.text, 'child');
  assert.deepEqual(card.looks.after, { text: 'short hair', byIds: ['b'] });
});
