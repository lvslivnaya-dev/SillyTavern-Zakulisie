import test from 'node:test';
import assert from 'node:assert/strict';
import { addEntry, addWorld, emptyWorlds, normalizeWorlds, picturesOf } from '../src/core/worlds.js';
import { addMap, addMapFromTemplate, removeMap, removeMapTemplate, saveMapTemplate, setPin } from '../src/core/worlds-maps.js';
import { togglePin } from '../src/core/encyclopedia-pins.js';

test('a shared template of a map: no pins, any world, keeps its picture; the map section pins', () => {
  let r = addWorld(emptyWorlds(), { name: 'Один' }); let data = r.data; const one = r.world.id;
  r = addWorld(data, { name: 'Два' }); data = r.data; const two = r.world.id;
  const city = addEntry(data, { worldId: one, type: 'city', name: 'А' }); data = city.data;
  r = addMap(data, { worldId: one, name: 'Земли', image: '/a.png', width: 100, height: 80, kmPerPx: 2 }); data = r.data; const mapId = r.map.id;
  data = setPin(data, mapId, city.entry.id, 5, 5).data;
  const saved = saveMapTemplate(data, mapId); data = normalizeWorlds(removeMap(saved.data, mapId));
  assert.ok(picturesOf(data).includes('/a.png'));
  const made = addMapFromTemplate(data, saved.template.id, two);
  assert.deepEqual([made.map.worldId, made.map.kmPerPx, made.map.pins], [two, 2, []]);
  assert.equal(removeMapTemplate(made.data, saved.template.id).data.mapTemplates.length, 0);
  assert.deepEqual(togglePin([], { group: 'map', type: 'all' }).pins, [{ group: 'map', type: 'all' }]);
});
