import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MODEL_PRESETS, allowPresetRegex, checkPresetFile } from '../src/pud/core/model-presets.js';

const read = file => JSON.parse(readFileSync(new URL(`../presets/${file}`, import.meta.url), 'utf8'));

test('пресеты модели: файлы на месте, регексы внутри, чужих настроек подключения нет', () => {
  assert.deepEqual(MODEL_PRESETS.map(item => item.id), ['flash', 'deepseek']);
  for (const item of MODEL_PRESETS) {
    const data = checkPresetFile(read(item.file));
    assert.equal(data.extensions.regex_scripts.length, item.regexes, `${item.id}: число регексов в подсказке совпадает с файлом`);
    assert.ok(data.extensions.regex_scripts.every(script => String(script.scriptName).startsWith('Закулисье')), item.id);
    for (const key of Object.keys(data)) assert.doesNotMatch(key, /(_model$|^chat_completion_source$|url|proxy|endpoint|api_key|secret)/i, `${item.id}: в пресете осталось «${key}»`);
    assert.doesNotMatch(JSON.stringify(data), /https?:\/\/(?!127\.0\.0\.1)[\w.-]+\.(com|net|ru|io)\/v1/i, `${item.id}: адрес провайдера`);
  }
});

test('пресет без промптов — понятная ошибка', () => {
  assert.throws(() => checkPresetFile({}), /повреждён/);
  assert.throws(() => checkPresetFile(null), /повреждён/);
});

test('регексы пресета разрешаются один раз', () => {
  const settings = {};
  assert.equal(allowPresetRegex(settings, 'openai', 'Закулисье Флешка'), true);
  assert.equal(allowPresetRegex(settings, 'openai', 'Закулисье Флешка'), false);
  assert.deepEqual(settings.preset_allowed_regex.openai, ['Закулисье Флешка']);
  const odd = { preset_allowed_regex: { openai: 'мусор' } };
  assert.equal(allowPresetRegex(odd, 'openai', 'X'), true);
  assert.deepEqual(odd.preset_allowed_regex.openai, ['X']);
});
