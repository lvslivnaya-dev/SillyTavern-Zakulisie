import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHRONICLE_MARKER, addScene, auditChronicle, buildChroniclePrompt, emptyChronicle, freshView, mergeSummaries,
  normalizeChronicle, setChronicleMode,
} from '../src/core/chronicle.js';
import { fingerprintTexts, hideSummarized, sceneMessages, summarizedMarks } from '../src/integration/chronicle-run.js';

/** A chat of `count` messages; the scenes cover the given ranges (inclusive), and their fingerprints match the texts. */
function story(ranges, count = 12) {
  const chat = Array.from({ length: count }, (_, index) => ({ mes: `сообщение ${index}`, is_user: index % 2 === 0, extra: {} }));
  let chronicle = emptyChronicle();
  ranges.forEach(([from, to], number) => {
    const id = `scene:${number}`;
    const texts = [];
    for (let index = from; index <= to; index += 1) { chat[index].extra[CHRONICLE_MARKER] = id; texts.push(chat[index].mes); }
    chronicle = addScene(chronicle, { id, text: `Сводка ${number}`, messageCount: texts.length, fingerprint: fingerprintTexts(texts) });
  });
  return { chat, chronicle };
}
const audit = (chronicle, chat) => auditChronicle(chronicle, id => sceneMessages(chat, id).map(index => String(chat[index].mes)), fingerprintTexts);

test('an edited message makes its scene stale; nothing else changes', () => {
  const { chat, chronicle } = story([[0, 3], [4, 7]]);
  chat[5].mes = 'другой текст';
  const result = audit(chronicle, chat);
  assert.deepEqual(result.stale, ['scene:1']);
  assert.equal(result.chronicle.summaries.find(item => item.id === 'scene:1').stale, true);
  assert.equal(result.chronicle.summaries.find(item => item.id === 'scene:0').stale, undefined);
});

test('a deleted message of a scene makes it stale; a scene with no messages left is removed', () => {
  const { chat, chronicle } = story([[0, 3], [4, 7]]);
  const fewer = chat.filter((_, index) => index !== 2 && !(index >= 4 && index <= 7));
  const result = audit(chronicle, fewer);
  assert.deepEqual(result.stale, ['scene:0']);
  assert.deepEqual(result.removed, ['scene:1']);
  assert.equal(result.chronicle.summaries.some(item => item.id === 'scene:1'), false);
});

test('a swipe that dropped the marker counts as a change too', () => {
  const { chat, chronicle } = story([[0, 3]]);
  delete chat[3].extra[CHRONICLE_MARKER];
  assert.deepEqual(audit(chronicle, chat).stale, ['scene:0']);
});

test('the chapter above a stale scene is stale; the model gets the fresh parts, not the old chapter', () => {
  const { chat, chronicle: scenes } = story([[0, 3], [4, 7], [8, 11]]);
  const chronicle = mergeSummaries(scenes, ['scene:0', 'scene:1', 'scene:2'], { id: 'chapter:a', text: 'Старая глава' });
  chat[5].mes = 'правка';
  const { chronicle: audited } = audit(chronicle, chat);
  assert.equal(audited.summaries.find(item => item.id === 'chapter:a').stale, true);
  const prompt = buildChroniclePrompt(audited, { maxCharacters: 5000 });
  assert.doesNotMatch(prompt, /Старая глава/);
  assert.match(prompt, /Сводка 0/);
  assert.doesNotMatch(prompt, /Сводка 1/);
  assert.match(prompt, /Сводка 2/);
  assert.equal(freshView(audited).summaries.some(item => item.id === 'chapter:a'), false);
});

test('a stale scene hides nothing: its messages go to the model as they are', () => {
  const { chat, chronicle } = story([[0, 3], [4, 7]]);
  chat[1].mes = 'правка';
  const { chronicle: audited } = audit(chronicle, chat);
  const prompt = chat.map(message => ({ ...message }));
  assert.equal(hideSummarized(prompt, audited), 4);
  assert.deepEqual(prompt.slice(0, 4).map(message => message.mes), ['сообщение 0', 'правка', 'сообщение 2', 'сообщение 3']);
  assert.deepEqual(summarizedMarks(chat, audited).map(mark => mark.messageIndex), [4, 5, 6, 7]);
});

test('the mode is kept per chat, by hand by default (since 2026-12-17)', () => {
  assert.equal(normalizeChronicle({ summaries: [] }).mode, 'manual');
  assert.equal(normalizeChronicle(setChronicleMode(emptyChronicle(), 'auto')).mode, 'auto');
  assert.throws(() => setChronicleMode(emptyChronicle(), 'сам'));
});

test('a long summary is not cut at 3000 characters any more', () => {
  const text = 'а'.repeat(9000);
  const chronicle = addScene(emptyChronicle(), { id: 'scene:x', text, messageCount: 1 });
  assert.equal(chronicle.summaries[0].text.length, 9000);
  const huge = addScene(emptyChronicle(), { id: 'scene:y', text: 'б'.repeat(30000), messageCount: 1 });
  assert.equal(huge.summaries[0].text.length, 30000, 'nothing of a summary is cut');
});

test('manual mode: numbers → the list → the summary → «Принять»; nothing is hidden before, events come from the list', async () => {
  const { createChronicleRunner } = await import('../src/integration/chronicle-actions.js');
  const chat = Array.from({ length: 8 }, (_, index) => ({ mes: index === 3 ? 'Мочи оскорбил Ришу' : `сообщение ${index}`, is_user: index % 2 === 0, name: index % 2 ? 'Рассказчик' : 'Риша', extra: {} }));
  let chronicle = setChronicleMode(emptyChronicle(), 'manual');
  const scenes = [];
  const calls = [];
  const context = {
    async generateRaw({ prompt }) {
      const text = prompt[1].content;
      calls.push(text);
      if (/List EVERYTHING/.test(text)) return JSON.stringify({ items: [{ text: 'Мочи оскорбил Ришу.', present: ['Мочи', 'Риша'] }, { text: 'Майки объявил её элитой.', present: ['Майки'] }] });
      return 'Мочи оскорбил Ришу, а Майки объявил её элитой Бонтена при всех.';
    },
  };
  const runner = createChronicleRunner({
    settings: () => ({ chronicle: { enabled: true } }), saveSettings() {}, chronicle: () => chronicle, save: async next => { chronicle = next; },
    chat: () => chat, saveChat: async () => {}, context: () => context, persona: () => 'Риша', cast: () => ['Мочи', 'Майки', 'Риша'],
    isGenerating: () => false, waitForGeneration: async () => {}, chatKey: () => 'chat', confirm: async () => true,
    refresh() {}, notify() {}, log() {}, onScene: async payload => { scenes.push(payload); },
  });
  // auto runs do nothing in the manual mode
  assert.deepEqual(await runner.run(), { scenes: 0, merges: 0 });
  const { span } = runner.callbacks.onChronicleDraftGet();
  assert.deepEqual([span.from, span.to, span.count], [0, 7, 8]);
  const draft = await runner.callbacks.onChronicleDraftLines({ from: 2, to: 5 });
  assert.deepEqual(draft.indices, [2, 3, 4, 5]);
  assert.match(calls[0], /\[#2\] Риша \(персонаж пользователя\)/, 'her posts go to the model, marked as hers');
  assert.equal(chat[3].extra[CHRONICLE_MARKER], undefined, 'nothing hidden before «Принять»');
  draft.items[1].on = false;
  const written = await runner.callbacks.onChronicleDraftSummary({ items: draft.items, volume: 'long' });
  assert.match(written.text, /элитой/);
  assert.doesNotMatch(calls.at(-1), /Майки объявил её элитой\.\n/, 'an unticked item is not asked for');
  const id = await runner.callbacks.onChronicleDraftAccept({ text: written.text, items: draft.items });
  assert.equal(chat[3].extra[CHRONICLE_MARKER], id);
  assert.equal(chat[1].extra[CHRONICLE_MARKER], undefined);
  assert.equal(scenes[0].sceneId, id);
  assert.equal(chronicle.summaries[0].items.length, 2);
  await assert.rejects(runner.callbacks.onChronicleDraftLines({ from: 4, to: 6 }), /#4 уже записано/);
});

test('a scene text she saved by hand takes the chat as it is: the next check does not call it out of date again', async () => {
  const { createChronicleRunner } = await import('../src/integration/chronicle-actions.js');
  const { chat, chronicle: first } = story([[0, 3]]);
  let chronicle = first;
  chat[2].mes = 'свайпнутый вариант';
  chat.splice(1, 1); // one message less than the scene remembers
  chat.forEach((message, index) => { if (index < 3) message.extra[CHRONICLE_MARKER] = 'scene:0'; });
  chronicle = auditChronicle(chronicle, id => sceneMessages(chat, id).map(index => String(chat[index].mes)), fingerprintTexts).chronicle;
  assert.equal(chronicle.summaries[0].stale, true);
  const runner = createChronicleRunner({
    settings: () => ({ chronicle: { enabled: true } }), saveSettings() {}, chronicle: () => chronicle, save: async next => { chronicle = next; },
    chat: () => chat, saveChat: async () => {}, context: () => ({}), persona: () => '', cast: () => [],
    isGenerating: () => false, waitForGeneration: async () => {}, chatKey: () => 'chat', confirm: async () => true,
    refresh() {}, notify() {}, log() {}, onScene: async () => {},
  });
  await runner.callbacks.onChronicleMeta({ id: 'scene:0', text: 'Новая сводка по новому тексту' });
  assert.equal(chronicle.summaries[0].stale, undefined);
  assert.equal(chronicle.summaries[0].messageCount, 3);
  const again = audit(chronicle, chat);
  assert.deepEqual(again.stale, []);
});
