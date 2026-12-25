import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultState, createEntity, applyOperation, createOperation } from '../src/core/index.js';
import { addTaste, listTastes, mergeTastes, tasteKey, tasteLines, updateTastes } from '../src/core/tastes.js';

function stateWith(...names) {
  const state = createDefaultState();
  for (const name of names) {
    const entity = createEntity(name);
    state.entities[entity.id] = entity;
  }
  return { state, ids: Object.keys(state.entities) };
}

test('вкусы: добавляются, повторы и пустое пропускаются', () => {
  const { state, ids } = stateWith('Ран', 'Рин');
  const first = addTaste(state, ids[0], { text: 'когда держат за запястья', kind: 'like', aware: 'hidden' });
  assert.equal(first.added, 1);
  state.ui = { ...state.ui, tastes: first.tastes };
  assert.equal(addTaste(state, ids[0], { text: ' Когда держат  за запястья ', kind: 'like' }).added, 0);
  assert.equal(addTaste(state, ids[0], { text: '   ' }).added, 0);
  assert.equal(listTastes(state)[0].items.length, 1);
});

test('вкусы: уходят в промт только при всех присутствующих; скрытое и «нет» помечены', () => {
  const { state, ids } = stateWith('Ран', 'Рин', 'Кира');
  let tastes = addTaste(state, ids[0], { text: 'смотреть, как он спит', kind: 'like', aware: 'hidden' }).tastes;
  state.ui = { ...state.ui, tastes };
  tastes = addTaste(state, ids[0], { text: 'чужие руки на шее', kind: 'limit' }).tastes;
  state.ui = { ...state.ui, tastes };
  tastes = addTaste(state, tasteKey([ids[1], ids[2]]), { text: 'сидеть втроём под одним пледом', kind: 'like', aware: 'known' }).tastes;
  state.ui = { ...state.ui, tastes };
  const alone = tasteLines(state, new Set([ids[0]])).join('\n');
  assert.match(alone, /secretly likes, hides it/);
  assert.match(alone, /HARD NO/);
  assert.doesNotMatch(alone, /пледом/);
  assert.equal(tasteLines(state, new Set([ids[1]])).length, 0);
  assert.match(tasteLines(state, new Set(ids)).join('\n'), /пледом/);
});

test('вкусы: выключенный не уходит; слияние и удаление героя чистят ключи', () => {
  const { state, ids } = stateWith('Ран', 'Рин');
  let tastes = addTaste(state, ids[0], { text: 'грозы', kind: 'like' }).tastes;
  tastes = updateTastes({ ui: { tastes } }, ids[0], entry => { entry.items[0].enabled = false; });
  state.ui = { ...state.ui, tastes };
  assert.equal(tasteLines(state, new Set(ids)).length, 0);
  const merged = mergeTastes({ [ids[0]]: { items: [{ id: 'a', text: 'грозы', kind: 'like' }] }, [ids[1]]: { items: [{ id: 'b', text: 'Грозы', kind: 'like' }] } }, ids[0], ids[1]);
  assert.deepEqual(Object.keys(merged), [ids[1]]);
  assert.equal(merged[ids[1]].items.length, 1);
  const removed = applyOperation(state, createOperation('entity.remove', { entityId: ids[0] }));
  assert.equal(removed.ui.tastes?.[ids[0]], undefined);
});

import { parseAnalysis } from '../src/integration/analyzer.js';
import { applyAnalysisResult } from '../src/integration/analysis-operations.js';

test('анализатор может предложить вкус: остаётся только для разрешённых людей, вид и метка приводятся к допустимым', () => {
  const state = { entities: { a: { id: 'a', name: 'Ран', aliases: [] }, b: { id: 'b', name: 'Рин', aliases: [] } }, relationships: {}, ui: {}, config: { scales: [] } };
  const parsed = parseAnalysis(JSON.stringify({
    operations: [],
    tastes: [
      { participantIds: ['a'], kind: 'like', aware: 'hidden', text: 'когда держат за запястья' },
      { participantIds: ['b'], kind: 'странное', aware: '?', text: 'чужие руки на шее' },
      { participantIds: ['a', 'b'], text: 'не разрешено' },
    ],
  }));
  assert.equal(parsed.tastes.length, 2, 'не больше двух');
  const result = applyAnalysisResult(state, parsed, { messageId: '5' }, [], { headcanonKeys: ['a', 'b'] });
  assert.deepEqual(result.tastes, [
    { key: 'a', text: 'когда держат за запястья', kind: 'like', aware: 'hidden' },
    { key: 'b', text: 'чужие руки на шее', kind: 'like', aware: 'known' },
  ]);
});
