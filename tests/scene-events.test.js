import test from 'node:test';
import assert from 'node:assert/strict';
import { applyOperations, createDefaultState, createEntity, createOperation, resolveEntityId, rollbackMessage } from '../src/core/index.js';
import { likeness, sceneEventOperations, sceneTransaction } from '../src/integration/scene-events.js';
import { missingNames, parseSceneLines, summaryWords } from '../src/integration/scene-close.js';

const mikey = createEntity('Манджиро', { aliases: ['Майки'] });
const risha = createEntity('Риша');
const mochi = createEntity('Мочи', { aliases: ['Мочидзуки'] });
const rindo = createEntity('Риндо');
const koko = createEntity('Коко');
const sanzu = createEntity('Санзу');

function world() {
  return applyOperations(createDefaultState(), [mikey, risha, mochi, rindo, koko, sanzu].map(entity => createOperation('entity.upsert', entity)));
}
const resolver = state => name => resolveEntityId(state, name);
function applyScene(state, sceneId, items, extra = {}) {
  const { operations, items: linked, report } = sceneEventOperations({ sceneId, items, state, resolveId: resolver(state), when: 'вс 19 июл, 10:00', ...extra });
  const tx = sceneTransaction(sceneId);
  return { state: applyOperations(state, operations.map(op => createOperation(op.type, op.payload, { transactionId: tx, messageId: tx }))), linked, report };
}

test('the list of a scene becomes events: who saw it, a milestone on the right pair, a secret', () => {
  const items = parseSceneLines(JSON.stringify({ items: [
    { text: 'Мочи оскорбил Ришу, назвав шлюхой; Риндо и Коко осадили его.', present: ['Мочи', 'Риндо', 'Коко', 'Риша'], bond: { pair: ['Мочи', 'Риша'], kind: 'other', strength: 3 } },
    { text: 'Манджиро и Риша впервые переспали.', present: ['Манджиро', 'Риша'], bond: { pair: ['Манджиро', 'Риша'], kind: 'first-sex', strength: 5 } },
    { text: 'Махито скрыл досье.', present: [], secret: true },
  ] }));
  const { state, report, linked } = applyScene(world(), 's1', items);
  assert.equal(report.added, 3);
  const [insult, first, secret] = state.knowledge.events;
  assert.deepEqual(insult.bond.ids, [mochi.id, risha.id].sort(), 'the one acted upon is in the pair');
  assert.equal(first.bond.intensity, 5);
  assert.equal(secret.own, true);
  assert.ok(linked.every(item => item.eventId));
});

test('a repeat in other words is not a second event; a retelling teaches the listeners', () => {
  let { state } = applyScene(world(), 's1', [{ text: 'Риша жестоко убила охранника Ямамото, который пытался её изнасиловать.', present: ['Риша', 'Манджиро'] }]);
  ({ state } = applyScene(state, 's2', [
    { text: 'Риша убила охранника Ямамото, пытавшегося её изнасиловать.', present: ['Риша', 'Манджиро'] },
    { text: 'Манджиро рассказал Коко, как Риша убила охранника Ямамото.', present: ['Манджиро', 'Коко'], retold: true },
  ]));
  assert.equal(state.knowledge.events.length, 1);
  assert.ok(state.knowledge.learned.some(entry => entry.entityId === koko.id), 'Коко узнал из рассказа');
});

test('a rebuilt scene replaces its events; an event she edited by hand comes back as she left it', () => {
  let { state } = applyScene(world(), 's1', [
    { text: 'Махито раскрыл прошлое Риши: лаборатория, стерилизация.', present: ['Манджиро', 'Коко'] },
    { text: 'Коко заложил лабораторию в бюджет.', present: ['Коко'] },
  ]);
  const [reveal] = state.knowledge.events;
  state = applyOperations(state, [createOperation('event.update', { eventId: reveal.id, changes: { own: true, witnessIds: [koko.id] } }, { transactionId: 'manual:1' })]);
  // the scene is rebuilt: its operations roll back, the hand-edited event is kept
  const kept = state.knowledge.events.filter(event => event.id === reveal.id).map(event => ({ ...event, learned: [] }));
  const base = rollbackMessage(state, sceneTransaction('s1'));
  assert.equal(base.knowledge.events.length, 0);
  ({ state } = applyScene(base, 's1', [
    { text: 'Махито раскрыл прошлое Риши: лаборатория и стерилизация.', present: ['Манджиро', 'Коко'] },
    { text: 'Какучо решил построить ей лабораторию.', present: ['Коко'] },
  ], { kept }));
  const again = state.knowledge.events.find(event => event.id === reveal.id);
  assert.equal(again.own, true, 'секрет остался');
  assert.deepEqual(again.witnessIds, [koko.id]);
  assert.equal(state.knowledge.events.length, 2, 'нет дубля раскрытия, новое событие на месте старого');
});

test('words of one meaning meet across Russian forms', () => {
  assert.ok(likeness('Риша убила охранника', 'Риша жестоко убила охранника Ямамото') >= 0.6);
  assert.ok(likeness('Риша убила охранника', 'Коко заложил лабораторию в бюджет') < 0.3);
});

test('the summary grows with the scene; a «рассказ» gets more room', () => {
  assert.equal(summaryWords(1000), 80);
  assert.equal(summaryWords(15000), 300);
  assert.equal(summaryWords(40000), 350);
  assert.equal(summaryWords(40000, true), 600);
});

test('a name the list speaks of and the summary never names is a gap; other forms of a name count', () => {
  const items = [{ text: 'Мочи оскорбил Ришу.', present: ['Мочи', 'Риша'], told: [] }, { text: 'Майки объявил её элитой.', present: ['Манджиро'], told: [] }];
  const aliases = name => (name === 'Манджиро' ? ['Майки'] : name === 'Мочи' ? ['Мочидзуки'] : []);
  assert.deepEqual(missingNames('Майки с Ришей были в спальне.', items, { aliases, persona: 'Риша' }), ['Мочи']);
  assert.deepEqual(missingNames('Мочидзуки нахамил, Майки ответил.', items, { aliases, persona: 'Риша' }), []);
});
