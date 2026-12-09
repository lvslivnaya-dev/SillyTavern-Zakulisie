/** «Рассказ» inside the whole extension (a stub SillyTavern): the frame reaches the request, the reply is held to it. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body><div id="extensions_settings"></div><div id="extensions_settings2"></div><div id="top-settings-holder"><div id="persona-management-button"></div></div><div id="chat"></div><textarea id="send_textarea"></textarea></body></html>', { url: 'http://localhost/' });
globalThis.window = dom.window; globalThis.document = dom.window.document;
for (const name of Object.getOwnPropertyNames(dom.window)) { if (/^[A-Z]/.test(name) && typeof dom.window[name] === 'function') { try { globalThis[name] = dom.window[name]; } catch {} } }
globalThis.requestAnimationFrame = cb => setTimeout(cb, 0);
globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);

const { createDefaultState } = await import('../src/core/index.js');
const { armCue } = await import('../src/core/direction.js');

const state = createDefaultState();
state.ui = { ...state.ui, direction: armCue({ cues: [] }, { kind: 'story', steps: ['Кухня'], length: { min: 600, max: 900 } }) };

const listeners = new Map();
const generated = [];
const noop = new Proxy(function () {}, { get: (t, k) => (k === 'then' ? undefined : noop), apply: () => undefined });
const base = {
  extensionSettings: { disabledExtensions: [], pudrenitsa: { enabled: false }, kulisy: { autoAnalyze: false, chronicle: { enabled: false } } },
  chat: [{ mes: 'Пост.', is_user: true }],
  chatMetadata: { 'kulisy.v1': state }, characters: [], groups: [], name1: 'User', name2: 'Bot',
  eventSource: { on(name, handler) { listeners.set(name, [...(listeners.get(name) ?? []), handler]); }, once() {}, removeListener() {}, makeLast() {}, makeFirst() {} },
  eventTypes: new Proxy({}, { get: (t, k) => String(k) }),
  getCurrentChatId: () => 'chat1', saveSettingsDebounced() {}, getRequestHeaders: () => ({}),
  setExtensionPrompt() {}, mainApi: 'openai', getTokenCountAsync: async () => 0, getWorldInfoNames: () => [], powerUserSettings: { personas: {} },
  extensionPrompts: {}, saveChat: async () => {}, saveMetadata: async () => {}, updateMessageBlock() {},
  generate: async (...args) => { generated.push(args); },
};
const context = new Proxy(base, { get: (t, k) => (k in t ? t[k] : noop) });
globalThis.SillyTavern = { getContext: () => context };

const emit = async (name, ...args) => { for (const handler of listeners.get(name) ?? []) await handler(...args); };
const request = type => ({ type, model: 'google/gemini', max_tokens: 1000, messages: [{ role: 'system', content: '<length>500</length>' }, { role: 'user', content: 'пост' }] });

test('a story: its frame goes with the request, a long reply is cut, a short one is carried on', async () => {
  const module = await import('../index.js');
  const controller = await module.init();
  try {
    document.getElementById('send_textarea').value = '   ';
    await emit('GENERATION_STARTED', 'normal', {}, false);
    assert.equal(document.getElementById('send_textarea').value, '', 'spaces are no post');

    await globalThis.kulisyInterceptor(base.chat, 0, () => {}, 'normal');
    const quiet = request('quiet');
    await emit('CHAT_COMPLETION_SETTINGS_READY', quiet);
    assert.equal(quiet.max_tokens, 1000, 'the analyzers are not touched');
    const sent = request('normal');
    await emit('CHAT_COMPLETION_SETTINGS_READY', sent);
    assert.ok(sent.max_tokens > 1000);
    assert.match(sent.messages.map(item => item.content).join('\n'), /between 600 and 900 characters/);

    const long = Array.from({ length: 8 }, () => `${'Долгая ночь. '.repeat(20).trim()}`).join('\n\n');
    base.chat.push({ mes: long, is_user: false, swipes: [long], swipe_id: 0 });
    await emit('MESSAGE_RECEIVED', 1, 'normal');
    assert.ok(base.chat[1].mes.length <= 900 && base.chat[1].mes.length >= 600);
    assert.equal(base.chat[1].swipes[0], base.chat[1].mes);
    assert.equal(base.chat[1].extra.zk_story.full, long);

    await globalThis.kulisyInterceptor(base.chat, 0, () => {}, 'swipe');
    base.chat[1] = { mes: 'Коротко.', is_user: false };
    await emit('MESSAGE_RECEIVED', 1, 'swipe');
    await new Promise(resolve => setTimeout(resolve, 500));
    assert.deepEqual(generated, [['continue', { automatic_trigger: true }]]);
    assert.equal(base.chat[1].extra.zk_story.continues, 1);
  } finally { controller.destroy(); }
});
