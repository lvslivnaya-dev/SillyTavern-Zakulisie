import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { moveTop, updateWorldNotes, worldLines } from '../src/core/between.js';
import { applyReview, parseReview } from '../src/integration/between-ai.js';
import { createBetween } from '../src/integration/overlay-between.js';

const state = () => ({
  entities: { z: { id: 'z', name: 'Зоро' }, d: { id: 'd', name: 'Диего' }, l: { id: 'l', name: 'Луффи' } },
  relationships: {},
  ui: { personaId: 'd', between: { 'd|z': { now: 'вместе' }, 'l|z': {}, 'd|l|z': {} }, betweenTop: [] },
});

test('главные: добавить, поднять, убрать', () => {
  assert.deepEqual(moveTop(['a'], 'b', 'toggle'), ['a', 'b']);
  assert.deepEqual(moveTop(['a', 'b'], 'b', 'up'), ['b', 'a']);
  assert.deepEqual(moveTop(['a', 'b'], 'a', 'toggle'), ['b']);
});

test('«Мир»: запись уходит модели, выключенная нет; разбор главы тоже пишет', () => {
  const current = state();
  current.ui.worldNotes = updateWorldNotes(current, { about: 'Санни', kind: 'place', text: 'в трюме оранжерея', knowers: ['z'] });
  assert.match(worldLines(current)[0], /changed-in-story\[Санни\] \(known only to Зоро\): в трюме оранжерея/);
  const changes = parseReview('{"changes":[{"kind":"world-add","about":"корабль","type":"rule","text":"ночью не шуметь"}]}', current);
  assert.equal(applyReview(current, changes).worldNotes.length, 2);
  current.ui.worldNotes = updateWorldNotes(current, { id: current.ui.worldNotes[0].id, enabled: false });
  assert.deepEqual(worldLines(current), []);
});

test('список: персона впереди, разделы, поиск прячет лишнее', () => {
  const dom = new JSDOM('<div id="host"></div>', { url: 'http://localhost/' });
  const before = { document: globalThis.document, localStorage: globalThis.localStorage };
  globalThis.document = dom.window.document;
  globalThis.localStorage = dom.window.localStorage;
  try {
    const panes = new Map();
    const current = state();
    createBetween({ panes, rerender: () => {}, view: () => ({ enabled: true, state: current, personaId: 'd', present: new Set(), review: null, bonds: [], cards: new Map(), places: [] }), call: async () => {}, chatKey: () => 'c' });
    const host = document.getElementById('host');
    panes.get('records').render(host);
    assert.deepEqual([...host.querySelectorAll('.ku-btw-section')].map(item => item.dataset.fold), ['persona', 'heroes', 'groups']);
    assert.equal(host.querySelector('.ku-btw-section b').textContent, 'Диего · Зоро');
    const search = host.querySelector('[data-ku-field="btw-search"]');
    search.value = 'вместе';
    search.dispatchEvent(new dom.window.Event('input'));
    assert.deepEqual([...host.querySelectorAll('.ku-btw-section')].map(item => item.style.display), ['', 'none', 'none']);
  } finally {
    Object.assign(globalThis, before);
  }
});
