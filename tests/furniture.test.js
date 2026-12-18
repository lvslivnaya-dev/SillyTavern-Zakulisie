import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { addEntry, addWorld, emptyWorlds, normalizeWorlds } from '../src/core/worlds.js';
import { emptySelection, setPlaceMark } from '../src/core/worlds-chat.js';
import { planEncyclopedia } from '../src/core/worlds-prompt.js';
import { buildPlan, cleanPlan, describePlan, doorsOf, holderOf, keepFurniture, ownOpenings, planFurniture, roomFurniture, turnStairs, wallLines } from '../src/core/house-plan.js';
import { FURNITURE_TITLE, addCorner, addPart, boundsOf, cleanItems, cornersOf, joinItems, mergeTouching, moveCorner, newRug, outline, polyFrom, removeCorner, shapeWords, splitItem, styleCorner, touching, turnPart, moveParts, nearestWall, newItem, pieceWords, placeOf, stretchOpening, turnParts } from '../src/core/furniture.js';

/** A chat in which every world was switched on by hand (worlds without a narrator card are off by themselves). */
const everyWorld = () => ({ worlds: new Proxy({}, { get: () => true }), entries: {} });

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.Node = dom.window.Node;
const { renderPlanTab, roomRecords, savePlan } = await import('../src/ui/pages/encyclopedia-plan.js');

test('a place is told as seen from the door', () => {
  const corner = { x: 0.1, y: 0.1 };
  assert.equal(placeOf(corner, 'bottom'), 'в дальнем левом углу');
  assert.equal(placeOf(corner, 'top'), 'в углу справа от входа');
  assert.equal(placeOf(corner, 'left'), 'в углу слева от входа');
  assert.equal(placeOf(corner, 'right'), 'в дальнем правом углу');
  assert.equal(placeOf(corner, ''), 'в верхнем левом углу');
});

test('a piece is built of shapes that move and turn together, inside the room', () => {
  const room = { w: 4, h: 4 };
  const items = [];
  for (let n = 0; n < 4; n += 1) items.push(newItem(items, 'rect', `i${n}`, room));
  assert.equal(new Set(items.map(item => `${item.parts[0].x}|${item.parts[0].y}`)).size, 4);
  const counter = [{ shape: 'rect', x: 0, y: 0, w: 0.75, h: 4 }, { shape: 'rect', x: 0.75, y: 0, w: 3.25, h: 0.75 }];
  assert.match(pieceWords(room, counter, 'bottom'), /^вдоль дальней стены \(во всю длину\) и вдоль левой стены \(во всю длину\); занимает 4×4 м, около трети пола$/);
  assert.match(pieceWords(room, [{ shape: 'circle', x: 1.5, y: 1.5, w: 1, h: 1 }], 'bottom'), /^в центре; занимает 1×1 м$/);
  assert.deepEqual(boundsOf(moveParts(counter, 5, 5, room)), { x: 0, y: 0, w: 4, h: 4 });
  const bar = turnParts([{ shape: 'rect', x: 0, y: 0, w: 2, h: 0.5 }, { shape: 'tri', x: 2, y: 0, w: 0.5, h: 0.5 }], room);
  assert.deepEqual([boundsOf(bar).w, boundsOf(bar).h, bar[1].turn], [0.5, 2.5, 1]);
  const grown = [...bar, addPart(bar, 'circle', room)];
  assert.ok(boundsOf(grown).x + boundsOf(grown).w <= 4);
  assert.deepEqual(nearestWall({ x: 2, y: 2, w: 4, h: 3 }, 6.1, 3.5), { side: 'right', at: 0.5 });
});

const house = () => {
  let { data, world } = addWorld(emptyWorlds(), { name: 'Токио', kind: 'original' });
  const add = spec => { const result = addEntry(data, { worldId: world.id, ...spec }); data = result.data; return result.entry; };
  const home = add({ type: 'room', name: 'Дом', essence: 'Суть дома' });
  const living = add({ type: 'object', name: 'Гостиная (Дом)', parentId: home.id, essence: 'Большая комната' });
  add({ type: 'object', name: 'Кухня (Дом)', parentId: home.id, essence: 'Кухня' });
  const plan = buildPlan(roomRecords(data, home));
  const room = plan.floors[0].rooms.find(item => item.entryId === living.id);
  room.items = [
    { id: 's', name: 'Диван', note: 'продавленный.', parts: [{ shape: 'rect', x: 0, y: 0, w: 2, h: 0.75 }] },
    { id: 'k', name: 'Нож', hidden: true, parts: [{ shape: 'rect', x: room.w - 0.25, y: room.h - 0.25, w: 0.25, h: 0.25 }] },
  ];
  room.openings = [{ id: 'w', kind: 'window', side: 'left', at: 0.2, w: 1.5, note: 'вид на сад' }];
  data = savePlan(data, home.id, plan).data;
  return { data, home, living, plan: data.entries.find(item => item.id === home.id).plan, room };
};

test('furniture is kept, told in words, and a hidden piece is marked', () => {
  const { data, plan, room, home } = house();
  const kept = normalizeWorlds(JSON.parse(JSON.stringify(data))).entries.find(item => item.id === home.id);
  assert.equal(kept.plan.floors[0].rooms.find(item => item.id === room.id).items.length, 2);
  const words = roomFurniture(plan, room.id);
  assert.match(words, /Окна и двери:\n- Окно: на [^\n]+стене, шириной 1,5 м — вид на сад\./);
  assert.match(words, /- Диван: форма: длинная узкая прямая|- Диван: форма: прямоугольная/);
  assert.match(words, /- Диван: [^\n]+, у окна — продавленный\./);
  assert.match(words, /Спрятано[^\n]*\n- Нож:/);
  assert.doesNotMatch(planFurniture(plan, 'Дом', { hidden: false }), /Нож/);
  const again = keepFurniture(plan, buildPlan(roomRecords(data, kept), { seed: 5 }));
  assert.equal(again.floors[0].rooms.find(item => item.entryId === room.entryId).items.length, 2);
  assert.equal(again.floors[0].rooms.find(item => item.entryId === room.entryId).openings.length, 1);
  // a piece put as a sign before the shapes stays as a square
  const old = cleanPlan({ floors: [{ level: 1, rooms: [{ id: 'r', w: 4, h: 4, items: [{ id: 'x', kind: 'sofa', name: 'Диван', x: 0.9, y: 0.9 }] }] }] });
  assert.equal(old.floors[0].rooms[0].items[0].parts.length, 1);
});

test('furniture goes to the model only for the room we are in, or one named when nothing is marked', () => {
  const { data, living, home } = house();
  const sent = scene => planEncyclopedia(data, everyWorld(), { messages: [], narratorIds: [], ...scene }).items.filter(item => item.status === 'sent' && item.section.title === FURNITURE_TITLE).length;
  assert.equal(sent({ mark: setPlaceMark(null, living.id, 'here', true) }), 1);
  assert.equal(sent({ mark: setPlaceMark(null, living.id, 'going', true) }), 0);
  assert.equal(sent({ mark: setPlaceMark(null, home.id, 'here', true) }), 0);
  assert.equal(sent({}), 0);
});

test('stairs turn, and stairs one walks under close nothing off', () => {
  const stairs = { id: 'st', name: 'Лестница', kind: 'stairs', x: 2, y: 2, w: 4, h: 2 };
  const turned = turnStairs(stairs);
  assert.deepEqual([turned.turn, turned.w, turned.h, turned.x, turned.y], [1, 2, 4, 3, 1]);
  const floor = cleanPlan({ floors: [{ level: 1, rooms: [{ ...turned, under: true }, { id: 'hall', name: 'Коридор', kind: 'corridor', x: 0, y: 5, w: 8, h: 2 }] }] }).floors[0];
  assert.equal(floor.rooms[0].under, true);
  assert.equal(floor.rooms[0].turn, 1);
  assert.deepEqual(wallLines(floor, floor.rooms[0]), []);
  assert.equal(doorsOf(floor).length, 0);
});

test('doors put by hand take the place of the door of the plan', () => {
  const plan = buildPlan([{ id: 'a', name: 'Спальня' }, { id: 'b', name: 'Кабинет' }]);
  const floor = plan.floors[0];
  const room = floor.rooms.find(item => item.id === 'a');
  const own = ownOpenings(floor, room);
  assert.deepEqual([own.length, own[0].kind], [1, 'door']);
  const change = openings => cleanPlan({ floors: [{ ...floor, rooms: floor.rooms.map(item => (item === room ? { ...item, openings, ownDoors: true } : item)) }] });
  assert.equal(doorsOf(change(own).floors[0]).length, doorsOf(floor).length);
  const none = change([]);
  assert.equal(doorsOf(none.floors[0]).length, doorsOf(floor).length - 1);
  assert.match(describePlan(none), /«Спальня»: первая комната слева, без двери/);
  assert.match(roomFurniture(change(own), 'a'), /Дверь в «Кабинет»: на стене со входом|Дверь в «[^»]+»: на стене со входом/);
});

test('the tab builds a piece, puts a window on a wall, takes them away, deletes a floor on the second press', async () => {
  let { data, home, room } = house();
  const state = { planRoom: room.id };
  let tab;
  const draw = () => { tab = renderPlanTab(data, data.entries.find(item => item.id === home.id), { ctx: { render: draw }, enc: () => ({ apply: change => { data = change(data).data; } }), invoke() {}, attempt: run => run(), state, openEntry() {} }); };
  const press = async text => { const node = [...tab.querySelectorAll('button, [role=button]')].find(item => item.textContent === text || item.getAttribute('aria-label')?.startsWith(text)); node.dispatchEvent(new window.MouseEvent('click', { bubbles: true })); await Promise.resolve(); };
  const now = () => data.entries.find(item => item.id === home.id).plan.floors[0].rooms.find(item => item.id === room.id);
  draw();
  assert.equal(tab.querySelectorAll('.ku-plan-item').length, 2);
  const whole = tab.querySelector('.ku-plan').getAttribute('viewBox');
  await press('Показать эту комнату крупно');
  const close = tab.querySelector('.ku-plan.zoomed');
  assert.ok(close && close.querySelector('.ku-plan-grid'), 'the room is shown close, with a grid');
  assert.ok(Number(close.getAttribute('viewBox').split(' ')[2]) < Number(whole.split(' ')[2]));
  await press('Снова показать этаж целиком');
  assert.equal(tab.querySelector('.ku-plan.zoomed'), null);
  await press('Показать эту комнату крупно');
  await press('Новая вещь: прямоугольник');
  await press('Добавить фигуру в «Новая вещь»: круг');
  assert.equal(now().items.at(-1).parts.length, 2);
  assert.ok(tab.querySelector('.ku-plan-handle'), 'the added shape can be stretched');
  await press('🗑 Удалить вещь');
  assert.equal(now().items.length, 2);
  await press('Поставить на стену: окно');
  assert.equal(tab.querySelectorAll('.ku-plan-wallhit').length, 0);
  await press('Поставить сюда: «Гостиная», нижняя стена');
  assert.equal(now().openings.filter(item => item.kind === 'window').length, 2);
  assert.equal(now().openings.filter(item => item.kind === 'door').length, 1, 'the door of the plan stays, now by hand');
  assert.equal(state.planTool, 'window', 'the tool stays on: windows are put one after another');
  await press('Поставить на стену: окно');
  assert.equal(state.planTool, '', 'the same card switches it off');
  assert.equal(tab.querySelectorAll('.ku-plan-end').length, 2, 'the new window can be stretched');
  await press('🗑 Удалить окно');
  assert.equal(now().openings.length, 2);
  await press('🗑 Удалить этаж');
  assert.ok(data.entries.find(item => item.id === home.id).plan);
  await press('Точно? Этаж удалится');
  assert.equal(data.entries.find(item => item.id === home.id).plan, undefined);
});

test('a window is stretched by an end, and a balcony is told with the way out to it', () => {
  const window_ = { side: 'top', at: 0.5, w: 1 };
  assert.deepEqual(stretchOpening({ w: 4, h: 3 }, window_, 1, 1), { at: 0.625, w: 2 });
  assert.deepEqual(stretchOpening({ w: 4, h: 3 }, window_, -1, -9), { at: 0.313, w: 2.5 });
  assert.equal(stretchOpening({ w: 4, h: 3 }, window_, 1, -9).w, 0.5);
  const floor = { level: 1, rooms: [{ id: 'a', name: 'Спальня', x: 0, y: 0, w: 4, h: 3 }, { id: 'b', name: 'Балкон', kind: 'balcony', x: 0, y: 3, w: 4, h: 1.5 }] };
  const plan = cleanPlan({ floors: [floor] });
  assert.deepEqual(doorsOf(plan.floors[0]).map(door => door.roomId), ['b']);
  assert.match(describePlan(plan), /- «Балкон» \(открытая площадка снаружи, под небом\): выход на него из «Спальня»\./);
  const shut = cleanPlan({ floors: [{ ...floor, rooms: [floor.rooms[0], { ...floor.rooms[1], ownDoors: true }] }] });
  assert.match(describePlan(shut), /примыкает к «Спальня», двери на него нет/);
});

test('corners are moved, added, rounded and cut; a drawn shape is kept and turned', () => {
  const room = { w: 4, h: 4 };
  const square = { shape: 'rect', x: 0, y: 0, w: 2, h: 2 };
  const cut = styleCorner(square, 0, { style: 2, size: 1 }, room);
  assert.equal(cut.shape, 'poly');
  assert.deepEqual(outline(cut).slice(0, 2), [[0, 1], [1, 0]]);
  assert.ok(outline(styleCorner(square, 0, { style: 1 }, room)).length > 12);
  const sharp = moveCorner(square, 2, 3, 3.5, room);
  assert.deepEqual([sharp.w, sharp.h], [3, 3.5]);
  assert.equal(cornersOf(addCorner(square, 0, 1, 0.5, room)).length, 5);
  assert.equal(cornersOf(removeCorner(square, 0, room)).length, 3);
  assert.equal(removeCorner(removeCorner(square, 0, room), 0, room).points.length, 3);
  assert.equal(polyFrom([[0, 0], [1, 1], [2, 2]], room), null);
  const [kept] = cleanItems(JSON.parse(JSON.stringify([{ id: 'p', parts: [cut] }])), room);
  assert.deepEqual(kept.parts[0], cut);
  assert.deepEqual(cornersOf(turnPart(cut, room))[0].slice(0, 3), [2, 0, 2]);
});

test('what comes flush joins: a fresh shape or the same name; two named things stay two', () => {
  const room = { w: 4, h: 4 };
  const rect = (x, y) => [{ shape: 'rect', x, y, w: 1, h: 1 }];
  assert.equal(touching(rect(0, 0), rect(1, 0), room), true);
  assert.equal(touching(rect(0, 0), rect(1, 1), room), false, 'corner to corner');
  assert.equal(touching(rect(0, 0), rect(1.25, 0), room), false);
  const items = [{ id: 'a', name: 'Диван', parts: rect(0, 0) }, { id: 'b', name: 'Новая вещь', parts: rect(1, 0) }];
  const joined = mergeTouching(items, 'b', rect(3, 3), room);
  assert.deepEqual([joined.items.length, joined.id, joined.items[0].name, joined.items[0].parts.length], [1, 'a', 'Диван', 2]);
  assert.equal(mergeTouching(items, 'b', rect(1, 0), room).items.length, 2, 'they touched already');
  assert.equal(mergeTouching([items[0], { ...items[1], name: 'Стол' }], 'b', rect(3, 3), room).items.length, 2);
});

test('the tab draws a shape point by point and rounds its corner', async () => {
  let { data, home, room } = house();
  const state = { planRoom: room.id };
  let tab;
  const draw = () => { tab = renderPlanTab(data, data.entries.find(item => item.id === home.id), { ctx: { render: draw }, enc: () => ({ apply: change => { data = change(data).data; } }), invoke() {}, attempt: run => run(), state, openEntry() {} }); };
  const press = async text => { const node = [...tab.querySelectorAll('button, [role=button]')].find(item => item.textContent === text || item.getAttribute('aria-label')?.startsWith(text)); node.dispatchEvent(new window.MouseEvent('click', { bubbles: true })); await Promise.resolve(); };
  const items = () => data.entries.find(item => item.id === home.id).plan.floors[0].rooms.find(item => item.id === room.id).items;
  draw();
  await press('Новая вещь: нарисовать');
  assert.ok(tab.querySelector('.ku-plan-draw') && tab.querySelector('.ku-plan.zoomed'));
  state.planDraw.points = [[1.5, 1.5], [2.5, 1.5], [2, 2.5]];
  draw();
  await press('Замкнуть фигуру');
  assert.equal(items().at(-1).parts[0].shape, 'poly');
  await press('Тянуть, добавлять');
  assert.equal(tab.querySelectorAll('.ku-plan-vertex').length, 3);
  assert.equal(tab.querySelectorAll('.ku-plan-middle').length, 3);
  tab.querySelector('[aria-label="Угол 1"]').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await press('Скруглить угол');
  assert.equal(items().at(-1).parts[0].points[0][2], 1);
});

test('what is typed stays with its piece when another one is picked, and two pieces are joined by hand', async () => {
  let { data, home, room } = house();
  const state = { planRoom: room.id, planItem: 's' };
  let tab;
  const draw = () => { tab = renderPlanTab(data, data.entries.find(item => item.id === home.id), { ctx: { render: draw }, enc: () => ({ apply: change => { data = change(data).data; } }), invoke() {}, attempt: run => run(), state, openEntry() {} }); };
  const items = () => data.entries.find(item => item.id === home.id).plan.floors[0].rooms.find(item => item.id === room.id).items;
  const input = label => tab.querySelector(`input[aria-label="${label}"]`);
  const type = (node, value) => { node.value = value; node.dispatchEvent(new window.Event('input')); };
  const click = node => node.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  draw();
  const name = input('Название вещи');
  type(name, 'Тахта');
  type(input('Короткое описание вещи'), 'скрипит');
  assert.deepEqual([items()[0].name, items()[0].note], ['Тахта', 'скрипит']);
  state.planItem = 'k';
  draw();
  assert.equal(input('Название вещи').value, 'Нож');
  // the old field saying «changed» as it goes away does nothing
  name.dispatchEvent(new window.Event('change'));
  type(input('Название вещи'), 'Клинок');
  assert.deepEqual(items().map(item => item.name), ['Тахта', 'Клинок']);
  assert.equal(joinItems(items(), 's', 's'), null);
  state.planItem = 's';
  draw();
  click([...tab.querySelectorAll('button')].find(item => item.textContent === '🔗 Соединить'));
  await Promise.resolve();
  state.planHidden = true;
  tab.querySelector('[data-item-id="k"]').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  assert.deepEqual([items().length, items()[0].name, items()[0].parts.length], [1, 'Тахта', 2]);
});

test('taking a piece apart keeps together what touches', () => {
  const room = { w: 8, h: 5 };
  const sofa = { id: 'd', name: 'Диван', note: 'мягкий', parts: [
    { shape: 'rect', x: 3, y: 1, w: 1, h: 2.5 }, { shape: 'circle', x: 2.5, y: 1, w: 1.25, h: 0.75 }, { shape: 'rect', x: 0, y: 0.5, w: 0.5, h: 3 },
  ] };
  const apart = splitItem(sofa, room);
  assert.deepEqual(apart.map(item => [item.name, item.parts.length, item.note ?? '']), [['Диван', 2, 'мягкий'], ['Новая вещь', 1, '']]);
  assert.equal(splitItem(apart[0], room).length, 2);
});

test('the shape of a piece is told in words', () => {
  const room = { w: 8, h: 8 };
  const rect = (x, y, w, h) => ({ shape: 'rect', x, y, w, h });
  const say = parts => shapeWords(room, parts, 'bottom');
  assert.equal(say([rect(0, 0, 2, 1.5)]), 'форма: прямоугольная');
  assert.equal(say([rect(0, 0, 4, 0.75)]), 'форма: длинная узкая прямая');
  assert.equal(say([{ shape: 'circle', x: 0, y: 0, w: 1, h: 1 }]), 'форма: круглая');
  assert.equal(say([{ shape: 'tri', x: 0, y: 0, w: 1, h: 1 }]), 'форма: треугольная');
  assert.equal(say([rect(0, 0, 1, 3), rect(1, 2, 2, 1)]), 'форма: буквой «Г», вырез в дальнем правом углу');
  assert.equal(say([rect(0, 0, 1, 3), rect(1, 0, 1.5, 1), rect(1, 2, 1.5, 1)]), 'форма: буквой «П», проём смотрит в сторону правой стены');
  assert.equal(say([rect(0, 0, 3, 1), rect(1, 1, 1, 2)]), 'форма: буквой «Т», узкая часть смотрит в сторону стены со входом');
  assert.equal(say([rect(0, 0, 3, 0.5), rect(0, 2.5, 3, 0.5), rect(0, 0.5, 0.5, 2), rect(2.5, 0.5, 0.5, 2)]), 'форма: рамкой или кольцом, середина пустая');
  // the sofa of the person: a seat with two round arms
  const sofa = [rect(3.25, 1, 1, 2.5), { shape: 'circle', x: 2.5, y: 1, w: 1.25, h: 0.75 }, { shape: 'circle', x: 2.5, y: 2.75, w: 1.25, h: 0.75 }];
  assert.equal(say(sofa), 'форма: буквой «П», проём смотрит в сторону левой стены, края местами округлые');
  assert.match(say([styleCorner(rect(0, 0, 2, 2), 0, { style: 1 }, room)]), /квадратная, углы скруглены$/);
  assert.match(say([rect(0, 0, 1, 1), rect(4, 4, 1, 1)]), /из отдельных частей \(2\)/);
});

test('the walls are named by what is on them and behind them; the stairs near a piece are told', () => {
  const plan = cleanPlan({ floors: [{ level: 1, open: [['hall', 'living'], ['living', 'kitchen']], rooms: [
    { id: 'living', name: 'Гостиная', x: 0, y: 0, w: 8, h: 5, items: [{ id: 's', name: 'Диван', parts: [{ shape: 'rect', x: 3, y: 1, w: 1, h: 3 }] }, { id: 't', name: 'Столик', parts: [{ shape: 'circle', x: 1.5, y: 2, w: 1, h: 1 }] }] },
    { id: 'kitchen', name: 'Кухня', x: 0, y: 5, w: 8, h: 4 },
    { id: 'hall', name: 'Коридор', kind: 'corridor', x: 8, y: 3, w: 6, h: 2 },
    { id: 'office', name: 'Кабинет', x: 8, y: 0, w: 4, h: 3 },
    { id: 'st', name: 'Лестница', kind: 'stairs', x: 6, y: 1, w: 2, h: 2, under: true },
  ] }] });
  const words = roomFurniture(plan, 'living');
  assert.match(words, /- стена со входом: здесь вход; стены нет, дальше «Коридор»; за ней «Кабинет»\./);
  assert.match(words, /- дальняя стена: глухая, наружная\./);
  assert.match(words, /- левая стена: стены нет, дальше «Кухня»\./);
  assert.match(words, /- Диван: [^\n]+ Рядом: [^\n]*дальше от входа[^\n]*«Столик»/);
  assert.match(words, /ближе ко входу, примерно в 2 м: лестница \(под ней проход между «Гостиная» и «Коридор»/);
  assert.match(describePlan(plan), /Лестница никого не перегораживает: под ней проход/);
});

test('a rug lies under the furniture: kept apart from it and told as a layer', () => {
  const rect = (x, y, w, h) => [{ shape: 'rect', x, y, w, h }];
  const rug = { ...newRug('r', { w: 6, h: 4 }), name: 'Ковёр' };
  const items = [{ id: 't', name: 'Столик', parts: rect(2.5, 1.5, 1, 1) }, rug, { id: 'h', name: 'Люк', hidden: true, parts: rect(3.5, 2, 0.5, 0.5) }];
  assert.equal(mergeTouching([rug, { id: 'n', name: 'Новая вещь', parts: rect(0, 0, 2, 2) }], 'n', [], { w: 6, h: 4 }).items.length, 2);
  const plan = cleanPlan({ floors: [{ level: 1, rooms: [{ id: 'a', name: 'Зал', x: 0, y: 0, w: 6, h: 4, items }] }] });
  assert.equal(plan.floors[0].rooms[0].items[1].rug, true);
  const words = roomFurniture(plan, 'a');
  assert.match(words, /- Столик: [^\n]+, стоит на ковре «Ковёр»\./);
  assert.match(words, /- Ковёр: [^\n]+, это ковёр на полу, на нём стоят «Столик»\./);
  assert.match(words, /- Люк: [^\n]+, под ковром «Ковёр»\./);
  assert.doesNotMatch(words, /Столик:[^\n]+Рядом:[^\n]+Ковёр/);
});

test('a room inside a room: a door into the big one, told as inside it', () => {
  for (const [x, y] of [[3, 2], [5, 3]]) {
    const plan = cleanPlan({ floors: [{ level: 1, rooms: [
      { id: 'c', name: 'Коридор', kind: 'corridor', x: 0, y: 6, w: 8, h: 2 },
      { id: 'in', name: 'Ванная', x, y, w: 3, h: 3 },
      { id: 'out', name: 'Спальня', x: 0, y: 0, w: 8, h: 6, items: [{ id: 'b', name: 'Кровать', parts: [{ shape: 'rect', x: x - 2.5, y: 2.5, w: 2, h: 2 }] }] },
    ] }] });
    const floor = plan.floors[0];
    const inner = floor.rooms.find(item => item.id === 'in');
    assert.equal(holderOf(floor, inner).id, 'out');
    const door = doorsOf(floor).find(item => item.roomId === 'in');
    assert.ok(door.x > 0 && door.x < 8 && door.y > 0 && door.y < 6, 'the door is inside the big room');
    const words = describePlan(plan);
    assert.match(words, /- «Ванная»: помещение внутри «Спальня», [^;]+; вход из неё\./);
    assert.match(words, /- «Спальня»: первая дверь слева\./);
    assert.match(roomFurniture(plan, 'out'), /Внутри этой комнаты есть свои помещения: «Ванная»/);
    assert.match(roomFurniture(plan, 'out'), /Рядом: [^\n]*помещение «Ванная»/);
    const own = cleanPlan({ floors: [{ ...floor, rooms: floor.rooms.map(item => (item.id === 'in' ? { ...item, openings: [{ id: 'd', kind: 'door', side: 'left', at: 0.5, w: 1 }] } : item)) }] });
    assert.match(roomFurniture(own, 'in'), /Дверь в «Спальня»/);
    assert.match(roomFurniture(own, 'in'), /за ней «Спальня»/);
  }
});

test('a room under furniture is picked from the list and moved by its own dot', () => {
  let { data, home, room } = house();
  const plan = data.entries.find(item => item.id === home.id).plan;
  const rooms = [...plan.floors[0].rooms, { id: 'in', name: 'Санузел', x: room.x, y: room.y, w: 2, h: 2 }];
  data = savePlan(data, home.id, { ...plan, floors: [{ ...plan.floors[0], rooms }] }).data;
  const state = {};
  let tab;
  const draw = () => { tab = renderPlanTab(data, data.entries.find(item => item.id === home.id), { ctx: { render: draw }, enc: () => ({ apply: change => { data = change(data).data; } }), invoke() {}, attempt: run => run(), state, openEntry() {} }); };
  draw();
  // the furniture of the big room does not lie over the room inside it
  const nodes = [...tab.querySelector('.ku-plan').children];
  assert.ok(nodes.indexOf(tab.querySelector('[data-room-id="in"]')) > nodes.indexOf(tab.querySelector('[data-item-id="s"]')));
  const chooser = tab.querySelector('select[aria-label="Выбрать комнату"]');
  chooser.value = 'in';
  chooser.dispatchEvent(new window.Event('change'));
  assert.equal(state.planRoom, 'in');
  assert.ok(tab.querySelector('.ku-plan-move'));
});

test('in a room shown close new things and new rooms appear inside it', async () => {
  let { data, home, room } = house();
  const state = { planRoom: room.id, planZoom: room.id };
  let tab;
  const draw = () => { tab = renderPlanTab(data, data.entries.find(item => item.id === home.id), { ctx: { render: draw }, enc: () => ({ apply: change => { data = change(data).data; } }), invoke() {}, attempt: run => run(), state, openEntry() {} }); };
  const press = async text => { [...tab.querySelectorAll('button')].find(item => item.textContent === text || item.getAttribute('aria-label')?.startsWith(text)).click(); await Promise.resolve(); };
  const floor = () => data.entries.find(item => item.id === home.id).plan.floors[0];
  const mine = () => floor().rooms.find(item => item.id === room.id);
  draw();
  await press('＋ Комната');
  const inner = floor().rooms.at(-1);
  assert.equal(holderOf(floor(), inner).id, room.id);
  assert.equal(state.planZoom, room.id);
  // the new room is picked, the thing still goes into the room shown close, and not under the new one
  const had = mine().items.length;
  await press('Новая вещь: прямоугольник');
  assert.equal(mine().items.length, had + 1);
  const box = boundsOf(mine().items.at(-1).parts);
  assert.ok(!(box.x < inner.x - mine().x + inner.w && inner.x - mine().x < box.x + box.w && box.y < inner.y - mine().y + inner.h && inner.y - mine().y < box.y + box.h));
  state.planZoom = inner.id;
  draw();
  await press('Новая вещь: круг');
  assert.equal(floor().rooms.find(item => item.id === inner.id).items.length, 1);
});

test('cards of rooms are rooms, and the ones filed as natural places are moved by a button', async () => {
  let { data, home } = house();
  const { emptyRooms, fillRooms } = await import('../src/ui/pages/encyclopedia-plan.js');
  data = savePlan(data, home.id, buildPlan([{ id: 'n', name: 'Кладовая' }, ...roomRecords(data, home)])).data;
  const rooms = emptyRooms(data, data.entries.find(item => item.id === home.id).plan).filter(item => !item.entryId);
  data = fillRooms(data, home.id, rooms, [{ index: 0, essence: 'Полки.', text: '' }]).data;
  assert.equal(data.entries.find(item => item.name === 'Кладовая (Дом)').type, 'room');
  let tab;
  const draw = () => { tab = renderPlanTab(data, data.entries.find(item => item.id === home.id), { ctx: { render: draw }, enc: () => ({ apply: change => { const result = change(data); data = result.data ?? result; } }), invoke() {}, attempt: run => run(), state: {}, openEntry() {} }); };
  draw();
  [...tab.querySelectorAll('button')].find(item => item.textContent === '🛋 Перевести в «Помещения» (2)').click();
  await Promise.resolve();
  assert.deepEqual(data.entries.filter(item => item.type === 'object'), []);
});

test('a piece is kept as a template with its size, shape, name and description, and put into any room of any house', async () => {
  let { data, home, room } = house();
  const state = { planRoom: room.id };
  let tab;
  const draw = () => { tab = renderPlanTab(data, data.entries.find(item => item.id === home.id), { ctx: { render: draw }, enc: () => ({ apply: change => { data = change(data).data; } }), invoke() {}, attempt: run => run(), state, openEntry() {} }); };
  const press = async text => { [...tab.querySelectorAll('button')].find(item => item.textContent === text || item.getAttribute('aria-label')?.startsWith(text)).click(); await Promise.resolve(); };
  const floor = () => data.entries.find(item => item.id === home.id).plan.floors[0];
  draw();
  state.planItem = 's';
  draw();
  await press('💾 Сохранить как шаблон');
  assert.equal(data.furnitureTemplates.length, 1);
  assert.deepEqual(data.furnitureTemplates[0], { id: data.furnitureTemplates[0].id, name: 'Диван', note: 'продавленный.', parts: [{ shape: 'rect', x: 0, y: 0, w: 2, h: 0.75 }] });
  // saved again under the same name: replaced, not doubled
  await press('💾 Сохранить как шаблон');
  assert.equal(data.furnitureTemplates.length, 1);
  // the templates survive cleaning of the document and stand in every house
  assert.equal(normalizeWorlds(JSON.parse(JSON.stringify(data))).furnitureTemplates.length, 1);
  // put into the other room
  const kitchen = floor().rooms.find(item => item.id !== room.id && item.kind === 'room');
  state.planRoom = kitchen.id;
  draw();
  await press('＋ Поставить');
  const put = floor().rooms.find(item => item.id === kitchen.id).items.at(-1);
  assert.equal(put.name, 'Диван');
  assert.equal(put.note, 'продавленный.');
  assert.equal(boundsOf(put.parts).w, 2);
  await press('🗑 Удалить шаблон');
  assert.deepEqual(data.furnitureTemplates, []);
});

test('the template put is the one chosen in the list, not the first one', async () => {
  let { data, home, room } = house();
  const state = { planRoom: room.id };
  let tab;
  const draw = () => { tab = renderPlanTab(data, data.entries.find(item => item.id === home.id), { ctx: { render: draw }, enc: () => ({ apply: change => { data = change(data).data; } }), invoke() {}, attempt: run => run(), state, openEntry() {} }); };
  const floor = () => data.entries.find(item => item.id === home.id).plan.floors[0];
  const { saveFurnitureTemplate } = await import('../src/core/worlds.js');
  data = saveFurnitureTemplate(data, { name: 'Чан', parts: [{ shape: 'circle', x: 0, y: 0, w: 1, h: 1 }] }).data;
  data = saveFurnitureTemplate(data, { name: 'Стол', parts: [{ shape: 'rect', x: 0, y: 0, w: 1.5, h: 1 }] }).data;
  draw();
  const list = [...tab.querySelectorAll('select')].find(item => item.getAttribute('aria-label') === 'Шаблон вещи');
  list.value = data.furnitureTemplates.find(item => item.name === 'Стол').id;
  list.dispatchEvent(new dom.window.Event('change'));
  [...tab.querySelectorAll('button')].find(item => item.textContent === '＋ Поставить').click();
  await Promise.resolve();
  assert.equal(floor().rooms.find(item => item.id === room.id).items.at(-1).name, 'Стол');
});

test('the catalogue in the tab: a card puts a piece, «штук за раз» puts several, search narrows the cards, the description and the size change', async () => {
  let { data, home, room } = house();
  const state = { planRoom: room.id, planTab: 'furniture', planLevel: 1 };
  let tab;
  const draw = () => { tab = renderPlanTab(data, data.entries.find(item => item.id === home.id), { ctx: { render: draw }, enc: () => ({ apply: change => { data = change(data).data; } }), invoke() {}, attempt: run => run(), state, openEntry() {} }); };
  const click = node => node.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  const card = name => [...tab.querySelectorAll('.ke-cat-card')].find(item => item.getAttribute('aria-label') === `Поставить: ${name}`);
  const now = () => data.entries.find(item => item.id === home.id).plan.floors[0].rooms.find(item => item.id === room.id);
  draw();
  const was = now().items.length;
  assert.ok(tab.querySelectorAll('.ke-cat-card').length >= 150);
  click(card('Угловой диван'));
  assert.equal(now().items.length, was + 1);
  const sofa = now().items.at(-1);
  assert.equal(sofa.name, 'Угловой диван');
  assert.equal(sofa.parts.length, 2, 'the corner sofa is two shapes: the L is seen on the plan');
  assert.match(sofa.look.material, /ткань/);
  assert.equal(state.planItem, sofa.id, 'the new piece is picked, so its description is at hand');
  // several at once
  const count = tab.querySelector('input[aria-label="Сколько штук ставить за раз"]');
  count.value = '3';
  count.dispatchEvent(new window.Event('change', { bubbles: true }));
  assert.equal(state.planCount, 3);
  click(card('Стул'));
  assert.equal(now().items.filter(item => item.name === 'Стул').length, 3);
  // search and category only hide cards
  const search = tab.querySelector('input[aria-label="Поиск по каталогу мебели"]');
  search.value = 'ванна';
  search.dispatchEvent(new window.Event('input', { bubbles: true }));
  const shown = [...tab.querySelectorAll('.ke-cat-card')].filter(item => !item.hidden).map(item => item.getAttribute('aria-label'));
  assert.ok(shown.length >= 8 && shown.length < 20, `${shown.length} cards for the bathroom`);
  assert.ok(shown.includes('Поставить: Унитаз') && !shown.includes('Поставить: Угловой диван'));
  assert.equal(state.planQuery, 'ванна');
  // the words typed in the fields go to the piece
  draw();
  const field = label => tab.querySelector(`input[aria-label="${label}"]`);
  field('Блеск').value = 'яркий блеск';
  field('Блеск').dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.equal(now().items.find(item => item.id === state.planItem).look.gloss, 'яркий блеск');
  const width = field('Ширина, см');
  width.value = '300';
  width.dispatchEvent(new window.Event('change', { bubbles: true }));
  assert.ok(Math.abs(boundsOf(now().items.find(item => item.id === state.planItem).parts).w - 3) < 0.06);
});

test('a preset room comes with its furniture, fills a picked room, and a saved piece appears in «Мои вещи»', async () => {
  let { data, home, room } = house();
  const state = { planRoom: room.id, planTab: 'rooms', planLevel: 1 };
  let tab;
  const draw = () => { tab = renderPlanTab(data, data.entries.find(item => item.id === home.id), { ctx: { render: draw }, enc: () => ({ apply: change => { data = change(data).data; } }), invoke() {}, attempt: run => run(), state, openEntry() {} }); };
  const click = node => node.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  const press = text => click([...tab.querySelectorAll('button')].find(item => item.textContent === text));
  const floor = () => data.entries.find(item => item.id === home.id).plan.floors[0];
  draw();
  const rooms = floor().rooms.length;
  const pick = tab.querySelector('select[aria-label="Заготовка комнаты"]');
  pick.value = 'bath';
  pick.dispatchEvent(new window.Event('change', { bubbles: true }));
  press('＋ Новая комната');
  const made = floor().rooms.at(-1);
  assert.equal(floor().rooms.length, rooms + 1);
  assert.equal(made.name, 'Ванная');
  assert.ok(made.items.some(item => item.name === 'Ванна') && made.items.length === 4);
  // into the picked room: what stood there stays
  state.planRoom = room.id;
  draw();
  const before = floor().rooms.find(item => item.id === room.id).items.length;
  press('🛋 Обставить выбранную');
  assert.equal(floor().rooms.find(item => item.id === room.id).items.length, before + 4);
  // a piece saved as a template stands among the cards
  state.planTab = 'furniture';
  state.planItem = 's';
  state.planRoom = room.id;
  draw();
  press('💾 Сохранить как шаблон');
  assert.equal(data.furnitureTemplates.length, 1);
  state.planItem = '';
  draw();
  assert.ok([...tab.querySelectorAll('.ke-cat-card')].some(card => card.getAttribute('aria-label') === 'Поставить: Диван' && card.textContent.includes('Диван')));
  assert.ok([...tab.querySelectorAll('button')].some(item => item.textContent.startsWith('⭐ Мои вещи')));
});

test('the card shows the plan as a picture; the studio opens over the window and closes back', async () => {
  const { renderPlanCard } = await import('../src/ui/pages/encyclopedia-plan.js');
  let { data, home, living } = house();
  const state = {};
  let tab;
  const draw = () => { tab = renderPlanCard(data, data.entries.find(item => item.id === home.id), { ctx: { render: draw }, enc: () => ({ apply: change => { data = change(data).data; } }), invoke() {}, attempt: run => run(), state, openEntry() {} }); };
  const press = text => [...tab.querySelectorAll('button')].find(node => node.textContent === text).dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  draw();
  assert.ok(tab.querySelector('.ke-plan-preview .ku-plan'), 'the picture stands in the card');
  assert.equal(tab.querySelector('.ke-studio'), null, 'the studio is not squeezed into the card');
  press('🛠 Открыть студию');
  assert.ok(tab.querySelector('.ke-studio') && tab.classList.contains('ke-full'));
  press('✓ Готово');
  assert.ok(tab.querySelector('.ke-plan-preview') && !tab.classList.contains('ke-full'));
  // a press on a room of the picture opens the studio on that room
  tab.querySelector('.ke-plan-preview .ku-plan [role=button]').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  assert.ok(state.planFull && state.planRoom && tab.querySelector('.ke-studio'));
  assert.ok(living);
});
