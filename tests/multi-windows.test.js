/** Окна Закулисья: у каждой кнопки своё плавающее окно, они не закрывают друг друга, кнопки подсвечиваются. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body><div id="extensions_settings"></div><div id="extensions_settings2"></div><div id="top-settings-holder"><div id="persona-management-button"></div></div><div id="chat"></div><div id="form_sheld"><div id="send_form"></div></div></body></html>', { pretendToBeVisual: true, url: 'http://localhost/' });
globalThis.window = dom.window; globalThis.document = dom.window.document;
for (const name of Object.getOwnPropertyNames(dom.window)) { if (/^[A-Z]/.test(name) && typeof dom.window[name] === 'function') { try { globalThis[name] = dom.window[name]; } catch {} } }
globalThis.requestAnimationFrame = cb => setTimeout(cb, 0);
globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);

const noop = new Proxy(function () {}, { get: (t, k) => (k === 'then' ? undefined : noop), apply: () => undefined });
const base = {
  extensionSettings: { disabledExtensions: [], pudrenitsa: { enabled: false }, kulisy: { studioMulti: true, studio: { mode: 'dock', open: true } } },
  chat: [], chatMetadata: {}, characters: [], groups: [], name1: 'User', name2: 'Bot',
  eventSource: { on() {}, once() {}, removeListener() {}, makeLast() {}, makeFirst() {} },
  eventTypes: new Proxy({}, { get: (t, k) => String(k) }),
  getCurrentChatId: () => 'chat1', saveSettingsDebounced() {}, getRequestHeaders: () => ({}),
  setExtensionPrompt() {}, mainApi: 'openai', getTokenCountAsync: async () => 0, getWorldInfoNames: () => [], powerUserSettings: { personas: {} },
  extensionPrompts: {}, saveChat: async () => {}, saveMetadata: async () => {},
};
const context = new Proxy(base, { get: (t, k) => (k in t ? t[k] : noop) });
globalThis.SillyTavern = { getContext: () => context };

const press = id => document.querySelector(`.ku-winbtn[data-window="${id}"] .drawer-icon`).click();
const lit = () => [...document.querySelectorAll('.ku-winbtn')].filter(node => node.querySelector('.openIcon')).map(node => node.dataset.window);
/** The titles of the floating windows that are open now. */
const floating = () => [...document.querySelectorAll('.kulisy-studio-host')]
  .filter(host => host.shadowRoot.querySelector('.backdrop.floating') && !host.shadowRoot.querySelector('.backdrop').hidden)
  .map(host => host.shadowRoot.querySelector('.brand strong')?.textContent).sort();

test('windows float; the old «panels beside the chat» settings are ignored', async () => {
  const module = await import('../index.js');
  const controller = await module.init();
  try {
    assert.deepEqual(floating(), [], 'nothing opens by itself after a reload');
    press('scene');
    assert.deepEqual(lit(), ['scene']);
    press('wardrobe');
    assert.deepEqual(lit().sort(), ['scene', 'wardrobe'], 'a second window does not close the first');
    press('quests');
    assert.deepEqual(floating(), ['Гардероб', 'Квесты', 'Сцена']);
    press('scene');
    assert.deepEqual(lit().sort(), ['quests', 'wardrobe'], 'a second press on a button closes its own window only');
    press('scene');
    assert.deepEqual(floating(), ['Гардероб', 'Квесты', 'Сцена'], 'and it opens again');
  } finally { controller.destroy(); }
});
