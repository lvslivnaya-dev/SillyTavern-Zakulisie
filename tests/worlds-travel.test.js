import test from 'node:test';
import assert from 'node:assert/strict';
import { addEdge, addEntry, addWorld, emptyWorlds, normalizeWorlds, removeWorld } from '../src/core/worlds.js';
import { emptySelection } from '../src/core/worlds-chat.js';
import { planEncyclopedia } from '../src/core/worlds-prompt.js';
import {
  DEFAULT_MODES, addMode, cleanModes, describeRule, describeTrip, findRoute, formatSpan, minutesFor, modesOf, normalizePosition, normalizeTrip,
  reachFrom, removeMode, resetModes, ruleHolds, setTripPosition, speedIn, updateMode,
} from '../src/core/worlds-travel.js';

/** A chat in which every world was switched on by hand (worlds without a narrator card are off by themselves). */
const everyWorld = () => ({ worlds: new Proxy({}, { get: () => true }), entries: {} });

/** A — B — C on land (A–B 32 km, B–C 32 km), a long way A–C 200 km, and a sea road C — D 100 km. */
function build() {
  let data = emptyWorlds();
  const made = addWorld(data, { name: 'Тарантрис', kind: 'original' });
  data = made.data;
  const add = name => { const r = addEntry(data, { worldId: made.world.id, type: 'city', name }); data = r.data; return r.entry; };
  const [a, b, c, d] = ['Аспенвич', 'Брод', 'Серая гавань', 'Остров'].map(add);
  const road = (from, to, fields) => { const r = addEdge(data, { fromId: from.id, toId: to.id, ...fields }); data = r.data; return r.edge; };
  const ab = road(a, b, { kind: 'road', km: 32, hazards: ['Волки у брода'] });
  const bc = road(b, c, { kind: 'road', km: 32 });
  const ac = road(a, c, { kind: 'road', km: 200 });
  const cd = road(c, d, { kind: 'sea', km: 100 });
  return { data, world: made.world, a, b, c, d, ab, bc, ac, cd };
}
const foot = world => modesOf(world).find(mode => mode.id === 'foot');

test('a world with no ways of its own has the starting five; the first change takes them along; «reset» goes back', () => {
  const { data, world } = build();
  assert.deepEqual(modesOf(world).map(mode => mode.id), ['foot', 'horse', 'cart', 'car', 'ship']);
  assert.equal(world.modes, undefined, 'nothing is stored until it is changed');
  const added = addMode(data, world.id, { name: 'Дракон', icon: '🐉', speed: 90, hours: 12, kinds: ['road', 'sea', 'pass'] });
  const mine = added.data.worlds[0];
  assert.deepEqual(mine.modes.map(mode => mode.name), ['Пешком', 'Верхом', 'Повозка', 'Машина', 'Корабль', 'Дракон']);
  assert.equal(added.mode.icon, '🐉');
  assert.equal(DEFAULT_MODES.length, 5, 'the starting set itself is not touched');
  assert.equal(resetModes(added.data, world.id).worlds[0].modes, undefined);
  const without = removeMode(added.data, world.id, 'foot');
  assert.ok(!without.data.worlds[0].modes.some(mode => mode.id === 'foot'));
});

test('a way of moving is cleaned: a name and a speed are needed, numbers are limited, unknown conditions are dropped', () => {
  const list = cleanModes([
    { name: '', speed: 5 }, { name: 'Без скорости' },
    { id: 'm1', name: '  Олень  ', icon: '', speed: '6', hours: 99, from: 40, kinds: ['sky', 'road'], rules: [
      { id: 'r1', when: { parts: ['night', 'dawn'], weather: ['snow', 'hail'], seasons: ['Зима', 'зима'] }, factor: 0.5 },
      { when: {}, factor: 'x' },
    ] },
    { id: 'm1', name: 'Дубль', speed: 1 },
  ]);
  assert.equal(list.length, 1);
  assert.deepEqual({ name: list[0].name, icon: list[0].icon, speed: list[0].speed, hours: list[0].hours, from: list[0].from, kinds: list[0].kinds }, { name: 'Олень', icon: '🧭', speed: 6, hours: 24, from: 23, kinds: ['road'] });
  assert.deepEqual(list[0].rules.length, 1);
  assert.deepEqual(list[0].rules[0].when, { parts: ['night'], seasons: ['Зима', 'зима'], weather: ['snow'] });
});

test('the speed: rules that hold together multiply; season and tags are compared without case; all tags of a rule must be there', () => {
  const mode = { id: 'x', name: 'X', icon: '·', speed: 10, hours: 8, from: 7, kinds: ['road'], rules: [
    { id: 'a', note: '', when: { parts: ['night'] }, factor: 0.5 },
    { id: 'b', note: '', when: { seasons: ['Зима'] }, factor: 0.5 },
    { id: 'c', note: '', when: { tags: ['в обозе', 'с ранеными'] }, factor: 0.8 },
    { id: 'd', note: '', when: { weather: ['storm'], kinds: ['sea'] }, factor: 0 },
  ] };
  assert.equal(speedIn(mode, { part: 'day' }).kmh, 10);
  assert.equal(speedIn(mode, { part: 'night', season: 'зима' }).kmh, 2.5);
  assert.equal(speedIn(mode, { part: 'day', tags: ['В обозе'] }).kmh, 10, 'one of two tags is not enough');
  assert.equal(speedIn(mode, { part: 'day', tags: ['в Обозе', 'с ранеными'] }).kmh, 8);
  assert.equal(speedIn(mode, { weather: 'storm', kind: 'sea' }).kmh, 0, 'factor 0: cannot move');
  assert.equal(ruleHolds(mode.rules[3], { weather: 'storm', kind: 'road' }), false);
  assert.match(describeRule(mode.rules[0]), /ночь — ×0,5/);
  assert.match(describeRule(mode.rules[3]), /не двигаются/);
});

test('the road: the quickest by time, only along what the way of moving can go; roads set by hand and speed multipliers count', () => {
  const { data, world, a, b, c, d, ab } = build();
  const walk = foot(world);
  const route = findRoute(data, world.id, [a.id, c.id], walk);
  assert.deepEqual(route.legs.map(leg => leg.toId), [b.id, c.id], 'two short roads beat one long');
  assert.equal(route.km, 64);
  assert.equal(findRoute(data, world.id, [a.id, d.id], walk).ok, false, 'a ship road is not for walking');
  const ship = modesOf(world).find(mode => mode.id === 'ship');
  assert.equal(findRoute(data, world.id, [c.id, d.id], ship).km, 100);
  assert.equal(findRoute(data, world.id, [a.id, a.id], walk).ok, false);
  // a slow road (mud) makes the long way worth it
  let slow = data;
  slow = { ...slow, edges: slow.edges.map(edge => (edge.id === ab.id ? { ...edge, mult: { foot: 0.1 } } : edge)) };
  assert.deepEqual(findRoute(slow, world.id, [a.id, c.id], walk).legs.map(leg => leg.toId), [c.id]);
  // days by hand: 1 day for a way of 8 h × 4 km/h = 32 km
  const byHand = { ...data, edges: data.edges.map(edge => (edge.id === ab.id ? { ...edge, km: undefined, days: { foot: 3 } } : edge)) };
  assert.equal(findRoute(byHand, world.id, [a.id, b.id], walk).km, 96);
  // via
  assert.deepEqual(findRoute(data, world.id, [a.id, b.id, c.id], walk).legs.map(leg => leg.toId), [b.id, c.id]);
});

test('the time of a stretch is the distance over the speed in the conditions of now: night, weather and season change it, a rule with factor 0 stops it', () => {
  const rider = { id: 'rider', name: 'Всадник', icon: '🐎', speed: 10, hours: 8, from: 7, kinds: ['road'], rules: [{ id: 'n', note: '', when: { parts: ['night'] }, factor: 0.5 }, { id: 'w', note: '', when: { seasons: ['Зима'] }, factor: 0.5 }, { id: 'z', note: '', when: { weather: ['snow'], tags: ['метель'] }, factor: 0 }] };
  const leg = { kind: 'road', mult: 1 };
  assert.equal(minutesFor(rider, leg, 100, { part: 'day' }), 10 * 60);
  assert.equal(minutesFor(rider, leg, 100, { part: 'night' }), 20 * 60);
  assert.equal(minutesFor(rider, leg, 100, { part: 'night', season: 'зима' }), 40 * 60, 'rules that hold together multiply');
  assert.equal(minutesFor(rider, { kind: 'road', mult: 2 }, 100, {}), 5 * 60, 'the multiplier of the road');
  assert.equal(minutesFor(rider, leg, 100, { weather: 'snow', tags: ['Метель'] }), Infinity, 'factor 0: cannot move');
  assert.equal(formatSpan(26.5 * 60), '1 день 2 ч');
  assert.equal(formatSpan(3 * 24 * 60), '3 дня');
  assert.equal(formatSpan(40), '40 мин');
});

test('the position is the person\'s mark: a finished road is the next one started, the end of the route is the only {last, 1}', () => {
  assert.deepEqual(normalizePosition({ leg: 0, fraction: 0.5 }, 2), { leg: 0, fraction: 0.5 });
  assert.deepEqual(normalizePosition({ leg: 0, fraction: 1 }, 2), { leg: 1, fraction: 0 }, 'in the second place = at the start of the second road');
  assert.deepEqual(normalizePosition({ leg: 1, fraction: 1 }, 2), { leg: 1, fraction: 1 }, 'arrived');
  assert.deepEqual(normalizePosition({ leg: 7, fraction: 0.2 }, 2), { leg: 1, fraction: 1 }, 'beyond the route: arrived');
  assert.deepEqual(normalizePosition(null, 3), { leg: 0, fraction: 0 });
  assert.deepEqual(normalizePosition({ leg: -2, fraction: 'x' }, 3), { leg: 0, fraction: 0 });
});

test('a trip: the text for the model with the marked place, the stops ahead and behind, the dangers; broken trips say why', () => {
  const { data, world, a, b, c } = build();
  const trip = normalizeTrip({ worldId: world.id, fromId: a.id, toId: c.id, modeId: 'foot', start: { part: 'day', season: 'Зима' } });
  const fresh = describeTrip(data, trip);
  assert.equal(fresh.ok, true);
  assert.match(fresh.line, /Journey in progress/);
  assert.match(fresh.line, /from Аспенвич to Серая гавань by Пешком, route: Аспенвич → Брод → Серая гавань \(64 km, about 16 ч of travel in all\)/);
  assert.match(fresh.line, /Now \(as marked by the narrator\): in Аспенвич\./);
  assert.match(fresh.line, /Ahead: Брод \(about 8 ч\), Серая гавань \(about 16 ч\)\./);
  assert.ok(!/Behind:/.test(fresh.line), 'at the start nothing is behind');
  assert.match(fresh.line, /Волки у брода/);
  assert.match(fresh.line, /estimates of travel time, not a schedule/);
  assert.equal(fresh.now, 'Сейчас: в «Аспенвич»');
  assert.deepEqual(fresh.entryIds, [a.id, b.id, c.id]);
  assert.deepEqual(fresh.total, { km: 64, minutes: 16 * 60 });
  // marked halfway on the first road, then in the middle place, then at the end
  const half = describeTrip(data, setTripPosition(trip, { leg: 0, fraction: 0.5 }));
  assert.match(half.line, /on the way from Аспенвич to Брод, about 50% of this stretch/);
  assert.match(half.line, /Ahead: Брод \(about 4 ч\), Серая гавань \(about 12 ч\)\.\nBehind: Аспенвич \(about 4 ч\)\./);
  assert.match(half.now, /между «Аспенвич» и «Брод», примерно 50%/);
  const inB = describeTrip(data, setTripPosition(trip, { leg: 0, fraction: 1 }));
  assert.match(inB.line, /in Брод\./);
  assert.equal(inB.position.stopIndex, 1);
  assert.deepEqual(inB.stops.map(stop => [stop.name, stop.ahead, stop.here]), [['Аспенвич', false, false], ['Брод', false, true], ['Серая гавань', true, false]]);
  const done = describeTrip(data, setTripPosition(trip, { leg: 1, fraction: 1 }));
  assert.equal(done.position.arrived, true);
  assert.equal(done.now, 'Прибыли');
  assert.match(done.line, /has arrived at Серая гавань/);
  assert.ok(!/estimates of travel time/.test(done.line));
  // the conditions of now change the time
  const rainy = describeTrip(data, trip, { conditions: { weather: 'rain' } });
  assert.equal(rainy.total.minutes, 20 * 60, 'rain: ×0,8 for walking, so 16 h become 20 h');
  assert.equal(describeTrip(data, { ...trip, modeId: 'ghost' }).ok, false);
  assert.equal(describeTrip(data, { ...trip, modeId: 'ship' }).ok, false, 'no sea road between them');
  assert.equal(describeTrip(removeWorld(data, world.id), trip).ok, false);
  assert.equal(normalizeTrip({ worldId: 'w' }), null);
  assert.deepEqual(normalizeTrip({ ...trip, tags: ['в обозе', 'в обозе'], start: { time: '7:05', part: 'x', weather: 'snow', season: 'Зима' } }).start, { season: 'Зима', weather: 'snow' });
  assert.equal(b.name, 'Брод');
});

test('the places within reach from where the party is: by the roads, with the time; the stops of the route are not repeated', () => {
  const { data, world, a, b, c, d } = build();
  const sea = modesOf(world).find(mode => mode.id === 'ship');
  const walk = foot(world);
  const from = reachFrom(data, world.id, walk, [{ id: b.id, minutes: 0, km: 0 }]);
  assert.equal(from.get(a.id).km, 32);
  assert.equal(from.get(c.id).minutes, 8 * 60);
  assert.equal(from.get(d.id), undefined, 'a ship road is not for walking');
  assert.equal(reachFrom(data, world.id, sea, [{ id: c.id, minutes: 0, km: 0 }]).get(d.id).km, 100);
  // between two places: both ends count, each with its own distance
  const between = reachFrom(data, world.id, walk, [{ id: a.id, minutes: 60, km: 4 }, { id: b.id, minutes: 7 * 60, km: 28 }]);
  assert.equal(between.get(c.id).minutes, 15 * 60, 'through the nearer end of the road');
  // the trip knows them, the stops of the route are left out
  const trip = normalizeTrip({ worldId: world.id, fromId: a.id, toId: b.id, modeId: 'foot' });
  const info = describeTrip(data, trip);
  assert.deepEqual(info.reach.map(item => item.id), [c.id], 'Серая гавань lies beyond the goal; the stops themselves are not in the list');
  assert.equal(info.reach[0].minutes, 16 * 60);
  const there = describeTrip(data, setTripPosition(trip, { leg: 0, fraction: 0.5 }));
  assert.equal(there.reach[0].minutes, 12 * 60, 'from the middle of the road: the rest of it and then on');
});

test('a world keeps its ways of moving and the hand-set numbers of roads for any of them through saving and loading', () => {
  const { data, world, a, b } = build();
  const withMode = addMode(data, world.id, { name: 'Олень', speed: 12 });
  const id = withMode.mode.id;
  const edited = updateMode(withMode.data, world.id, id, { rules: [{ when: { seasons: ['Зима'] }, factor: 1.5, note: 'Снег держит' }] });
  const withRoad = { ...edited.data, edges: edited.data.edges.map(edge => (edge.fromId === a.id && edge.toId === b.id ? { ...edge, days: { [id]: 2 }, mult: { [id]: 1.2 } } : edge)) };
  const back = normalizeWorlds(JSON.parse(JSON.stringify(withRoad)));
  assert.equal(back.worlds[0].modes.at(-1).name, 'Олень');
  assert.equal(back.worlds[0].modes.at(-1).rules[0].factor, 1.5);
  const edge = back.edges.find(item => item.fromId === a.id && item.toId === b.id);
  assert.equal(edge.days[id], 2);
  assert.equal(edge.mult[id], 1.2);
  assert.equal(normalizeWorlds(data).worlds[0].modes, undefined, 'a world that never changed its ways keeps none');
});

test('the planner: the trip goes as a passage of its own, places along the route are «in the way», the world must be on', () => {
  let { data, world, a, b, c } = build();
  const withSection = id => { const entry = data.entries.find(item => item.id === id); return entry; };
  for (const [id, title] of [[a.id, 'Заставы'], [b.id, 'Брод'], [c.id, 'Порт']]) {
    const next = data.entries.map(entry => (entry.id === id ? { ...entry, sections: [...entry.sections, { id: `s-${title}`, kind: 'text', title, text: `Описание: ${title}.`, when: 'travel', keys: [] }] } : entry));
    data = { ...data, entries: next };
  }
  assert.ok(withSection(a.id));
  const trip = describeTrip(data, normalizeTrip({ worldId: world.id, fromId: a.id, toId: c.id, modeId: 'foot', start: { time: '07:00' } }));
  const scene = { messages: ['Привет.'], place: '', narratorIds: ['n.png'], trip: { worldId: world.id, entryIds: trip.entryIds, line: trip.line } };
  const plan = planEncyclopedia(data, everyWorld(), scene);
  const sent = plan.items.filter(item => item.status === 'sent').map(item => `${item.entry.name}:${item.section.title}`);
  assert.deepEqual(sent.filter(text => /Заставы|Брод|Порт/.test(text)).sort(), ['Аспенвич:Заставы', 'Брод:Брод', 'Серая гавань:Порт']);
  assert.ok(plan.block.includes('## Journey in progress'));
  assert.ok(plan.trip.tokens > 0);
  assert.equal(plan.items.find(item => item.section.title === 'Порт').why, 'на маршруте героев');
  // no trip: those sections wait
  const quiet = planEncyclopedia(data, everyWorld(), { ...scene, trip: undefined });
  assert.equal(quiet.items.filter(item => item.status === 'sent').length, 0);
  assert.equal(quiet.trip, null);
  // the world of the trip is switched off in this chat: no trip passage either
  const off = planEncyclopedia(data, { worlds: { [world.id]: false }, entries: {} }, scene);
  assert.equal(off.trip, null);
  assert.equal(off.block, '');
});

test('the planner: other places by the roads are told only when one of them has just been named', () => {
  const { data, world, a, b, c } = build();
  const trip = describeTrip(data, normalizeTrip({ worldId: world.id, fromId: a.id, toId: b.id, modeId: 'foot' }));
  assert.deepEqual(trip.reach.map(item => item.id), [c.id]);
  const scene = (messages) => ({ messages, place: '', narratorIds: ['n.png'], trip: { worldId: world.id, entryIds: trip.entryIds, line: trip.line, modeName: trip.mode.name, reach: trip.reach } });
  const quiet = planEncyclopedia(data, everyWorld(), scene(['Они шли молча.']));
  assert.ok(!quiet.trip.line.includes('Серая гавань'.concat(' — about')), 'nobody named it: the distance is not told');
  assert.ok(!quiet.block.includes('along the known roads'));
  const named = planEncyclopedia(data, everyWorld(), scene(['А что если свернуть к Серой гавани?']));
  assert.match(named.trip.line, /From where the party is now \(by Пешком\), along the known roads: Серая гавань — about 16 ч \(64 km\)\./);
  assert.ok(named.trip.tokens > quiet.trip.tokens);
});
