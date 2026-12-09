import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PART_CHARACTERS, WHERE_MARKER, joinWhen, pendingChunk, runChronicle, samePlace, sceneBreak, sceneStamp, summarizeScene, transcriptParts,
} from '../src/integration/chronicle-run.js';
import { addScene, emptyChronicle, markStale, mergeSummaries, staleAncestors } from '../src/core/index.js';

const message = (text, where = null, user = false) => ({ mes: text, is_user: user, name: user ? 'Я' : 'Ран', extra: where ? { [WHERE_MARKER]: where } : {} });
const config = { sceneEvery: 12, keepRecent: 2, chapterOf: 2, arcOf: 2 };

test('a scene ends where the place changes, once it has a third of its messages', () => {
  const cafe = { place: 'кафе', day: 1, time: '14:00' };
  const street = { place: 'улица', day: 1, time: '15:00' };
  const chat = [
    ...Array.from({ length: 5 }, (_, at) => message(`кафе ${at}`, cafe)),
    ...Array.from({ length: 5 }, (_, at) => message(`улица ${at}`, street)),
    message('a'), message('b'),
  ];
  assert.deepEqual(pendingChunk(chat, config), [0, 1, 2, 3, 4]);
  // a scene still going on waits: no break yet and not full
  assert.equal(pendingChunk(chat.slice(0, 7), config), null);
});

test('a short stop somewhere is a place too: the scene ends there, however short it is', () => {
  const cafe = { place: 'кафе' };
  const chat = [message('1', cafe), message('2', { place: 'двор' }), ...Array.from({ length: 12 }, (_, at) => message(`${at}`, cafe))];
  assert.equal(pendingChunk(chat, config).length, 1);
});

test('a piece never ends between her post and the reply; her posts before a move go with the new place', () => {
  const cafe = { place: 'кафе' };
  const user = text => ({ ...message(text), is_user: true, extra: {} });
  const chat = [message('a', cafe), user('идём во двор'), message('b', { place: 'двор' }), user('x'), message('c', { place: 'двор' }), message('d'), message('e')];
  assert.deepEqual(pendingChunk(chat, config), [0]);
  const full = Array.from({ length: 16 }, (_, at) => (at % 2 ? message(`${at}`, cafe) : user(`${at}`)));
  const run = pendingChunk(full, { ...config, sceneEvery: 4 });
  assert.equal(run.length, 4);
  assert.equal(full[run.at(-1)].is_user, false);
});

test('one place named wider or narrower is the same place; two rooms of one house are two places', () => {
  assert.equal(samePlace('Гостиная (Пентхаус Бонтен)', 'Пентхаус Бонтен'), true);
  assert.equal(samePlace('Комната Коко (Пентхаус Бонтен)', 'Комната Санзу (Пентхаус Бонтен)'), false);
  assert.equal(sceneBreak({ place: 'Пентхаус Бонтен' }, { place: 'Гостиная (Пентхаус Бонтен)' }), false);
});

test('a new day or three hours later starts a scene; the same place an hour later does not', () => {
  assert.equal(sceneBreak({ place: 'дом', day: 1, time: '10:00' }, { place: 'Дом', day: 1, time: '11:00' }), false);
  assert.equal(sceneBreak({ place: 'дом', day: 1, time: '10:00' }, { place: 'дом', day: 1, time: '13:30' }), true);
  assert.equal(sceneBreak({ place: 'дом', day: 1 }, { place: 'дом', day: 2 }), true);
  assert.equal(sceneBreak(null, { place: 'дом' }), false);
});

test('nothing of a long scene is lost: parts cover every message, a giant message is cut into numbered pieces', () => {
  const giant = Array.from({ length: 30 }, (_, at) => `Абзац ${at}. ${'слово '.repeat(200)}`).join('\n');
  const chat = [message('Начало сцены'), message(giant), message('Конец сцены')];
  const parts = transcriptParts(chat, [0, 1, 2], 8000);
  assert.ok(parts.length > 2);
  assert.ok(parts.every(part => part.length <= 8000));
  const all = parts.join('\n');
  assert.match(parts[0], /Начало сцены/);
  assert.match(parts.at(-1), /Конец сцены/);
  for (let at = 0; at < 30; at += 1) assert.match(all, new RegExp(`Абзац ${at}\\.`));
  assert.match(all, /\(часть 2\)/);
});

test('a scene too long for one request is told part by part, then joined', async () => {
  const asked = [];
  const context = { generateRaw: async ({ prompt }) => { asked.push(prompt[1].content); return `Сводка номер ${asked.length}: всё случилось как надо.`; } };
  const big = 'слово '.repeat(Math.ceil(PART_CHARACTERS / 10));
  const chat = [message(big), message(big)];
  const text = await summarizeScene(context, chat, [0, 1]);
  assert.equal(asked.length, 3);
  assert.match(asked[0], /part 1 of 2/);
  assert.match(asked[1], /The earlier part of this scene[\s\S]*Сводка номер 1/);
  assert.match(asked[2], /parts of ONE scene[\s\S]*Сводка номер 1[\s\S]*Сводка номер 2/);
  assert.equal(text, 'Сводка номер 3: всё случилось как надо.');
});

test('the time and the place of a scene come from the marks of its replies', () => {
  assert.equal(joinWhen('вт 8 апр, 14:20', 'вт 8 апр, 18:00'), 'вт 8 апр, 14:20–18:00');
  assert.equal(joinWhen('день 1, 22:00', 'день 2, 01:00'), 'день 1, 22:00 — день 2, 01:00');
  const chat = [message('1', { place: 'кафе', when: 'день 1, 14:00' }), message('2'), message('3', { place: 'улица', when: 'день 1, 15:10' })];
  assert.deepEqual(sceneStamp(chat, [0, 1, 2]), { when: 'день 1, 14:00–15:10', place: 'кафе → улица' });
});

test('an edited scene makes its chapter and arc stale too', () => {
  let chronicle = emptyChronicle();
  for (const id of ['s1', 's2', 's3', 's4']) chronicle = addScene(chronicle, { id, text: `Сцена ${id}`, messageCount: 3 });
  chronicle = mergeSummaries(chronicle, ['s1', 's2'], { id: 'c1', text: 'Глава 1' });
  chronicle = mergeSummaries(chronicle, ['s3', 's4'], { id: 'c2', text: 'Глава 2' });
  chronicle = mergeSummaries(chronicle, ['c1', 'c2'], { id: 'a1', text: 'Арка' });
  const marked = markStale(chronicle, 's2');
  assert.deepEqual(marked.summaries.filter(item => item.stale).map(item => item.id).sort(), ['a1', 'c1', 's2']);
  assert.deepEqual(staleAncestors(marked, 's2'), ['c1', 'a1']);
});

test('arcs fold into a bigger arc, so the whole story keeps fitting', async () => {
  let store = emptyChronicle();
  for (let at = 0; at < 8; at += 1) store = addScene(store, { id: `s${at}`, text: `Сцена ${at}`, messageCount: 3 });
  const api = {
    context: { generateRaw: async () => 'Сжатая сводка: история идёт своим чередом.' },
    chat: () => [], chronicle: () => store, save: async next => { store = next; }, saveChat: async () => {}, isStale: () => false, persona: '',
  };
  const result = await runChronicle(api, { ...config, chapterOf: 2, arcOf: 2 });
  const active = store.summaries.filter(item => !item.parentId);
  assert.equal(active.length, 1, 'eight scenes → four chapters → two arcs → one arc');
  assert.equal(active[0].level, 2);
  assert.equal(result.merges, 7);
});
