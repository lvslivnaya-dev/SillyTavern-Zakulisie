import test from 'node:test';
import assert from 'node:assert/strict';
import { applyCycle, conceptionChance, cycleDay, cyclePrompt, describeCycle, normalizeCycle, phaseOf, withoutHidden } from '../src/core/cycle.js';

const dice = (...values) => () => (values.length > 1 ? values.shift() : values[0]);
const started = (number = 14) => applyCycle(applyCycle({}, { op: 'on' }, { today: 100, random: () => 0 }).cycle, { op: 'day', value: number }, { today: 100 }).cycle;

test('the days and phases of the cycle', () => {
  const cycle = started(1);
  assert.equal(cycleDay(cycle, 100), 1);
  assert.equal(cycleDay(cycle, 128), 1);
  assert.equal(cycleDay(cycle, 99), 28, 'a flashback goes back through the cycle');
  assert.deepEqual([1, 8, 10, 14, 15, 20, 26].map(number => phaseOf(cycle, number)), ['period', 'calm', 'fertile', 'ovulation', 'fertile', 'late', 'pms']);
  assert.ok(conceptionChance(cycle, 113) > conceptionChance(cycle, 101));
  assert.throws(() => applyCycle({}, { op: 'on' }, { today: 0 }), /день истории/);
});

test('with protection nothing is rolled; without it the result stays hidden from the user but not from the narrator', () => {
  const safe = applyCycle(started(), { op: 'act', safe: true }, { today: 100, random: () => 0 }).cycle;
  assert.equal(safe.pregnancy, null);
  assert.equal(safe.infections.length, 0);
  const made = applyCycle(started(), { op: 'act', safe: false, partner: 'Ран' }, { today: 100, random: dice(0, 0, 0) });
  assert.match(made.message, /тайно/);
  const cycle = made.cycle;
  assert.equal(cycle.pregnancy.day, 100);
  assert.equal(cycle.infections.length, 1);
  const seen = describeCycle(cycle, 102);
  assert.equal(seen.pregnant, false);
  assert.deepEqual(seen.infections, []);
  assert.doesNotMatch(JSON.stringify(seen), /хламид|chlamydia|conceiv/i);
  assert.match(cyclePrompt(cycle, 102, 'Уно'), /hidden \(nobody in the story knows yet, Уно included[\s\S]*pregnant: conceived 2 day[\s\S]*chlamydia/);
  assert.doesNotMatch(withoutHidden(`scene: x\n\n${cyclePrompt(cycle, 102, 'Уно')}`), /hidden|conceiv|chlamydia/);
});

test('it opens by the delay or by a test that is not too early; an act marked by mistake takes its roll back', () => {
  const cycle = applyCycle(started(), { op: 'act', safe: false }, { today: 100, random: dice(0, 0.99) }).cycle;
  assert.equal(applyCycle(cycle, { op: 'test' }, { today: 105 }).cycle.test.positive, false);
  const tested = applyCycle(cycle, { op: 'test' }, { today: 112 }).cycle;
  assert.equal(describeCycle(tested, 112).pregnant, true);
  assert.equal(describeCycle(cycle, 115).delay, 1);
  assert.equal(describeCycle(cycle, 115).pregnant, false);
  assert.equal(describeCycle(cycle, 122).pregnant, true);
  assert.match(cyclePrompt(cycle, 122, 'Уно'), /pregnant, week 5; Уно knows it/);
  assert.equal(applyCycle(cycle, { op: 'remove-act', id: cycle.acts[0].id }, { today: 101 }).cycle.pregnancy, null);
  assert.equal(applyCycle(cycle, { op: 'end-pregnancy' }, { today: 130 }).cycle.pregnancy, null);
});

test('switched off or kept from the model: nothing is sent; broken data is put right', () => {
  assert.equal(cyclePrompt(applyCycle(started(), { op: 'send', send: false }).cycle, 100, 'Уно'), '');
  assert.equal(cyclePrompt(applyCycle(started(), { op: 'off' }).cycle, 100, 'Уно'), '');
  const clean = normalizeCycle({ length: 99, period: 0, risk: -5, infections: [{ id: 'x', kind: 'нет такой' }] });
  assert.deepEqual([clean.length, clean.period, clean.risk, clean.infections.length], [40, 2, 0, 0]);
});

test('«🎲 Всё и погода»: случайный день цикла и календарь включается', () => {
  const off = normalizeCycle({});
  const made = applyCycle(off, { op: 'random' }, { today: 100, random: () => 0.5 }).cycle;
  assert.equal(made.on, true);
  assert.equal(cycleDay(made, 100), Math.floor(0.5 * made.length) + 1);
  assert.throws(() => applyCycle(off, { op: 'random' }, { today: 0 }), /день истории/);
});
