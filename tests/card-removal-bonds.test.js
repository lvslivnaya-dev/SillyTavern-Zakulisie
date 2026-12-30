import test from 'node:test';
import assert from 'node:assert/strict';
import { removeLibraryCharacter } from '../src/core/location-library.js';

test('a removed card takes its plate of «Отношения» out of the other cards', () => {
  const library = { characters: [
    { id: 'a', links: [{ id: 'b' }, { id: 'c' }], sections: [
      { kind: 'relationships', text: 'общее' },
      { kind: 'relationships', about: 'b', text: 'про б' },
      { kind: 'relationships', about: 'c', text: 'про ц' },
    ] },
    { id: 'b', sections: [] },
    { id: 'c', sections: [] },
  ] };
  const [a] = removeLibraryCharacter(library, 'b').characters;
  assert.deepEqual(a.links.map(link => link.id), ['c']);
  assert.deepEqual(a.sections.map(section => section.text), ['общее', 'про ц']);
});
