import test from 'node:test';
import assert from 'node:assert/strict';
import { addEntry, addWorld, emptyWorlds, normalizeWorlds } from '../src/core/worlds.js';
import { emptySelection, setPlaceMark } from '../src/core/worlds-chat.js';
import { planEncyclopedia } from '../src/core/worlds-prompt.js';
import { addMap, addStreet, addTownMap, removeStreet, setPin, setTown, takeMainStreets, updateStreet } from '../src/core/worlds-maps.js';
import { routeOnMap, routeWords } from '../src/core/town-route.js';
import { describeTown, townPlanOf } from '../src/core/town-plan.js';
import { describeTrip, normalizeTrip } from '../src/core/worlds-travel.js';
import { suggestJourney } from '../src/core/worlds-journey.js';

/** A chat in which every world was switched on by hand (worlds without a narrator card are off by themselves). */
const everyWorld = () => ({ worlds: new Proxy({}, { get: () => true }), entries: {} });

function world() {
  let { data, world: made } = addWorld(emptyWorlds(), { name: 'Город', kind: 'original' });
  const ids = {};
  for (const name of ['Дом', 'Бар', 'Школа', 'Склад']) { const added = addEntry(data, { worldId: made.id, type: 'object', name, essence: name }); data = added.data; ids[name] = added.entry.id; }
  return { data, worldId: made.id, ids };
}

test('the way goes along the streets, names them and says what it goes past, and on which side', () => {
  let { data, worldId, ids } = world();
  data = addMap(data, { worldId, name: 'План', image: 'x.png', width: 1000, height: 700, kmPerPx: 0.001 }).data;
  const id = data.maps[0].id;
  for (const [name, x, y] of [['Дом', 100, 110], ['Бар', 300, 80], ['Школа', 510, 400], ['Склад', 900, 650]]) data = setPin(data, id, ids[name], x, y).data;
  data = addStreet(data, id, { name: 'Портовая', kind: 'drive', points: [{ x: 100, y: 100 }, { x: 500, y: 100 }] }).data;
  data = addStreet(data, id, { name: 'Садовая', kind: 'foot', points: [{ x: 500, y: 90 }, { x: 500, y: 400 }] }).data;
  const route = routeOnMap(data, data.maps[0], ids['Дом'], ids['Школа']);
  assert.deepEqual(route.streets, ['Портовая', 'Садовая']);
  assert.deepEqual(route.passes.map(item => [item.name, item.side]), [['Бар', 'слева']]);
  assert.ok(route.metres > 650 && route.metres < 800, String(route.metres));
  assert.match(routeWords(route, 'Дом', 'Школа'), /Путь пешком от «Дом» до «Школа»: около \d+ м, \d+ мин\. По улицам: «Портовая», затем «Садовая»\. По дороге мимо, по порядку: «Бар» \(слева, через \d+ м\)\./);
  assert.deepEqual(routeOnMap(data, data.maps[0], ids['Дом'], ids['Школа'], { mode: 'drive' }).streets, ['Портовая'], 'a car does not take a footway');
  // a picture map with distances tells the model the way, and only it
  const mark = setPlaceMark(setPlaceMark(null, ids['Дом'], 'here', true), ids['Школа'], 'going', true);
  const sent = planEncyclopedia(data, everyWorld(), { messages: [], narratorIds: [], mark }).items.filter(item => item.status === 'sent' && item.section.kind === 'map');
  assert.equal(sent.length, 1);
  assert.match(sent[0].section.text, /мимо, по порядку: «Бар»/);
  const street = data.maps[0].streets[0];
  data = updateStreet(data, id, street.id, { name: 'Морская' }).data;
  assert.equal(normalizeWorlds(JSON.parse(JSON.stringify(data))).maps[0].streets[0].name, 'Морская');
  assert.match(describeTown({ ...townPlanOf(data.maps[0], data.entries), kind: 'town' }, 'План'), /«Бар»[^\n]*на улице «Морская»/);
  data = removeStreet(data, id, street.id).data;
  assert.equal(data.maps[0].streets.length, 1);
  assert.throws(() => addStreet(data, id, { name: ' ', points: [] }), /название/);
});

test('the roads of a drawn town become streets and follow a new picture; the model gets the way with the map', () => {
  let { data, worldId, ids } = world();
  data = addTownMap(data, { worldId, name: 'Район', size: 'district', style: { pattern: 'radial', rings: 1 } }).data;
  const id = data.maps[0].id;
  for (const [name, x, y] of [['Дом', 250, 350], ['Бар', 500, 330], ['Школа', 750, 360]]) data = setPin(data, id, ids[name], x, y).data;
  data = takeMainStreets(data, id).data;
  const count = data.maps[0].streets.length;
  assert.ok(count >= 3);
  assert.throws(() => takeMainStreets(data, id), /уже в списке/);
  data = updateStreet(data, id, data.maps[0].streets[0].id, { name: 'Главная' }).data;
  data = addStreet(data, id, { name: 'Своя', points: [{ x: 10, y: 10 }, { x: 60, y: 60 }] }).data;
  data = setTown(data, id, { seed: 5 }).data;
  assert.ok(data.maps[0].streets.some(item => item.name === 'Главная'));
  assert.ok(data.maps[0].streets.some(item => item.name === 'Своя'));
  const route = routeOnMap(data, data.maps[0], ids['Дом'], ids['Школа']);
  assert.ok(route.ok && route.points.length > 2 && route.metres > 0);
  const mark = setPlaceMark(setPlaceMark(null, ids['Дом'], 'here', true), ids['Школа'], 'going', true);
  const [sent] = planEncyclopedia(data, everyWorld(), { messages: [], narratorIds: [], mark }).items.filter(item => item.section.kind === 'map');
  assert.match(sent.section.text, /^Путь пешком от «Дом» до «Школа»/);
  assert.match(sent.section.text, /Улицы: /);
});

test('a trip along a map: the places gone past are its stops, the model hears what is beside the heroes at this moment', () => {
  let { data, worldId, ids } = world();
  data = addMap(data, { worldId, name: 'План', image: 'x.png', width: 1000, height: 700, kmPerPx: 0.001 }).data;
  const id = data.maps[0].id;
  for (const [name, x, y] of [['Дом', 100, 110], ['Бар', 300, 80], ['Школа', 510, 400], ['Склад', 900, 650]]) data = setPin(data, id, ids[name], x, y).data;
  data = addStreet(data, id, { name: 'Портовая', kind: 'drive', points: [{ x: 100, y: 100 }, { x: 500, y: 100 }] }).data;
  data = addStreet(data, id, { name: 'Садовая', kind: 'foot', points: [{ x: 500, y: 90 }, { x: 500, y: 400 }] }).data;
  const trip = normalizeTrip({ worldId, mapId: id, fromId: ids['Дом'], toId: ids['Школа'], modeId: 'foot' });
  assert.equal(trip.mapId, id);
  const info = describeTrip(data, trip);
  assert.deepEqual(info.stops.map(stop => stop.name), ['Дом', 'Бар', 'Школа']);
  assert.ok(Math.abs(info.total.minutes - (info.km / 4) * 60) < 0.01);
  assert.match(info.line, /The way goes along the streets: Портовая, then Садовая\./);
  assert.match(info.line, /Places they walk past, in order: Бар \(on the left\)\./);
  const near = describeTrip(data, normalizeTrip({ ...trip, at: { leg: 0, fraction: 0.97 } }));
  assert.match(near.line, /Right now they are on the street Портовая\./);
  assert.match(near.line, /Right beside them at this moment: Бар \(on the left\)/);
  assert.match(near.now, /Улица «Портовая»\. Рядом: Бар \(слева\)/);
  assert.ok(near.map.point.x > 260 && near.map.point.x < 340);
  // a place that is off in the chat is not spoken of; a car keeps off the footway; a ship does not go
  const hidden = describeTrip(data, trip, { names: Object.fromEntries(['Дом', 'Школа'].map(name => [ids[name], name])) });
  assert.doesNotMatch(hidden.line, /Бар/);
  assert.deepEqual(describeTrip(data, { ...trip, modeId: 'car' }).line.match(/streets: ([^.]+)/)[1], 'Портовая');
  assert.equal(describeTrip(data, { ...trip, modeId: 'ship' }).ok, false);
  const hint = suggestJourney(data, everyWorld(), { index: 1, text: 'Мы отправились в Школа.', placeText: 'Дом', narratorIds: [] });
  assert.equal(hint?.trip.mapId, id);
});

test('the course of a way by the sides of the world: the picture is north up; a short bend is not a stretch of its own', async () => {
  const { courseOf, windOf } = await import('../src/core/town-route.js');
  assert.equal(windOf({ x: 0, y: 0 }, { x: 0, y: 100 }), 'юг');
  assert.equal(windOf({ x: 0, y: 0 }, { x: 100, y: -100 }), 'северо-восток');
  assert.equal(windOf({ x: 0, y: 0 }, { x: -100, y: 0 }), 'запад');
  const course = courseOf([{ x: 0, y: 0 }, { x: 0, y: 200 }, { x: 10, y: 215 }, { x: 210, y: 215 }]);
  assert.deepEqual(course.map(item => item.wind), ['юг', 'восток'], 'the little step aside lies in a stretch');
  assert.deepEqual(courseOf([{ x: 0, y: 0 }]), []);
});
