/** Подсказка первого чата: проверка ответов выключена. Появляется по слову, три ответа, не двоится. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { mountAutoHint } from '../src/integration/auto-hint.js';
import { DEFAULT_SETTINGS } from '../src/integration/settings.js';

const dom = new JSDOM('<!doctype html><html><body><div id="sheld"><div id="chat"></div></div></body></html>');
globalThis.document = dom.window.document;

test('the hint stands above the chat once, and its answers are told apart', () => {
  const told = [];
  const hint = mountAutoHint({ onEnable: () => told.push('enable'), onMore: () => told.push('more'), onDismiss: () => told.push('dismiss') });
  const strip = () => document.getElementById('ku-auto-hint');
  const press = label => [...strip().querySelectorAll('button')].find(button => button.textContent === label).click();

  hint.update(true);
  hint.update(true);
  assert.equal(document.querySelectorAll('#ku-auto-hint').length, 1);
  assert.equal(strip().nextElementSibling.id, 'chat');
  assert.match(strip().textContent, /Проверять ответы сами/);

  press('Где это настраивается');
  assert.ok(strip(), 'reading where it is set does not answer the hint');
  press('Включить');
  assert.equal(strip(), null);
  hint.update(true);
  press('Оставить выключенным');
  assert.deepEqual(told, ['more', 'enable', 'dismiss']);

  hint.update(true);
  hint.update(false);
  assert.equal(strip(), null);
});

test('the check of replies stays off from the start, and the hint is not yet answered', () => {
  assert.equal(DEFAULT_SETTINGS.autoAnalyze, false);
  assert.equal(DEFAULT_SETTINGS.autoHintSeen, false);
});
