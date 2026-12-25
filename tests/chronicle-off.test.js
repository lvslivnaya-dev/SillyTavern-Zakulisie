import test from 'node:test';
import assert from 'node:assert/strict';
import { addScene, emptyChronicle, buildChroniclePrompt, setSummaryOff } from '../src/core/index.js';

test('a chapter switched off is not sent to the model, and comes back when switched on', () => {
  let chronicle = emptyChronicle();
  chronicle = addScene(chronicle, { id: 'a', text: 'Первая сцена про ТЦ.', messageCount: 4 });
  chronicle = addScene(chronicle, { id: 'b', text: 'Вторая сцена про ужин.', messageCount: 4 });
  assert.match(buildChroniclePrompt(chronicle), /ТЦ/);
  const off = setSummaryOff(chronicle, 'a', true);
  const prompt = buildChroniclePrompt(off);
  assert.doesNotMatch(prompt, /ТЦ/);
  assert.match(prompt, /ужин/);
  assert.match(buildChroniclePrompt(setSummaryOff(off, 'a', false)), /ТЦ/);
});
