/** A noticeable change of look: asked first; strangers react to news, those who know react as knowers. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyOperations, createDefaultState, createEntity, createOperation, validateState } from '../src/core/index.js';
import { makeoverText, freshMakeovers } from '../src/core/makeover.js';
import { buildScenePrompt } from '../src/integration/world-prompt.js';
import { lookProposals, makeoverWitnesses, parseWorld } from '../src/integration/world-analysis.js';

const anya = createEntity('Аня');
const kaku = createEntity('Какучо');
const mitsu = createEntity('Мицуя');
const manual = (type, payload) => createOperation(type, payload, { transactionId: 'manual' });
const base = () => applyOperations(createDefaultState(), [anya, kaku, mitsu].map(entity => createOperation('entity.upsert', entity)));
const withShift = (state = base()) => applyOperations(state, [
  manual('clock.set', { day: 5, time: '09:00' }),
  manual('makeover.add', { entityId: anya.id, item: { id: 'm1', text: 'платье и каблуки, волосы распущены', was: 'оверсайз, сутулится', knownBy: [kaku.id] } }),
]);

test('makeover ops: stored with the owner among those who know; update, forget, remove; the state stays valid', () => {
  const state = withShift();
  const item = state.world.wardrobe[anya.id].makeovers[0];
  assert.deepEqual(item.knownBy.sort(), [anya.id, kaku.id].sort());
  assert.equal(item.sinceDay, 5);
  const more = applyOperations(state, [manual('makeover.update', { entityId: anya.id, makeoverId: 'm1', changes: { addKnown: [mitsu.id, 'ghost'] } })]);
  assert.ok(more.world.wardrobe[anya.id].makeovers[0].knownBy.includes(mitsu.id));
  assert.ok(!more.world.wardrobe[anya.id].makeovers[0].knownBy.includes('ghost'));
  assert.deepEqual(validateState(more).errors, []);
  const gone = applyOperations(more, [manual('makeover.remove', { entityId: anya.id, makeoverId: 'm1' })]);
  assert.equal(gone.world.wardrobe[anya.id].makeovers, undefined);
});

test('the text for the model: strangers on stage notice, those who know react as knowers; the persona is never written for', () => {
  const makeover = { text: 'dress and heels', was: 'oversize', knownBy: [anya.id, kaku.id] };
  const name = id => ({ [anya.id]: 'Anya', [kaku.id]: 'Kaku', [mitsu.id]: 'Mitsu' }[id]);
  const text = makeoverText(makeover, { owner: anya.id, present: [anya.id, kaku.id, mitsu.id], name, persona: true });
  assert.match(text, /Seeing it for the first time[^.]*: Mitsu/);
  assert.match(text, /Already know about it: Kaku — they react as people who know: pride, admiration/);
  assert.match(text, /never write her words/);
  assert.doesNotMatch(makeoverText(makeover, { owner: anya.id, present: [anya.id, kaku.id], name }), /Seeing it for the first time/);
  assert.equal(freshMakeovers({ makeovers: [{ id: 'x', text: 'a', sinceDay: 1 }] }, 40).length, 0, 'the novelty fades');
});

test('the scene block carries the line for the characters on stage', () => {
  const state = applyOperations(withShift(), [manual('scene.set', { presentIds: [anya.id, kaku.id, mitsu.id] })].filter(() => false));
  const staged = { ...state, knowledge: { ...state.knowledge, scene: { ...(state.knowledge?.scene ?? {}), presentIds: [anya.id, kaku.id, mitsu.id] } } };
  const block = buildScenePrompt(staged, { budget: 6000 });
  const text = typeof block === 'string' ? block : block?.text ?? '';
  assert.match(text, /new-look\[Аня\]/);
  assert.match(text, /Мицуя/);
});

test('the chronicler proposes a change of look for the plaque, never writes it; no twin, no flashback', () => {
  const state = base();
  const world = parseWorld({ lookShifts: [{ entityId: 'a', now: 'платье и каблуки', was: 'оверсайз', knownBy: ['k'] }, { entityId: 'a' }] });
  assert.equal(world.lookShifts.length, 1);
  const api = base => ({ state: () => base, resolveId: id => ({ a: anya.id, k: kaku.id }[id] ?? null) });
  const hints = lookProposals(world, api(state));
  assert.equal(hints.length, 1);
  assert.deepEqual({ kind: hints[0].kind, entityId: hints[0].entityId, knownBy: hints[0].knownBy }, { kind: 'makeover', entityId: anya.id, knownBy: [kaku.id] });
  assert.equal(state.world.wardrobe[anya.id]?.makeovers, undefined);
  const listed = applyOperations(state, [manual('makeover.add', { entityId: anya.id, item: { id: 'm', text: 'платье и каблуки' } })]);
  assert.equal(lookProposals(world, api(listed)).length, 0);
  assert.equal(lookProposals(world, api(applyOperations(state, [manual('clock.set', { flashback: true })]))).length, 0);
});

test('whoever stood on stage with the owner after the change now knows it', () => {
  let state = withShift();
  state = { ...state, knowledge: { ...state.knowledge, scene: { ...(state.knowledge?.scene ?? {}), presentIds: [anya.id, mitsu.id] } } };
  const api = { state: () => state, add: (type, payload) => { state = applyOperations(state, [manual(type, payload)]); } };
  makeoverWitnesses(api);
  assert.ok(state.world.wardrobe[anya.id].makeovers[0].knownBy.includes(mitsu.id));
});
