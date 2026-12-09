/** Узор на верхнем крае окон: настройки, переменные для окон и вкладка. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { ORNAMENT_LIMITS, ornamentVars, normalizeOrnament } from '../src/pud/core/ornament.js';
import { migrateSettings } from '../src/pud/core/settings.js';
import { startHub } from '../src/pud/ui/hub.js';
import { startOrnament } from '../src/pud/ui/ornament.js';

const PNG = 'data:image/png;base64,AAAA';

test('узор: по умолчанию включены веточки с цветком в цветах палитры, выключенный не оставляет переменных', () => {
  const on = ornamentVars(migrateSettings({}).ornament);
  assert.equal(on['--zk-orn-content'], '""');
  for (const name of ['--zk-orn-mask', '--zk-orn-flower-mask']) {
    const file = new URL(on[name].slice(5, -2));
    assert.equal(readFileSync(file).subarray(1, 4).toString(), 'PNG', 'the picture of the ornament is there');
  }
  assert.ok(Object.values(ornamentVars({ on: false })).every(value => value === null));
});

test('узор: своя картинка как есть или цветом палитры; чужое и тяжёлое отбрасывается', () => {
  const plain = ornamentVars({ image: PNG });
  assert.equal(plain['--zk-orn-mask'], 'none');
  assert.ok(plain['--zk-orn-fill'].includes(PNG));
  assert.equal(plain['--zk-orn-flower-content'], null);
  const tinted = ornamentVars({ image: PNG, tint: true });
  assert.ok(tinted['--zk-orn-mask'].includes(PNG));
  assert.equal(tinted['--zk-orn-fill'], null);
  assert.equal(normalizeOrnament({ image: 'https://example.com/a.png' }).image, '');
  assert.equal(normalizeOrnament({ image: `data:image/png;base64,${'A'.repeat(ORNAMENT_LIMITS.image)}` }).image, '');
});

test('узор: вкладка в настройках выключает его и убирает всё за собой', () => {
  const { document } = new JSDOM('<!doctype html><body><div id="top-settings-holder"></div></body>', { pretendToBeVisual: true }).window;
  const settings = migrateSettings({});
  const shared = {};
  const stopHub = startHub(document, { settings, save() {}, stopAll() {}, shared });
  let saved = 0;
  const stop = startOrnament(document, { settings, save: () => { saved += 1; }, hub: shared.hub });
  const root = document.documentElement.style;
  assert.equal(root.getPropertyValue('--zk-orn-content'), '""');
  const box = document.querySelector('[data-orn="on"]');
  box.checked = false;
  box.dispatchEvent(new document.defaultView.Event('change', { bubbles: true }));
  assert.equal(settings.ornament.on, false);
  assert.equal(saved, 1);
  assert.equal(root.getPropertyValue('--zk-orn-content'), '');
  stop();
  stopHub();
});

test('узор: его рисуют окна Закулисья, окно студии и окошко ассистента', () => {
  const css = readFileSync(new URL('../style/pud.css', import.meta.url), 'utf8');
  for (const selector of ['.pud-win::before', '.pud-msgr::before', '.pud-pentry-card::before']) assert.ok(css.includes(selector), selector);
  assert.ok(readFileSync(new URL('../src/ui/studio.js', import.meta.url), 'utf8').includes('.backdrop.floating .studio::before'));
});
