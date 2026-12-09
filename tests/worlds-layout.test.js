import test from 'node:test';
import assert from 'node:assert/strict';
import { addEntry, addWorld, emptyWorlds } from '../src/core/worlds.js';
import { addMap, setPin, updateMap } from '../src/core/worlds-maps.js';
import { LAYOUT_TITLE, containersOnMap, formatMeters, layoutFromMap, roomsOnMap, setLayoutSection, windFrom } from '../src/core/worlds-layout.js';

/** A flat on a plan, 0.01 m per pixel: the entrance at the bottom, the corridor above it, the bathroom at the far north end. */
function build({ scale = true } = {}) {
  let data = emptyWorlds();
  const made = addWorld(data, { name: 'Город', kind: 'original' });
  data = made.data;
  const add = spec => { const r = addEntry(data, { worldId: made.world.id, type: 'room', ...spec }); data = r.data; return r.entry; };
  const flat = add({ name: 'Квартира Мины', sections: [{ kind: 'essence' }, { title: 'Вид', text: 'Светлая.', when: 'named' }] });
  const room = (name, x, y) => ({ ...add({ name, parentId: flat.id }), x, y });
  const rooms = [room('Прихожая', 100, 500), room('Коридор', 100, 300), room('Ванная', 100, 50), room('Кухня', 300, 300), room('Спальня', 300, 200)];
  const outside = add({ name: 'Подъезд соседей' });
  const mapped = addMap(data, { worldId: made.world.id, name: 'План', image: 'plan.png', width: 800, height: 600, source: 'other' });
  data = mapped.data;
  if (scale) data = updateMap(data, mapped.map.id, { kmPerPx: 0.00001 }).data;
  for (const item of rooms) data = setPin(data, mapped.map.id, item.id, item.x, item.y).data ?? setPin(data, mapped.map.id, item.id, item.x, item.y);
  return { data, map: mapped.map, flat, rooms, outside };
}

test('the winds: the top of the picture is the north unless said otherwise; y grows downwards', () => {
  assert.equal(windFrom({ x: 0, y: 100 }, { x: 0, y: 0 })[0], 'север');
  assert.equal(windFrom({ x: 0, y: 0 }, { x: 100, y: 100 })[0], 'юго-восток');
  assert.equal(windFrom({ x: 0, y: 0 }, { x: -100, y: 0 })[0], 'запад');
  assert.equal(windFrom({ x: 0, y: 100 }, { x: 0, y: 0 }, 'east')[0], 'восток', 'the top of the picture points east');
  assert.equal(windFrom({ x: 0, y: 100 }, { x: 0, y: 0 }, 'south')[1], 'к югу');
  assert.equal(formatMeters(2), '2 м');
  assert.equal(formatMeters(4.46), '4,5 м');
  assert.equal(formatMeters(12.4), '12 м');
});

test('the rooms of a flat on a map: only the pinned cards inside it; flats with two rooms are offered', () => {
  const { data, map, flat, outside } = build();
  assert.deepEqual(roomsOnMap(data, map.id, flat.id).map(room => room.entry.name).sort(), ['Ванная', 'Кухня', 'Коридор', 'Прихожая', 'Спальня'].sort());
  assert.deepEqual(containersOnMap(data, map.id).map(entry => entry.name), ['Квартира Мины']);
  assert.ok(!roomsOnMap(data, map.id, flat.id).some(room => room.entry.id === outside.id));
});

test('the layout text: from the entrance (found by its name), in metres, the farthest and the closest room, the neighbours', () => {
  const { data, map, flat } = build();
  const result = layoutFromMap(data, map.id, flat.id);
  assert.equal(result.ok, true);
  const lines = result.text.split('\n');
  assert.match(lines[0], /Планировка «Квартира Мины» по плану \(север — вверху плана; расстояния по прямой\)/);
  assert.equal(lines[1], 'Вход: Прихожая.');
  assert.match(result.text, /- Прихожая: вход, отсюда считаются остальные; рядом: Коридор \(2 м\), Кухня \(3 м\), Спальня \(3,5 м\)/);
  assert.match(result.text, /- Коридор: 2 м к северу от входа; самая близкая ко входу/);
  assert.match(result.text, /- Ванная: 4,5 м к северу от входа; самая дальняя от входа; рядом: Коридор \(2,5 м\), Спальня \(2,5 м\), Кухня \(3 м\)/);
  assert.match(result.text, /- Кухня: 3 м к северо-востоку от входа; рядом: Спальня \(1 м\)/);
  // the rooms are listed from the nearest to the entrance to the farthest
  assert.deepEqual(result.rooms.map(room => room.name), ['Прихожая', 'Коридор', 'Кухня', 'Спальня', 'Ванная']);
  assert.equal(result.rooms.at(-1).farthest, true);
});

test('another entrance, another top, no scale: the text follows', () => {
  const { data, map, flat, rooms } = build();
  const fromBath = layoutFromMap(data, map.id, flat.id, { fromId: rooms[2].id });
  assert.match(fromBath.text, /^Планировка[^\n]*\nВход: Ванная\./);
  assert.match(fromBath.text, /- Прихожая: 4,5 м к югу от входа; самая дальняя от входа/);
  const east = layoutFromMap(data, map.id, flat.id, { top: 'east' });
  assert.match(east.text, /восток — вверху плана/);
  assert.match(east.text, /- Ванная: 4,5 м к востоку от входа/);
  const bare = build({ scale: false });
  const noScale = layoutFromMap(bare.data, bare.map.id, bare.flat.id);
  assert.match(noScale.text, /масштаб не задан, расстояний нет/);
  assert.match(noScale.text, /- Ванная: к северу от входа; самая дальняя от входа; рядом: Коридор, Спальня, Кухня\./);
  assert.ok(!/\d м/.test(noScale.text), 'no metres without a scale');
});

test('too few pins say what to do; the section is made once and then replaced, other sections stay', () => {
  const { data, map, flat, outside } = build();
  assert.equal(layoutFromMap(data, map.id, outside.id).ok, false);
  assert.match(layoutFromMap(data, map.id, outside.id).reason, /меньше двух/);
  const once = setLayoutSection(data, flat.id, 'Первый текст.');
  const section = () => once.entries.find(entry => entry.id === flat.id).sections;
  assert.equal(section().filter(item => item.title === LAYOUT_TITLE).length, 1);
  assert.equal(section().find(item => item.title === LAYOUT_TITLE).when, 'scene');
  const id = section().find(item => item.title === LAYOUT_TITLE).id;
  const twice = setLayoutSection(once, flat.id, 'Второй текст.\nВторая строка.');
  const after = twice.entries.find(entry => entry.id === flat.id).sections;
  assert.equal(after.filter(item => item.title === LAYOUT_TITLE).length, 1, 'replaced, not added again');
  assert.equal(after.find(item => item.title === LAYOUT_TITLE).id, id);
  assert.equal(after.find(item => item.title === LAYOUT_TITLE).text, 'Второй текст.\nВторая строка.');
  assert.equal(after.find(item => item.title === 'Вид').text, 'Светлая.', 'the section the author wrote is not touched');
});

test('a long room (a corridor): where it goes, what stands at each end, and which side the others are on', async () => {
  const { setSegment, movePin } = await import('../src/core/worlds-maps.js');
  let data = emptyWorlds();
  const made = addWorld(data, { name: 'Город', kind: 'original' });
  data = made.data;
  const add = spec => { const r = addEntry(data, { worldId: made.world.id, type: 'room', ...spec }); data = r.data; return r.entry; };
  const flat = add({ name: 'Квартира' });
  const hall = add({ name: 'Прихожая', parentId: flat.id });
  const corridor = add({ name: 'Коридор', parentId: flat.id });
  const bath = add({ name: 'Ванная', parentId: flat.id });
  const kitchen = add({ name: 'Кухня', parentId: flat.id });
  const mapped = addMap(data, { worldId: made.world.id, name: 'План', image: 'plan.png', width: 800, height: 600, source: 'other' });
  data = updateMap(mapped.data, mapped.map.id, { kmPerPx: 0.00001 }).data;
  data = setPin(data, mapped.map.id, corridor.id, 0, 0).data; // pinned first: the corridor must not become «the entrance»
  data = setSegment(data, mapped.map.id, corridor.id, 100, 500, 100, 100).data;
  data = setPin(data, mapped.map.id, hall.id, 100, 550).data;
  data = setPin(data, mapped.map.id, bath.id, 150, 100).data;
  data = setPin(data, mapped.map.id, kitchen.id, 50, 300).data;
  const text = layoutFromMap(data, mapped.map.id, flat.id).text;
  assert.match(text, /Вход: Прихожая\./, 'a room named «Коридор» is not taken for the entrance while there is a real one');
  assert.match(text, /- Коридор: .*вытянутая, длиной 4 м, идёт на север от входа; у ближнего к входу конца: Прихожая \(0,5 м\); у дальнего конца: Ванная \(0,5 м\)/);
  assert.match(text, /- Ванная: .*у дальнего конца «Коридор», справа \(если идти от входа\)/);
  assert.match(text, /- Кухня: .*посередине «Коридор», слева \(если идти от входа\)/);
  assert.match(text, /- Прихожая: вход, отсюда считаются остальные; рядом: Коридор \(0,5 м\)/, 'the entrance is not placed by the corridor');
  // the other way round: from the bathroom the same corridor has the ends swapped and the sides turn over
  const back = layoutFromMap(data, mapped.map.id, flat.id, { fromId: bath.id }).text;
  assert.match(back, /- Коридор: .*идёт на юг от входа; у ближнего к входу конца: Ванная/);
  assert.match(back, /- Кухня: .*посередине «Коридор», справа/);
  // a pin dragged moves the long room as a whole
  const moved = movePin(data, mapped.map.id, corridor.id, 200, 520).data.maps[0].pins.find(pin => pin.entryId === corridor.id);
  assert.deepEqual([moved.x, moved.y, moved.x2, moved.y2], [200, 520, 200, 120]);
  // both ends in one place: refused; a segment survives saving and loading
  assert.throws(() => setSegment(data, mapped.map.id, corridor.id, 10, 10, 10, 10), /одной точке/);
  const { normalizeWorlds } = await import('../src/core/worlds.js');
  const again = normalizeWorlds(JSON.parse(JSON.stringify(data))).maps[0].pins.find(pin => pin.entryId === corridor.id);
  assert.deepEqual([again.x2, again.y2], [100, 100]);
});

test('rooms with no entrance among them still give a text (it used to throw and the whole page «Карта» stayed empty)', () => {
  const { data, map, flat, rooms } = build();
  const renamed = structuredClone(data);
  for (const entry of renamed.entries) if (entry.id === rooms[0].id) entry.name = 'Кладовая'; else if (entry.id === rooms[1].id) entry.name = 'Гостиная';
  const result = layoutFromMap(renamed, map.id, flat.id);
  assert.equal(result.ok, true);
  assert.equal(result.entry, null);
  assert.match(result.text, /- Кладовая: рядом: /);
  assert.ok(!/от входа|undefined/.test(result.text));
});

test('a country with pinned towns is no flat: the map of a world offers no layout for it', () => {
  let data = emptyWorlds();
  const made = addWorld(data, { name: 'Мир', kind: 'original' });
  data = made.data;
  const add = spec => { const r = addEntry(data, { worldId: made.world.id, ...spec }); data = r.data; return r.entry; };
  const country = add({ type: 'country', name: 'Страна' });
  const towns = ['Первый', 'Второй'].map(name => add({ type: 'city', name, parentId: country.id }));
  const mapped = addMap(data, { worldId: made.world.id, name: 'Мир', image: 'world.png', width: 800, height: 600, source: 'other' });
  data = mapped.data;
  towns.forEach((town, at) => { data = setPin(data, mapped.map.id, town.id, 100 + at * 200, 100).data; });
  assert.deepEqual(containersOnMap(data, mapped.map.id), []);
});
