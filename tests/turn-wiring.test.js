/** The things around a turn inside the whole extension (a stub SillyTavern): the prompt, the lines under the reply, undo, album, forks. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body><div id="extensions_settings"></div><div id="extensions_settings2"></div><div id="top-settings-holder"><div id="persona-management-button"></div></div><div id="chat"><div class="mes" mesid="1"><div class="mes_block"><div class="mes_text">Ответ у плиты</div><div class="extraMesButtons"></div></div></div></div><div id="leftSendForm"></div></body></html>', { url: 'http://localhost/' });
globalThis.window = dom.window; globalThis.document = dom.window.document;
for (const name of Object.getOwnPropertyNames(dom.window)) { if (/^[A-Z]/.test(name) && typeof dom.window[name] === 'function') { try { globalThis[name] = dom.window[name]; } catch {} } }
globalThis.requestAnimationFrame = cb => setTimeout(cb, 0);
globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
let selected = '';
globalThis.getSelection = () => selected;

const { applyOperations, createDefaultState, createOperation } = await import('../src/core/index.js');
const state = applyOperations(createDefaultState(), [
  createOperation('entity.upsert', { id: 'ran', name: 'Ран' }),
  createOperation('scene.set', { presentIds: ['ran'], location: 'кухня' }, { messageId: '1', messageIndex: 1 }),
]);
const prompts = new Map();
const swiped = [];
const noop = new Proxy(function () {}, { get: (t, k) => (k === 'then' ? undefined : noop), apply: () => undefined });
const base = {
  extensionSettings: { disabledExtensions: [], pudrenitsa: { enabled: false }, kulisy: { director: { open: true } } },
  chat: [{ mes: 'Пост.', is_user: true }, { mes: 'Ответ у плиты', is_user: false, gen_started: '2026-11-29T10:00:00Z', gen_finished: '2026-11-29T10:00:40Z', extra: { model: 'g/argon', kulisyV1: { positions: [{ entityId: 'ran', text: 'у плиты' }], thoughts: [{ entityId: 'ran', text: 'Не хочу её отпускать.' }], ledger: { deals: [{ id: 'deals-1', who: ['ran'], text: 'заеду в восемь' }], needs: [{ entityId: 'ran', energy: 15 }] }, operationIds: [] } } }],
  chatMetadata: { 'kulisy.v1': state }, characters: [], groups: [], name1: 'User', name2: 'Bot',
  eventSource: { on() {}, once() {}, removeListener() {}, makeLast() {}, makeFirst() {} },
  eventTypes: new Proxy({}, { get: (t, k) => String(k) }),
  getCurrentChatId: () => 'chat1', chatId: 'chat1', saveSettingsDebounced() {}, getRequestHeaders: () => ({}),
  setExtensionPrompt(key, value) { prompts.set(key, value); },
  mainApi: 'openai', getTokenCountAsync: async () => 0, getWorldInfoNames: () => [], powerUserSettings: { personas: {} },
  extensionPrompts: {}, saveChat: async () => {}, saveMetadata: async () => {},
  swipe: { right: async () => { swiped.push([...prompts.values()].join('\n')); } },
  generateRaw: async () => '{"options":[{"title":"Звонок","text":"Звонит телефон.","steps":["раз"]}]}',
};
const context = new Proxy(base, { get: (t, k) => (k in t ? t[k] : noop) });
globalThis.SillyTavern = { getContext: () => context };

const wait = () => new Promise(resolve => setTimeout(resolve, 150));
const chatState = () => base.chatMetadata['kulisy.v1'];
const press = (root, label) => [...root.querySelectorAll('button')].find(item => item.textContent.includes(label)).click();

test('positions reach the narrator; the reply shows its time and changes; undo, album and forks work', async () => {
  const module = await import('../index.js');
  const controller = await module.init();
  try {
    await wait();
    assert.match([...prompts.values()].join('\n'), /WHERE EVERYONE IS[\s\S]*Ран: у плиты/);
    const turn = document.querySelector('#chat .ku-turn');
    assert.ok(turn, 'the lines under the reply');
    assert.match(turn.textContent, /⏱ 40 с · argon/);
    assert.match(turn.textContent, /Что изменилось за ход · 1/);

    selected = 'у плиты';
    document.querySelector('#chat .kulisy-moment').click();
    await wait();
    // the album is one for all chats: it lives in the settings, marked with the chat, and not in the chat itself
    const kept = globalThis.SillyTavern.getContext().extensionSettings.kulisy.album;
    assert.equal(kept[0].text, 'у плиты');
    assert.equal(kept[0].chatId, 'chat1');
    assert.equal(chatState().ui.album, undefined);

    const bar = document.getElementById('ku-scene-chips');
    const tile = name => [...document.querySelectorAll('.ku-tile')].find(item => item.querySelector('.ku-tile-name').textContent === name);
    // «Дневник» and «Слухи» are tabs of the button «Мелочи» now
    const inTrifles = name => { tile('Мелочи').click(); [...bar.querySelectorAll('.ku-dir-tabs .ku-dir-seg')].find(item => item.textContent === name)?.click(); };
    assert.equal(tile('Альбом'), undefined, 'альбома в шторке больше нет');

    tile('Новый кадр').click();
    await wait();
    document.querySelector('#ku-dock [aria-label="Три варианта"]').click();
    await wait();
    press(document.querySelector('#ku-dock .ku-dk-drawer.open .ku-dk-inner'), 'Звонок');
    await wait();
    assert.equal(document.querySelector('#ku-dock [data-ku-field="scene"]').value, 'Звонит телефон.');

    // a swipe with a wish: the wish is in the request of that redo
    document.querySelector('#chat [data-ku-action="wish-send"][data-wish="shorter"]').click();
    await wait();
    assert.match(swiped[0], /FOR THIS REDO[\s\S]*noticeably shorter/);

    // the diary: the thoughts of the reply stand in their own page of the drawer and reach the narrator
    inTrifles('Дневник');
    await wait();
    assert.match(bar.querySelector('.ku-dir-inner').textContent, /Ран[\s\S]*Не хочу её отпускать/);
    assert.match([...prompts.values()].join('\n'), /PRIVATE THOUGHTS[\s\S]*Ран: Не хочу её отпускать/);

    // what the story remembers: it reaches the narrator, stands in «Нити» and «Слухи», and a button arms a note; «Силы» are gone
    assert.match([...prompts.values()].join('\n'), /AGREEMENTS[\s\S]*Ран: заеду в восемь/);
    assert.doesNotMatch([...prompts.values()].join('\n'), /HOW THEY FEEL/);
    assert.equal(tile('Силы'), undefined);
    tile('Нити').click();
    await wait();
    assert.match(bar.querySelector('.ku-dir-inner').textContent, /Договорённости[\s\S]*заеду в восемь/);
    press(bar.querySelector('.ku-dir-inner'), '▶ Пора');
    await wait();
    assert.ok(chatState().ui.direction.cues.some(cue => cue.kind === 'note' && /заеду в восемь/.test(cue.text)));
    press(bar.querySelector('.ku-dir-inner'), '✓');
    await wait();
    assert.equal(chatState().ui.ledger.status['deals-1'], 'kept');
    assert.doesNotMatch([...prompts.values()].join('\n'), /AGREEMENTS/);
    inTrifles('Слухи');
    await wait();
    assert.match(bar.querySelector('.ku-dir-inner').textContent, /Тихо/);

    // the phone inside the whole extension: who was there and the parallel scene are in the request
    let asked = '';
    base.generateRaw = async ({ prompt }) => { asked = prompt.map(part => part.content).join('\n'); return '<scene>Ран отложил нож.</scene>\n💬 Ран: ты где'; };
    document.getElementById('ku-phone-button').click();
    await wait();
    const contact = [...document.querySelectorAll('.ku-phone-picker label')].find(item => item.textContent.includes('Ран'));
    contact.querySelector('input').click();
    await wait();
    press(document.querySelector('.ku-phone-picker'), 'Открыть чат');
    await wait();
    press(document.querySelector('.ku-phone'), 'Пусть напишут');
    await wait();
    assert.match(asked, /\[Ран: WAS THERE\]\n[^\n]*Ответ у плиты/);
    assert.match(asked, /THEIR PRIVATE THOUGHTS OF LATE:\n- Ран: Не хочу/);
    assert.match(asked, /how they get it right now/);
    assert.match(document.querySelector('#chat .ku-phone-scene').textContent, /Ран отложил нож/);

    document.querySelector('#chat [data-ku-action="turn-undo"]').click();
    await wait();
    assert.equal(chatState().operations.some(operation => operation.messageId === '1'), false);
    assert.doesNotMatch(document.querySelector('#chat .ku-turn').textContent, /Что изменилось/);
  } finally { controller.destroy(); }
});
