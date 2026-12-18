import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { addEntry, addWorld, emptyWorlds, normalizeWorlds } from '../src/core/worlds.js';
import { emptySelection, setPlaceMark } from '../src/core/worlds-chat.js';
import { planEncyclopedia } from '../src/core/worlds-prompt.js';
import { PLAN_TITLE, buildPlan, cleanPlan, describePlan, doorsOf, levelOf, randomRooms, toggleWall, wallLines } from '../src/core/house-plan.js';
import { parseLayout } from '../src/integration/plan-generation.js';

/** A chat in which every world was switched on by hand (worlds without a narrator card are off by themselves). */
const everyWorld = () => ({ worlds: new Proxy({}, { get: () => true }), entries: {} });

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.Node = dom.window.Node;
const { renderPlanTab, roomRecords, savePlan } = await import('../src/ui/pages/encyclopedia-plan.js');

const NAMES = ['Прихожая (первый этаж)', 'Гостиная (первый этаж)', 'Кухня и столовая (первый этаж)', 'Комната Рана (второй этаж)', 'Комната Риндо (второй этаж)', 'Гараж (подземный)', 'Бассейн и терраса', 'Лестница и второй этаж'];

test('floors are read from the names', () => {
  assert.deepEqual(NAMES.map(levelOf), [1, 1, 1, 2, 2, -1, 0, 2]);
});

const overlaps = floor => floor.rooms.flatMap((a, i) => floor.rooms.slice(i + 1).filter(b => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).map(b => `${a.name} / ${b.name}`));

test('a plan from the cards: floors, no room over another, a door in every room, told in words', () => {
  const rooms = NAMES.map((name, index) => ({ id: `r${index}`, entryId: `e${index}`, name: `${name} (Дом)` }));
  for (let seed = 0; seed < 8; seed += 1) {
    const plan = buildPlan(rooms, { seed });
    assert.deepEqual(plan.floors.map(floor => floor.level), [-1, 1, 2, 0]);
    for (const floor of plan.floors) {
      assert.deepEqual(overlaps(floor), []);
      if (floor.level) assert.equal(doorsOf(floor).length, floor.rooms.filter(room => room.kind !== 'corridor').length);
    }
  }
  const plan = buildPlan(rooms);
  const words = describePlan(plan, 'Дом', { e0: 'Вешалка и полка для обуви. Зеркало во весь рост.' });
  assert.match(words, /Вход в дом: «Прихожая»/);
  assert.match(words, /- «Прихожая»: первая дверь слева, напротив лестница, через стену «[^»]+»\. Там: Вешалка и полка для обуви\. Зеркало во весь рост\./);
  assert.match(words, /дверь справа/);
  assert.match(words, /Лестница в начале коридора справа ведёт: /);
});

test('the hints of the model beat the guess; a random house is sound', () => {
  const hints = parseLayout({ rooms: [{ n: 1, floor: 2, order: 2, side: 'right', size: 'large', near: [2] }, { n: 2, floor: 2, order: 1, side: 'right' }] }, 2);
  const plan = buildPlan([{ id: 'a', name: 'Спальня', ...hints[0], near: ['b'] }, { id: 'b', name: 'Кабинет', ...hints[1], near: [] }]);
  assert.deepEqual(plan.floors.map(floor => floor.level), [2]);
  const [first, second] = plan.floors[0].rooms.filter(room => room.kind === 'room');
  assert.equal(first.name, 'Кабинет');
  const corridor = plan.floors[0].rooms.find(room => room.kind === 'corridor');
  assert.ok(second.y >= corridor.y + corridor.h, 'the side from the description is kept');
  const hall = plan.floors[0].rooms.find(room => room.kind === 'corridor');
  assert.equal(first.y < hall.y, second.y < hall.y, 'neighbours stand on one side');
  for (let seed = 1; seed < 30; seed += 1) for (const floor of buildPlan(randomRooms({ floors: 3, seed }), { seed }).floors) assert.deepEqual(overlaps(floor), []);
});

test('the card keeps the plan and its words, and they reach the model from a marked room', () => {
  let { data, world } = addWorld(emptyWorlds(), { name: 'Токио', kind: 'original' });
  const add = spec => { const result = addEntry(data, { worldId: world.id, ...spec }); data = result.data; return result.entry; };
  const house = add({ type: 'room', name: 'Дом', essence: 'Суть дома' });
  const hall = add({ type: 'object', name: 'Прихожая (первый этаж) (Дом)', parentId: house.id, essence: 'Вход' });
  add({ type: 'object', name: 'Гостиная (первый этаж) (Дом)', parentId: house.id, essence: 'Диван' });
  data = savePlan(data, house.id, buildPlan(roomRecords(data, house))).data;
  const kept = normalizeWorlds(JSON.parse(JSON.stringify(data))).entries.find(item => item.id === house.id);
  assert.equal(kept.plan.floors.length, 1);
  assert.match(kept.sections.find(section => section.title === PLAN_TITLE).text, /Прихожая/);
  const plan = planEncyclopedia(data, everyWorld(), { messages: [], narratorIds: [], mark: setPlaceMark(null, hall.id, 'here', true) });
  assert.ok(plan.items.some(item => item.status === 'sent' && item.section.title === PLAN_TITLE));

  // a wall taken down: one space, no door between, told in words
  const floor = kept.plan.floors[0];
  const [first, second] = floor.rooms.filter(room => room.kind === 'room');
  const hallway = floor.rooms.find(room => room.kind === 'corridor');
  const open = toggleWall(floor, first.id, hallway.id);
  assert.equal(doorsOf(open).length, doorsOf(floor).length - 1);
  const length = list => list.reduce((sum, [x1, y1, x2, y2]) => sum + Math.abs(x2 - x1) + Math.abs(y2 - y1), 0);
  assert.equal(length(wallLines(open, open.rooms.find(room => room.id === first.id))), 2 * (first.w + first.h) - first.w);
  assert.match(describePlan({ ...kept.plan, floors: [open] }, 'Дом'), /открыта в коридор, двери нет/);
  const rooms = [{ id: 'a', name: 'Гостиная', side: 'left', order: 1, open: ['b'] }, { id: 'b', name: 'Кухня', side: 'left', order: 2 }];
  assert.match(describePlan(buildPlan(rooms)), /одно пространство с «Кухня», стены между ними нет/);
  assert.ok(second);

  // the tab of the card draws the floor
  const card = data.entries.find(item => item.id === house.id);
  const tab = renderPlanTab(data, card, { ctx: { render() {} }, enc: () => ({}), invoke() {}, attempt: run => run(), state: {}, openEntry() {} });
  assert.equal(tab.querySelectorAll('.ku-plan-room.room').length, 2);
  assert.ok(tab.querySelector('.ku-plan-wallhit[aria-label^="Убрать стену"]'), 'a wall is pressed on the picture');
  // the window of the encyclopedia is a shadow root: the picture must carry its styles itself
  assert.match(tab.querySelector('.ku-plan style').textContent, /\.ku-plan-room rect/);
  data = savePlan(data, house.id, null).data;
  assert.equal(data.entries.find(item => item.id === house.id).sections.some(section => section.title === PLAN_TITLE), false);
});

test('the plan leads: empty cards are written by it, a contradicting phrase is replaced', async () => {
  const { emptyRooms, fillRooms, fixPhrase } = await import('../src/ui/pages/encyclopedia-plan.js');
  let { data, world } = addWorld(emptyWorlds(), { name: 'Токио', kind: 'original' });
  const house = addEntry(data, { worldId: world.id, type: 'room', name: 'Дом' });
  data = savePlan(house.data, house.entry.id, buildPlan([{ id: 'a', name: 'Кабинет' }, { id: 'b', name: 'Спальня' }])).data;
  const rooms = emptyRooms(data, data.entries[0].plan);
  assert.equal(rooms.length, 2);
  data = fillRooms(data, house.entry.id, rooms, [{ index: 0, essence: 'Рабочая комната.', text: 'Стол у окна, дверь у входа.' }]).data;
  const card = data.entries.find(item => item.name === `${rooms[0].name} (Дом)`);
  assert.equal(card.parentId, house.entry.id);
  assert.equal(emptyRooms(data, data.entries.find(item => item.id === house.entry.id).plan).length, 1);
  data = fixPhrase(data, card.id, 'дверь у входа', 'дверь в конце коридора').data;
  assert.match(data.entries.find(item => item.id === card.id).sections.at(-1).text, /дверь в конце коридора/);
  assert.equal(fixPhrase(data, card.id, 'дверь у входа', 'x'), null);
});

test('a room at the end of the corridor and one off its turn say where the door is; the list says there are no wings or vestibules', () => {
  const room = (id, name, x, y, w, h, extra = {}) => ({ id, kind: 'room', name, x, y, w, h, ownDoors: true, ...extra });
  const plan = { floors: [{ id: 'f2', level: 2, rooms: [
    { id: 'h1', kind: 'corridor', name: 'Коридор', x: 2, y: 6.5, w: 20.5, h: 2 },
    { id: 'h2', kind: 'corridor', name: 'Коридор', x: 20, y: 8.5, w: 2.5, h: 10.5, ownDoors: true },
    room('a', 'Комната А', 2, 0, 6, 6.5, { openings: [{ id: 'd1', kind: 'door', side: 'bottom', at: 0.5, w: 1 }] }),
    room('b', 'Комната Б', 22.5, 0, 9.5, 8.5, { openings: [{ id: 'd2', kind: 'door', side: 'left', at: 0.876, w: 1 }] }),
    room('c', 'Комната В', 22.5, 8.5, 9.5, 10.5, { openings: [{ id: 'd3', kind: 'door', side: 'left', at: 0.5, w: 1 }] }),
  ] }] };
  const words = describePlan(plan, 'Дом');
  assert.match(words, /«Комната Б»: дверь в самом конце коридора/);
  assert.match(words, /«Комната В»: дверь в продолжение коридора/);
  assert.match(words, /крыльев, тамбуров, холлов/);
});

test('the look of the house and the ground round it reach the model; floors are counted; a way under the stairs is not a descent', () => {
  const plan = {
    floors: [
      { level: 1, rooms: [{ id: 'h', name: 'Коридор', kind: 'corridor', x: 0, y: 4, w: 12, h: 2 }, { id: 's', name: 'Лестница', kind: 'stairs', x: 0, y: 6, w: 2, h: 3, under: true }, { id: 'a', name: 'Прихожая', x: 4, y: 0, w: 3, h: 4 }, { id: 'c', name: 'Гостиная', x: 4, y: 6, w: 5, h: 4 }] },
      { level: 2, rooms: [{ id: 'h2', name: 'Коридор', kind: 'corridor', x: 0, y: 4, w: 12, h: 2 }, { id: 's2', name: 'Лестница', kind: 'stairs', x: 0, y: 6, w: 2, h: 3 }, { id: 'd', name: 'Спальня', x: 6, y: 0, w: 4, h: 4 }] },
    ],
    design: { palette: { Стены: ['тёплый беж', 'графит'], Пол: ['дуб'] }, smell: 'кофе', outside: 'светлый кирпич' },
    yard: { items: [{ kind: 'terrace', name: 'Терраса' }] },
  };
  const words = describePlan(plan, 'Дом');
  assert.match(words, /В доме этажей: 2\. Подвала нет\. Выше последнего этажа ничего нет: ни чердака/);
  assert.match(words, /Палитра — стены: тёплый беж, графит; пол: дуб\. Запахи: кофе\. Снаружи: светлый кирпич\./);
  assert.match(words, /Участок вокруг дома: Терраса\. Забора нет\./);
  assert.match(words, /Это ровный проход по этому же этажу, а не спуск \(подвала в доме нет/);
  assert.match(words, /«Гостиная»: .*выйдя из двери: лестница — налево/, 'from a south-side door the stairs at the start are on the left');
  assert.match(words, /«Спальня»: .*выйдя из двери: лестница — направо/);
  assert.doesNotMatch(words.split('2 этаж.')[1], /выход из дома/, 'the entrance is not on the upper floor');
  const kept = cleanPlan(plan);
  assert.deepEqual(kept.design.palette.Стены, ['тёплый беж', 'графит']);
  assert.equal(kept.yard.items[0].kind, 'terrace');
  assert.equal(cleanPlan({ floors: plan.floors }).design, undefined, 'a plan without a design stays without one');
});
