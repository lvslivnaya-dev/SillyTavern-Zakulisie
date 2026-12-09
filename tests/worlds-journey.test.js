import test from 'node:test';
import assert from 'node:assert/strict';
import { addEdge, addEntry, addWorld, emptyWorlds } from '../src/core/worlds.js';
import { emptySelection } from '../src/core/worlds-chat.js';
import { suggestJourney } from '../src/core/worlds-journey.js';
import { addMode, normalizeTrip } from '../src/core/worlds-travel.js';

/** A chat in which every world was switched on by hand (worlds without a narrator card are off by themselves). */
const everyWorld = () => ({ worlds: new Proxy({}, { get: () => true }), entries: {} });

/** Аспенвич — Брод — Серая гавань (land, 32 km each), Серая гавань — Остров (sea, 100 km). */
function build() {
  let data = emptyWorlds();
  const made = addWorld(data, { name: 'Тарантрис', kind: 'original' });
  data = made.data;
  const add = name => { const r = addEntry(data, { worldId: made.world.id, type: 'city', name }); data = r.data; return r.entry; };
  const [a, b, c, d] = ['Аспенвич', 'Брод', 'Серая гавань', 'Остров'].map(add);
  const road = (from, to, fields) => { data = addEdge(data, { fromId: from.id, toId: to.id, ...fields }).data; };
  road(a, b, { kind: 'road', km: 32 });
  road(b, c, { kind: 'road', km: 32 });
  road(c, d, { kind: 'sea', km: 100 });
  return { data, world: made.world, a, b, c, d };
}
const ask = (data, text, extra = {}) => suggestJourney(data, everyWorld(), { index: 7, text, placeText: 'Аспенвич', narratorIds: ['n.png'], trip: null, now: { part: 'morning', time: '07:00' }, ...extra });

test('the heroes set out: from the place of the scene to the place named in the sentence, by the way of moving that the post names', () => {
  const { data, a, c } = build();
  const hint = ask(data, 'Утро выдалось ясным. Мы выехали из Аспенвича верхом в Серую гавань. Всё шло гладко.');
  assert.equal(hint.kind, 'start');
  assert.deepEqual([hint.trip.fromId, hint.trip.toId, hint.trip.modeId], [a.id, c.id, 'horse']);
  assert.match(hint.text, /«Аспенвич» → «Серая гавань», 🐎 Верхом, около/);
  assert.match(hint.quote, /выехали из Аспенвича верхом/);
  assert.equal(hint.key, `start|7|${c.id}`);
  assert.equal(hint.trip.start.part, 'morning');
});

test('no way named: the first that has a road; a ship goes to the island; an own way of moving is found by its name', () => {
  const { data, world, b, c, d } = build();
  assert.equal(ask(data, 'Они отправились в Серую гавань.').trip.modeId, 'foot');
  const sea = ask(data, 'Отплываем завтра, мы отплыли на корабле на Остров.', { placeText: 'Серая гавань' });
  assert.deepEqual([sea.trip.fromId, sea.trip.toId, sea.trip.modeId], [c.id, d.id, 'ship']);
  const own = addMode(data, world.id, { name: 'Олень', icon: '🦌', speed: 12, kinds: ['road'] });
  const deer = ask(own.data, 'Поехали на олене в Серую гавань.');
  assert.equal(deer.trip.modeId, own.mode.id);
  assert.match(deer.text, /🦌 Олень/);
  // from a place inside a city: the roads start from the city that holds it
  let inside = own.data;
  const room = addEntry(inside, { worldId: world.id, type: 'district', name: 'Верхний квартал', parentId: data.entries.find(entry => entry.name === 'Аспенвич').id });
  inside = room.data;
  assert.equal(ask(inside, 'Мы отправились в Серую гавань.', { placeText: 'Верхний квартал' }).trip.fromId, data.entries.find(entry => entry.name === 'Аспенвич').id);
  void b;
});

test('quiet when it should be: no verb, no place, the goal is where they already are, no road, answered «Нет», the world is off', () => {
  const { data, world } = build();
  assert.equal(ask(data, 'Мы стоим в Серой гавани и смотрим на воду.'), null, 'no verb of going');
  assert.equal(ask(data, 'Мы отправились домой.'), null, 'no place of the encyclopedia is named');
  assert.equal(ask(data, 'Мы отправились в Аспенвич.'), null, 'the goal is the place of the scene');
  assert.equal(ask(data, 'Мы отправились в Серую гавань.', { placeText: '' }), null, 'no place of the scene: no start');
  assert.equal(ask(data, 'Мы отправились на Остров.'), null, 'no road to it for walking or riding from there... but not by ship from here');
  const hint = ask(data, 'Мы отправились в Серую гавань.');
  assert.equal(ask(data, 'Мы отправились в Серую гавань.', { dismissed: [hint.key] }), null, 'answered «Нет»: not asked again');
  assert.equal(suggestJourney(data, { worlds: { [world.id]: false }, entries: {} }, { index: 1, text: 'Мы отправились в Серую гавань.', placeText: 'Аспенвич', trip: null }), null);
});

test('a trip is on: «arrived» offers to end it, a stop of the route reached offers to move the mark there', () => {
  const { data, world, a, c } = build();
  const trip = normalizeTrip({ worldId: world.id, fromId: a.id, toId: c.id, modeId: 'foot' });
  const arrived = ask(data, 'Наконец они добрались до Серой гавани.', { trip });
  assert.equal(arrived.kind, 'end');
  assert.equal(arrived.key, `end|7|${c.id}`);
  assert.match(arrived.text, /прибыли: «Серая гавань»/);
  assert.equal(ask(data, 'Они шли весь день и устали.', { trip }), null, 'nothing reached');
  const stop = ask(data, 'Они дошли, и вот он — Брод.', { trip });
  assert.equal(stop.kind, 'move', 'a stop in the middle of the route: the mark moves, the trip goes on');
  assert.equal(stop.stopIndex, 1);
  assert.match(stop.text, /дошли до «Брод»/);
  assert.equal(ask(data, 'Они дошли, и вот он — Брод.', { trip, dismissed: [stop.key] }), null, 'a «Нет» is remembered');
  // behind the mark: no hint
  const there = normalizeTrip({ ...trip, at: { leg: 1, fraction: 0 } });
  assert.equal(ask(data, 'Они дошли, и вот он — Брод.', { trip: there }), null, 'that stop is already behind');
  assert.equal(ask(data, 'Они добрались до Серой гавани.', { trip, dismissed: [arrived.key] }), null);
  assert.equal(ask(data, 'Мы отправились в Брод.', { trip }), null, 'a trip is on: no second start');
});
