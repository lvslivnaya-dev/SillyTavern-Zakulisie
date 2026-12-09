import test from 'node:test';
import assert from 'node:assert/strict';
import { transliterate, canonKeys, backTransliterate, namesMatch } from '../src/integration/name-match.js';

test('transliteration turns Russian names into English ones', () => {
  assert.equal(transliterate('Леон'), 'leon');
  assert.equal(transliterate('Мира'), 'mira');
});

test('canon keys catch cross-alphabet duplicates like Blanco/бланко and Sanji/санджи', () => {
  assert.equal(backTransliterate('Blanco'), 'бланко');
  assert.equal(backTransliterate('Sanji'), 'санджи');
  const overlap = (a, b) => [...canonKeys(a)].some(key => canonKeys(b).has(key));
  assert.ok(overlap('бланко', 'Blanco'), 'к vs c должен совпадать через round-trip');
  assert.ok(overlap('санджи', 'Sanji'), 'дж vs j должен совпадать через round-trip');
  assert.ok(overlap('Зоро', 'Zoro'));
  assert.ok(overlap('Анна', 'Anna'));
  assert.ok(!overlap('Анна', 'Мира'), 'разные имена не пересекаются');
});

test('namesMatch connects cross-alphabet names without merging distinct ones', () => {
  const matches = [
    ['бланко', 'Blanco'], ['санджи', 'Sanji'], ['Зоро', 'Zoro'], ['Анна', 'Anna'],
    ['Юрий', 'Yuri'], ['Дмитрий', 'Dmitry'], ['Селеста', 'Celeste'], ['Ксения', 'Xenia'],
    ['Щукин', 'Schukin'], ['Виктор', 'Victor'], ['Екатерина', 'Ekaterina'],
  ];
  for (const [ru, en] of matches) assert.ok(namesMatch(ru, en), `${ru} должен совпадать с ${en}`);
  const distinct = [
    ['Анна', 'Мира'], ['Леон', 'Зоро'], ['Юрий', 'Юлиан'], ['София', 'Селеста'],
    ['Максим', 'Дмитрий'], ['Леон', 'Леонардо'], ['Мира', 'Мария'], ['Леон', 'Лев'],
  ];
  for (const [a, b] of distinct) assert.ok(!namesMatch(a, b), `${a} не должен совпадать с ${b}`);
});
