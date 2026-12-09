import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createWindow, fitRect } from '../src/pud/ui/window.js';

const page = () => new JSDOM('<!doctype html><body></body>', { pretendToBeVisual: true }).window;

test('окно не уезжает за экран и не бывает меньше минимума', () => {
  const vp = { width: 1200, height: 800 };
  assert.deepEqual(fitRect({ left: -500, top: -50, width: 600, height: 400 }, vp), { left: 8, top: 8, width: 600, height: 400 });
  assert.deepEqual(fitRect({ left: 5000, top: 5000, width: 600, height: 400 }, vp), { left: 592, top: 392, width: 600, height: 400 });
  assert.deepEqual(fitRect({ left: 0, top: 0, width: 10, height: 10 }, vp), { left: 8, top: 8, width: 360, height: 240 });
  assert.deepEqual(fitRect({ left: 0, top: 0, width: 9000, height: 9000 }, vp), { left: 8, top: 8, width: 1184, height: 784 });
  assert.deepEqual(fitRect({ left: 100, top: 0, width: 600, height: 400 }, { ...vp, top: 50 }), { left: 100, top: 58, width: 600, height: 400 }, 'не выше верхней панели');
});

test('открыть, свернуть в док, развернуть, закрыть крестиком', () => {
  const { document } = page();
  const toggles = [];
  const win = createWindow(document, { id: 'hub', title: 'Пудреница', icon: 'compact', onToggle: open => toggles.push(open) });
  const pill = document.querySelector('.pud-dock-pill');
  assert.equal(win.isOpen, false);
  win.open();
  assert.equal(win.isOpen, true);
  document.querySelector('.pud-win-min').click();
  assert.equal(win.isOpen, false);
  assert.equal(pill.hidden, false, 'свёрнутое окно ждёт в доке');
  pill.click();
  assert.equal(win.isOpen, true);
  assert.equal(pill.hidden, true);
  document.querySelector('.pud-win-close').click();
  assert.equal(win.isOpen, false);
  assert.equal(pill.hidden, true, 'закрытое окно в доке не висит');
  assert.deepEqual(toggles, [true, false, true, false]);
});

test('клик мимо окна и Esc его не закрывают', () => {
  const { document, KeyboardEvent } = page();
  const win = createWindow(document, { id: 'w', title: 'W', icon: 'book' });
  win.open();
  document.body.click();
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(win.isOpen, true);
});

test('сохранённая позиция берётся из настроек, уничтожение убирает слой', () => {
  const { document } = page();
  const store = { hub: { left: 40, top: 50, width: 700, height: 500 } };
  const win = createWindow(document, { id: 'hub', title: 'H', icon: 'compact', store });
  win.open();
  assert.equal(win.element.style.left, '40px');
  assert.equal(win.element.style.width, '700px');
  win.destroy();
  assert.equal(document.getElementById('pud-layer'), null);
});

test('размер меняется за любой край и угол, а нажатое окно встаёт поверх остальных по общему счётчику', () => {
  const dom = page();
  const { document } = dom;
  const store = {};
  const first = createWindow(document, { id: 'a', title: 'A', icon: 'book', width: 600, height: 400, store, save: () => {} });
  const second = createWindow(document, { id: 'b', title: 'B', icon: 'book', width: 600, height: 400, store, save: () => {} });
  first.open();
  second.open();
  assert.equal(first.element.querySelectorAll('.zk-resize').length, 8, 'восемь ручек: четыре края и четыре угла');
  assert.ok(Number(second.element.style.zIndex) > Number(first.element.style.zIndex), 'открытое позже лежит выше');
  first.element.dispatchEvent(new dom.MouseEvent('pointerdown', { bubbles: true, button: 0 }));
  assert.ok(Number(first.element.style.zIndex) > Number(second.element.style.zIndex), 'нажатое встаёт поверх');
  const before = first.rect;
  const west = first.element.querySelector('.zk-resize-w');
  west.dispatchEvent(new dom.MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 100, clientY: 100 }));
  west.dispatchEvent(new dom.MouseEvent('pointermove', { bubbles: true, clientX: 60, clientY: 100 }));
  west.dispatchEvent(new dom.MouseEvent('pointerup', { bubbles: true }));
  const after = first.rect;
  assert.equal(after.width, before.width + 40, 'западный край шире на сдвиг');
  assert.equal(after.left + after.width, before.left + before.width, 'правый край на месте');
  assert.equal(store.a.width, after.width, 'размер запомнился');
});
