/** «Отношения» в обе стороны: кого выбрали, у того появляется плашка в ответ. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { answerLinks, normalizeLibrary, updateLibraryCharacter } from '../src/core/location-library.js';
import { otherSide } from '../src/ui/bond-gallery.js';

const make = () => normalizeLibrary({ folders: [{ id: 'f', name: 'П', kind: 'character' }], characters: [
  { id: 'a', folderId: 'f', name: 'Майки', sections: [] },
  { id: 'b', folderId: 'f', name: 'Коко', sections: [{ id: 's', kind: 'relationships', about: 'a', title: 'Отношения: Майки', text: 'Боится.' }] },
] });
const of = (library, id) => library.characters.find(card => card.id === id);

test('a new tie is answered on the other card, once; a removed answer does not come back', () => {
  let library = updateLibraryCharacter(make(), 'a', { links: [{ id: 'b', note: 'казначей' }] });
  library = answerLinks(library, 'a', []);
  assert.deepEqual(of(library, 'b').links, [{ id: 'a' }]);
  assert.equal(of(library, 'b').sections.length, 1);
  library = updateLibraryCharacter(library, 'b', { links: [] });
  library = answerLinks(library, 'a', [{ id: 'b' }]);
  assert.equal(of(library, 'b').links, undefined);
});

test('the question mark tells what the other side feels, or nothing', () => {
  const library = make();
  assert.equal(otherSide(of(library, 'b'), of(library, 'a')).text, 'Боится.');
  assert.equal(otherSide(of(library, 'a'), of(library, 'b')).text, '');
});
