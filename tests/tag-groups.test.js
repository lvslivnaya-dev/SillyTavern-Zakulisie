import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { groupTags, shelfOf, worthShelving } from '../src/core/tag-groups.js';

const dom = new JSDOM('<!doctype html><body></body>');
Object.assign(globalThis, { window: dom.window, document: dom.window.document, Node: dom.window.Node });
const { tagFilter } = await import('../src/ui/tag-ui.js');

test('a tag finds its shelf; unknown ones go by capital letter or to the last shelf', () => {
  assert.deepEqual(['Крупный', 'тёплые ключи', 'ядовит', 'магия огня', 'копит ману', 'опасно без дара', 'Кар-хол', 'прядёт нить'].map(shelfOf),
    ['size', 'habitat', 'harm', 'mana', 'mana', 'danger', 'names', 'other']);
  const [size] = groupTags([{ tag: 'огромный', count: 9 }, { tag: 'крошечный', count: 1 }]);
  assert.deepEqual(size.tags.map(entry => entry.tag), ['крошечный', 'огромный'], 'sizes stand from small to huge');
  assert.equal(worthShelving(['лето', 'вечер']), false);
});

const many = ['крошечный', 'крупный', 'безвредный', 'смертельный', 'лес', 'горы', 'степь', 'море', ...Array.from({ length: 20 }, (_, at) => `умение ${at + 10}`)];

test('many tags stand on shelves: counted, found by a word, picked, and kept open over a redraw', () => {
  const cards = [{ id: 'a', tags: many.filter(tag => tag !== 'горы') }, { id: 'b', tags: ['горы', 'крупный'] }];
  const picked = new Set();
  let bar;
  const draw = () => { bar = tagFilter(cards, picked, draw); };
  draw();
  const names = () => [...bar.querySelectorAll('.ku-shelf-name')].map(node => node.textContent);
  const chip = name => [...bar.querySelectorAll('.ku-shelf button.pick')].find(node => node.textContent.startsWith(`#${name}`));
  assert.equal(bar.querySelector('.ku-tagpanel').hidden, true);
  bar.querySelector('.ku-tags-fold').click();
  assert.deepEqual(names(), ['Опасность', 'Размер', 'Где обитает', 'Умения и особенности']);
  assert.equal(chip('крупный').querySelector('.ku-tag-count').textContent, '2');
  assert.equal(chip('умение 29'), undefined, 'a long shelf shows its first tags');
  [...bar.querySelectorAll('button')].find(node => node.textContent === 'ещё 8').click();
  assert.ok(chip('умение 29'));
  const find = bar.querySelector('.ku-tagfind');
  find.value = 'гор';
  find.dispatchEvent(new dom.window.Event('input'));
  assert.deepEqual(names(), ['Где обитает']);
  chip('горы').click();
  assert.deepEqual([...picked], ['горы']);
  assert.equal(bar.querySelector('.ku-tagpanel').hidden, false);
  assert.equal(bar.querySelector('.ku-tagfind').value, 'гор');
  assert.equal(bar.querySelector('.ku-tagchosen').textContent, '#горы');
});
