import test from 'node:test';
import assert from 'node:assert/strict';
import { applyCycle, cyclePrompt, describeCycle, signsToday } from '../src/core/cycle.js';
import { childAge, childStage, childrenPrompt, pregnancyStage } from '../src/core/cycle-life.js';

const dice = (...values) => () => (values.length > 1 ? values.shift() : values[0]);
const expecting = () => {
  const on = applyCycle(applyCycle({}, { op: 'on' }, { today: 100, random: () => 0 }).cycle, { op: 'day', value: 14 }, { today: 100 }).cycle;
  return applyCycle(on, { op: 'act', safe: false, partner: 'Ран' }, { today: 100, random: dice(0, 0.99) }).cycle;
};

test('the weeks of a pregnancy bring their own signs and what others can see', () => {
  assert.deepEqual(pregnancyStage(4).signs, []);
  assert.ok(pregnancyStage(9).signs.includes('nausea'));
  assert.ok(!pregnancyStage(16).signs.includes('nausea'));
  assert.match(pregnancyStage(24).body, /clearly visible/);
  const cycle = expecting();
  assert.ok(signsToday(cycle, 112).includes('nausea') || !describeCycle(cycle, 112).pregnant, 'the signs wait until she knows');
  const known = applyCycle(cycle, { op: 'test' }, { today: 112 }).cycle;
  assert.ok(signsToday(known, 135).includes('nausea'), 'week 7');
  // week 33: a heavy belly, and the birth is expected soon
  assert.ok(signsToday(known, 100 + 7 * 31).includes('swollen'));
  assert.match(cyclePrompt(known, 100 + 7 * 31, 'Уно'), /pregnant, week 33; Уно knows it; a large belly[\s\S]*birth is expected in about 49 day/);
  assert.equal(describeCycle(known, 100 + 7 * 31).dueIn, 49);
});

test('the birth: a child, six weeks of healing, the cycle comes back after them', () => {
  const known = applyCycle(expecting(), { op: 'test' }, { today: 112 }).cycle;
  assert.throws(() => applyCycle(applyCycle({}, { op: 'on' }, { today: 1, random: () => 0 }).cycle, { op: 'birth' }, { today: 5 }), /беременность/);
  const born = applyCycle(known, { op: 'birth', name: 'Мия', sex: 'girl' }, { today: 366 });
  assert.match(born.message, /Мия/);
  const cycle = born.cycle;
  assert.equal(cycle.pregnancy, null);
  assert.equal(cycle.children.length, 1);
  assert.equal(cycle.children[0].father, 'Ран');
  const week = describeCycle(cycle, 380);
  assert.equal(week.postpartum, true);
  assert.equal(week.stopped, true);
  assert.match(week.label, /После родов, 3-я неделя/);
  assert.deepEqual(week.children.map(child => [child.name, child.stage]), [['Мия', 'новорождённый']]);
  assert.match(cyclePrompt(cycle, 380, 'Уно'), /postpartum, week 3 after the birth[\s\S]*Children of Уно[\s\S]*Мия \(girl\), 2 weeks old, father: Ран; a newborn/);
  // after six weeks the periods return, the child stays in the story
  const later = describeCycle(cycle, 366 + 42);
  assert.equal(later.postpartum, false);
  assert.equal(later.phase, 'period');
  assert.match(cyclePrompt(cycle, 366 + 42, 'Уно'), /cycle day 1 of 28[\s\S]*Children of Уно/);
});

test('a child grows with the days of the story, and an adopted one can be added at any age', () => {
  assert.equal(childAge(100, 103).text, '3 дня');
  assert.equal(childAge(100, 100 + 70).text, '10 нед.');
  assert.equal(childAge(100, 100 + 200).text, '6 мес.');
  assert.equal(childAge(100, 100 + 365 * 3).text, '3 года');
  assert.equal(childStage(10).ru, 'новорождённый');
  assert.equal(childStage(400).ru, 'малыш');
  const added = applyCycle({}, { op: 'child-add', name: 'Кай', sex: 'boy', years: 4 }, { today: 5000 }).cycle;
  assert.equal(added.children[0].born, 5000 - 4 * 365);
  assert.match(childrenPrompt(added.children, 5000, 'Уно'), /Кай \(boy\), 4 years old; a young child/);
  assert.match(cyclePrompt(added, 5000, 'Уно'), /Children of Уно/, 'the children go even while the journal of the cycle is off');
  assert.equal(applyCycle(added, { op: 'child-remove', id: added.children[0].id }, { today: 5000 }).cycle.children.length, 0);
  assert.equal(childrenPrompt([], 5, 'Уно'), '');
});

test('the first period marked by hand ends the weeks after a birth', () => {
  const born = applyCycle(applyCycle(expecting(), { op: 'test' }, { today: 112 }).cycle, { op: 'birth', name: 'Мия' }, { today: 366 }).cycle;
  assert.equal(applyCycle(born, { op: 'start-period' }, { today: 380 }).cycle.postpartum, null);
});
