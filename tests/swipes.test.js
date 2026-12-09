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
