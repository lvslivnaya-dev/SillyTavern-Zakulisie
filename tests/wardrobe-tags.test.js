import test from 'node:test';
import assert from 'node:assert/strict';
import { lacksTags, mergeTags, respell, tagGroupsFor, tagRules } from '../src/core/wardrobe-tags.js';
import { describePrompt, parseDescription } from '../src/integration/vision.js';

test('only listed words of the section are taken; a filled category stays; style is never empty', () => {
  assert.deepEqual(mergeTags({ category: 'skirts', tags: [] }, ['милое', 'женственное', 'мини-юбка', 'худи', 'выдумка']), ['милое', 'женственное', 'мини-юбка']);
  assert.deepEqual(mergeTags({ category: 'skirts', tags: ['моё', 'женств'] }, ['милое', 'холодное']), ['моё', 'женственное', 'холодное']);
  assert.deepEqual(mergeTags({ category: 'top', tags: [] }, []), ['универсальное']);
  assert.deepEqual(mergeTags({ category: 'weapons', tags: [] }, ['милое']), []);
  assert.deepEqual(respell(['тепло', 'теплое']), ['теплое']);
  assert.equal(lacksTags({ category: 'makeup', tags: ['милое'] }), true);
  assert.equal(lacksTags({ category: 'makeup', tags: ['милое', 'губы'] }), false);
  assert.equal(tagGroupsFor('gadgets').length, 0);
});

test('the request names the lists and no brows; the answer keeps the tags', () => {
  assert.match(describePrompt('shoes'), /ботфорты/);
  assert.doesNotMatch(describePrompt('shoes'), /мини-юбка/);
  assert.match(describePrompt('makeup'), /NEVER mention the eyebrows/);
  assert.doesNotMatch(describePrompt('makeup'), /brows if styled/);
  assert.equal(tagRules('weapons'), '');
  assert.deepEqual(parseDescription('{"name":"a","description":"b","tags":["милое"]}').tags, ['милое']);
});
