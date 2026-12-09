import test from 'node:test';
import assert from 'node:assert/strict';
import { MARGIN, fitRect, nextZ, resizeRect } from '../src/shared/win-frame.js';
import { normalizeLayout } from '../src/ui/layout.js';

const vp = { width: 1200, height: 800 };

test('the windows stand one above another by the last pressed: one counter for all of them, above the bar and below the dialogs of the tavern', () => {
  const scope = {};
  const first = nextZ(scope);
  const second = nextZ(scope);
  assert.ok(second > first);
  assert.ok(first > 3000, 'above the top bar of the tavern');
  scope.__zakulisieWindowZ = 'x';
  assert.equal(nextZ(scope), 3001, 'a broken value starts the count again');
  scope.__zakulisieWindowZ = 99999;
  assert.equal(nextZ(scope), 3900, 'a value above the limit is held at the limit');
  scope.__zakulisieWindowZ = 3900;
  assert.equal(nextZ(scope), 3900, 'the count stops below the dock and the dialogs');
});

test('resizing by an edge or a corner: the opposite side stays, the window keeps its minimum and stays on the screen', () => {
  const start = { left: 200, top: 100, width: 600, height: 400 };
  assert.deepEqual(resizeRect(start, 'e', 100, 50, vp), { left: 200, top: 100, width: 700, height: 400 }, 'the east edge changes the width only');
  assert.deepEqual(resizeRect(start, 's', 100, 50, vp), { left: 200, top: 100, width: 600, height: 450 });
  assert.deepEqual(resizeRect(start, 'w', -50, 0, vp), { left: 150, top: 100, width: 650, height: 400 }, 'the west edge moves the left side, the right one stays');
  assert.deepEqual(resizeRect(start, 'nw', 30, 20, vp), { left: 230, top: 120, width: 570, height: 380 });
  const small = resizeRect(start, 'w', 900, 0, vp);
  assert.equal(small.width, 360, 'not smaller than the minimum');
  assert.equal(small.left + small.width, 800, 'and the right side did not move');
  assert.equal(resizeRect(start, 'se', 5000, 5000, vp).left + resizeRect(start, 'se', 5000, 5000, vp).width, 1200 - MARGIN, 'not past the screen');
  assert.equal(resizeRect(start, 'n', 0, -5000, vp).top, MARGIN, 'not above the screen');
  const roomy = resizeRect(start, 'e', -500, 0, { ...vp, minWidth: 560 });
  assert.equal(roomy.width, 560, 'a window may ask for its own minimum');
  // the bar of the tavern keeps its place
  assert.equal(resizeRect(start, 'n', 0, -5000, { ...vp, top: 45 }).top, 45 + MARGIN);
  assert.deepEqual(fitRect({ left: -50, top: -50, width: 600, height: 400 }, { ...vp, minWidth: 700 }), { left: 8, top: 8, width: 700, height: 400 });
});

test('the place and size of the window of the Studio are kept when whole numbers, and dropped when broken', () => {
  const win = { left: 40.4, top: 60, width: 900, height: 600 };
  assert.deepEqual(normalizeLayout({ mode: 'window', win }).win, { left: 40, top: 60, width: 900, height: 600 });
  assert.equal(normalizeLayout({ mode: 'window' }).win, undefined);
  assert.equal(normalizeLayout({ mode: 'window', win: { left: 'a', top: 1, width: 500, height: 500 } }).win, undefined, 'a broken place is no place');
  assert.equal(normalizeLayout({ win: 'x' }).win, undefined);
  assert.equal(normalizeLayout({ win: { left: 0, top: 0, width: 5, height: 99999 } }).win.width, 200, 'clamped into sensible limits');
});
