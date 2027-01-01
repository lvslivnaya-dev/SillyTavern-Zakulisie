import test from 'node:test';
import assert from 'node:assert/strict';
import { decidePresence, fadedOut, previousReading } from '../src/integration/scene-presence.js';

const entities = {
  p: { id: 'p', name: 'Юдзу' }, ran: { id: 'ran', name: 'Ран' }, mikey: { id: 'mikey', name: 'Майки' }, latin: { id: 'latin', name: 'Sanzu' },
};
const state = { entities, ui: {} };
const all = ['p', 'ran', 'mikey', 'latin'];

test('not named twice running: off the stage', () => {
  const quiet = fadedOut(state, all, 'Ран усмехнулся.', 'Юдзу вошла.');
  assert.deepEqual([...quiet], ['mikey']);
  const moves = decidePresence({ before: all, personaId: 'p', quiet });
  assert.ok(!moves.presentIds.includes('mikey'));
  assert.deepEqual(moves.left, [{ entityId: 'mikey', quote: '' }]);
});

test('named in either reply, put there by hand, or nothing to compare with: stays', () => {
  assert.ok(!fadedOut(state, all, 'Тишина.', 'Майки кивнул.').has('mikey'));
  assert.ok(!fadedOut({ entities, ui: { sceneHand: { mikey: { present: true, at: 1 } } } }, all, 'Тишина.', 'Тишина.').has('mikey'));
  assert.equal(fadedOut(state, all, 'Тишина.', '').size, 0);
});

test('the last one beside the persona is never faded out', () => {
  const moves = decidePresence({ before: ['p', 'ran'], personaId: 'p', quiet: new Set(['ran']) });
  assert.deepEqual(moves.presentIds, ['p', 'ran']);
});

test('the reply before, with the posts it answered', () => {
  const chat = [{ is_user: true, mes: 'Пришла.' }, { mes: 'Ран кивнул.' }, { is_user: true, mes: 'Села.' }, { mes: 'Тишина.' }];
  assert.match(previousReading(chat, 3), /Пришла[\s\S]*Ран кивнул/);
  assert.equal(previousReading(chat, 1), '');
});
