import test from 'node:test';
import assert from 'node:assert/strict';
import { configureTags, createTags, listOf } from '../src/shared/tag-hub.js';

test('a kind without subcategories keeps one list and takes in the old ones', () => {
  let kept = { 'wardrobe|top': ['милое'], 'wardrobe|shoes': ['тепло'], 'song|': ['грустное'] };
  configureTags({ wardrobe: { cards: () => [], write: () => {} } }, { read: () => kept, write: next => { kept = next; } });
  assert.deepEqual(listOf('wardrobe').map(entry => entry.tag), ['милое', 'тепло']);
  createTags('wardrobe', '', ['лето']);
  assert.deepEqual(Object.keys(kept).sort(), ['song|', 'wardrobe|']);
  assert.equal(kept['wardrobe|'].length, 3);
});
