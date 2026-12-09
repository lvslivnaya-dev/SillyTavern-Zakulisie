import test from 'node:test';
import assert from 'node:assert/strict';
import { countKey, parseKeyWords, rankWords, wordKey } from '../src/integration/key-words.js';
import { applyCycle, cycleAhead, cyclePrompt, describeCycle, signsToday, withoutHidden } from '../src/core/cycle.js';

test('a suggested word finds its case forms and not other words', () => {
  const texts = ['Пошли на кухню.', 'В КУХНЕ темно.', 'Это кухонный нож.', 'Он у гаражей ждёт.', 'Чёрный диван.'];
  assert.equal(countKey(wordKey('кухня'), texts), 2);
  assert.equal(countKey(wordKey('гараж'), texts), 1);
  assert.equal(countKey(wordKey('черный диван'), texts), 1);
  assert.equal(countKey(wordKey('кухня'), texts, 'card'), 2);
});

test('words are ranked by how often they turn up: found ones ticked, absent and too common ones not', () => {
  const offered = parseKeyWords({ sections: [{ n: 1, words: ['Гараж', 'мотоцикл', 'день'] }, { n: 9, words: ['x'] }] }, 1);
  const texts = Array.from({ length: 30 }, (_, index) => (index < 3 ? 'в гараже день' : 'новый день'));
  const [row] = rankWords([{ id: 'a', name: 'Гараж', title: 'Описание', keys: ['инструменты'] }], offered, texts, 'world');
  assert.deepEqual(row.words.map(word => [word.label, word.count, word.checked]), [['инструменты', 0, true], ['день', 30, false], ['гараж', 3, true], ['мотоцикл', 0, false]]);
});

test('the cycle: signs of the day go to the model, a tap mutes or adds one, the dates ahead come in order', () => {
  const cycle = { on: true, start: 10, length: 28, period: 5 };
  assert.deepEqual(signsToday(cycle, 10), ['pale', 'belly', 'tired']);
  let next = applyCycle(cycle, { op: 'sign', id: 'pale' }, { today: 10 }).cycle;
  next = applyCycle(next, { op: 'sign', id: 'appetite' }, { today: 10 }).cycle;
  next = applyCycle(next, { op: 'sign-text', value: 'прихрамывает' }, { today: 10 }).cycle;
  assert.deepEqual(signsToday(next, 10), ['belly', 'tired', 'appetite']);
  assert.match(cyclePrompt(next, 10, 'Ая'), /visible signs today: Ая keeps a hand on the stomach, is sluggish and tired, eats very little, прихрамывает/);
  const ahead = cycleAhead(cycle, 10);
  assert.deepEqual(ahead.slice(0, 3).map(item => [item.phase, item.from, item.to]), [['period', 10, 14], ['fertile', 18, 24], ['ovulation', 23, 23]]);
  assert.equal(applyCycle(cycle, { op: 'start-on', value: '8' }, { today: 10 }).cycle.start, 8);
});

test('a hidden pregnancy does not show in the signs of the window', () => {
  const cycle = { on: true, start: 10, length: 28, period: 5, pregnancy: { actId: 'a', day: 20, due: 38, shown: false } };
  assert.deepEqual(describeCycle(cycle, 26).signs.filter(sign => sign.on), describeCycle({ ...cycle, pregnancy: null }, 26).signs.filter(sign => sign.on));
  assert.ok(!/nausea/.test(withoutHidden(cyclePrompt(cycle, 26, 'Ая'))));
});
