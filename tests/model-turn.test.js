import test from 'node:test';
import assert from 'node:assert/strict';
import { closeModelTurn, NO_POST_NOTE } from '../src/integration/model-turn.js';

const request = (messages, model = 'google/gemini-4-argon') => ({ model, messages });

test('a reply without a post: the system tail after the model turn goes as the user turn', () => {
  const sent = request([
    { role: 'system', content: 'preset' },
    { role: 'user', content: 'post' },
    { role: 'assistant', content: 'answer' },
    { role: 'system', content: 'direction' },
    { role: 'system', content: 'end' },
  ]);
  assert.equal(closeModelTurn(sent), true);
  assert.deepEqual(sent.messages.map(message => message.role), ['system', 'user', 'assistant', 'user', 'user']);
  assert.equal(sent.messages[3].content, 'direction');
});

test('nothing after the model turn: a short note is added', () => {
  const sent = request([{ role: 'user', content: 'post' }, { role: 'assistant', content: 'answer' }]);
  assert.equal(closeModelTurn(sent), true);
  assert.deepEqual(sent.messages.at(-1), { role: 'user', content: NO_POST_NOTE });
});

test('a post of the user, a request of system messages only and other models are left alone', () => {
  for (const sent of [
    request([{ role: 'assistant', content: 'a' }, { role: 'user', content: 'post' }, { role: 'system', content: 'direction' }]),
    request([{ role: 'system', content: 'only' }]),
    request([{ role: 'assistant', content: 'prefill' }], 'claude-sonnet'),
  ]) {
    const before = JSON.stringify(sent);
    assert.equal(closeModelTurn(sent), false);
    assert.equal(JSON.stringify(sent), before);
  }
});
