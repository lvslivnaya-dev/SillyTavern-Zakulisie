import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { SKINS, normalizeSkin } from '../src/pud/core/skins.js';
import { PALETTES } from '../src/pud/core/palettes.js';
import { SKIN_ATTRIBUTE, startSkins } from '../src/pud/ui/skins.js';

const CSS = readFileSync(new URL('../style/pud.css', import.meta.url), 'utf8');

test('стили: у каждого своя палитра и своя форма в style/pud.css', () => {
  assert.equal(SKINS.length, 8);
  for (const skin of SKINS) {
    assert.ok(PALETTES.some(item => item.id === skin.palette), `${skin.id}: нет палитры ${skin.palette}`);
    assert.ok(CSS.includes(`body.pud-on[data-pud-skin="${skin.id}"] .ku-win`), `${skin.id}: нет формы окон`);
    assert.ok(CSS.includes(`[data-pud-skin="${skin.id}"]:not(.documentstyle):not(.waifuMode) #chat .mes .mes_block`), `${skin.id}: нет формы сообщений`);
  }
  assert.equal(normalizeSkin('нет такого'), '');
  assert.equal(normalizeSkin('deco'), 'deco');
});

test('вкладка стилей: выбор ставит атрибут и палитру, запоминается, откат снимает', () => {
  const { document } = new JSDOM('<!doctype html><body></body>').window;
  const tabs = {};
  const placed = [];
  const shared = {
    hub: { addTab: id => { const pane = document.createElement('div'); document.body.append(pane); tabs[id] = pane; return { pane, remove: () => pane.remove() }; } },
    visual: { palette: { set: value => placed.push(value.id) } },
  };
  const settings = { skin: '' };
  let saved = 0;
  const undo = startSkins(document, { settings, save: () => { saved++; }, shared });
  assert.equal(document.body.getAttribute(SKIN_ATTRIBUTE), null);
  assert.equal(tabs.skins.querySelectorAll('.pud-skin').length, SKINS.length + 1, 'восемь стилей и «Пудреница»');
  tabs.skins.querySelector('[data-skin="neon"]').click();
  assert.equal(settings.skin, 'neon');
  assert.equal(document.body.getAttribute(SKIN_ATTRIBUTE), 'neon');
  assert.deepEqual(placed, ['neon']);
  assert.equal(saved, 1);
  assert.equal(tabs.skins.querySelector('.pud-skin.on').dataset.skin, 'neon');
  tabs.skins.querySelector('[data-skin=""]').click();
  assert.equal(document.body.getAttribute(SKIN_ATTRIBUTE), null);
  assert.equal(settings.skin, '');
  shared.visual.skin.set({ id: 'frost' });
  assert.equal(document.body.getAttribute(SKIN_ATTRIBUTE), 'frost');
  undo();
  assert.equal(document.body.getAttribute(SKIN_ATTRIBUTE), null);
  assert.equal(shared.visual.skin, undefined);
});
