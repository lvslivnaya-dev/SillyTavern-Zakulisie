import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAnalysisResult, recordProposals } from '../src/integration/analysis-operations.js';
import { addHeadcanons, applyOperations, archivedEventIds, createDefaultState, createOperation, headcanonKey } from '../src/core/index.js';
import { parseAnalysis } from '../src/integration/analyzer.js';

function setup() {
  let state = applyOperations(createDefaultState(), [
    createOperation('entity.upsert', { id: 'a', name: 'Анна' }),
    createOperation('entity.upsert', { id: 'b', name: 'Леон' }),
    createOperation('tension.add', { shared: true, item: { id: 't1', text: 'Леон скрывает долг', participantIds: ['a', 'b'], knownBy: ['a', 'b'] } }),
    createOperation('relationship.upsert', { from: 'a', to: 'b' }),
    createOperation('tension.add', { from: 'a', to: 'b', item: { id: 't2', text: 'Анна ревнует' } }),
  ]);
  state = { ...state, ui: { ...state.ui, headcanons: addHeadcanons(state, headcanonKey('a', 'b'), ['Зовёт её малявкой']).headcanons } };
  return state;
}

test('the analyzer only proposes: a resolved tension and a changed headcanon change nothing until she accepts', () => {
  const state = setup();
  const factId = state.ui.headcanons['a|b'].items[0].id;
  const result = parseAnalysis(JSON.stringify({
    operations: [],
    resolvedTensions: [{ id: 't1', note: 'долг отдан' }, { id: 'nope' }, { id: 't2' }],
    headcanonUpdates: [{ id: factId, text: 'Зовёт её по имени', why: 'перестал дразнить' }, { id: 'gone', text: 'x' }],
  }));
  const applied = applyAnalysisResult(state, result, { messageId: '3' }, [], { linkedScales: false });
  assert.deepEqual(applied.records.map(item => item.kind), ['headcanon-update', 'tension-close', 'tension-close']);
  assert.deepEqual(applied.records[1], { kind: 'tension-close', owner: { shared: true, itemId: 't1' }, text: 'Леон скрывает долг', note: 'долг отдан' });
  assert.equal(applied.records[2].owner.relationshipId, Object.keys(state.relationships)[0]);
  assert.equal(applied.records[0].oldText, 'Зовёт её малявкой');
  assert.equal(applied.state.records.tensions[0].disabled, undefined, 'nothing is closed by itself');
  assert.equal(applied.state.ui.headcanons['a|b'].items[0].text, 'Зовёт её малявкой');
});

test('a switched-off tension or headcanon is not proposed again', () => {
  const state = setup();
  state.records.tensions[0].disabled = true;
  state.ui.headcanons['a|b'].items[0].enabled = false;
  const proposals = recordProposals(state, { resolvedTensions: [{ id: 't1' }], headcanonUpdates: [{ id: state.ui.headcanons['a|b'].items[0].id, text: '' }] });
  assert.deepEqual(proposals, []);
});

test('events carry the story time of the reply that wrote them', () => {
  const state = setup();
  const result = parseAnalysis(JSON.stringify({ operations: [], memories: [{ participantIds: ['a', 'b'], text: 'Первый поцелуй', intensity: 5 }] }));
  const applied = applyAnalysisResult(state, result, { messageId: '4' }, [], { linkedScales: false, storyWhen: () => 'вт 8 апр, 21:00' });
  assert.equal(applied.state.knowledge.events.at(-1).when, 'вт 8 апр, 21:00');
});

test('the archive: old ordinary events every living hero knows; secrets, milestones and the newest stay', () => {
  let state = setup();
  const add = (id, extra = {}) => createOperation('event.add', { item: { id, text: id, witnessIds: ['a', 'b'], ...extra } });
  state = applyOperations(state, [add('old'), add('half', { witnessIds: ['a'] }), add('hush', { secret: true }), add('kiss', { bond: { ids: ['a', 'b'] } }), add('new')]);
  const archived = archivedEventIds(state, { keepNewest: 1 });
  assert.deepEqual([...archived], ['old']);
  assert.equal(archivedEventIds(state).size, 0, 'the newest forty stay out of the archive');
});
