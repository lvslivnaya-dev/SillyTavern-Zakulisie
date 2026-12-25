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

test('a chapter closed by hand is offered to end by the scene size, not at the end of the chat', async () => {
  const { uncoveredSpan } = await import('../src/integration/chronicle-run.js');
  const chat = Array.from({ length: 40 }, (_, index) => ({ is_user: index % 2 === 0, mes: `m${index}`, extra: {} }));
  const span = uncoveredSpan(chat, null, { sceneEvery: 5, keepRecent: 6 });
  assert.equal(span.to, 39, 'the span itself is still the whole rest');
  assert.equal(span.next, 5, 'five messages, and it ends on a reply (#5 is a reply, #0 her post)');
  // the newest messages are never offered
  const short = uncoveredSpan(chat.slice(0, 8), null, { sceneEvery: 50, keepRecent: 6 });
  assert.equal(short.next, 1);
});

test('an arc is asked to be as long as what it is made of, not one small paragraph', async () => {
  const { mergeWordRange, buildMergeRequest } = await import('../src/integration/chronicle-run.js');
  const chapter = Array.from({ length: 1500 }, (_, index) => `слово${index}`).join(' ');
  const texts = [chapter, chapter, chapter, chapter];
  const [short, normal, long] = ['short', 'normal', 'long'].map(volume => mergeWordRange(texts, volume));
  assert.ok(short.high < normal.low && normal.high < long.high, 'the volume she chose decides the size');
  assert.ok(normal.low >= 1600 && normal.high > 2000, `the usual arc is a third of the chapters, no upper limit: ${JSON.stringify(normal)}`);
  assert.ok(long.high > 3500, 'a long arc is not cut at some small number');
  assert.match(buildMergeRequest(1, texts, { volume: 'short' })[1].content, /of 7\d\d–1\d\d\d words/);
  assert.deepEqual(mergeWordRange(['коротко', 'тоже коротко']), { low: 120, high: 260 }, 'short ones keep the old size');
  assert.match(buildMergeRequest(1, [chapter, chapter])[1].content, /several paragraphs/);
});
