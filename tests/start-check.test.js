import test from 'node:test';
import assert from 'node:assert/strict';
import { startCheck, NUDGE_MESSAGES } from '../src/core/start-check.js';

const base = () => ({ entities: { p: { id: 'p', name: 'Кира' } }, ui: { personaId: 'p' }, world: { clock: { time: '', day: 0 }, wardrobe: {} } });

test('новый чат: без одежды, времени, даты и погоды стрелки на двух плитках', () => {
  const items = startCheck(base(), { messages: 1 });
  assert.deepEqual(items.map(item => item.id), ['wardrobe', 'time']);
  assert.deepEqual(items[1].missing, ['время', 'дата', 'погода']);
  assert.equal(items[0].tile, 'tile-wardrobe');
  assert.equal(items[1].tile, 'tile-time');
});

test('что задано, того не показываем; одежда карточкой тоже считается', () => {
  const state = base();
  state.world.wardrobe.p = { outfit: '', cardIds: ['c1'] };
  state.world.clock = { time: '09:00', day: 3 };
  state.world.weather = { kind: 'rain' };
  assert.deepEqual(startCheck(state, { messages: 2 }), []);
  state.world.weather = null;
  assert.deepEqual(startCheck(state, { messages: 2 }).map(item => item.missing), [['погода']]);
});

test('закреплённое не считается одеждой; про пустой «Интим» напоминаем по именам', () => {
  const state = base();
  state.world.wardrobe.p = { outfit: 'серьга', cardIds: ['ring'] };
  const options = { messages: 1, off: { time: true }, always: ['ring'], alwaysText: 'серьга' };
  assert.deepEqual(startCheck(state, options).map(item => item.id), ['wardrobe']);
  state.world.wardrobe.p = { outfit: 'серьга; платье', cardIds: ['ring', 'dress'] };
  assert.deepEqual(startCheck(state, options), []);
  const [nudge] = startCheck(state, { ...options, intim: ['Ран', 'Риндо', 'Коко', 'Санзу'] });
  assert.equal(nudge.tile, 'tile-intim');
  assert.equal(nudge.text, 'Не заполнен «Интим»: Ран, Риндо, Коко и ещё 1');
});

test('чат уже идёт, всё отложено или нет персоны: молчим', () => {
  assert.deepEqual(startCheck(base(), { messages: NUDGE_MESSAGES + 1 }), []);
  assert.deepEqual(startCheck(base(), { messages: 1, off: { wardrobe: true, time: true } }), []);
  const noPersona = base();
  noPersona.ui.personaId = '';
  assert.deepEqual(startCheck(noPersona, { messages: 1 }).map(item => item.id), ['time']);
});
