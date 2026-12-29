/** Колонка одноразовых кнопок: «держится» стоит последней в сетке, плашка «Взведено» над полем, стрелка начала чата. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body><form id="send_form"></form></body></html>', { pretendToBeVisual: true });
globalThis.document = dom.window.document;
globalThis.window = dom.window;
globalThis.Element = dom.window.Element;
globalThis.Option = dom.window.Option;

const { mountOneShots } = await import('../src/integration/kick-button.js');
const { mountStartNudge } = await import('../src/integration/start-nudge.js');

test('«держится» — последняя ячейка сетки, на плашке «Взведено» у каждой кнопки своя подпись, чип снимает', () => {
  const told = [];
  const shots = mountOneShots({ onToggle: id => told.push(id), onLength: () => {}, onNote: () => {} });
  shots.update({ show: true, armed: new Set(['advance', 'push']), length: '', note: '' });
  const column = document.getElementById('ku-kick');
  const push = column.querySelector('[data-shot="push"]');
  assert.ok(push.classList.contains('ku-shot-hold') && push.classList.contains('ku-shot-armed'));
  assert.equal(column.querySelector('.ku-shot-sep'), null, 'no line: the buttons stand in an even grid');
  assert.equal(column.querySelector('[data-pick="hero"]'), null, '«Он сам» is gone');
  assert.equal(column.children.length, 8, 'eight cells: two columns of four');
  assert.equal(column.lastElementChild, push, 'the held button is the last cell');
  const chips = [...document.querySelectorAll('#ku-kick-status .ku-kick-chip')];
  assert.equal(chips.length, 2);
  assert.ok(chips.some(chip => chip.classList.contains('hold') && chip.textContent.includes('держится')));
  assert.ok(chips.some(chip => chip.textContent.includes('на один ответ')));
  chips.find(chip => chip.classList.contains('hold')).click();
  assert.deepEqual(told, ['push']);
  shots.update({ show: true, armed: new Set(), length: '', note: '' });
  assert.equal(document.getElementById('ku-kick-status'), null, 'nothing armed: no plate');
  shots.unmount();
});

test('стрелка начала чата: пузырь у плитки, закрывается крестиком и нажатием на плитку', () => {
  document.body.insertAdjacentHTML('beforeend', '<div class="ku-tile" data-slot="tile-time"></div><div class="ku-tile" data-slot="tile-wardrobe"></div>');
  for (const tile of document.querySelectorAll('.ku-tile')) tile.getBoundingClientRect = () => ({ left: 10, right: 60, top: 100, bottom: 150, width: 50, height: 50 });
  const told = [];
  const nudge = mountStartNudge({ onOff: id => told.push(id) });
  nudge.update([{ id: 'time', tile: 'tile-time', text: 'Не заданы: время' }, { id: 'wardrobe', tile: 'tile-wardrobe', text: 'Кира без одежды' }]);
  assert.equal(document.querySelectorAll('.ku-nudge').length, 2);
  assert.ok(document.querySelector('.ku-tile[data-slot="tile-time"]').classList.contains('ku-nudge-tile'));
  document.querySelector('.ku-nudge[data-nudge="time"] .ku-nudge-close').click();
  document.querySelector('.ku-tile[data-slot="tile-wardrobe"]').click();
  assert.deepEqual(told, ['time', 'wardrobe']);
  assert.equal(document.querySelectorAll('.ku-nudge').length, 0);
  nudge.unmount();
});

test('пузыри у соседних плиток не ложатся друг на друга', () => {
  document.body.innerHTML = '<div class="ku-tile" data-slot="a"></div><div class="ku-tile" data-slot="b"></div><div class="ku-tile" data-slot="c"></div>';
  for (const tile of document.querySelectorAll('.ku-tile')) tile.getBoundingClientRect = () => ({ left: 10, right: 60, top: 100, bottom: 150, width: 50, height: 50 });
  const nudge = mountStartNudge({});
  nudge.update([{ id: 'a', tile: 'a', text: 'раз' }, { id: 'b', tile: 'b', text: 'два' }, { id: 'c', tile: 'c', text: 'три' }]);
  const tops = [...document.querySelectorAll('.ku-nudge')].map(node => parseFloat(node.style.top)).sort((one, two) => one - two);
  assert.equal(tops.length, 3);
  assert.ok(tops[1] - tops[0] >= 34 && tops[2] - tops[1] >= 34, tops.join(' '));
  nudge.unmount();
  document.body.innerHTML = '';
});
