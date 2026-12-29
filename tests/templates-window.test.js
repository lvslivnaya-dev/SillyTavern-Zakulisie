import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createTemplatesWindow } from '../src/integration/templates-window.js';
import { describeGroups, updateDice } from '../src/core/intimacy-dice.js';
import { putTasteSet, renameTasteSet, tasteTemplate } from '../src/core/tastes.js';

const tick = () => new Promise(resolve => setTimeout(resolve, 0));
const press = text => [...document.querySelectorAll('.ku-tpl button')].find(button => button.textContent.includes(text));

test('the window deletes and returns a ready dice variant, adds her own, makes and deletes a taste set', async () => {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost/' });
  globalThis.document = dom.window.document;
  let dice = {};
  let sets = [];
  const calls = [];
  const win = createTemplatesWindow({
    notify: () => {},
    call: async (op, payload) => {
      calls.push([op, payload]);
      if (op === 'onTemplatesView') return { groups: describeGroups(dice), sets };
      if (op === 'onDiceSettings') dice = updateDice(dice, payload.patch);
      if (op === 'onTasteSetMake') { const template = tasteTemplate(payload.name, payload.items); if (!template) throw new Error('пусто'); sets = putTasteSet(sets, template); }
      if (op === 'onTaste' && payload.action === 'renameSet') sets = renameTasteSet(sets, payload.id, payload.name);
      if (op === 'onTaste' && payload.action === 'removeSet') sets = sets.filter(set => set.id !== payload.id);
      return undefined;
    },
  });
  win.open('dice');
  await tick();
  const before = document.querySelectorAll('.ku-tpl-list .ku-tpl-row').length;
  assert.ok(before > 0);
  const firstText = document.querySelector('.ku-tpl-list .ku-tpl-text').textContent;
  press('🗑').click();
  await tick();
  assert.equal(document.querySelectorAll('.ku-tpl-list .ku-tpl-row').length, before - 1);
  press('Убранные готовые').click();
  await tick();
  assert.ok([...document.querySelectorAll('.ku-tpl-off .ku-tpl-text')].some(item => item.textContent === firstText));
  press('Вернуть').click();
  await tick();
  assert.equal(document.querySelectorAll('.ku-tpl-list .ku-tpl-row').length, before);

  const field = document.querySelector('.ku-tpl-add textarea');
  field.value = 'под дождём';
  field.dispatchEvent(new dom.window.Event('input'));
  press('Добавить').click();
  await tick();
  assert.ok([...document.querySelectorAll('.ku-tpl-text')].some(item => item.textContent === 'под дождём'));
  assert.ok([...document.querySelectorAll('.ku-tpl-row .ku-lg-badge')].some(item => item.textContent === 'своё'));

  document.querySelector('[data-tpl-tab="tastes"]').click();
  const area = () => document.querySelector('.ku-tpl-make textarea');
  for (const text of ['когда держат за запястья', 'унижение']) {
    area().value = text;
    area().dispatchEvent(new dom.window.Event('input'));
    press('Добавить вкус').click();
    await tick();
  }
  assert.equal(sets.length, 2);
  assert.equal(sets[0].items.length, 1);
  assert.equal(document.querySelectorAll('.ku-tpl-list input[type=checkbox]').length, 2);
  press('Создать набор').click();
  assert.equal(sets.length, 2, 'nothing ticked: nothing is made');
  for (const box of document.querySelectorAll('.ku-tpl-list input[type=checkbox]')) { box.checked = true; box.dispatchEvent(new dom.window.Event('change')); }
  press('Создать набор (2)').click();
  const name = document.querySelector('.ku-tpl-add textarea');
  name.value = 'Покорный';
  name.dispatchEvent(new dom.window.Event('input'));
  [...document.querySelectorAll('.ku-tpl button')].find(button => button.textContent === 'Создать').click();
  await tick();
  assert.equal(sets.length, 3);
  assert.equal(sets[2].name, 'Покорный');
  assert.deepEqual(sets[2].items.map(item => item.text), ['когда держат за запястья', 'унижение']);
  const cards = [...document.querySelectorAll('.ku-tpl-card')];
  assert.equal(cards.length, 3, 'every taste is a card of the same kind');
  assert.ok(cards.every(card => card.querySelector('.ku-tpl-card-main')), 'each card has its text');
  assert.equal(cards[2].querySelector('.ku-tpl-card-title').textContent, 'Покорный');
  assert.equal(cards[2].querySelector('.ku-tpl-card-count').textContent, '2 вкуса');
  cards[2].querySelector('.ku-tpl-card-main').click();
  assert.equal(document.querySelectorAll('.ku-tpl-sub').length, 2);

  // a short name for a taste that is named by its own long text
  document.querySelectorAll('.ku-tpl-card')[0].querySelector('.ku-tpl-card-top button').click();
  const rename = document.querySelector('.ku-tpl-rename');
  rename.value = 'Запястья';
  rename.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter' }));
  await tick();
  assert.equal(sets[0].name, 'Запястья');
  assert.equal(document.querySelectorAll('.ku-tpl-card')[0].querySelector('.ku-tpl-card-title').textContent, 'Запястья');
  assert.equal(document.querySelectorAll('.ku-tpl-card')[0].querySelector('.ku-tpl-card-body').textContent, 'когда держат за запястья');
  document.querySelectorAll('.ku-tpl-row .ku-lg-del')[2].click();
  await tick();
  assert.equal(sets.length, 2);
});
