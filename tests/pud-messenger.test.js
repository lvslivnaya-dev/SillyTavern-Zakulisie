/** Мессенджер ассистента и вкладка «Ассистенты» (заглушка bridge): чат отправляет, плашка «Вывод» отвечает Да/Нет/Ещё не всё, настройки меняют ассистента. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { startMessenger, MESSENGER_BUTTON_ID, MESSENGER_ID } from '../src/pud/ui/messenger.js';
import { startAssistants } from '../src/pud/ui/assistants.js';
import { resolveAssistant, normalizeGmSettings, normalizeGm } from '../src/core/gm-assistant.js';

function fakeBridge() {
  let gm = normalizeGm({ messages: [], conclusions: [{ id: 'c1', text: 'Be gentle.', on: true }], proposal: null });
  let settings = normalizeGmSettings({});
  const busy = false;
  const listeners = new Set();
  const calls = [];
  const view = () => ({ ...gm, busy, name: resolveAssistant(settings).name, assistant: resolveAssistant(settings), settings, profiles: [{ id: 'p1', name: 'Быстрый' }], defaultPrompt: 'встроенный' });
  const emit = () => { for (const listener of listeners) listener(view()); };
  return {
    calls,
    set(next) { gm = normalizeGm({ ...gm, ...next }); emit(); },
    assistant: {
      view,
      subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
      send: async text => { calls.push(['send', text]); gm = normalizeGm({ ...gm, messages: [...gm.messages, { role: 'user', text }] }); emit(); },
      answer: async answer => { calls.push(['answer', answer]); gm = { ...gm, proposal: null }; emit(); },
      conclusion: async payload => { calls.push(['conclusion', payload]); emit(); },
      clear: async () => { calls.push(['clear']); emit(); },
      saveSettings: async patch => { calls.push(['settings', patch]); settings = normalizeGmSettings({ ...settings, ...patch }); emit(); },
    },
  };
}

function tavern() {
  return new JSDOM('<!doctype html><body class="pud-on"><div id="form_sheld"><div id="send_form"></div></div></body>', { pretendToBeVisual: true, url: 'http://localhost/' });
}

test('мессенджер: кнопка открывает чат, сообщение уходит ассистенту, плашка «Вывод» отвечает, свернуть закрывает', async () => {
  const dom = tavern();
  const { document } = dom.window;
  const bridge = fakeBridge();
  const opened = [];
  const shared = { hub: { open: tab => opened.push(tab) } };
  const undo = startMessenger(document, { bridge, shared });
  const button = document.getElementById(MESSENGER_BUTTON_ID);
  const win = document.getElementById(MESSENGER_ID);
  assert.ok(button && win);
  assert.ok(win.hidden, 'по умолчанию свёрнут');
  assert.match(button.querySelector('img').src, /siesta\/avatar\.webp$/, 'лицо Сиесты');

  button.click();
  assert.ok(!win.hidden);
  assert.equal(win.querySelector('.pud-msgr-name').textContent, 'Сиеста');
  assert.match(win.querySelector('.pud-msgr-hint').textContent, /писать «OOC» не нужно/);

  const input = win.querySelector('.pud-msgr-input');
  input.value = 'Привет';
  input.dispatchEvent(new dom.window.Event('input'));
  win.querySelector('.pud-msgr-send').click();
  assert.deepEqual(bridge.calls.at(-1), ['send', 'Привет']);
  assert.equal(input.value, '');
  await Promise.resolve();
  assert.equal(win.querySelector('.pud-msgr-msg.user span').textContent, 'Привет');

  // Enter отправляет, Shift+Enter нет
  input.value = 'Ещё одно';
  input.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true }));
  assert.equal(bridge.calls.filter(call => call[0] === 'send').length, 1);
  input.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  assert.equal(bridge.calls.filter(call => call[0] === 'send').length, 2);

  bridge.set({ proposal: 'Ran is gentler.' });
  assert.match(win.querySelector('.pud-msgr-plaque').textContent, /Ran is gentler\./);
  [...win.querySelectorAll('.pud-msgr-plaque button')].find(item => item.textContent === 'Ещё не всё').click();
  assert.deepEqual(bridge.calls.at(-1), ['answer', 'more']);
  await Promise.resolve();
  assert.equal(win.querySelector('.pud-msgr-plaque'), null);

  // договорённости: список, выключатель
  win.querySelector('[data-act="notes"]').click();
  assert.match(win.querySelector('.pud-msgr-notes-body').textContent, /Be gentle\./);
  const toggle = win.querySelector('[data-toggle="c1"]');
  toggle.checked = false;
  toggle.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  assert.deepEqual(bridge.calls.at(-1), ['conclusion', { id: 'c1', op: 'toggle' }]);

  win.querySelector('[data-act="settings"]').click();
  assert.deepEqual(opened, ['assistants'], 'шестерёнка ведёт в настройки ассистентов');

  win.querySelector('[data-act="min"]').click();
  assert.ok(win.hidden);
  // ответ пришёл, пока чат свёрнут: на кнопке точка
  bridge.set({ messages: [...bridge.assistant.view().messages, { role: 'assistant', text: 'Ответ' }] });
  assert.ok(!button.querySelector('.pud-msgr-dot').hidden, 'непрочитанное');
  button.click();
  assert.ok(button.querySelector('.pud-msgr-dot').hidden);

  undo();
  assert.equal(document.getElementById(MESSENGER_BUTTON_ID), null);
  assert.equal(document.getElementById(MESSENGER_ID), null);
});

test('вкладка «Сиеста»: обращения, пол, карточка автора, журнал, API', async () => {
  const dom = tavern();
  const { document } = dom.window;
  const bridge = fakeBridge();
  const pane = document.createElement('section');
  document.body.append(pane);
  let removed = 0;
  let title = '';
  const undo = startAssistants(document, { bridge, shared: {}, hub: { addTab: (id, name) => { title = name; return { pane, remove: () => { removed += 1; } }; } } });
  assert.equal(title, 'Сиеста');
  assert.equal(pane.querySelectorAll('.pud-asst').length, 0, 'выбора ассистентов больше нет');
  assert.equal(pane.querySelector('[data-add-own]'), null, 'добавить своего нельзя');

  const addresses = pane.querySelector('[data-field="addresses"]');
  addresses.value = 'босс, шеф';
  addresses.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  assert.deepEqual(bridge.calls.at(-1), ['settings', { addresses: 'босс, шеф' }]);
  await Promise.resolve();
  assert.match(pane.querySelector('[data-field="addresses"]').value, /босс, шеф/);

  const card = pane.querySelector('[data-field="card"]');
  card.value = 'Любит медленный огонь.';
  card.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  assert.deepEqual(bridge.calls.at(-1), ['settings', { authorCard: 'Любит медленный огонь.' }]);

  const gender = pane.querySelector('[data-field="gender"]');
  gender.value = 'm';
  gender.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  assert.deepEqual(bridge.calls.at(-1), ['settings', { userGender: 'm' }]);

  const select = pane.querySelector('[data-field="profile"]');
  assert.ok([...select.options].some(option => option.value === 'p1'), 'профили подключений в списке');
  select.value = 'p1';
  select.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  assert.deepEqual(bridge.calls.at(-1), ['settings', { profileId: 'p1' }]);

  undo();
  assert.equal(removed, 1);
});

test('мессенджер: размер окна меняется за уголок, запоминается и применяется при открытии; двойной щелчок сбрасывает', () => {
  const dom = tavern();
  const { document } = dom.window;
  Object.defineProperty(dom.window, 'innerWidth', { value: 1400, configurable: true });
  Object.defineProperty(dom.window, 'innerHeight', { value: 900, configurable: true });
  const settings = { messengerSize: { width: 520, height: 640 } };
  let saved = 0;
  const undo = startMessenger(document, { bridge: fakeBridge(), shared: {}, settings, save: () => { saved += 1; } });
  const win = document.getElementById(MESSENGER_ID);
  document.getElementById(MESSENGER_BUTTON_ID).click();
  assert.equal(win.style.width, '520px', 'прежний размер применяется при открытии');
  assert.equal(win.style.height, '640px');
  const grip = win.querySelector('[data-grip]');
  assert.ok(grip);
  win.getBoundingClientRect = () => ({ left: 100, top: 50, width: 520, height: 640, right: 620, bottom: 690 });
  const fire = (type, x, y) => { const event = new dom.window.MouseEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true }); grip.dispatchEvent(event); };
  fire('pointerdown', 620, 690);
  fire('pointermove', 720, 790);
  assert.equal(win.style.width, '620px');
  assert.equal(win.style.height, '740px');
  fire('pointermove', 5000, 5000);
  assert.ok(Number.parseFloat(win.style.width) <= 1400 - 100 - 8, 'не больше экрана');
  fire('pointerup', 5000, 5000);
  assert.ok(settings.messengerSize.width >= 280 && saved >= 1, 'размер сохранён');
  fire('pointerdown', 0, 0);
  fire('pointermove', -900, -900);
  assert.equal(win.style.width, '280px', 'не меньше минимума');
  fire('pointerup', 0, 0);
  grip.dispatchEvent(new dom.window.MouseEvent('dblclick', { bubbles: true }));
  assert.equal('messengerSize' in settings, false, 'двойной щелчок сбрасывает размер');
  undo();
});
