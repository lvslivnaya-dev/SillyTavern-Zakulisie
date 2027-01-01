import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createTemplatesWindow } from '../src/integration/templates-window.js';
import { putTasteSet, renameTasteSet, tasteTemplate } from '../src/core/tastes.js';

const tick = () => new Promise(resolve => setTimeout(resolve, 0));
const press = text => [...document.querySelectorAll('.ku-tpl button')].find(button => button.textContent.includes(text));

test('the window makes and deletes a taste set', async () => {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost/' });
  globalThis.document = dom.window.document;
  let sets = [];
  const calls = [];
  const win = createTemplatesWindow({
    notify: () => {},
    call: async (op, payload) => {
      calls.push([op, payload]);
      if (op === 'onTemplatesView') return { sets };
      if (op === 'onTasteSetMake') { const template = tasteTemplate(payload.name, payload.items); if (!template) throw new Error('пусто'); sets = putTasteSet(sets, template); }
      if (op === 'onTaste' && payload.action === 'renameSet') sets = renameTasteSet(sets, payload.id, payload.name);
      if (op === 'onTaste' && payload.action === 'removeSet') sets = sets.filter(set => set.id !== payload.id);
      return undefined;
    },
  });
  win.open();
  await tick();
  const area = () => document.querySelector('.ku-tpl-make textarea');
  for (const text of ['когда держат за запястья', 'унижение']) {
    area().value = text;
    area().dispatchEvent(new dom.window.Event('input'));
    press('Добавить фетиш').click();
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
  assert.equal(cards[2].querySelector('.ku-tpl-card-count').textContent, '2 фетиша');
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

test('длинный фетиш, названный своим же текстом, показан один раз', async () => {
  const { namedByText } = await import('../src/core/tastes.js');
  const text = 'тащится от откровенных ласк в общественном месте, где могут легко заметить и застать врасплох';
  assert.ok(namedByText(tasteTemplate(text, [{ text }]).name, text));
  assert.ok(!namedByText('Риск', text), 'a short name of her own keeps both');
});
