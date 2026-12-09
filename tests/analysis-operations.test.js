import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAnalysisResult, describeProposedChanges } from '../src/integration/analysis-operations.js';
import { DEFAULT_SCALES, createDefaultState, createOperation, applyOperations, rollbackMessage, importState } from '../src/core/index.js';
import { parseAnalysis } from '../src/integration/analyzer.js';

function setup() {
  return applyOperations(createDefaultState(), [
    createOperation('entity.upsert', { id: 'a', name: 'Анна' }),
    createOperation('entity.upsert', { id: 'b', name: 'Леон' }),
    createOperation('entity.upsert', { id: 'c', name: 'Мира' }),
  ]);
}

test('analysis records friendship, a milestone among the events and tensions, with message rollback', () => {
  const result = parseAnalysis(JSON.stringify({
    operations: [{ subjectId: 'a', objectId: 'b', metric: 'friendship', delta: 3, reason: 'Помогла' }],
    memories: [{ subjectId: 'b', objectId: 'a', text: 'Анна помогла', intensity: 4 }],
    tensions: [{ subjectId: 'c', objectId: 'a', text: 'Боится остаться в стороне', intensity: 3 }],
  }));
  const applied = applyAnalysisResult(setup(), result, { messageId: '1' }, [], { linkedScales: false });
  assert.equal(applied.operations.length, 3);
  // the memory does not make a line of its own: a → b (scale) and c → a (tension)
  assert.equal(Object.values(applied.state.relationships).length, 2);
  assert.ok(Object.values(applied.state.relationships).every(relation => relation.memories.length === 0));
  const [milestone] = applied.state.knowledge.events;
  assert.equal(milestone.text, 'Анна помогла');
  assert.deepEqual(milestone.bond, { ids: ['a', 'b'], intensity: 4 });
  assert.deepEqual(milestone.witnessIds, ['a', 'b']);
  const rolled = rollbackMessage(applied.state, '1');
  assert.equal(rolled.knowledge.events.length, 0);
  assert.ok(Object.values(rolled.relationships).every(relation => relation.tensions.length === 0));
  assert.doesNotThrow(() => importState(applied.state));
});

test('a milestone goes on the event the chronicler wrote for the same happening, and is not written twice', () => {
  const result = parseAnalysis(JSON.stringify({
    operations: [],
    memories: [{ subjectId: 'b', objectId: 'a', text: 'Леон признался Анне', intensity: 5 }],
    knowledge: { scene: { presentIds: ['a', 'b'] }, events: [{ key: 'n1', text: 'Леон признался Анне в любви, Мира не слышала', witnessIds: ['a', 'b'] }] },
  }));
  const applied = applyAnalysisResult(setup(), result, { messageId: '2' }, [], { linkedScales: false });
  assert.equal(applied.state.knowledge.events.length, 1);
  assert.deepEqual(applied.state.knowledge.events[0].bond, { ids: ['a', 'b'], intensity: 5 });
  const again = applyAnalysisResult(applied.state, parseAnalysis(JSON.stringify({ operations: [], memories: [{ subjectId: 'a', objectId: 'b', text: 'Леон признался Анне в любви, Мира не слышала' }] })), { messageId: '3' }, [], {});
  assert.equal(again.state.knowledge.events.length, 1);
});

test('legacy scale config is expanded on import without losing existing values', () => {
  let state = createDefaultState({ scales: [{ id: 'affection', label: 'Привязанность', default: 0 }] });
  state = applyOperations(state, [
    createOperation('entity.upsert', { id: 'a', name: 'Анна' }),
    createOperation('entity.upsert', { id: 'b', name: 'Леон' }),
    createOperation('relationship.upsert', { from: 'a', to: 'b' }),
  ]);
  const imported = importState(state);
  assert.equal(imported.config.scales.length, DEFAULT_SCALES.length);
  assert.equal(Object.values(imported.relationships)[0].scales.friendship, 0);
  assert.equal(Object.values(imported.relationships)[0].scales.love, 0);
  assert.equal(Object.values(imported.relationships)[0].scales.family, 0, 'old chats get family love at 0');
});

test('confirmed scene characters are registered and referenced by scene name', () => {
  const state = applyOperations(createDefaultState(), [
    createOperation('entity.upsert', { id: 'a', name: 'Анна' }),
  ]);
  const result = parseAnalysis(JSON.stringify({
    newCharacters: [{ name: 'Марк', aliases: ['Mark'], note: 'Странствующий торговец' }],
    operations: [{ subjectId: 'Марк', objectId: 'Анна', metric: 'trust', delta: 2, reason: 'Поделился картой' }],
  }));
  const accepted = result.newCharacters;
  const applied = applyAnalysisResult(state, result, { messageId: '3' }, accepted);
  const markEntity = Object.values(applied.state.entities).find(entity => entity.name === 'Марк');
  assert.ok(markEntity, 'Марк должен быть зарегистрирован');
  const relation = Object.values(applied.state.relationships)
    .find(item => item.from === markEntity.id && item.to === 'a');
  assert.ok(relation, 'линия Марк → Анна должна существовать');
  assert.equal(relation.scales.trust, 2);
  assert.doesNotThrow(() => importState(applied.state));
});

test('unconfirmed scene characters are ignored and their operations dropped', () => {
  const state = applyOperations(createDefaultState(), [
    createOperation('entity.upsert', { id: 'a', name: 'Анна' }),
  ]);
  const result = parseAnalysis(JSON.stringify({
    newCharacters: [{ name: 'Марк', aliases: [], note: '' }],
    operations: [{ subjectId: 'Марк', objectId: 'Анна', metric: 'trust', delta: 5, reason: 'Test' }],
  }));
  const applied = applyAnalysisResult(state, result, { messageId: '4' }, []);
  assert.equal(Object.keys(applied.state.relationships).length, 0);
  assert.equal(Object.values(applied.state.entities).length, 1);
});

test('love and attraction feed each other with a capped coupled delta', () => {
  const state = applyOperations(createDefaultState(), [
    createOperation('entity.upsert', { id: 'a', name: 'Анна' }),
    createOperation('entity.upsert', { id: 'b', name: 'Леон' }),
  ]);
  const strong = parseAnalysis(JSON.stringify({
    operations: [{ subjectId: 'a', objectId: 'b', metric: 'attraction', delta: 20, reason: 'Ночь вместе' }],
  }));
  const appliedStrong = applyAnalysisResult(state, strong, { messageId: '5' });
  const relation = Object.values(appliedStrong.state.relationships)[0];
  assert.equal(relation.scales.attraction, 20);
  assert.equal(relation.scales.love, 3, 'крупное влечение подталкивает любовь, но не на четверть из-за потолка');
  assert.equal(appliedStrong.operations.length, 2, 'связанная дельта журналируется отдельно');

  const weak = parseAnalysis(JSON.stringify({
    operations: [{ subjectId: 'a', objectId: 'b', metric: 'love', delta: 2, reason: 'Тихий вечер' }],
  }));
  const appliedWeak = applyAnalysisResult(state, weak, { messageId: '6' });
  const weakRelation = Object.values(appliedWeak.state.relationships)[0];
  assert.equal(weakRelation.scales.attraction, 0, 'малые дельты не создают связанного изменения');
  assert.equal(appliedWeak.operations.length, 1);
});

test('large-change popup lists names, scale labels and puts large deltas first', () => {
  const state = setup();
  state.entities.b.aliases = ['Leon'];
  const rows = describeProposedChanges(state, [
    { subjectId: 'a', objectId: 'b', metric: 'trust', delta: 2, reason: 'Мелочь' },
    { subjectId: 'Leon', objectId: 'c', metric: 'love', delta: -15, reason: 'Предательство' },
  ], 12);
  assert.deepEqual(rows.map(row => [row.from, row.to, row.scale, row.delta, row.large]), [
    ['Леон', 'Мира', 'Любовь', -15, true],
    ['Анна', 'Леон', 'Доверие', 2, false],
  ]);
  assert.equal(rows[0].reason, 'Предательство');
});
