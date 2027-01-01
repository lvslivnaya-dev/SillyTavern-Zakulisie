import test from 'node:test';
import assert from 'node:assert/strict';
import { createChatStorage } from '../src/integration/storage.js';
import { createDefaultState } from '../src/core/state.js';
import { importState } from '../src/core/persistence.js';
import { METADATA_KEY } from '../src/integration/settings.js';

test('a chat state that cannot be read is never written over', async () => {
  const broken = { schemaVersion: 999, keep: 'me' };
  const ctx = { chatId: 'a', chatMetadata: { [METADATA_KEY]: broken }, saveMetadata: async () => {} };
  let told = 0;
  const storage = createChatStorage(() => ctx, createDefaultState, importState, () => { told++; });
  const original = console.error; console.error = () => {};
  const state = storage.load();
  console.error = original;
  await storage.save(state);
  assert.equal(told, 1);
  assert.equal(ctx.chatMetadata[METADATA_KEY], broken);
});

test('the stage left by the removed closeness die does not stop a chat from opening', () => {
  const state = createDefaultState();
  state.world = { ...(state.world ?? {}) };
  const saved = importState(state);
  saved.world.intimacy = { stage: 'act' };
  assert.equal('intimacy' in importState(saved).world, false);
});
