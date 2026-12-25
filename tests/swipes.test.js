import test from 'node:test';
import assert from 'node:assert/strict';
import { alreadyRead, awaitsNewSwipe, readOfAnotherText, stateBeforeRedone } from '../src/core/swipes.js';
import { applyOperations, createOperation } from '../src/core/operations.js';
import { createDefaultState } from '../src/core/state.js';

test('a swipe past the last variant is one still to be written', () => {
  assert.ok(awaitsNewSwipe({ swipes: ['a'], swipe_id: 1 }));
  assert.ok(!awaitsNewSwipe({ swipes: ['a', 'b'], swipe_id: 0 }));
  assert.ok(!awaitsNewSwipe({ mes: 'a' }));
  assert.ok(!awaitsNewSwipe(undefined));
});

test('what is written down tells which text of a reply it came from', () => {
  const state = { operations: [{ messageId: '3', transactionId: 'message:3:aaa' }] };
  assert.ok(alreadyRead(state, 'message:3:aaa'));
  assert.ok(!alreadyRead(state, 'message:3:bbb'));
  assert.ok(readOfAnotherText(state, 3, 'message:3:bbb'));
  assert.ok(!readOfAnotherText(state, 3, 'message:3:aaa'));
  assert.ok(!readOfAnotherText(state, 4, 'message:4:bbb'));
  assert.ok(!readOfAnotherText({ operations: [{ messageId: '3', transactionId: 'phone:3:x' }] }, 3, 'message:3:bbb'));
});

test('a reply written anew sees the story without what the old variant left', () => {
  const add = (name, index) => createOperation('entity.upsert', { name }, index == null ? {} : { messageId: String(index), messageIndex: index });
  const state = applyOperations(createDefaultState(), [add('Hand'), add('Early', 1), add('Redone', 3)]);
  const names = value => Object.values(value.entities).map(item => item.name).sort();
  const swipe = [{}, {}, { is_user: true }, { is_user: false }];
  assert.deepEqual(names(stateBeforeRedone(state, swipe)), ['Early', 'Hand']);
  assert.deepEqual(names(stateBeforeRedone(state, swipe.slice(0, 3))), ['Early', 'Hand'], 'regeneration: the reply is already gone');
  assert.equal(stateBeforeRedone(state, [...swipe, { is_user: true }]), state);
  assert.deepEqual(names(state), ['Early', 'Hand', 'Redone'], 'the story itself is not changed');
});

test('forgetOldAttempts drops what another text of a reply left, keeps hand work and the reply as it stands', async () => {
  const { forgetOldAttempts } = await import('../src/core/swipes.js');
  const add = (name, tx, index) => createOperation('entity.upsert', { name }, { transactionId: tx, ...(index == null ? {} : { messageId: String(index), messageIndex: index }) });
  const state = applyOperations(createDefaultState(), [add('Hand', 'manual:1'), add('Old', 'message:1:old', 1), add('Now', 'message:1:now', 1), add('Gone', 'message:5:x', 5)]);
  const chat = [{}, { extra: { kulisyV1: { transactionId: 'message:1:now' } }, swipe_id: 1, swipe_info: [{ extra: { kulisyV1: {}, kulisyWhere: {}, keep: 1 } }, { extra: { kulisyV1: {} } }] }];
  const out = forgetOldAttempts(state, chat);
  assert.deepEqual(Object.values(out.state.entities).map(item => item.name).sort(), ['Hand', 'Now']);
  assert.equal(out.attempts, 2);
  assert.equal(out.notes, 2);
  assert.deepEqual(chat[1].swipe_info[0].extra, { keep: 1 });
  assert.ok(chat[1].swipe_info[1].extra.kulisyV1, 'the swipe on screen keeps its note');
});
