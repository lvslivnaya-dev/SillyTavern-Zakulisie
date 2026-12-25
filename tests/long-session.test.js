import test from 'node:test';
import assert from 'node:assert/strict';
import { setWant, wantLines, mergeWants } from '../src/core/wants.js';
import { sameSceneRun, rhythmDue } from '../src/core/rhythm.js';
import { pauseLong, recapOf } from '../src/core/recap.js';

const state = { entities: { a: { id: 'a', name: 'Ран' }, p: { id: 'p', name: 'Кира' } }, ui: { personaId: 'p' } };

test('цели: записываются, пустой текст убирает, героев вне сцены и персону не отправляем', () => {
  let wants = setWant(state, 'a', ' добиться  прощения ');
  assert.equal(wants.a.text, 'добиться прощения');
  const withWants = { ...state, ui: { ...state.ui, wants: { ...wants, p: { text: 'своё, игрока' } } } };
  assert.deepEqual(wantLines(withWants, new Set(['a', 'p'])), ['want[Ран] right now: добиться прощения']);
  assert.deepEqual(wantLines(withWants, new Set(['p'])), []);
  assert.deepEqual(setWant(withWants, 'a', '  ').a, undefined);
  assert.deepEqual(Object.keys(mergeWants({ a: { text: 'x' } }, 'a', 'b')), ['b']);
});

test('ритм: считает подряд ответы на одном месте и в один день; другое место обрывает; без метки не обрывает', () => {
  const at = (place, day) => ({ extra: { w: { place, day } } });
  const chat = [at('Парк', 1), { is_user: true }, at('Дом', 2), at('Дом', 2), { is_user: true }, { extra: {} }, at('Дом', 2)];
  assert.equal(sameSceneRun(chat, { place: 'Дом', day: 2 }, 'w'), 4);
  assert.equal(sameSceneRun(chat, { place: 'Парк', day: 1 }, 'w'), 0);
  assert.equal(sameSceneRun(chat, {}, 'w'), 0);
  assert.ok(rhythmDue(30, 30) && rhythmDue(60, 30) && !rhythmDue(31, 30) && !rhythmDue(30, 0));
});

test('«в прошлый раз»: пауза считается по часам, пересказ собирается из того, что есть', () => {
  assert.ok(pauseLong(0, 7 * 3600000, 6));
  assert.ok(!pauseLong(0, 3600000, 6));
  assert.ok(!pauseLong(NaN, 1, 6));
  const parts = recapOf({ state: { ...state, ui: { ...state.ui, wants: { a: { text: 'узнать правду' } } }, records: { tensions: [{ text: 'ссора из-за письма' }] } }, lastReply: 'Он промолчал.', place: 'Кухня', when: 'вечер', present: ['Ран'] });
  assert.deepEqual(parts.map(part => part.title), ['Где вы остановились', 'Кто рядом', 'Последняя реплика', 'Чего они хотят', 'Что висит в воздухе']);
  assert.deepEqual(recapOf({ state }), []);
});

import { parseDrifts } from '../src/integration/drift-check.js';

test('сверка: берёт только известных героев, без повторов и пустых, не больше трёх', () => {
  const ids = new Set(['a', 'b']);
  const raw = JSON.stringify({ drifts: [
    { id: 'a', note: 'стал мягче', fix: 'He is sharp and guarded.' },
    { id: 'a', note: 'дубль', fix: 'x' },
    { id: 'zzz', note: 'чужой', fix: 'x' },
    { id: 'b', note: '', fix: 'x' },
  ] });
  assert.deepEqual(parseDrifts(raw, ids), [{ id: 'a', note: 'стал мягче', fix: 'He is sharp and guarded.' }]);
  assert.deepEqual(parseDrifts('{"drifts":[]}', ids), []);
});
