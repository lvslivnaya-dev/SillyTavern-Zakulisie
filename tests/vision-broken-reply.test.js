import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDescription } from '../src/integration/vision.js';

// A reply that starts with «{» and is no card must end with an error, never loop.
test('a cut, broken or empty JSON answer is refused, not looped over', { timeout: 5000 }, () => {
  for (const reply of [
    '{"tags":["универсальное"],"name":"Зонтик","description":"Зонт',
    '{"name":"Зонтик "трость"","description":"x"}',
    '{',
  ]) assert.throws(() => parseDescription(reply), /вместо JSON/);
});

test('an empty answer says the section does not fit', () => {
  assert.throws(() => parseDescription('{"tags":[],"name":"","description":""}'), /ничего не описала/);
});

test('a good answer is still read', () => {
  assert.equal(parseDescription('{"name":"Зонтик","description":"Прозрачный зонт."}').name, 'Зонтик');
});
