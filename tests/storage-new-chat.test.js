import test from 'node:test';
import assert from 'node:assert/strict';
import { createChatStorage } from '../src/integration/storage.js';
import { createDefaultState, importState } from '../src/core/index.js';

// SillyTavern empties the metadata and changes the chat id first, and tells about the new chat later.
test('a state read in one chat is not written into the next one before it is loaded', async () => {
  const ctx = { chatId: 'old', chatMetadata: {}, saveMetadata: async () => {} };
  const storage = createChatStorage(() => ctx, createDefaultState, importState);
  const old = storage.load();
  ctx.chatId = 'new';
  ctx.chatMetadata = {};
  assert.equal(storage.current(), false);
  await storage.save(old);
  assert.deepEqual(ctx.chatMetadata, {});
  storage.load();
  assert.equal(storage.current(), true);
});
