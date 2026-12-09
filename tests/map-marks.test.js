import test from 'node:test';
import assert from 'node:assert/strict';
import { addEntry, addWorld, emptyWorlds, normalizeWorlds } from '../src/core/worlds.js';
import { addMap, setPin } from '../src/core/worlds-maps.js';
import { PIN_COLORS, PIN_MARKS, kindOfPin, markPath, pinLook, setKindLook, setPinLook } from '../src/core/map-marks.js';

function world() {
  let data = emptyWorlds();
  const made = addWorld(data, { name: 'Мир', kind: 'original' });
  data = made.data;
  const add = spec => { const r = addEntry(data, { worldId: made.world.id, ...spec }); data = r.data; return r.entry; };
  const capital = add({ type: 'city', name: 'Стольный', tags: ['Столица'] });
  const city = add({ type: 'city', name: 'Город' });
  const village = add({ type: 'village', name: 'Деревня' });
  const mapped = addMap(data, { worldId: made.world.id, name: 'Карта', image: 'm.png', width: 100, height: 100 });
  data = mapped.data;
  [capital, city, village].forEach((entry, at) => { data = setPin(data, mapped.map.id, entry.id, 10 * at + 10, 10).data; });
  const map = () => data.maps[0];
  const pin = entry => map().pins.find(item => item.entryId === entry.id);
  return { data, mapId: mapped.map.id, capital, city, village, map, pin };
}

test('by itself: a capital (a city tagged «столица») has its own sign, cities and villages their own colours', () => {
  const { data, capital, city, village } = world();
  const map = data.maps[0];
  const look = entry => pinLook(map, map.pins.find(pin => pin.entryId === entry.id), data.entries.find(item => item.id === entry.id));
  assert.equal(kindOfPin(capital), 'capital');
  assert.equal(look(capital).mark, 'star');
  assert.equal(look(city).mark, 'dot');
  assert.notEqual(look(city).color, look(village).color);
  assert.ok(Object.hasOwn(PIN_COLORS, look(city).color));
});

test('the person chooses: for a whole kind, and for one pin over it; empty takes the choice back; it survives the reading of the file', () => {
  const start = world();
  let data = setKindLook(start.data, start.mapId, 'village', { color: 'blue', mark: 'square' }).data;
  data = setPinLook(data, start.mapId, start.city.id, { color: 'pink' }).data;
  data = normalizeWorlds(JSON.parse(JSON.stringify(data)));
  const map = data.maps[0];
  const look = entry => pinLook(map, map.pins.find(pin => pin.entryId === entry.id), entry);
  assert.deepEqual(look(start.village), { color: 'blue', mark: 'square' });
  assert.deepEqual(look(start.city), { color: 'pink', mark: 'dot' });
  data = setPinLook(data, start.mapId, start.city.id, { color: '' }).data;
  data = setKindLook(data, start.mapId, 'village', { color: '', mark: '' }).data;
  assert.equal(data.maps[0].looks, undefined);
  assert.ok(!('color' in data.maps[0].pins.find(pin => pin.entryId === start.city.id)));
});

test('what is not in the lists is not kept; every sign has an outline', () => {
  const start = world();
  const data = setPinLook(start.data, start.mapId, start.city.id, { color: 'url(x)', mark: 'skull' }).data;
  assert.deepEqual(Object.keys(data.maps[0].pins[1]).sort(), ['entryId', 'x', 'y']);
  for (const mark of Object.keys(PIN_MARKS)) assert.match(markPath(mark, 10, 20, 8), /^M[\d. ,\-MLAZ]+Z$/i);
});
