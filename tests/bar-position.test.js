import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { BAR_SIDES, applyBarSide, barInsets, normalizeBarSide } from '../src/integration/bar-position.js';
import { fitRect } from '../src/pud/ui/window.js';

test('the side of the top bar: only the four known ones, anything else is the top', () => {
  assert.deepEqual(BAR_SIDES, ['top', 'bottom', 'left', 'right']);
  assert.equal(normalizeBarSide('bottom'), 'bottom');
  assert.equal(normalizeBarSide('диагональ'), 'top');
  assert.equal(normalizeBarSide(undefined), 'top');
});

test('the bar is put by a class on the body, one at a time, and the room it takes is read from its box', () => {
  const dom = new JSDOM('<body><div id="top-bar"></div></body>');
  const doc = dom.window.document;
  const box = rect => { doc.getElementById('top-bar').getBoundingClientRect = () => rect; };
  dom.window.innerWidth = 1200; dom.window.innerHeight = 800;
  assert.equal(applyBarSide('bottom', doc), 'bottom');
  assert.ok(doc.body.classList.contains('ku-bar-bottom') && !doc.body.classList.contains('ku-bar-left'));
  box({ top: 750, bottom: 800, left: 0, right: 1200 });
  assert.deepEqual(barInsets(doc), { top: 0, bottom: 50, left: 0, right: 0 });
  applyBarSide('left', doc);
  assert.ok(!doc.body.classList.contains('ku-bar-bottom') && doc.body.classList.contains('ku-bar-left'));
  box({ top: 0, bottom: 800, left: 0, right: 52 });
  assert.deepEqual(barInsets(doc), { top: 0, bottom: 0, left: 52, right: 0 });
  applyBarSide('right', doc);
  box({ top: 0, bottom: 800, left: 1148, right: 1200 });
  assert.deepEqual(barInsets(doc), { top: 0, bottom: 0, left: 0, right: 52 });
  applyBarSide('top', doc);
  box({ top: 0, bottom: 50, left: 0, right: 1200 });
  assert.deepEqual(barInsets(doc), { top: 50, bottom: 0, left: 0, right: 0 });
});

test('a window keeps clear of the bar wherever it stands', () => {
  const rect = { left: 0, top: 0, width: 9000, height: 9000 };
  const bottom = fitRect(rect, { width: 1200, height: 800, bottom: 50 });
  assert.ok(bottom.top + bottom.height <= 800 - 50, 'ends above a bar at the bottom');
  const left = fitRect({ ...rect, width: 500, height: 400 }, { width: 1200, height: 800, left: 52 });
  assert.ok(left.left >= 52, 'starts after a bar at the left');
  const right = fitRect({ left: 5000, top: 0, width: 500, height: 400 }, { width: 1200, height: 800, right: 52 });
  assert.ok(right.left + right.width <= 1200 - 52, 'ends before a bar at the right');
});
