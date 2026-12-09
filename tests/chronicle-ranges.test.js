import test from 'node:test';
import assert from 'node:assert/strict';
import { CHRONICLE_MARKER } from '../src/core/index.js';
import { summaryRanges } from '../src/integration/chronicle-run.js';

const msg = marker => ({ mes: 'x', extra: marker ? { [CHRONICLE_MARKER]: marker } : {} });

test('a scene shows its first and last message, a chapter takes those of its parts', () => {
  const chat = [msg('a'), msg('a'), msg('a'), msg('b'), msg('b'), msg(null), msg('c')];
  const chronicle = { summaries: [
    { id: 'a', level: 0, parentId: 'ch' }, { id: 'b', level: 0, parentId: 'ch' }, { id: 'c', level: 0 },
    { id: 'ch', level: 1, childIds: ['a', 'b'] },
  ] };
  assert.deepEqual(summaryRanges(chat, chronicle), { a: { from: 0, to: 2 }, b: { from: 3, to: 4 }, c: { from: 6, to: 6 }, ch: { from: 0, to: 4 } });
});

test('a scene whose messages are gone has no range', () => {
  assert.deepEqual(summaryRanges([msg(null)], { summaries: [{ id: 'a', level: 0 }] }), {});
});
