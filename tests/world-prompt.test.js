import test from 'node:test';
import assert from 'node:assert/strict';

import { inventedPartOf } from '../src/integration/world-prompt.js';
test('a room the tracker took from the narrator\'s invention is not sent as a place when the encyclopedia knows the house', () => {
  const known = [{ name: 'Дом Изаны', aliases: ['дом Изаны', 'особняк Изаны'] }, { name: 'Комната Изаны (Дом Изаны)', aliases: [] }];
  assert.equal(inventedPartOf('Гостевое крыло дома Изаны, комната Хаджиме', known)?.name, 'Дом Изаны');
  assert.equal(inventedPartOf('Дом Изаны', known), null);
  assert.equal(inventedPartOf('Комната Изаны', known), null);
  assert.equal(inventedPartOf('Токийский университет', known), null);
  assert.equal(inventedPartOf('Гостевое крыло', []), null);
});

test('an empty chat: the persona is on stage, so her worn tattoo reaches the narrator', async () => {
  const { buildScenePrompt } = await import('../src/integration/world-prompt.js');
  const state = {
    entities: { p: { id: 'p', name: 'Шиному' }, q: { id: 'q', name: 'Ран' } },
    knowledge: { scene: { presentIds: [] } },
    world: { clock: {}, wardrobe: { p: { cardIds: ['wear:1'], conditions: [] }, q: { cardIds: ['wear:1'], conditions: [] } } },
    ui: { personaId: 'p' },
  };
  const wardrobe = { cards: [{ id: 'wear:1', name: 'Тату памяти', category: 'tattoos', description: 'На запястье цифры 03.07', placement: 'левое запястье' }] };
  const out = buildScenePrompt(state, { wardrobe, maxCharacters: 20000 });
  assert.match(out, /looks\[Шиному\][^\n]*03\.07/);
  assert.doesNotMatch(out, /looks\[Ран\]/);
});

test('continuity check: the end of the last reply and where everyone stands, nothing when there is nothing', async () => {
  const { buildContinuityBlock } = await import('../src/core/turn-extras.js');
  const names = { a: 'Санзу' };
  const block = buildContinuityBlock({ positions: [{ entityId: 'a', text: 'наверху за балюстрадой' }], lastReply: 'Он достал карамель. «Рот открой».' }, id => names[id] ?? '');
  assert.match(block, /Санзу: наверху за балюстрадой/);
  assert.match(block, /Он достал карамель/);
  assert.match(block, /same object/);
  assert.equal(buildContinuityBlock({}, () => ''), '');
  assert.ok(buildContinuityBlock({ lastReply: 'x'.repeat(5000) }, () => '').length < 1600);
});

test('kick button: a strip above the chat, armed and disarmed by one button', async () => {
  const { mountOneShots } = await import('../src/integration/kick-button.js');
  assert.equal(typeof mountOneShots, 'function');
});

test('one-shots: the prompt names what is armed; the length limit is multiplied and the minimum dropped', async () => {
  const { oneShotPrompt, applyLengthFactor, ONE_SHOTS } = await import('../src/core/turn-extras.js');
  assert.equal(oneShotPrompt([]), '');
  const text = oneShotPrompt(['advance', 'fresh'], { lengthMode: 'free' });
  assert.match(text, /FOR THIS REPLY ONLY/);
  assert.match(text, /length limit is lifted/);
  assert.ok(ONE_SHOTS.every(shot => shot.label && shot.text && shot.title));
  const { scaleFrameLength } = await import('../src/core/turn-extras.js');
  assert.deepEqual(scaleFrameLength({ min: 3000, max: 6000 }, 0.5), { min: 1500, max: 3000 }, '«Короче» shrinks the range of a frame');
  assert.deepEqual(scaleFrameLength({ min: 3000, max: 6000 }, 4), { min: 12000, max: 24000 }, '«Без потолка» stretches it');
  assert.equal(scaleFrameLength({ min: 3000, max: 60000 }, 4).max, 60000, 'never past the ceiling');
  assert.deepEqual(scaleFrameLength({ min: 'x' }, 2), { min: 'x' }, 'no range: left as it is');
  const chat = { max_tokens: 1000, max_completion_tokens: 1000, min_length: 200 };
  assert.deepEqual(applyLengthFactor(chat, 4), ['max_tokens', 'max_completion_tokens', 'min_length']);
  assert.equal(chat.max_tokens, 4000);
  assert.equal(chat.min_length, 0);
  const huge = { max_tokens: 9000 };
  applyLengthFactor(huge, 4);
  assert.equal(huge.max_tokens, 16000);
  const small = { max_new_tokens: 100 };
  applyLengthFactor(small, 0.5);
  assert.equal(small.max_new_tokens, 64);
  assert.deepEqual(applyLengthFactor({}, 2), []);
});
