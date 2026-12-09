/**
 * «Путь» in the drawer: the stops of the route with the time from the marked place, a tap marks where the heroes are, the end of the trip.
 * A fake browser (jsdom) and a fake encyclopedia.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const { window } = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = window;
globalThis.document = window.document;
for (const name of Object.getOwnPropertyNames(window)) {
  if (/^[A-Z]/.test(name) && typeof window[name] === 'function') { try { globalThis[name] = window[name]; } catch { /* read-only global */ } }
}
const { registerJourneyPane } = await import('../src/integration/overlay-journey.js');

const info = (position = { leg: 0, fraction: 0, stopIndex: 0 }) => ({
  ok: true, summary: 'Пешком: Аспенвич → Серая гавань, 64 км, около 16 ч', now: 'Сейчас: в «Аспенвич»', position,
  legs: [{ km: 32, minutes: 480 }, { km: 32, minutes: 480 }],
  stops: [{ id: 'a', name: 'Аспенвич', minutes: 0, here: true, ahead: false }, { id: 'b', name: 'Брод', minutes: 480, ahead: true, here: false }, { id: 'c', name: 'Серая гавань', minutes: 960, ahead: true, here: false }],
  reach: [{ id: 'x', minutes: 1200, km: 80 }],
});

function setup(tripInfo) {
  const calls = [];
  const panes = new Map();
  const stop = registerJourneyPane({
    panes, rerender: () => calls.push(['rerender']), notify: (text, danger) => calls.push(['notify', text, Boolean(danger)]),
    encyclopedia: { tripInfo: () => tripInfo, data: { entries: [{ id: 'x', name: 'Остров' }] }, setTripAt: async position => { calls.push(['at', position]); }, endTrip: async () => { calls.push(['end']); } },
  });
  const box = document.createElement('div');
  panes.get('journey').render(box);
  return { calls, panes, stop, box };
}
const press = (box, label) => [...box.querySelectorAll('button')].find(node => node.textContent === label);
const flush = () => new Promise(resolve => setTimeout(resolve, 0));

test('the tab is there and goes away; with no trip and no world it says what is needed', () => {
  const { panes, stop, box } = setup(null);
  assert.equal(panes.get('journey').name, 'Путь');
  assert.match(box.textContent, /Отправиться в путь[\s\S]*Нужен мир/);
  stop();
  assert.equal(panes.has('journey'), false);
});

test('the stops, the time from the marked place, a tap marks where the heroes are', async () => {
  const { calls, box } = setup(info());
  assert.match(box.textContent, /Аспенвич/);
  assert.match(box.textContent, /здесь/);
  assert.match(box.textContent, /впереди: 8 ч/);
  assert.match(box.textContent, /Другие места по дорогам: 1/);
  const buttons = [...box.querySelectorAll('.ku-jr-stop button')];
  assert.equal(buttons.length, 2, 'a button for every stop except the one the heroes are in');
  buttons[0].click(); // Брод
  await flush();
  assert.deepEqual(calls.find(item => item[0] === 'at')[1], { leg: 1, fraction: 0 });
  buttons[1].click(); // the end of the route: arrived
  await flush();
  assert.deepEqual(calls.filter(item => item[0] === 'at')[1][1], { leg: 1, fraction: 1 });
  press(box, '50%').click();
  await flush();
  assert.deepEqual(calls.filter(item => item[0] === 'at')[2][1], { leg: 0, fraction: 0.5 });
  press(box, 'Прибыли: закончить путь').click();
  await flush();
  assert.ok(calls.some(item => item[0] === 'end'));
  assert.ok(calls.some(item => item[0] === 'rerender'), 'the drawer is drawn again after a tap');
});

test('a trip that does not count says why', () => {
  const { box } = setup({ ok: false, reason: 'Нет пути по дорогам' });
  assert.match(box.textContent, /Путь не считается[\s\S]*Нет пути по дорогам/);
});

test('with no trip the pane sets one out: from, to and a way of moving', async () => {
  const started = [];
  const panes = new Map();
  const place = (id, name) => ({ id, worldId: 'w', type: 'city', name, tags: [], sections: [] });
  const data = { worlds: [{ id: 'w', name: 'Мир', kind: 'original' }], entries: [place('a', 'Аспенвич'), place('b', 'Брод')], edges: [{ id: 'e', worldId: 'w', fromId: 'a', toId: 'b', kind: 'road', km: 32, hazards: [] }], maps: [], links: [], members: [] };
  let box;
  registerJourneyPane({
    panes, rerender: () => panes.get('journey').render(box), notify: () => {},
    encyclopedia: { tripInfo: () => null, status: 'ready', data, travelNow: () => ({}), startTrip: async trip => { started.push(trip); } },
  });
  box = document.createElement('div');
  panes.get('journey').render(box);
  const pick = (label, value) => { const node = box.querySelector(`select[aria-label="${label}"]`); node.value = value; node.dispatchEvent(new window.Event('change')); };
  assert.equal(press(box, '🧭 Отправиться'), undefined);
  pick('Откуда', 'a');
  pick('Куда', 'b');
  assert.match(box.textContent, /Аспенвич → Брод, 32 км/);
  press(box, '🧭 Отправиться').click();
  await flush();
  assert.deepEqual([started[0].fromId, started[0].toId, started[0].modeId], ['a', 'b', 'foot']);
});
