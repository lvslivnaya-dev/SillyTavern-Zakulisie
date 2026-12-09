import test from 'node:test';
import assert from 'node:assert/strict';
import { addEntry, addWorld, emptyWorlds, normalizeWorlds, removeEntry } from '../src/core/worlds.js';
import { addMap, kmPerPxFrom, kmPerPxFromWidth, pathKm, pathPixels, pinDistanceKm, removeMap, removePin, setPin, updateMap, writeRoadKm } from '../src/core/worlds-maps.js';

function base() {
  const w = addWorld(emptyWorlds(), { name: 'Тарантрис', kind: 'original' });
  const a = addEntry(w.data, { worldId: w.world.id, type: 'city', name: 'Аспенвич' });
  const b = addEntry(a.data, { worldId: w.world.id, type: 'city', name: 'Морталия' });
  const m = addMap(b.data, { worldId: w.world.id, name: 'Основная', image: 'user/images/map.png', width: 4000, height: 3000 });
  return { data: m.data, map: m.map, a: a.entry, b: b.entry, world: w.world };
}

test('a map from Wonderdraft: picture, size in pixels, no scale until it is set', () => {
  const { map } = base();
  assert.equal(map.source, 'wonderdraft');
  assert.deepEqual([map.width, map.height, map.kmPerPx], [4000, 3000, undefined]);
  assert.equal(pathKm(map, [{ x: 0, y: 0 }, { x: 100, y: 0 }]), null, 'no scale: no kilometres');
});

test('scale: from two points and a known distance, or from the width of the whole map', () => {
  const { data, map } = base();
  const k = kmPerPxFrom({ x: 0, y: 0 }, { x: 300, y: 400 }, 250);
  assert.equal(k, 0.5, '500 px are 250 km');
  const scaled = updateMap(data, map.id, { kmPerPx: k }).map;
  assert.equal(pathKm(scaled, [{ x: 0, y: 0 }, { x: 300, y: 400 }]), 250);
  assert.equal(kmPerPxFromWidth(map, 2000), 0.5);
  assert.throws(() => kmPerPxFrom({ x: 1, y: 1 }, { x: 1, y: 1 }, 10), /две разные точки/);
  assert.throws(() => kmPerPxFromWidth(map, 0), /больше нуля/);
  assert.equal(updateMap(data, map.id, { kmPerPx: 0 }).map.kmPerPx, undefined, 'a scale can be cleared');
});

test('a path is measured along its turns, not in a straight line', () => {
  assert.equal(pathPixels([{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 40 }]), 70);
  assert.equal(pathPixels([]), 0);
});

test('pins: one per card, moved when set again, clamped to the picture, only cards of the same world', () => {
  const { data, map, a } = base();
  let r = setPin(data, map.id, a.id, 100, 200);
  r = setPin(r.data, map.id, a.id, 9999, -5);
  assert.deepEqual(r.map.pins, [{ entryId: a.id, x: 4000, y: 0 }]);
  const other = addWorld(r.data, { name: 'Другой', kind: 'fandom' });
  const foreign = addEntry(other.data, { worldId: other.world.id, name: 'Чужой' });
  assert.throws(() => setPin(foreign.data, map.id, foreign.entry.id, 1, 1), /другого мира/);
  assert.equal(removePin(r.data, map.id, a.id).maps[0].pins.length, 0);
});

test('distance between two pinned cards, and writing it as a road (made once, then updated)', () => {
  const { data, map, a, b } = base();
  let r = setPin(updateMap(data, map.id, { kmPerPx: 0.5 }).data, map.id, a.id, 0, 0);
  r = setPin(r.data, map.id, b.id, 300, 400);
  assert.equal(pinDistanceKm(r.map, a.id, b.id), 250);
  const road = writeRoadKm(r.data, a.id, b.id, 250);
  assert.equal(road.created, true);
  assert.equal(road.edge.km, 250);
  assert.equal(road.edge.source, 'map');
  const again = writeRoadKm(road.data, b.id, a.id, 260.04);
  assert.equal(again.created, false, 'the same pair, either direction: the road is updated');
  assert.equal(again.data.edges.length, 1);
  assert.equal(again.edge.km, 260);
  assert.throws(() => writeRoadKm(again.data, a.id, b.id, 0), /больше нуля/);
});

test('the map survives a save and load, loses pins of removed cards, and can be removed', () => {
  const { data, map, a, b } = base();
  let r = setPin(updateMap(data, map.id, { kmPerPx: 0.25, name: 'Тарантрис, общая' }).data, map.id, a.id, 10, 20);
  r = setPin(r.data, map.id, b.id, 30, 40);
  const loaded = normalizeWorlds(JSON.parse(JSON.stringify(r.data)));
  assert.equal(loaded.maps[0].kmPerPx, 0.25);
  assert.equal(loaded.maps[0].name, 'Тарантрис, общая');
  assert.equal(loaded.maps[0].width, 4000);
  assert.equal(loaded.maps[0].pins.length, 2);
  assert.equal(removeEntry(loaded, a.id).maps[0].pins.length, 1);
  assert.equal(removeMap(loaded, map.id).maps.length, 0);
  assert.throws(() => addMap(data, { worldId: 'nope', image: 'x', width: 1, height: 1 }), /выберите мир/);
  assert.throws(() => addMap(data, { worldId: map.worldId, image: 'x' }), /размер/);
});

test('the bubble over pins is a choice of the map: kept, cleaned on load, switched off by removing it', () => {
  const { data, map } = base();
  const on = updateMap(data, map.id, { pinBubble: true }).data;
  assert.equal(on.maps[0].pinBubble, true);
  assert.equal(normalizeWorlds(JSON.parse(JSON.stringify(on))).maps[0].pinBubble, true, 'survives a reload');
  assert.equal(normalizeWorlds({ ...JSON.parse(JSON.stringify(on)), maps: [{ ...on.maps[0], pinBubble: 'yes' }] }).maps[0].pinBubble, undefined, 'only a true is kept');
  assert.equal(updateMap(on, map.id, { pinBubble: false }).data.maps[0].pinBubble, undefined);
});
