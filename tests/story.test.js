import test from 'node:test';
import assert from 'node:assert/strict';
import { applyLength, normalizeLength, storyChars, trimStory } from '../src/core/story.js';
import { armCue, buildDirectionPrompt, presenceAfterReply, startGeneration } from '../src/core/direction.js';

test('the frame: reversed, one-sided and too narrow values are made workable', () => {
  assert.equal(normalizeLength(null), null);
  assert.equal(normalizeLength({ min: '', max: '' }), null);
  assert.deepEqual(normalizeLength({ min: '9 000', max: 6000 }), { min: 6000, max: 9000 });
  assert.deepEqual(normalizeLength({ max: 10000 }), { min: 7000, max: 10000 });
  assert.deepEqual(normalizeLength({ min: 8000, max: 8000 }), { min: 7200, max: 8000 });
});

test('a long story is cut at a paragraph inside the frame; blocks after it stay and are not counted', () => {
  const paragraph = letter => `${letter.repeat(98)}.`;
  const phone = '\n\n<phone chat="Ран">\n💬 Ран: привет\n</phone>';
  const text = `${['а', 'б', 'в', 'г'].map(paragraph).join('\n\n')}${phone}`;
  assert.equal(storyChars(text), 99 * 4 + 6);
  assert.equal(trimStory(text, { min: 100, max: 500 }), null);
  const cut = trimStory(text, { min: 150, max: 250 });
  assert.equal(cut, `${paragraph('а')}\n\n${paragraph('б')}${phone}`);
  assert.ok(storyChars(cut) <= 250);
  const one = 'Он ушёл. '.repeat(50).trim();
  const short = trimStory(one, { min: 50, max: 100 });
  assert.ok(storyChars(short) <= 100 && short.endsWith('.'));
});

test('the request: the preset length leaves, the frame is said last, tokens only go up', () => {
  const request = { max_tokens: 15000, messages: [{ role: 'system', content: 'правила\n<length>\n500–700 words\n</length>' }, { role: 'user', content: 'пост' }] };
  applyLength(request, { min: 20000, max: 30000 });
  assert.equal(request.messages[0].content, 'правила');
  assert.match(request.messages.at(-1).content, /between 20000 and 30000 characters/);
  assert.equal(request.max_tokens, 23000);
  applyLength(request, { min: 1000, max: 2000 }, { have: 400 });
  assert.equal(request.max_tokens, 23000);
  assert.match(request.messages.at(-1).content, /so far is 400 characters/);
});

test('a story cue keeps long texts and stages, replaces a new scene, and tells the model the order', () => {
  const long = `Пока Йозу спит.\n${'Очень долгая ночь. '.repeat(200)}`;
  let direction = armCue({ cues: [] }, { kind: 'scene', text: long });
  assert.ok(direction.cues[0].text.length > 3000, 'no limit on the frame');
  direction = armCue(direction, { kind: 'story', text: long, steps: ['Разговор на кухне', '  ', 'Звонок'], length: { min: 6000, max: 9000 }, castIds: ['ran'] }, ['ran']);
  assert.deepEqual(direction.cues.map(cue => cue.kind), ['story']);
  assert.deepEqual(direction.cues[0].steps, ['Разговор на кухне', 'Звонок']);
  const fired = startGeneration(direction, 'normal').direction;
  const prompt = buildDirectionPrompt({ entities: { ran: { name: 'Ран' } } }, fired);
  assert.match(prompt, /1\. Разговор на кухне\n {2}2\. Звонок/);
  assert.deepEqual(presenceAfterReply(fired).cast, ['ran']);
  assert.equal(startGeneration(fired, 'continue').direction.cues.length, 1);
  assert.equal(startGeneration(fired, 'normal').direction.cues.length, 0);
});
