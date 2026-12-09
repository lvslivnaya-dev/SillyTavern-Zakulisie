import test from 'node:test';
import assert from 'node:assert/strict';
import { centerOn, clientToImage, fitView, formatDistance, formatKm, panView, unitPerScreenPx, zoomView } from '../src/ui/pages/map-view-math.js';

const picture = { width: 4000, height: 3000 };
const rect = { left: 100, top: 50, width: 800, height: 600 };

test('a point of the screen is a point of the picture, also when the picture does not fill the screen', () => {
  const view = fitView(4000, 3000); // 800 x 600 screen: 0.2 screen px per picture px, no margins
  assert.deepEqual(clientToImage(rect, view, 100, 50), { x: 0, y: 0 });
  assert.deepEqual(clientToImage(rect, view, 500, 350), { x: 2000, y: 1500 });
  const wide = { left: 0, top: 0, width: 1000, height: 300 }; // the picture is centred: 0.1 px per px, a margin at the sides
  assert.equal(clientToImage(wide, view, 500, 150).x, 2000, 'the middle of the screen is the middle of the picture');
  assert.equal(clientToImage(wide, view, 500, 150).y, 1500);
});

test('zooming keeps the point under the cursor where it was', () => {
  const view = fitView(4000, 3000);
  const before = clientToImage(rect, view, 300, 200);
  const zoomed = zoomView(view, rect, 300, 200, 2, picture);
  assert.equal(zoomed.w, 2000);
  const after = clientToImage(rect, zoomed, 300, 200);
  assert.ok(Math.abs(after.x - before.x) < 1e-6 && Math.abs(after.y - before.y) < 1e-6);
  assert.ok(zoomView(view, rect, 0, 0, 1e6, picture).w >= picture.width / 60, 'cannot zoom in endlessly');
  assert.ok(zoomView(view, rect, 0, 0, 1e-6, picture).w <= picture.width, 'the map is never smaller than the whole picture');
});

test('dragging moves the picture with the hand and cannot lose it', () => {
  const view = { x: 1000, y: 1000, w: 2000, h: 1500 };
  const moved = panView(view, rect, 80, 0, picture); // 80 screen px right: the picture goes right, the view goes left
  assert.equal(moved.x, 1000 - 80 / 0.4);
  const far = panView(view, rect, -1e7, -1e7, picture);
  assert.deepEqual([far.x + far.w, far.y + far.h], [picture.width, picture.height], 'the view stops at the edges of the picture');
  assert.deepEqual(panView(fitView(4000, 3000), rect, 500, 500, picture), fitView(4000, 3000), 'the whole map does not move');
  assert.deepEqual(centerOn(view, { x: 2000, y: 1500 }, picture), { x: 1000, y: 750, w: 2000, h: 1500 });
});

test('pin and line sizes follow the zoom, and kilometres are written for a person', () => {
  assert.equal(unitPerScreenPx(rect, fitView(4000, 3000)), 5);
  assert.equal(unitPerScreenPx(rect, { x: 0, y: 0, w: 400, h: 300 }), 0.5);
  assert.equal(formatKm(250), '250 км');
  assert.equal(formatKm(12.34), '12,3 км');
  assert.equal(formatKm(1234.5), '1235 км');
  assert.equal(formatKm(null), 'нет масштаба');
});

test('a distance below a kilometre is told in metres', () => {
  assert.equal(formatDistance(0.014), '14 м');
  assert.equal(formatDistance(0.0035), '3,5 м');
  assert.equal(formatDistance(0.8), '800 м');
  assert.equal(formatDistance(12.34), '12,3 км');
  assert.equal(formatDistance(null), 'нет масштаба');
});

test('a point along a polyline: by the length, not by the number of points', async () => {
  const { pointAlong } = await import('../src/ui/pages/map-view-math.js');
  const line = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];
  assert.deepEqual(pointAlong(line, 0), { x: 0, y: 0 });
  assert.deepEqual(pointAlong(line, 0.25), { x: 50, y: 0 });
  assert.deepEqual(pointAlong(line, 0.5), { x: 100, y: 0 });
  assert.deepEqual(pointAlong(line, 0.75), { x: 100, y: 50 });
  assert.deepEqual(pointAlong(line, 1), { x: 100, y: 100 });
  assert.equal(pointAlong([{ x: 1, y: 1 }], 0.5), null);
});
