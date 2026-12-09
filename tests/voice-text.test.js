import test from 'node:test';
import assert from 'node:assert/strict';
import { stripVoiceEffects } from '../src/core/voice-text.js';
import { generateCardSections } from '../src/integration/card-generate.js';

test('what a voice does to listeners is cut, the sound stays', () => {
  const cases = [
    ['Голос низкий, с хрипотцой, и этот голос заставляет прислушиваться и наклоняться ближе.', 'Голос низкий, с хрипотцой.'],
    ['Говорит тихо и неторопливо, из-за чего хочется придвинуться ближе. Согласные смазывает.', 'Говорит тихо и неторопливо. Согласные смазывает.'],
    ['Тембр мягкий и тёплый. Он обволакивает и успокаивает.', 'Тембр мягкий и тёплый.'],
    ['- Бархатный низкий тембр, от которого бегут мурашки\n- Темп медленный', '- Бархатный низкий тембр.\n- Темп медленный'],
    ['Собеседники невольно замолкают, чтобы расслышать.', ''],
  ];
  for (const [from, to] of cases) assert.equal(stripVoiceEffects(from), to, from);
});

test('plain facts about speech and the character’s own lines are left alone', () => {
  for (const text of [
    'Когда злится, заставляет себя говорить тише.', 'Любит слушать других и редко перебивает.', 'Говорит: «Прислушайся, это заставит тебя замолчать».',
    'Голос высокий, звонкий; в гневе срывается.\n\nАкцент южный.',
  ]) assert.equal(stripVoiceEffects(text), text);
});

test('the voice section of a card comes out clean, other sections are not touched', async () => {
  const context = { generateRaw: async () => 'Голос низкий и ровный, заставляя собеседника наклоняться ближе.' };
  const out = await generateCardSections(context, { card: { name: 'А' }, origin: { mode: 'original' }, sections: [{ id: 'v', kind: 'voice', title: 'Voice', text: '' }, { id: 's', kind: 'skills', title: 'Skills', text: '' }] });
  const by = Object.fromEntries(out.results.map(item => [item.id, item.text]));
  assert.equal(by.v, 'Голос низкий и ровный.');
  assert.match(by.s, /наклоняться/);
});
