import test from 'node:test';
import assert from 'node:assert/strict';
import { applyOperations, createDefaultState, createOperation, importState } from '../src/core/index.js';
import { namedInText, normalizeGate, splitGateTitle } from '../src/integration/lore-gate.js';
import { materializeClock, parseWorld } from '../src/integration/world-analysis.js';

function setup(present = ['mikey', 'sanzu']) {
  const state = applyOperations(createDefaultState(), [
    createOperation('entity.upsert', { id: 'me', name: 'Иоко' }),
    createOperation('entity.upsert', { id: 'mikey', name: 'Майки', aliases: ['Манджиро', 'Сано Манджиро'] }),
    createOperation('entity.upsert', { id: 'sanzu', name: 'Санзу', aliases: ['Харучиё'] }),
    createOperation('entity.upsert', { id: 'kaku', name: 'Какучо' }),
    createOperation('scene.set', { presentIds: present }),
  ]);
  state.ui = { ...state.ui, personaId: 'me' };
  return state;
}

test('titles: only «[ Name ] - Section» is a sheet section (the English part of a note)', () => {
  assert.deepEqual(splitGateTitle('[ Manjiro Sano ] - Character and psychology'), { name: 'Manjiro Sano', tail: 'Character and psychology', section: 'character' });
  assert.deepEqual(splitGateTitle('[ Ран ] — Внешность'), { name: 'Ран', tail: 'Внешность', section: 'visual' });
  assert.equal(splitGateTitle('[ Manjiro Sano ] - Public Info').section, 'other');
  assert.equal(splitGateTitle('Пентхаус Бонтен - Кухня'), null);
  assert.equal(splitGateTitle('[☰] World Setting [☰]'), null);
});

test('rules are editable and unknown values fall back to the defaults; the old switch and the lorebook choice are gone', () => {
  const gate = normalizeGate({ enabled: true, world: 'keys', visualEvery: 999, sections: { nsfw: { when: 'always' }, basic: { when: 'bogus', absent: 'never' } } });
  assert.equal(gate.visualEvery, 50);
  assert.deepEqual(gate.sections.nsfw, { when: 'always', absent: 'never' });
  assert.deepEqual(gate.sections.basic, { when: 'always', absent: 'never' });
  assert.equal(gate.named, 'core');
  assert.equal(normalizeGate({ named: 'stage' }).named, 'stage');
  assert.deepEqual(Object.keys(gate).sort(), ['named', 'sections', 'visualEvery']);
});

test('scene mode: the chronicler sets it, it is journaled, calm is not stored', () => {
  assert.equal(parseWorld({ clock: { mode: 'intim' } }).clock.mode, 'intim');
  assert.equal(parseWorld({ clock: { mode: 'party' } }).clock, null);
  let state = setup();
  const added = [];
  const api = { state: () => state, add: (type, payload, reason) => added.push({ type, payload, reason }) };
  materializeClock({ clock: { mode: 'calm' } }, api);
  assert.equal(added.length, 0, 'спокойная сцена и так спокойная');
  materializeClock({ clock: { mode: 'fight' } }, api);
  assert.deepEqual(added[0].payload, { mode: 'fight' });
  assert.match(added[0].reason, /бой/);
  state = applyOperations(state, [createOperation('clock.set', added[0].payload)]);
  assert.equal(state.world.clock.mode, 'fight');
  assert.doesNotThrow(() => importState(state));
  state = applyOperations(state, [createOperation('clock.set', { mode: 'calm' })]);
  assert.equal(state.world.clock.mode, undefined);
});

test('names in the posts: whole capitalised words with a case ending, not pieces of other words', () => {
  const people = [{ id: 'ran', name: 'Ran Haitani', aliases: ['Ран', 'Хайтани Ран'] }, { id: 'rindo', name: 'Rindo', aliases: ['Риндо', 'Рин'] }, { id: 'kaku', name: 'Какучо', aliases: [] }];
  const found = text => [...namedInText(text, people)].sort();
  assert.deepEqual(found('Вызовы охраны перевели, было ещё рано, а раны ныли.'), []);
  assert.deepEqual(found('Она покосилась на Рана.'), ['ran']);
  assert.deepEqual(found('«Хайтани Ран здесь?»'), ['ran']);
  assert.deepEqual(found('В коридоре послышались шаги Какучо, а за ним шёл Риндо.'), ['kaku', 'rindo']);
  assert.deepEqual(found(''), []);
});

test('time: a stated «спустя два часа» is added to the previous time exactly, over the guess of the chronicler', () => {
  assert.equal(parseWorld({ clock: { time: '14:00', elapsedMinutes: 120 } }).clock.elapsedMinutes, 120);
  const run = (before, clock) => {
    const added = [];
    materializeClock({ clock }, { state: () => ({ world: { clock: { label: '', day: 1, time: before, part: '' } } }), add: (type, payload) => added.push(payload) });
    return added[0];
  };
  assert.equal(run('10:30', { time: '11:00', elapsedMinutes: 120 }).time, '12:30', 'the stated amount wins over the estimate');
  const over = run('23:00', { time: '00:30', elapsedMinutes: 120 });
  assert.equal(over.time, '01:00');
  assert.equal(over.advanceDays, 1, 'midnight crossed by the stated amount is a new day');
});

test('«📖 Сверь с карточками»: fullGate sends every section of those on stage, only the intimate one keeps its rule', async () => {
  const { fullGate, DEFAULT_GATE } = await import('../src/integration/lore-gate.js');
  const gate = fullGate(undefined);
  for (const id of Object.keys(DEFAULT_GATE.sections)) {
    assert.equal(gate.sections[id].when, id === 'nsfw' ? DEFAULT_GATE.sections.nsfw.when : 'always', id);
  }
  assert.equal(DEFAULT_GATE.sections.relationships.when, 'pair', 'the stored rules stay as they were');
  const { ONE_SHOTS, oneShotPrompt } = await import('../src/core/turn-extras.js');
  assert.ok(ONE_SHOTS.some(shot => shot.id === 'cards' && !shot.hold));
  const prompt = oneShotPrompt(['cards']);
  assert.match(prompt, /character cards/);
  assert.match(prompt, /silently/);
  assert.match(prompt, /Never mention the check/);
});
