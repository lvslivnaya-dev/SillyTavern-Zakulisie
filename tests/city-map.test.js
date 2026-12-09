import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { cardsOfCity, cityOfEntry, cleanCity, markCity } from '../src/core/city-map.js';
import { addEntry, addWorld, emptyWorlds, normalizeWorlds, removeEntry } from '../src/core/worlds.js';
import { addMap, setPin } from '../src/core/worlds-maps.js';

function world() {
  let data = emptyWorlds();
  const made = addWorld(data, { name: 'Йорлуг' });
  data = made.data;
  const worldId = made.world.id;
  const ids = {};
  for (const [name, type] of [['Тосва', 'city'], ['Лавка', 'room'], ['Рынок', 'infrastructure']]) {
    const entry = addEntry(data, { worldId, type, name });
    data = entry.data;
    ids[name] = entry.entry.id;
  }
  const map = addMap(data, { worldId, name: 'Мир', image: 'maps/world.png', width: 2000, height: 1000, kmPerPx: 3 });
  return { data: map.data, parentId: map.map.id, worldId, ids };
}

test('a picture of a town is joined to the spot of the world map, once per card; the card gets a pin there', () => {
  const { data, parentId, worldId, ids } = world();
  const picture = addMap(data, { worldId, name: 'Тосва', image: 'maps/tosva.png', width: 900, height: 600, source: 'other' });
  const first = markCity(picture.data, picture.map.id, { parentId, x: 500, y: 400, entryId: ids['Тосва'] });
  assert.deepEqual(first.map.city, { parentId, at: { x: 500, y: 400 }, entryId: ids['Тосва'] });
  assert.ok(first.data.maps[0].pins.some(pin => pin.entryId === ids['Тосва'] && pin.x === 500));
  assert.equal(cityOfEntry(first.data, parentId, ids['Тосва']).id, picture.map.id);
  const other = addMap(first.data, { worldId, name: 'Ещё', image: 'maps/x.png', width: 10, height: 10, source: 'other' });
  assert.throws(() => markCity(other.data, other.map.id, { parentId, x: 1, y: 1, entryId: ids['Тосва'] }), /уже есть/);
  assert.throws(() => markCity(other.data, other.map.id, { parentId: picture.map.id, x: 1, y: 1 }), /карте мира/);
  assert.equal(markCity(other.data, other.map.id, { parentId, x: 7, y: 8 }).map.city.entryId, undefined, 'a town may have no card');
});

test('the town is kept through saving; an old hand-built town keeps its place; cards of the town are listed', () => {
  const { data, parentId, worldId, ids } = world();
  const picture = addMap(data, { worldId, name: 'Тосва', image: 'maps/tosva.png', width: 900, height: 600, source: 'other' });
  const step = markCity(picture.data, picture.map.id, { parentId, x: 500, y: 400, entryId: ids['Тосва'] });
  const withCards = setPin(step.data, picture.map.id, ids['Лавка'], 100, 100).data;
  const back = normalizeWorlds(JSON.parse(JSON.stringify(withCards)));
  const city = cityOfEntry(back, parentId, ids['Тосва']);
  assert.deepEqual(cardsOfCity(back, city).map(entry => entry.name), ['Лавка']);
  const gone = removeEntry(back, ids['Лавка']);
  assert.deepEqual(cardsOfCity(gone, cityOfEntry(gone, parentId, ids['Тосва'])), []);
  assert.deepEqual(cleanCity({ from: { mapId: parentId, x: 10, y: 20, w: 50, h: 30 }, shapes: [{ id: 'a' }], entryId: 'e' }), { parentId, at: { x: 35, y: 35 }, entryId: 'e' });
  assert.equal(cleanCity({ at: { x: 1, y: 1 } }), null);
});

test('the map page: a press on a pin offers the card or the picture of the town; a town shows its cards over the world map', async () => {
  const dom = new JSDOM('<!doctype html><body></body>', { pretendToBeVisual: true });
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  for (const name of ['Node', 'Element', 'HTMLElement', 'Event', 'MouseEvent']) globalThis[name] = dom.window[name];
  const { createMapView } = await import('../src/ui/pages/encyclopedia-map.js');
  const start = world();
  let data = setPin(start.data, start.parentId, start.ids['Тосва'], 600, 400).data;
  const enc = { get data() { return data; }, apply(change) { data = change(data).data; }, tripInfo: () => null, selection: () => ({}) };
  const view = createMapView({ ctx: { render: () => draw(), options: {}, snapshot: {} }, enc: () => enc, invoke: async () => ({}), attempt: run => run(), setStatus() {}, openEntry() {} });
  let page;
  function draw() { page = view.renderMap(data, data.worlds[0].id); document.body.replaceChildren(page); }
  draw();
  const press = text => { const node = [...page.querySelectorAll('button')].find(item => item.textContent === text); assert.ok(node, text); node.click(); };
  const canvas = () => page.querySelector('.ke-mapsvg');
  const point = (node, type, x, y) => node.dispatchEvent(Object.assign(new dom.window.MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 }), { pointerId: 1 }));
  const pin = () => canvas().querySelector(`.ke-mpin[data-entry="${start.ids['Тосва']}"] .ke-mpin-dot`);
  point(pin(), 'pointerdown', 240, 200);
  point(pin(), 'pointerup', 240, 200);
  assert.ok([...page.querySelectorAll('.ke-ctx button')].some(item => item.textContent === '📖 Открыть карточку'), 'a press on a pin opens its menu');
  press('🏙 Загрузить карту города');
  assert.ok(page.querySelector('.ke-citynew'));
  assert.ok([...page.querySelectorAll('button')].some(item => item.textContent === 'Выбрать картинку города'));
  press('Отмена');
  canvas().dispatchEvent(new dom.window.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 100, clientY: 100 }));
  press('🏙 Карта города здесь…');
  assert.ok(page.querySelector('.ke-citynew'), 'the right button on a bare place starts a town there');
  press('Отмена');
  const picture = addMap(data, { worldId: start.worldId, name: 'Тосва', image: 'maps/tosva.png', width: 900, height: 600, source: 'other' });
  data = markCity(picture.data, picture.map.id, { parentId: start.parentId, x: 600, y: 400, entryId: start.ids['Тосва'] }).data;
  data = setPin(data, picture.map.id, start.ids['Лавка'], 100, 100).data;
  draw();
  assert.ok(canvas().querySelector('.ke-mpin[data-city] .ke-mcityring'));
  pin().dispatchEvent(new dom.window.MouseEvent('pointermove', { bubbles: true, clientX: 240, clientY: 200 }));
  assert.match(page.querySelector('.ke-pinbubble.town').textContent, /Тосва[\s\S]*Лавка/);
  page.querySelector('[aria-label="Ещё"]').click();
  assert.match(page.textContent, /Города на карте: 1/);
});
