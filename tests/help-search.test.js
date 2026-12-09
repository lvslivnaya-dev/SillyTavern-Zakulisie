import test from 'node:test';
import assert from 'node:assert/strict';
import { searchCards, searchWords, stemWord } from '../src/core/help-search.js';

const category = { title: 'Энциклопедия' };
const section = { title: 'Карта' };
const make = (id, title, summary, parts, badge = '') => ({ card: { id, title, summary, badge, parts }, category, section });
const entries = [
  make('a', 'Булавка не ставится', 'Булавка — точка на карте.', [['Причина', 'Сначала нажмите на карту, потом выберите запись.']]),
  make('b', 'Дороги на карте', 'Дорогу можно нарисовать.', [['', 'Булавка нужна на обоих концах дороги.']]),
  make('c', 'Секреты', 'Что знают не все.', [['', 'Секрет можно открыть персонажу.']]),
];

test('words are cut to stems: endings do not matter', () => {
  assert.equal(stemWord('булавки'), 'булав');
  assert.equal(stemWord('карта'), 'карт');
  assert.equal(stemWord('мир'), 'мир');
  assert.deepEqual(searchWords('  Ёлка, ёлки! '), ['елк']);
});

test('the best card comes first: a word in the title beats a word in a text', () => {
  const found = searchCards(entries, 'булавка');
  assert.deepEqual(found.map(item => item.entry.card.id), ['a', 'b']);
  assert.ok(found[0].score > found[1].score);
  assert.equal(found[1].snippet.hit, 'Булавка', 'the place of the word in the text of the card is shown');
  assert.ok(found[1].snippet.before !== undefined && found[1].snippet.after.includes('на обоих'));
});

test('every word must be in the card; when no card holds all of them, the ones with some are offered', () => {
  assert.deepEqual(searchCards(entries, 'булавка дорога').map(item => item.entry.card.id), ['b'], 'only the card that holds both words');
  const partial = searchCards(entries, 'секрет булавка');
  assert.ok(partial.length >= 2 && partial.every(item => item.full === false));
  assert.deepEqual(searchCards(entries, 'ёёёнет'), []);
  assert.deepEqual(searchCards(entries, '   '), []);
});

test('the marks of the formatting are not searched', () => {
  const marked = [make('m', 'Тема', 'Строка.', [['', '**жирноеслово** и *курсивслово*']])];
  assert.equal(searchCards(marked, 'жирноеслов').length, 1);
  assert.equal(searchCards(marked, '**').length, 0);
});
