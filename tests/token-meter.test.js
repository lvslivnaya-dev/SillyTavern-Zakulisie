import test from 'node:test';
import assert from 'node:assert/strict';
import { requestText } from '../src/integration/token-meter.js';

test('requestText reads a string, chat messages and parts of messages', () => {
  assert.equal(requestText('привет'), 'привет');
  assert.equal(requestText([{ role: 'system', content: 'a' }, { role: 'user', content: [{ type: 'text', text: 'b' }, { type: 'image_url' }] }]), 'a\nb\n');
  assert.equal(requestText(null), '');
});
