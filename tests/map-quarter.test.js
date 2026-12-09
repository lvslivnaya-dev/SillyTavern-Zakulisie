import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanStreets } from '../src/core/worlds-maps.js';

test('a block of a town is kept with its description', () => {
  const [block] = cleanStreets([{ name: 'Квартал красильщиков', kind: 'quarter', about: '  Пахнет краской. ', points: [{ x: 0, y: 0 }, { x: 9, y: 0 }, { x: 9, y: 9 }] }]);
  assert.deepEqual([block.kind, block.about], ['quarter', 'Пахнет краской.']);
});
