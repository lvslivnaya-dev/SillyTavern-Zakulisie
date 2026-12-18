/** Карты городов: выдуманный город из зерна, настоящий из ответа OpenStreetMap, сборка с моделью и запись на карту. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateCity, lookOfPlace } from '../src/core/city-gen.js';
import { boxAround, drawOsm, overpassQuery, placeOnMap } from '../src/core/osm-map.js';
import { buildCity, parseIdea, redrawCity } from '../src/integration/city-build.js';
import { applyCity } from '../src/core/city-apply.js';
import { emptyWorlds, normalizeWorlds, addEntry } from '../src/core/worlds.js';
import { addMap } from '../src/core/worlds-maps.js';

const places = [{ id: 'a', name: 'Замок' }, { id: 'b', name: 'Таверна «Три ворона»' }, { id: 'c', name: 'Дом Мии', dir: 'w' }, { id: 'd', name: 'Речные склады' }];
const draw = async () => 'data:image/jpeg;base64,AAAA';

test('an invented town: the same seed gives the same picture, every place has its own spot', () => {
  for (const style of ['modern', 'medieval', 'village']) {
    for (const water of ['', 'river', 'sea']) {
      for (const seed of [1, 7, 90000]) {
        const town = generateCity({ seed, style, water, districts: ['Нижний', 'Верхний'], places });
        assert.equal(town.spots.length, places.length, `${style} ${water} ${seed}`);
        assert.equal(new Set(town.spots.map(s => `${s.x},${s.y}`)).size, places.length);
        assert.ok(town.spots.every(s => s.x >= 0 && s.x <= town.width && s.y >= 0 && s.y <= town.height));
        assert.ok(town.labels.some(l => l.k === 'street'), 'улицы подписаны');
        assert.ok(!/NaN|undefined|Infinity/.test(town.svg), `${style} ${water} ${seed}`);
      }
    }
  }
  assert.equal(generateCity({ seed: 5, places }).svg, generateCity({ seed: 5, places }).svg);
  assert.notEqual(generateCity({ seed: 5 }).svg, generateCity({ seed: 6 }).svg);
  assert.equal(lookOfPlace('Парк у пруда'), 'park');
});

const way = (tags, ...points) => ({ type: 'way', tags, geometry: points.map(([lat, lon]) => ({ lat, lon })) });
const osm = [
  way({ highway: 'primary', name: '外苑東通り', 'name:ru': 'улица Гайэн' }, [35.660, 139.725], [35.660, 139.740]),
  way({ highway: 'residential', name: 'Imoarai-zaka' }, [35.655, 139.730], [35.668, 139.731]),
  way({ building: 'yes' }, [35.6625, 139.7330], [35.6625, 139.7333], [35.6628, 139.7333], [35.6628, 139.7330], [35.6625, 139.7330]),
  way({ building: 'yes' }, [35.6600, 139.7300], [35.6600, 139.7303], [35.6603, 139.7303], [35.6603, 139.7300], [35.6600, 139.7300]),
  way({ natural: 'coastline' }, [35.652, 139.725], [35.653, 139.742]),
];

test('a real place: the square, the drawing, the street names and the spots', () => {
  const box = boxAround(35.6624, 139.7334, 'district');
  assert.match(overpassQuery(box), /building/);
  assert.doesNotMatch(overpassQuery(boxAround(35, 139, 'city')), /building/);
  const map = drawOsm(osm, box);
  assert.equal(map.width, 4800);
  assert.deepEqual(map.streets.map(s => s.ru), ['улица Гайэн', '']);
  assert.equal(map.spots.length, 2);
  assert.ok(map.svg.includes('OpenStreetMap') && !/NaN|undefined/.test(map.svg));
  const put = placeOnMap(map.spots, [{ id: 'x', name: 'Бар' }, { id: 'y', name: 'Дом' }], map);
  assert.equal(put.length, 2);
});

const answer = JSON.stringify({
  roads: ['улица Один'], districts: ['Старый'], existing: [{ n: 1, zone: 'edge', dir: 'e' }], translations: ['склон Имоараи'],
  places: [{ name: 'Аптека Мори', zone: 'center', essence: 'Ночная аптека.', look: 'Зелёный крест.', plan: 'Зал и склад.', inside: 'Стеллажи.', people: 'Мори.', air: 'Тихо.' }],
});
const model = { generateRaw: async () => answer };

test('the model: new places come with all their sections', () => {
  const idea = parseIdea(answer, { existing: 1, places: 3 });
  assert.equal(idea.places[0].sections.length, 5);
  assert.deepEqual(idea.existing[0], { zone: 'edge', dir: 'e' });
  assert.throws(() => parseIdea('{"places":[]}', { places: 3 }), SyntaxError);
});

function world() {
  let data = { ...emptyWorlds(), worlds: [{ id: 'w', name: 'Мир', kind: 'original', narrators: 'all' }] };
  const city = addEntry(data, { worldId: 'w', type: 'city', name: 'Вельгард' });
  const house = addEntry(city.data, { worldId: 'w', type: 'infrastructure', name: 'Дом Мии', parentId: city.entry.id });
  return { data: house.data, city: city.entry, house: house.entry };
}

test('a built town becomes a map with cards and pins; another layout keeps them', async () => {
  const { data, city, house } = world();
  const result = await buildCity(model, { source: 'gen', style: 'medieval', water: 'river', count: 1, world: { name: 'Мир' }, town: { name: 'Вельгард' }, existing: [{ id: house.id, name: house.name, text: '' }] }, { draw });
  assert.equal(result.places.length, 1);
  assert.equal(result.spots.length, 2);
  const made = addMap(data, { worldId: 'w', name: 'Вельгард', image: 'user/images/a.jpg', width: result.width, height: result.height, source: 'other' });
  const done = normalizeWorlds(applyCity(made.data, made.map.id, result, { entryId: city.id }).data);
  const map = done.maps[0];
  assert.equal(map.pins.length, 2);
  assert.equal(map.build.entryId, city.id);
  assert.ok(map.labels.length);
  const pharmacy = done.entries.find(e => e.name === 'Аптека Мори');
  assert.equal(pharmacy.parentId, city.id);
  assert.ok(pharmacy.sections.some(s => s.title === 'Планировка' && s.text === 'Зал и склад.'));
  const again = await redrawCity(map.build, [{ id: house.id, name: house.name }], { draw });
  assert.equal(again.build.seed, map.build.seed + 1);
  assert.equal(again.spots[0].id, house.id);
});

test('a real place goes through the map services, with a second try when one is busy', async () => {
  const asked = [];
  const fetchImpl = async (url, options) => {
    asked.push(String(url));
    if (String(url).includes('nominatim')) return { ok: true, json: async () => [{ lat: '35.6624', lon: '139.7334' }] };
    assert.ok(options.body);
    return asked.length < 3 ? { ok: false, status: 502 } : { ok: true, json: async () => ({ elements: osm }) };
  };
  const result = await buildCity(model, { source: 'real', query: 'Роппонги, Токио', size: 'district', count: 1, world: { name: 'Мир' }, town: { name: 'Роппонги' }, existing: [] }, { draw, fetchImpl, wait: 1 });
  assert.equal(asked.length, 3);
  assert.deepEqual(result.labels.map(l => l.t), ['улица Гайэн', 'склон Имоараи']);
  assert.equal(result.spots.length, 1);
  assert.equal(result.build.source, 'real');
});

test('the cards of a world are offered for a town map: rooms of a house and cards of another town are not ticked in', async () => {
  const { cardsForMap } = await import('../src/ui/pages/encyclopedia-city.js');
  const card = (id, type, parentId = '') => ({ id, name: id, type, parentId, worldId: 'w', sections: [] });
  const data = { entries: [card('tokyo', 'city'), card('osaka', 'city'), card('penthouse', 'infrastructure'), card('bedroom', 'room', 'penthouse'), card('club', 'infrastructure', 'tokyo'), card('bar', 'infrastructure', 'osaka')] };
  assert.deepEqual(cardsForMap(data, 'w', 'tokyo').map(item => [item.id, item.on]), [['bar', false], ['club', true], ['penthouse', true]]);
});

test('a built town takes in a card it lacks once: a pin taken away by hand does not come back', async () => {
  const { settleCards } = await import('../src/core/city-apply.js');
  const data = { maps: [{ id: 'm', width: 1000, height: 800, build: { source: 'real' }, pins: [{ entryId: 'club', x: 500, y: 400 }] }] };
  const first = settleCards(data, 'm', ['club', 'penthouse']);
  assert.deepEqual(first.added, ['penthouse']);
  first.data.maps[0].pins = first.data.maps[0].pins.filter(pin => pin.entryId !== 'penthouse');
  assert.deepEqual(settleCards(first.data, 'm', ['club', 'penthouse']).added, []);
});

test('a real town is cut around the district a card names', async () => {
  const { findAreas } = await import('../src/integration/city-build.js');
  const { boxAround, pixelsOf } = await import('../src/core/osm-map.js');
  const asked = [];
  const fetchImpl = async url => { asked.push(decodeURIComponent(url)); return { ok: true, json: async () => [{ lat: '35.66', lon: '139.73' }] }; };
  const areas = await findAreas('Токио', [{ area: 'Minato' }, {}], ['card', 'other'], { lat: 35.677, lon: 139.764 }, { fetchImpl, wait: 0 });
  assert.match(asked[0], /Minato, Токио/);
  const size = { width: 3200, height: 2400 };
  assert.equal(pixelsOf(boxAround(35.677, 139.764, 'district'), areas.get('Minato'), size), null);
  assert.deepEqual(pixelsOf(boxAround(35.66, 139.73, 'district'), areas.get('Minato'), size), { x: 1600, y: 1200 });
});

test('the built town is told to the model: the street of a place, the time to it, and that there is more than the marked places', async () => {
  const { cityBrief } = await import('../src/core/city-words.js');
  const map = { id: 'm', name: 'Токио', image: 'i', kmPerPx: 0.001, build: { source: 'real' }, labels: [{ t: 'улица Роппонги', k: 'street', p: [[0, 100], [2000, 100]] }], pins: [{ entryId: 'home', x: 100, y: 110 }, { entryId: 'club', x: 900, y: 110 }] };
  const text = cityBrief(map, 'home', new Map([['home', 'Пентхаус'], ['club', 'Клуб']]));
  assert.match(text, /From Пентхаус \(улица Роппонги\)/);
  assert.match(text, /- Клуб \(улица Роппонги\): 800 m, about 12 min on foot \/ 4 min by car, along улица Роппонги/);
  assert.match(text, /never treat this list as all there is/);
});

