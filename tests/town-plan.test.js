import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { addEntry, addWorld, emptyWorlds, normalizeWorlds } from '../src/core/worlds.js';
import { emptySelection, setPlaceMark } from '../src/core/worlds-chat.js';
import { planEncyclopedia } from '../src/core/worlds-prompt.js';
import { addTownMap, setPin, setTown, transferMap } from '../src/core/worlds-maps.js';
import { wishWords } from '../src/core/town-style.js';
import { SEA_SIDES, TOWN, TOWN_SIZES, cleanTown, describeTown, hintsOf, inside, placeSpots, redrawTown, townLayout, townPlanOf } from '../src/core/town-plan.js';
import { parseTown, parseWish } from '../src/integration/plan-generation.js';

/** A chat in which every world was switched on by hand (worlds without a narrator card are off by themselves). */
const everyWorld = () => ({ worlds: new Proxy({}, { get: () => true }), entries: {} });

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.Node = dom.window.Node;
const { townCard, townPlaces } = await import('../src/ui/pages/encyclopedia-town.js');
const { townSvg } = await import('../src/ui/town-svg.js');

const middle = polygon => ({ x: polygon.reduce((sum, p) => sum + p.x, 0) / polygon.length, y: polygon.reduce((sum, p) => sum + p.y, 0) / polygon.length });

test('every size and water gives a town: the same each time, no house in the water', () => {
  for (const size of Object.keys(TOWN_SIZES)) {
    for (const sea of Object.keys(SEA_SIDES)) {
      for (let seed = 1; seed < 5; seed += 1) {
        const layout = townLayout({ seed, size, sea, lake: true });
        assert.ok(layout.buildings.length + layout.towers.length > (size === 'village' ? 12 : 40), `${size} ${sea} ${seed}: ${layout.buildings.length} houses`);
        assert.equal(Boolean(layout.sea), Boolean(sea));
        const wet = [...layout.buildings, ...layout.towers].filter(house => [layout.sea, layout.lake].some(water => water && inside(middle(house), water.polygon)));
        assert.equal(wet.length, 0);
        assert.ok(layout.roads.length >= 1);
      }
    }
  }
  const one = JSON.stringify(townLayout({ seed: 7, size: 'city', sea: 'east', lake: false }).buildings);
  townLayout({ seed: 8, size: 'city' });
  assert.equal(JSON.stringify(townLayout({ seed: 7, size: 'city', sea: 'east', lake: false }).buildings), one);
});

test('places stand where their words say, and keep apart', () => {
  assert.deepEqual(hintsOf('Маяк', 'Стоит на окраине, у моря.'), { water: 'sea', zone: 'edge' });
  assert.deepEqual(hintsOf('Бар', 'В центре, на северо-западе от вокзала нет ничего'), { zone: 'center', dir: 'nw' });
  assert.deepEqual(hintsOf('Спортзал', 'Паркет и скамейки'), {});
  const plan = { kind: 'town', seed: 3, size: 'district', sea: 'east', lake: false, style: { shape: 'round', pattern: 'grid', river: false, wall: false, density: 'normal' }, spots: [] };
  const placed = placeSpots(plan, [
    { id: 'a', name: 'Порт', text: '' }, { id: 'b', name: 'Бар', text: 'в центре' }, { id: 'c', name: 'Ферма', text: 'на западе, на окраине' },
    ...Array.from({ length: 12 }, (unused, index) => ({ id: `x${index}`, name: `Дом ${index}` })),
  ]);
  const at = id => placed.spots.find(spot => spot.id === id);
  assert.equal(placed.spots.length, 15);
  assert.ok(at('a').x > TOWN.w * 0.6, 'the port is by the sea');
  const { centre } = townLayout(plan);
  assert.ok(Math.hypot(at('b').x - centre.x, at('b').y - centre.y) < 150);
  assert.ok(at('c').x < centre.x - 150);
  const close = placed.spots.flatMap((a, i) => placed.spots.slice(i + 1).filter(b => Math.hypot(a.x - b.x, a.y - b.y) < 25));
  assert.equal(close.length, 0);
  assert.deepEqual(placeSpots(placed, [{ id: 'a', name: 'Порт' }]).spots, placed.spots, 'what is on the map stays');
  const redrawn = redrawTown(placed, { seed: 4 });
  assert.equal(redrawn.spots.length, 15);
  const words = describeTown(placed, 'Гавань', {});
  assert.match(words, /Район «Гавань»\./);
  assert.match(words, /море на востоке/);
  assert.match(words, /- «Порт»: [^.]*у моря/);
  assert.match(words, /- «Бар»: в центре\. Ближайшее: «[^»]+» к [а-я-]+у \(\d+ м, пешком около \d+ мин\)/);
});

test('the answer of the model is read; odd values are dropped', () => {
  const out = parseTown({ places: [{ n: 1, zone: 'edge', dir: 'nw', water: 'sea', near: [2, 9, 1] }, { n: 2, zone: 'moon' }] }, 2);
  assert.deepEqual(out[0], { zone: 'edge', dir: 'nw', water: 'sea', near: [1] });
  assert.deepEqual(out[1], { near: [] });
  assert.throws(() => parseTown({ places: [] }, 4), /меньше половины/);
  assert.equal(cleanTown({ kind: 'town', size: 'moon', sea: 'up', spots: [{ id: 'a', x: 5000, y: -1 }] }).spots[0].x, TOWN.w);
});

test('a drawn map is a map of «Карта»: pins, redrawing, the words for the model from a marked place', () => {
  let { data, world } = addWorld(emptyWorlds(), { name: 'Чикаго', kind: 'original' });
  const add = spec => { const result = addEntry(data, { worldId: world.id, ...spec }); data = result.data; return result.entry; };
  add({ type: 'district', name: 'Саут-сайд', essence: 'Район' });
  const bar = add({ type: 'object', name: 'Бар Алиби', essence: 'Бар на западе' });
  const back = add({ type: 'object', name: 'Подсобка', parentId: bar.id, essence: 'Склад' });
  add({ type: 'object', name: 'Дом Галлагеров', essence: 'Дом' });
  assert.deepEqual(townPlaces(data, world.id).map(place => place.name).sort(), ['Бар Алиби', 'Дом Галлагеров']);

  data = addTownMap(data, { worldId: world.id, name: 'Район', size: 'district', sea: 'east', lake: false }).data;
  const map = () => data.maps[0];
  const deps = { ctx: { render() {} }, enc: () => ({ apply: change => { const next = change(data); data = next.data ?? next; } }), invoke() {}, attempt: run => run(), state: {} };
  let card = townCard(data, map(), deps);
  [...card.querySelectorAll('button')].find(item => item.textContent.startsWith('📍 Расставить места (2)')).click();
  assert.equal(map().pins.length, 2);
  const kept = normalizeWorlds(JSON.parse(JSON.stringify(data))).maps[0];
  assert.deepEqual(kept.town, { seed: 1, size: 'district', sea: 'east', lake: false });
  assert.deepEqual(normalizeWorlds({ ...data, maps: [{ ...map(), town: { ...map().town, style: { wall: true, pattern: 'nonsense' }, wish: ' стена ' } }] }).maps[0].town, { seed: 1, size: 'district', sea: 'east', lake: false, style: { wall: true }, wish: 'стена' });
  assert.equal(kept.pins.length, 2);
  card = townCard(data, map(), deps);
  assert.deepEqual([...card.querySelectorAll('select')].map(item => item.value), ['district', 'east']);
  assert.match(card.querySelector('.ke-plan-words').textContent, /«Бар Алиби»: [^.]*запад/);

  const said = scale => describeTown(townPlanOf({ ...map(), kmPerPx: scale }, data.entries), 'Район');
  assert.notEqual(said(0.001), said(0.01), 'the distances set on the map are told to the model');
  data = setTown(data, map().id, { size: 'city' }).data;
  assert.equal(map().kmPerPx, 0.0035);
  assert.equal(map().pins.length, 2);

  // a room inside a pinned house brings the map too
  const mapSent = mark => planEncyclopedia(data, everyWorld(), { messages: [], narratorIds: [], mark }).items.filter(item => item.status === 'sent' && item.section.kind === 'map');
  assert.equal(mapSent(setPlaceMark(null, back.id, 'here', true)).length, 1);
  assert.equal(mapSent(setPlaceMark(null, bar.id, 'going', true)).length, 1);
  assert.equal(mapSent(null).length, 0);

  const picture = townSvg(townPlanOf(map(), data.entries), {});
  assert.equal(picture.querySelectorAll('.ku-town-spot').length, 2);
  assert.match(picture.querySelector('style').textContent, /\.ku-town-houses/);
});

test('another seed is another town; the wishes hold while the rest changes', () => {
  const kinds = new Set();
  const shapes = new Set();
  for (let seed = 1; seed < 30; seed += 1) {
    const layout = townLayout({ seed, size: 'city' });
    kinds.add(layout.style.pattern);
    shapes.add(`${layout.style.streets} ${layout.style.shape} ${layout.style.river} ${layout.style.rings}`);
  }
  assert.equal(kinds.size, 5);
  assert.ok(shapes.size > 12);
  for (const pattern of ['grid', 'organic', 'radial', 'quarters', 'line']) {
    for (const size of Object.keys(TOWN_SIZES)) {
      for (const style of [{ pattern, density: 'sparse', houses: 'large', streets: 'wide' }, { pattern, wall: true, river: true, highrise: true, roundabouts: true, rings: 2, density: 'dense' }]) {
        for (let seed = 1; seed < 4; seed += 1) {
          const layout = townLayout({ seed, size, sea: 'south', lake: true, style });
          assert.ok(layout.buildings.length + layout.towers.length > 8, `${pattern} ${size} ${seed}: ${layout.buildings.length}`);
        }
      }
    }
  }
  const tokyo = wishWords('что-то типа Токио');
  assert.equal(tokyo.size, 'city');
  assert.equal(tokyo.style.highrise, true);
  const small = wishWords('маленькие, улицы широкие, круговое движение');
  assert.deepEqual(small.style, { streets: 'wide', houses: 'small', roundabouts: true, rings: 1 });
  for (let seed = 1; seed < 10; seed += 1) assert.ok(townLayout({ seed, size: 'district', style: small.style }).circles.length >= 0);
  assert.deepEqual(parseWish({ size: 'city', pattern: 'grid', roads: 99, lake: 'да' }), { size: 'city', style: { pattern: 'grid', roads: 6 } });
  assert.throws(() => parseWish({}), /не поняла/);
});

test('a map is copied and moved between worlds, with the cards of its pins or without', () => {
  let { data, world } = addWorld(emptyWorlds(), { name: 'Первый', kind: 'original' });
  const second = addWorld(data, { name: 'Второй', kind: 'original' });
  data = second.data;
  const add = (worldId, spec) => { const result = addEntry(data, { worldId, ...spec }); data = result.data; return result.entry; };
  const bar = add(world.id, { type: 'object', name: 'Бар' });
  const cat = add(world.id, { type: 'fauna', name: 'Кот' });
  add(second.world.id, { type: 'object', name: 'бар' });
  data = addTownMap(data, { worldId: world.id, name: 'Район', size: 'district' }).data;
  data = setPin(data, data.maps[0].id, bar.id, 100, 100).data;
  data = setPin(data, data.maps[0].id, cat.id, 200, 200).data;
  const id = data.maps[0].id;
  const twin = transferMap(data, id, world.id, { copy: true });
  assert.equal(twin.map.name, 'Район (копия)');
  assert.equal(twin.map.pins.length, 2);
  const other = transferMap(data, id, second.world.id, { copy: true });
  assert.equal(other.lost, 1);
  assert.equal(other.data.maps.length, 2);
  const withCards = transferMap(data, id, second.world.id, { copy: true, cards: true });
  assert.equal(withCards.lost, 0);
  assert.ok(withCards.map.pins.every(pin => withCards.data.entries.find(entry => entry.id === pin.entryId).worldId === second.world.id));
  const moved = transferMap(data, id, second.world.id, { cards: true });
  assert.equal(moved.data.maps.length, 1);
  assert.equal(moved.map.pins.length, 2);
  assert.equal(moved.data.entries.find(entry => entry.id === cat.id).worldId, second.world.id);
  assert.equal(normalizeWorlds(JSON.parse(JSON.stringify(moved.data))).maps[0].pins.length, 2);
  assert.equal(data.maps[0].worldId, world.id, 'the input is not changed');
});
