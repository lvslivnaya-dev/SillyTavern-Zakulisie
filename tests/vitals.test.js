/** Hunger and energy from the story clock: no mark, no line; the persona's is told as a fact, never as an order. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyOperations, createDefaultState, createEntity, createOperation, validateState } from '../src/core/index.js';
import { arousalOf, energyOf, hoursSince, markVital, satietyOf, vitalsText } from '../src/core/vitals.js';
import { conditionUntil, dayWords } from '../src/core/state-view.js';
import { phaseEnd } from '../src/core/cycle.js';
import { buildScenePrompt } from '../src/integration/world-prompt.js';

const ran = createEntity('Ран');
const yui = createEntity('Юи');
const manual = (type, payload) => createOperation(type, payload, { transactionId: 'manual' });
const start = () => applyOperations(createDefaultState(), [ran, yui].map(entity => createOperation('entity.upsert', entity)));

test('hours between marks of the story clock, across midnight; the future and an unknown day count as nothing', () => {
  assert.equal(hoursSince({ day: 2, time: '02:00' }, { day: 1, time: '23:00' }), 3);
  assert.equal(hoursSince({ day: 1, time: '10:00' }, { day: 2, time: '10:00' }), null);
  assert.equal(hoursSince({ day: 0, time: '10:00' }, { day: 1, time: '10:00' }), null);
  assert.equal(hoursSince({ day: 3, time: '' }, { day: 2, time: '' }), 24);
});

test('satiety: full soon after a meal, hungry later; a heavy meal lasts longer; no mark, no word', () => {
  const clock = { day: 1, time: '15:00' };
  assert.equal(satietyOf(clock, {}), null);
  assert.equal(satietyOf(clock, { fed: { day: 1, time: '14:00', size: 'full' } }).level, 'full');
  assert.equal(satietyOf(clock, { fed: { day: 1, time: '11:00', size: 'full' } }), null, 'in the middle there is nothing to say');
  assert.equal(satietyOf(clock, { fed: { day: 1, time: '05:00', size: 'full' } }).level, 'hungry');
  assert.equal(satietyOf({ day: 1, time: '15:00' }, { fed: { day: 1, time: '12:30', size: 'heavy' } }).level, 'full');
  assert.equal(satietyOf({ day: 1, time: '15:00' }, { fed: { day: 1, time: '12:30', size: 'full' } }), null);
});

test('energy: tired after a long day; a short sleep leaves a debt; hunger wears one out faster', () => {
  assert.equal(energyOf({ day: 1, time: '20:00' }, { slept: { day: 1, time: '08:00', hours: 8 } }), null);
  assert.equal(energyOf({ day: 2, time: '02:00' }, { slept: { day: 1, time: '08:00', hours: 8 } }).level, 'weary');
  assert.equal(energyOf({ day: 1, time: '20:00' }, { slept: { day: 1, time: '08:00', hours: 3 } }).level, 'tired');
  assert.equal(energyOf({ day: 1, time: '20:00' }, { slept: { day: 1, time: '08:00', hours: 8 }, fed: { day: 1, time: '08:00', size: 'full' } }).level, 'tired');
});

test('the marks are made at the story clock; «сбросить» forgets them; without a day the mark is refused', () => {
  let state = applyOperations(start(), [manual('clock.set', { day: 3, time: '12:00' })]);
  const id = Object.keys(state.entities).find(key => state.entities[key].name === 'Ран');
  state = applyOperations(state, [manual('vitals.set', { entityId: id, kind: 'fed', size: 'heavy' }), manual('vitals.set', { entityId: id, kind: 'slept', hours: 4 })]);
  assert.deepEqual(state.world.wardrobe[id].vitals, { fed: { day: 3, time: '12:00', size: 'heavy' }, slept: { day: 3, time: '12:00', hours: 4 } });
  assert.deepEqual(validateState(state).errors, []);
  state = applyOperations(state, [manual('vitals.set', { entityId: id, kind: 'clear' })]);
  assert.equal(state.world.wardrobe[id].vitals, undefined);
  assert.throws(() => applyOperations(start(), [manual('vitals.set', { entityId: id, kind: 'fed' })]));
});

test('arousal: marked with a level, cools down by itself with the story clock, «calm» removes only it', () => {
  const marked = markVital({ fed: { day: 1, time: '12:00', size: 'full' } }, { day: 1, time: '20:00' }, { kind: 'aroused', level: 3 });
  assert.equal(marked.aroused.level, 3);
  assert.equal(arousalOf({ day: 1, time: '20:30' }, marked).level, 3);
  assert.equal(arousalOf({ day: 1, time: '22:00' }, marked).level, 2);
  assert.equal(arousalOf({ day: 1, time: '23:00' }, marked).level, 1);
  assert.equal(arousalOf({ day: 2, time: '03:00' }, marked), null, 'faded away: nothing is said');
  assert.equal(arousalOf({ day: 1, time: '20:00' }, {}), null);
  assert.match(vitalsText({ day: 1, time: '20:10' }, marked), /strongly AROUSED/);
  assert.match(vitalsText({ day: 1, time: '20:10' }, marked, { persona: true }), /never write her actions/);
  const calm = markVital(marked, { day: 1, time: '20:40' }, { kind: 'calm' });
  assert.equal(calm.aroused, undefined);
  assert.ok(calm.fed, 'the meal is remembered');
  assert.equal(markVital(marked, { day: 1, time: '20:40' }, { kind: 'aroused', level: 9 }).aroused.level, 3, 'the level is clamped');
});

test('a temporary state goes to the narrator with the day it ends; the persona\'s one with the note that nothing is written for them', () => {
  let state = applyOperations(start(), [manual('clock.set', { day: 5, time: '10:00' })]);
  const find = name => Object.keys(state.entities).find(key => state.entities[key].name === name);
  state = applyOperations(state, [
    manual('condition.add', { entityId: find('Ран'), item: { id: 'cold', text: 'простуда', days: 4, sinceDay: 5 } }),
    manual('condition.add', { entityId: find('Юи'), item: { id: 'sun', text: 'сгорела на солнце', days: 2, sinceDay: 5 } }),
    manual('condition.add', { entityId: find('Ран'), item: { id: 'mood', text: 'мрачное настроение' } }),
  ]);
  state = { ...state, ui: { ...state.ui, personaId: find('Юи'), calendar: { anchor: '2026-03-10', events: [] } }, knowledge: { ...state.knowledge, scene: { ...state.knowledge?.scene, presentIds: [find('Ран'), find('Юи')], location: '' } } };
  const block = buildScenePrompt(state, { maxCharacters: 4000 });
  assert.match(block, /state\[Ран\]: простуда \(lasts through 17 марта; over the next day\); мрачное настроение\n/, 'day 5 + 4 days: the last day is story day 8 → 17 March; no term, no date');
  assert.match(block, /state\[Юи\]: сгорела на солнце \(lasts through 15 марта; over the next day\) \(the player's own character/);
  assert.match(block, /never write the persona's words/);
  assert.equal(dayWords(state, 12), '21 марта');
  assert.equal(conditionUntil({ ui: {} }, { days: 3, sinceDay: 2 }).words, 'день 4', 'no calendar: the story day');
  assert.equal(conditionUntil(state, { text: 'без срока' }), null);
});

test('the women\'s journal knows when the bleeding or the premenstrual days end', () => {
  const cycle = { on: true, start: 1, length: 28, period: 5 };
  assert.deepEqual(phaseEnd(cycle, 2), { phase: 'period', lastDay: 5 });
  assert.equal(phaseEnd(cycle, 10), null, 'an ordinary day has no end to name');
  assert.equal(phaseEnd(cycle, 25).phase, 'pms');
  assert.equal(phaseEnd(cycle, 25).lastDay, 28);
  assert.equal(phaseEnd({ ...cycle, on: false }, 2), null);
});

test('a swipe takes back the meal the chronicler wrote for that reply; a hand mark stays', async () => {
  const { rollbackMessage } = await import('../src/core/index.js');
  let state = applyOperations(start(), [manual('clock.set', { day: 1, time: '12:00' })]);
  state = applyOperations(state, [createOperation('vitals.set', { entityId: yui.id, kind: 'fed', size: 'full' }, { transactionId: 'message:5:x', messageId: '5' })]);
  state = applyOperations(state, [createOperation('vitals.set', { entityId: ran.id, kind: 'fed', size: 'full' }, { transactionId: 'manual' })]);
  assert.ok(state.world.wardrobe[yui.id].vitals.fed && state.world.wardrobe[ran.id].vitals.fed);
  const swiped = rollbackMessage(state, '5');
  assert.equal(swiped.world.wardrobe[yui.id]?.vitals?.fed, undefined, 'the meal of the swiped reply is gone');
  assert.ok(swiped.world.wardrobe[ran.id].vitals.fed, 'the hand mark stays');
});

test('hunger, tiredness and arousal are not told to the narrator and not asked of the chronicler; only temporary states are', async () => {
  const { WORLD_INSTRUCTIONS, parseWorld } = await import('../src/integration/world-analysis.js');
  assert.doesNotMatch(WORLD_INSTRUCTIONS, /vitals|"fed"|aroused/);
  assert.equal(parseWorld({ vitals: [{ entityId: 'a', kind: 'fed' }] }).vitals, undefined);
  let state = applyOperations(start(), [manual('clock.set', { day: 1, time: '09:00' })]);
  const find = name => Object.keys(state.entities).find(key => state.entities[key].name === name);
  // an old mark in a saved chat is still read by the journal, but says nothing to the model
  state = applyOperations(state, [manual('vitals.set', { entityId: find('Юи'), kind: 'fed', size: 'heavy' })]);
  state = { ...state, knowledge: { ...state.knowledge, scene: { ...state.knowledge?.scene, presentIds: [find('Ран'), find('Юи')], location: '' } } };
  assert.doesNotMatch(buildScenePrompt(state, { maxCharacters: 4000 }), /vitals\[|FULL|ate about/);
});
