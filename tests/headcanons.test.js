import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addHeadcanons, applyOperations, createDefaultState, createOperation, dropAutoHeadcanons, headcanonKey,
  importState, isAutoHeadcanons, listHeadcanonPairs, rollbackMessage, selectHeadcanons, updateHeadcanons,
} from '../src/core/index.js';

function setup() {
  const state = applyOperations(createDefaultState(), [
    createOperation('entity.upsert', { id: 'a', name: 'Анна' }),
    createOperation('entity.upsert', { id: 'b', name: 'Леон' }),
    createOperation('entity.upsert', { id: 'p', name: 'Ева' }),
    createOperation('scale.delta', { from: 'a', to: 'b', scaleId: 'trust', value: 3 }, { messageId: '4' }),
  ]);
  state.ui.personaId = 'p';
  return state;
}

test('pair key is unordered and rejects a character paired with itself', () => {
  assert.equal(headcanonKey('b', 'a'), headcanonKey('a', 'b'));
  assert.throws(() => headcanonKey('a', 'a'), /двух разных/);
});

test('one fact per item, duplicates and empty lines skipped', () => {
  const state = setup();
  const key = headcanonKey('a', 'b');
  const { headcanons, added } = addHeadcanons(state, key, ['Он всегда провожает её до дома', '  он всегда   провожает её до дома ', '', 'Зовёт её «лисой»']);
  assert.equal(added, 2);
  state.ui.headcanons = headcanons;
  const [pair] = listHeadcanonPairs(state);
  assert.equal(pair.label, 'Анна & Леон');
  assert.equal(pair.enabledCount, 2);
});

test('automatic filling is on for every pair by default, a pair can be switched off', () => {
  const state = setup();
  assert.equal(isAutoHeadcanons(state, headcanonKey('a', 'p')), true);
  assert.equal(isAutoHeadcanons(state, headcanonKey('a', 'b')), true);
  state.ui.headcanons = updateHeadcanons(state, headcanonKey('a', 'b'), entry => { entry.auto = false; });
  assert.equal(isAutoHeadcanons(state, headcanonKey('a', 'b')), false);
  assert.equal(isAutoHeadcanons(state, headcanonKey('a', 'p')), true);
});

test('twins of a fact are found by shared words when there is no model of meaning', async () => {
  const { closestFact, wordOverlap } = await import('../src/core/index.js');
  assert.ok(wordOverlap('Он всегда провожает её до дома', 'Всегда провожает её домой') >= 0.6);
  assert.ok(wordOverlap('Он всегда провожает её до дома', 'Она терпеть не может кофе') < 0.3);
  const near = closestFact('Зовёт её малявкой', [{ text: 'Она пьёт чай без сахара' }, { text: 'Он зовёт её малявкой при всех' }]);
  assert.equal(near.item.text, 'Он зовёт её малявкой при всех');
  const byMeaning = closestFact('x', [{ text: 'a' }, { text: 'b' }], (left, right) => (right === 'b' ? 0.97 : 0.5));
  assert.equal(byMeaning.item.text, 'b');
  assert.equal(byMeaning.value, 0.97);
});

test('disabled facts are never selected; selection respects limit, budget and score', () => {
  const state = setup();
  const key = headcanonKey('a', 'b');
  state.ui.headcanons = addHeadcanons(state, key, ['Первый факт', 'Второй факт', 'Третий факт']).headcanons;
  state.ui.headcanons = updateHeadcanons(state, key, entry => { entry.items[1].enabled = false; });
  const lines = selectHeadcanons(state, { score: item => (item.text.startsWith('Третий') ? 2 : 1) });
  assert.deepEqual(lines, ['headcanon[Анна & Леон]: Третий факт', 'headcanon[Анна & Леон]: Первый факт']);
  assert.equal(selectHeadcanons(state, { limit: 1 }).length, 1);
  assert.equal(selectHeadcanons(state, { score: () => 0 }).length, 0, 'нерелевантные не попадают');
});

test('automatic facts of a re-analyzed message are dropped; manual ones stay; ui survives replay', () => {
  const state = setup();
  const key = headcanonKey('a', 'p');
  state.ui.headcanons = addHeadcanons(state, key, ['Из сообщения 4'], { source: 'auto', messageId: 4 }).headcanons;
  state.ui.headcanons = addHeadcanons(state, key, ['Вписано руками']).headcanons;
  const rolled = rollbackMessage(state, '4');
  assert.equal(rolled.ui.headcanons[key].items.length, 2, 'откат журнала не трогает хедканоны сам по себе');
  const { headcanons, dropped } = dropAutoHeadcanons(rolled, messageId => messageId === '4');
  assert.equal(dropped, 1);
  assert.deepEqual(headcanons[key].items.map(item => item.text), ['Вписано руками']);
  assert.doesNotThrow(() => importState({ ...rolled, ui: { ...rolled.ui, headcanons } }));
});

test('removing a character removes headcanons of its pairs', () => {
  const state = setup();
  state.ui.headcanons = addHeadcanons(state, headcanonKey('a', 'b'), ['Факт']).headcanons;
  const next = applyOperations(state, [createOperation('entity.remove', { entityId: 'b' })]);
  assert.deepEqual(next.ui.headcanons, {});
});

test('scene fallback: a fact goes when someone who knows it appears in recent messages (the persona alone does not count)', async () => {
  const { mentionScorer, recentSceneText } = await import('../src/integration/headcanon-retrieval.js');
  const state = setup();
  state.ui.headcanons = addHeadcanons(state, headcanonKey('a', 'b'), ['Анна и Леон спорят о книгах']).headcanons;
  state.ui.headcanons = addHeadcanons({ ...state }, headcanonKey('a', 'p'), ['Анна зовёт Еву «солнцем»']).headcanons;
  const chat = [{ mes: 'Старое: Леон ушёл.' }, { mes: 'Анна вошла в комнату и улыбнулась.' }];
  const scene = recentSceneText(chat, 1);
  assert.equal(scene, 'Анна вошла в комнату и улыбнулась.');
  const lines = selectHeadcanons(state, { score: mentionScorer(state, scene) });
  assert.deepEqual(lines, ['headcanon[Анна & Ева]: Анна зовёт Еву «солнцем»', 'headcanon[Анна & Леон]: Анна и Леон спорят о книгах'], 'Анна здесь: она помнит и то, что у неё с Леоном');
  const away = selectHeadcanons(state, { score: mentionScorer(state, 'В комнате тихо.') });
  assert.deepEqual(away, [], 'persona alone brings nothing');
  const both = selectHeadcanons(state, { score: mentionScorer(state, recentSceneText(chat, 2)) });
  assert.equal(both.length, 2);
});

test('semantic ranking: meaning wins, presence only nudges, threshold cuts', async () => {
  const { semanticScorer } = await import('../src/integration/headcanon-retrieval.js');
  const { cosine } = await import('../src/integration/embeddings.js');
  assert.equal(cosine([1, 0], [1, 0]), 1);
  assert.equal(cosine([1, 0], [0, 1]), 0);
  const state = setup();
  state.ui.headcanons = addHeadcanons(state, headcanonKey('a', 'b'), ['Близкий по смыслу']).headcanons;
  state.ui.headcanons = addHeadcanons({ ...state }, headcanonKey('a', 'p'), ['Далёкий, но персона рядом']).headcanons;
  const similarity = item => (item.text.startsWith('Близкий') ? 0.83 : 0.80);
  const lines = selectHeadcanons(state, { score: semanticScorer(state, 'Ева одна дома.', similarity) });
  assert.equal(lines[0], 'headcanon[Анна & Леон]: Близкий по смыслу', 'смысл важнее присутствия');
  assert.equal(selectHeadcanons(state, { score: semanticScorer(state, '', similarity, 0.82) }).length, 1, 'порог отсекает далёкие');
});

test('automatic headcanons: only allowed pairs, resolved by scene names, follow deleted messages', async () => {
  const { applyAnalysisResult } = await import('../src/integration/analysis-operations.js');
  const { parseAnalysis } = await import('../src/integration/analyzer.js');
  const { remapAutoHeadcanons } = await import('../src/core/index.js');
  const state = setup();
  const result = parseAnalysis(JSON.stringify({ operations: [], headcanons: [
    { participantIds: ['Анна', 'p'], text: 'Анна всегда приносит Еве кофе' },
    { participantIds: ['a', 'b'], text: 'Пара без автозаполнения' },
    { participantIds: ['a'], text: 'Об одной' },
  ] }));
  assert.equal(result.headcanons.length, 3, 'факт об одном человеке доходит до отбора по разрешённым ключам');
  const applied = applyAnalysisResult(state, result, { messageId: '5' }, [], { headcanonKeys: [headcanonKey('a', 'p')] });
  assert.deepEqual(applied.headcanons, [{ key: headcanonKey('a', 'p'), text: 'Анна всегда приносит Еве кофе' }]);

  const added = addHeadcanons(state, headcanonKey('a', 'p'), ['Анна всегда приносит Еве кофе'], { source: 'auto', messageId: 5 });
  state.ui.headcanons = added.headcanons;
  const moved = remapAutoHeadcanons(state, id => (id === added.ids[0] ? 3 : null));
  assert.equal(moved.changed, true);
  assert.equal(moved.headcanons[headcanonKey('a', 'p')].items[0].messageId, '3', 'сдвинулся вместе с сообщением');
  const gone = remapAutoHeadcanons(state, () => null);
  assert.equal(gone.headcanons[headcanonKey('a', 'p')], undefined, 'удалён вместе с сообщением');
});

test('a pinned headcanon is sent past the ranking and the limit, but only when its pair is in the scene', async () => {
  const { addHeadcanons, headcanonKey, selectHeadcanons, createDefaultState, applyOperations, createOperation } = await import('../src/core/index.js');
  let state = applyOperations(createDefaultState(), [
    createOperation('entity.upsert', { id: 'a', name: 'Анна' }),
    createOperation('entity.upsert', { id: 'b', name: 'Леон' }),
  ]);
  const key = headcanonKey('a', 'b');
  state.ui = { ...state.ui, headcanons: addHeadcanons(state, key, ['Он провожает её до дома', 'Общий зонт']).headcanons };
  state.ui.headcanons[key].items[0].pinned = true;
  const none = () => 0;
  assert.deepEqual(selectHeadcanons(state, { score: none, limit: 0 }), ['headcanon[Анна & Леон]: Он провожает её до дома']);
  assert.deepEqual(selectHeadcanons(state, { score: none, pinnedFor: () => false }), []);
  state.ui.headcanons[key].items[0].enabled = false;
  assert.deepEqual(selectHeadcanons(state, { score: none }), [], 'выключенный не шлётся и закреплённым');
});

test('a «Знает: …» tail the model adds is cut from the words of a fact', async () => {
  const { withoutKnowersTail } = await import('../src/core/headcanons.js');
  assert.equal(withoutKnowersTail('Изана решает за Мартину. Знает: он считает её своей.'), 'Изана решает за Мартину.');
  assert.equal(withoutKnowersTail('Ран не спит без таблеток (знают: Ран, Коко)'), 'Ран не спит без таблеток');
  assert.equal(withoutKnowersTail('Санзу знает: где лежат ключи'), 'Санзу знает: где лежат ключи');
  assert.equal(withoutKnowersTail('Знает: всё'), 'Знает: всё');
});
