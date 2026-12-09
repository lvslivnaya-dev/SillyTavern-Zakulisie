import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOOK_BLOCKS, cleanModelText, describePrompt, lookMemory, lookSettings, putLookBlock, readLookBlock, removeLookBlock, translatePrompt,
} from '../src/pud/core/persona-look.js';
import { forgetPersona } from '../src/pud/core/personas.js';
import { migrateSettings } from '../src/pud/core/settings.js';

test('запрос на описание: только постоянное, пожелания главнее картинки, голос по желанию и без словечек', () => {
  const plain = describePrompt({});
  assert.match(plain, /PERMANENT APPEARANCE/);
  assert.match(plain, /Leave out everything that changes: clothes/);
  assert.match(plain, /in Russian/);
  assert.doesNotMatch(plain, /VOICE/);
  assert.doesNotMatch(plain, /wishes/);
  const full = describePrompt({ wishes: 'рост 156, веснушки', voice: true, voiceWishes: 'низкий голос', name: 'Судзу' });
  assert.match(full, /The user's wishes about the appearance\. They are facts[^\n]*:\nрост 156, веснушки/);
  assert.match(full, /how the voice SOUNDS/);
  assert.match(full, /do NOT give catchphrases[^.]*example lines or quotes/);
  assert.match(full, /wishes about the voice:\nнизкий голос/);
  assert.match(full, /«Судзу»/);
  assert.match(full, /win over the picture/);
  assert.doesNotMatch(describePrompt({ voice: false, voiceWishes: 'тихий' }), /тихий/, 'пожелания к голосу без голоса не идут');
});

test('перевод: факты сохраняются, текст компактный, имена латиницей', () => {
  const prompt = translatePrompt('Невысокая, с веснушками.');
  assert.match(prompt, /from Russian into English/);
  assert.match(prompt, /fewest words that lose nothing/);
  assert.match(prompt, /Hepburn/);
  assert.match(prompt, /Невысокая, с веснушками\.$/);
});

test('ответ модели очищается: размышления, ограждения кода, вступления, кавычки', () => {
  assert.equal(cleanModelText('<think>ну…</think>\n\nНевысокая, с веснушками.'), 'Невысокая, с веснушками.');
  assert.equal(cleanModelText('```\nНевысокая.\n```'), 'Невысокая.');
  assert.equal(cleanModelText('Вот описание:\n\nНевысокая.'), 'Невысокая.');
  assert.equal(cleanModelText('Here is the translation:\n\nShe is short.'), 'She is short.');
  assert.equal(cleanModelText('«Невысокая.»'), 'Невысокая.');
  assert.equal(cleanModelText(null), '');
});

test('блок внешности: добавляется в конец, заменяется на месте на любом языке, убирается, остальное не трогает', () => {
  const base = 'Дерзкая и тихая.\n\nРаботает в баре.';
  const first = putLookBlock(base, 'Short, freckled.', 'en');
  assert.equal(first, `${base}\n\n[Appearance]\nShort, freckled.\n[/Appearance]`);
  assert.equal(readLookBlock(first), 'Short, freckled.');
  // повторно: заменяется, а не дублируется
  const again = putLookBlock(first, 'Short, fanged.', 'en');
  assert.equal(again.match(/\[Appearance\]/g).length, 1);
  assert.match(again, /Short, fanged\./);
  // русский блок заменяет английский (на месте), хвост остаётся
  const mixed = `Начало.\n\n${LOOK_BLOCKS.en.open}\nOld.\n${LOOK_BLOCKS.en.close}\n\nКонец.`;
  const ru = putLookBlock(mixed, 'Невысокая.', 'ru');
  assert.equal(ru, 'Начало.\n\n[Внешность]\nНевысокая.\n[/Внешность]\n\nКонец.');
  assert.equal(readLookBlock(ru), 'Невысокая.');
  // лишние копии убираются
  const doubled = `${first}\n\n[Внешность]\nСтарая.\n[/Внешность]`;
  const one = putLookBlock(doubled, 'New.', 'en');
  assert.equal((one.match(/\[Appearance\]|\[Внешность\]/g) ?? []).length, 1);
  assert.equal(removeLookBlock(first), base);
  assert.equal(removeLookBlock(base), base);
  assert.equal(putLookBlock('', 'Text.', 'en'), '[Appearance]\nText.\n[/Appearance]');
  assert.equal(readLookBlock('нет блока'), '');
});
