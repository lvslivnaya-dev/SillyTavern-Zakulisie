import test from 'node:test';
import assert from 'node:assert/strict';
import { relationSeeds, seedFromCards, RELATION_KINDS } from '../src/core/relation-kinds.js';
import { applyOperation, createEntity, createOperation, relationshipId, createDefaultState } from '../src/core/index.js';

test('every offered word means something', () => {
  for (const kind of RELATION_KINDS) {
    const seeds = relationSeeds(kind);
    assert.ok(Object.keys(seeds.mine).length || Object.keys(seeds.back).length, kind);
  }
});

test('notes of the cards', () => {
  assert.equal(relationSeeds('как старший брат').mine.family, 40);
  assert.equal(relationSeeds('старший брат не по крови, друг').mine.family, 50);
  assert.equal(relationSeeds('друг, как старшая сестра').mine.family, 40);
  assert.equal(relationSeeds('возлюбленный, друг').mine.love, 45);
  assert.equal(relationSeeds('влюблен в него').mine.love, 40);
  assert.equal(relationSeeds('влюблен в него').back.love, undefined);
  assert.deepEqual(relationSeeds('мужчина из таверны').mine, {});
});

test('a pair gets the feelings of the card once, a value set by hand stays', () => {
  let state = createDefaultState();
  for (const name of ['Зариш', 'Зарил']) state = applyOperation(state, createOperation('entity.upsert', createEntity(name)));
  const [a, b] = Object.keys(state.entities);
  const nameA = state.entities[a].name;
  const cards = [
    { id: '1', name: nameA, links: [{ id: '2', note: 'возлюбленный' }] },
    { id: '2', name: state.entities[b].name },
  ];
  const first = seedFromCards(state, cards);
  assert.equal(first.state.relationships[relationshipId(a, b)].scales.love, 45);
  assert.equal(first.state.relationships[relationshipId(b, a)].scales.love, 45);
  assert.equal(seedFromCards(first.state, cards).applied.length, 0);
  const hand = applyOperation(first.state, createOperation('scale.set', { relationshipId: relationshipId(a, b), scaleId: 'love', value: 0 }, { transactionId: 'manual:x' }));
  assert.equal(seedFromCards(hand, cards).state.relationships[relationshipId(a, b)].scales.love, 0);
});

test('the «Отношения» section is read by the model: both directions, a negative scale, the persona feels nothing', async () => {
  const { scanRelationSeeds, parseRelationSeeds } = await import('../src/integration/relation-seed-scan.js');
  const { applySeeds } = await import('../src/core/relation-kinds.js');
  let state = createDefaultState();
  for (const name of ['Такеоми', 'Санзу', 'Аня']) state = applyOperation(state, createOperation('entity.upsert', createEntity(name)));
  const [t, s, p] = Object.keys(state.entities);
  state = { ...state, ui: { ...state.ui, personaId: p } };
  const cards = [
    { id: '1', name: 'Такеоми', sections: [{ kind: 'relationships', title: 'Отношения', text: '- Sanzu: younger brother, difficult.' }] },
    { id: '2', name: 'Санзу', sections: [{ kind: 'relationships', title: 'Отношения', text: '- Takeomi: resents him.' }] },
    { id: '3', name: 'Аня', sections: [{ kind: 'relationships', title: 'Отношения', text: '- Sanzu: friend.' }] },
  ];
  let asked = '';
  const answer = { lines: [
    { from: t, to: s, scales: { family: 60, guilt: 30, nope: 50 }, note: 'младший брат' },
    { from: s, to: t, scales: { resentment: 55, trust: -30 } },
    { from: p, to: s, scales: { friendship: 40 } },
  ] };
  const context = { generateRaw: async ({ prompt }) => { asked = prompt[1].content; return JSON.stringify(answer); } };
  const lines = await scanRelationSeeds(context, state, cards);
  assert.match(asked, /younger brother/);
  assert.deepEqual(lines.map(line => [line.from, line.to]), [[t, s], [s, t]]);
  assert.deepEqual(lines[0].scales, { family: 60, guilt: 30 });
  const { state: next, applied } = applySeeds(state, lines);
  assert.equal(applied.length, 2);
  assert.equal(next.relationships[relationshipId(s, t)].scales.trust, -30);
  assert.equal(next.relationships[relationshipId(t, s)].scales.family, 60);
  // a story that turned trust up is not pulled down again; a hand-set value stays
  const hand = applyOperation(next, createOperation('scale.set', { relationshipId: relationshipId(t, s), scaleId: 'family', value: 10 }, { transactionId: 'manual:x' }));
  assert.equal(applySeeds(hand, lines).state.relationships[relationshipId(t, s)].scales.family, 10);
  assert.deepEqual(parseRelationSeeds('{"lines":[{"from":"x","to":"y","scales":{"love":5}}]}', new Set(['x']), new Set(['love'])), []);
  // nothing about each other in the cards: no request at all
  let called = false;
  assert.deepEqual(await scanRelationSeeds({ generateRaw: async () => { called = true; return '{}'; } }, state, []), []);
  assert.equal(called, false);
});
