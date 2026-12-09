/** Теги вещей гардероба: несколько на вещь, без повторов, находятся поиском. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { addCard, cleanTags, emptyWardrobe, hasTag, normalizeWardrobe, searchCards, updateCard, wardrobeTags } from '../src/core/index.js';

test('tags: a line or a list, unique whatever the case, kept through loading, found by the search', () => {
  assert.deepEqual(cleanTags('зима, Школа; зима,  '), ['зима', 'Школа']);
  const made = addCard(emptyWardrobe(), { name: 'Шарф', tags: 'зима, вечер' });
  let wardrobe = normalizeWardrobe(made.wardrobe);
  assert.deepEqual(wardrobe.cards[0].tags, ['зима', 'вечер']);
  assert.deepEqual(wardrobeTags(wardrobe), ['вечер', 'зима']);
  assert.ok(hasTag(wardrobe.cards[0], 'ЗИМА'));
  assert.equal(searchCards(wardrobe, 'вечер').length, 1);
  wardrobe = updateCard(wardrobe, made.card.id, { tags: [] });
  assert.equal(wardrobe.cards[0].tags, undefined);
  assert.equal(updateCard(made.wardrobe, made.card.id, { name: 'Шарф 2' }).cards[0].tags.length, 2, 'another change leaves the tags');
});
