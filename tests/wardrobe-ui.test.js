/** «Гардероб» in jsdom: pictures, the card over the window, a ready outfit as one card, the look composer, scoped prompts. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { addCard, addLook, applyOperations, createDefaultState, createEntity, createOperation, emptyWardrobe } from '../src/core/index.js';
import { describePrompt } from '../src/integration/vision.js';

const dom = new JSDOM('<!doctype html><html><body></body></html>', { pretendToBeVisual: true });
const { window } = dom;
globalThis.window = window;
globalThis.document = window.document;
globalThis.getComputedStyle = window.getComputedStyle.bind(window);
for (const name of Object.getOwnPropertyNames(window)) {
  if (/^[A-Z]/.test(name) && typeof window[name] === 'function') { try { globalThis[name] = window[name]; } catch { /* read-only */ } }
}
globalThis.requestAnimationFrame = callback => setTimeout(callback, 0);
window.requestAnimationFrame = globalThis.requestAnimationFrame;
const { createRelationshipStudio } = await import('../src/ui/studio.js');

const mikey = createEntity('Майки');
const suzu = createEntity('Судзу');
const flush = () => new Promise(resolve => setTimeout(resolve, 5));

function closet() {
  let wardrobe = emptyWardrobe();
  const add = fields => { const result = addCard(wardrobe, fields); wardrobe = result.wardrobe; return result.card; };
  const jacket = add({ shelf: 'characters', gender: 'male', category: 'outerwear', name: 'Токкофуку', description: 'Чёрный китель.', image: '/user/images/kulisy-wardrobe/a.png' });
  const pants = add({ shelf: 'characters', gender: 'male', category: 'pants', name: 'Штаны' });
  add({ shelf: 'persona', gender: 'female', category: 'hair', name: 'Пучок' });
  wardrobe = addLook(wardrobe, { shelf: 'characters', name: 'Форма', cardIds: [jacket.id, pants.id] }).wardrobe;
  return { wardrobe, jacket, pants };
}

function open(extra = {}) {
  const { wardrobe, jacket, pants } = closet();
  const state = applyOperations(createDefaultState(), [
    createOperation('entity.upsert', mikey), createOperation('entity.upsert', suzu),
    createOperation('wardrobe.set', { entityId: mikey.id, outfit: 'Токкофуку', cardIds: [jacket.id] }),
  ]);
  const calls = [];
  const callbacks = new Proxy({}, { get: (target, name) => (typeof name === 'string' && name.startsWith('on') ? async payload => { calls.push([name, payload]); return { id: 'new' }; } : undefined) });
  const snapshot = () => ({
    ...state, pairs: [], dossiers: {}, leaks: [], slips: [], settings: {}, lorebooks: { available: [], selected: [], cardWorlds: [] },
    characters: [{ id: mikey.id, name: 'Майки' }, { id: suzu.id, name: 'Судзу' }], personaId: suzu.id, wardrobe, ...extra,
  });
  const studio = createRelationshipStudio({ store: { getSnapshot: snapshot }, open: true, layout: { mode: 'window', tab: 'wardrobe' }, callbacks });
  const shadow = studio.element.shadowRoot;
  const byText = text => [...shadow.querySelectorAll('button')].find(node => node.textContent === text);
  return { studio, shadow, calls, byText, jacket, pants };
}

test('the gallery shows pictures, who wears what, and the sections; a card opens over the window and closes on Esc', async () => {
  const { studio, shadow, byText, calls, jacket } = open();
  try {
    byText('Мужское').click();
    const tiles = [...shadow.querySelectorAll('.ku-tile:not(.ku-drop)')];
    assert.equal(tiles.length, 2, 'both pieces for men');
    assert.deepEqual(['Персона', 'Персонажи'].map(name => [...shadow.querySelectorAll('button')].some(node => node.textContent === name)), [false, false], 'no split into «Персона» and «Персонажи»: one wardrobe, like the folders on the computer');
    assert.equal(tiles[1].querySelector('img').getAttribute('src'), '/user/images/kulisy-wardrobe/a.png');
    assert.match(tiles[1].querySelector('.ku-worn').textContent, /Майки/);
    assert.equal(shadow.querySelector('.ku-wsb.on').textContent, 'Всё2');
    tiles[1].click();
    const dialog = shadow.querySelector('.ku-wcard');
    assert.ok(dialog, 'the card opened');
    assert.equal(dialog.querySelector('textarea[aria-label="Описание"]').value, 'Чёрный китель.', 'the description is only in the card');
    byText('Описать по картинке').click();
    assert.match(shadow.querySelector('.ku-ask').textContent, /Заменить его/, 'asks before replacing a description');
    byText('Заменить описание').click();
    await flush();
    assert.ok(calls.some(([name, payload]) => name === 'onWardrobeDescribe' && payload.cardId === jacket.id));
    const people = [...shadow.querySelectorAll('.ku-who')].map(node => node.textContent);
    assert.deepEqual(people, ['Майки', 'Судзу'], 'one wardrobe for all: everybody of the chat may wear a thing, the persona last');
    shadow.querySelector('.ku-who').click();
    await flush();
    assert.deepEqual(calls.at(-1), ['onTakeOff', { entityId: mikey.id, cardId: jacket.id }]);
    shadow.querySelector('.ku-wcard').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    assert.equal(shadow.querySelector('.ku-wcard'), null);
    assert.ok(studio.element.shadowRoot.querySelector('.ku-wardrobe'), 'the Studio itself stays open');
  } finally { studio.destroy(); }
});

test('a ready outfit picture becomes ONE card in «Комплекты»', async () => {
  const { studio, shadow, calls } = open();
  try {
    const input = [...shadow.querySelectorAll('input[type=file]')].find(node => node.getAttribute('aria-label') === '+ Готовый образ');
    const file = new window.File([new Uint8Array([137, 80, 78, 71])], 'look.png', { type: 'image/png' });
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new window.Event('change'));
    await flush();
    await flush();
    const add = calls.find(([name]) => name === 'onWardrobeAddCard');
    assert.ok(add, 'a card was added');
    assert.equal(add[1].category, 'sets');
    assert.match(add[1].imageDataUrl, /^data:image\/png;base64,/);
    assert.equal(add[1].adoptSection, false, 'the section stays «Комплекты»');
  } finally { studio.destroy(); }
});

test('the looks tab: an outfit is a collage of its pieces, the board shows what it is made of, a look is saved and put on instead of or over the clothes', async () => {
  const { studio, shadow, byText, calls, jacket, pants } = open();
  try {
    byText('Мужское').click();
    const nav = [...shadow.querySelectorAll('.ku-wsb')].find(node => node.textContent.startsWith('Образы'));
    assert.ok(nav, 'the looks are a tab of their own in the list');
    nav.click();
    assert.equal(shadow.querySelector('.ku-wside'), null, 'no side panel: the pieces are bigger');
    assert.ok(shadow.querySelector('.ku-lkcard .ku-lkcollage'), 'an outfit is a card with a collage of its pieces');
    shadow.querySelector('.ku-lkcard').click();
    assert.equal(shadow.querySelectorAll('.ku-lkboard .ku-lkpiece').length, 2, 'the look opened on the board, piece by piece');
    assert.equal(shadow.querySelectorAll('.ku-lkpick .ku-tile.on').length, 2, 'the picked pieces are marked in the picker too');
    assert.match(shadow.querySelector('.ku-line').textContent, /Штаны; Токкофуку/);
    byText('Поверх').click();
    byText('Надеть в этом чате').click();
    await flush();
    assert.deepEqual(calls.at(-1), ['onWear', { entityId: mikey.id, cardIds: [jacket.id, pants.id], mode: 'add' }]);
    byText('Сохранить').click();
    await flush();
    assert.equal(calls.at(-1)[0], 'onWardrobeUpdateLook');
  } finally { studio.destroy(); }
});

test('a new outfit is put together on the board by pictures: pieces tick in and out, the cross takes one off, the name is saved with them', async () => {
  const { studio, shadow, byText, calls, jacket } = open();
  try {
    byText('Мужское').click();
    [...shadow.querySelectorAll('.ku-wsb')].find(node => node.textContent.startsWith('Образы')).click();
    byText('+ Новый образ').click();
    assert.equal(shadow.querySelectorAll('.ku-lkpiece').length, 0);
    assert.ok(shadow.querySelector('.ku-lkempty'), 'an empty board says what to do');
    const tile = shadow.querySelector('.ku-lkpick .ku-tile');
    tile.click();
    assert.equal(shadow.querySelectorAll('.ku-lkpiece').length, 1, 'the piece appears on the board at once');
    assert.equal(shadow.querySelector('.ku-lkpick .ku-tile').getAttribute('aria-pressed'), 'true');
    shadow.querySelector('.ku-lkpiece-x').click();
    assert.equal(shadow.querySelectorAll('.ku-lkpiece').length, 0, 'the cross takes it off the board');
    shadow.querySelector('.ku-lkpick .ku-tile').click();
    const name = shadow.querySelector('input[aria-label="Название образа"]');
    name.value = 'Форма';
    name.dispatchEvent(new window.Event('input'));
    byText('Сохранить образ').click();
    await flush();
    const call = calls.find(([action]) => action === 'onWardrobeAddLook');
    assert.equal(call[1].name, 'Форма');
    assert.equal(call[1].cardIds.length, 1);
  } finally { studio.destroy(); }
});

test('describing stays inside the section: a hairstyle keeps hair clips but not the necklace; clothes never get hair or skin', () => {
  const hair = describePrompt('hair');
  assert.match(hair, /anything worn IN the hair \(clips, pins/);
  assert.match(hair, /Leave out .*neck jewellery/);
  assert.match(describePrompt('top'), /Leave out .*hair, skin/);
  assert.match(describePrompt('sets'), /WHOLE OUTFIT[\s\S]*Leave out the hair, make-up, skin/);
  assert.match(describePrompt('jewelry'), /hair accessories \(they belong to the hairstyle\)/);
  assert.match(describePrompt(null), /First decide which ONE section/);
  assert.match(describePrompt(null), /- makeup: /);
});

test('the folder «Гардероб»: no plugin, no button; pictures waiting → a banner that takes them in', async () => {
  const without = open();
  try {
    assert.equal(without.byText('Из папки'), undefined);
    assert.equal(without.shadow.querySelector('.ku-inbox'), null);
  } finally { without.studio.destroy(); }
  const { studio, shadow, byText, calls } = open({ inbox: { available: true, count: 3 } });
  try {
    assert.ok(byText('Из папки'), 'the toolbar button is there when the folder is');
    assert.match(shadow.querySelector('.ku-inbox').textContent, /новых картинок: 3/);
    byText('Забрать').click();
    await flush();
    assert.deepEqual(calls.map(([name]) => name).filter(name => /Inbox/.test(name)), ['onWardrobeInboxRefresh', 'onWardrobeImportInbox']);
    assert.equal(calls.find(([name]) => name === 'onWardrobeImportInbox')[1].describe, false);
  } finally { studio.destroy(); }
});

test('«Сейчас в сцене»: who is on stage with what they wear; a click shows their things, a second one lets go; «Вещи» is a section', async () => {
  const { studio, shadow, byText } = open({ knowledge: { scene: { presentIds: [mikey.id], location: '' } }, locationLibrary: { folders: [], items: [], locations: [], characters: [] } });
  try {
    const chips = [...shadow.querySelectorAll('.ku-schip')];
    assert.equal(chips.length, 1, 'only the one on stage');
    assert.match(chips[0].textContent, /Майки/);
    assert.equal(chips[0].querySelector('i').textContent, '1', 'one piece is worn');
    assert.equal(chips[0].querySelector('.ku-sheld'), null, 'nothing held: no mark');
    chips[0].click();
    assert.equal(shadow.querySelector('.ku-schip').getAttribute('aria-pressed'), 'true');
    assert.equal(shadow.querySelector('.ku-sort select').value, 'character', 'the order «По персонажу» is on');
    shadow.querySelector('.ku-schip').click();
    assert.equal(shadow.querySelector('.ku-schip').getAttribute('aria-pressed'), 'false');
    assert.equal([...shadow.querySelectorAll('.ku-wsb')].some(node => node.textContent.startsWith('Старые вещи')), false, 'the old things library has no tab any more');
    studio.show('items');
    assert.match(shadow.textContent, /Вещи в этом чате/, 'what the heroes hold now is still reachable (from the scene)');
    assert.equal(shadow.querySelector('.ku-lib'), null, 'the old library of things is not listed');
    assert.equal(byText('Собрать образ'), undefined, 'the clothes toolbar is not shown on «Вещи»');
  } finally { studio.destroy(); }
});

test('«Сейчас в сцене»: what the hero holds is a small mark with a count, named in the hint', () => {
  const base = open();
  base.studio.destroy();
  const state = applyOperations(createDefaultState(), [
    createOperation('entity.upsert', mikey), createOperation('entity.upsert', suzu),
    createOperation('item.add', { item: { id: 'phone', name: 'телефон', ownerId: mikey.id, importance: 'normal' } }),
    createOperation('item.add', { item: { id: 'gun', name: 'пистолет', ownerId: mikey.id, importance: 'normal', off: true } }),
    createOperation('scene.set', { presentIds: [mikey.id], location: '' }),
  ]);
  const snapshot = () => ({ ...state, pairs: [], dossiers: {}, leaks: [], slips: [], settings: {}, lorebooks: { available: [], selected: [], cardWorlds: [] },
    characters: [{ id: mikey.id, name: 'Майки' }, { id: suzu.id, name: 'Судзу' }], personaId: suzu.id, wardrobe: emptyWardrobe(), locationLibrary: { folders: [], items: [], locations: [], characters: [] } });
  const studio = createRelationshipStudio({ store: { getSnapshot: snapshot }, open: true, layout: { mode: 'window', tab: 'wardrobe' }, callbacks: {} });
  try {
    const mark = studio.element.shadowRoot.querySelector('.ku-schip .ku-sheld');
    assert.ok(mark, 'a thing is held');
    assert.equal(mark.textContent, '1', 'the switched-off thing is not counted');
    assert.match(studio.element.shadowRoot.querySelector('.ku-schip').title, /телефон/);
    assert.doesNotMatch(studio.element.shadowRoot.querySelector('.ku-schip').title, /пистолет/);
  } finally { studio.destroy(); }
});

test('Ctrl+V of a picture: with a card open it takes the picture (the old one goes), with none open it is a new card', async () => {
  const { studio, shadow, byText, calls, jacket } = open();
  try {
    byText('Мужское').click();
    const paste = () => {
      const event = new window.Event('paste', { bubbles: true, cancelable: true, composed: true });
      const file = new window.File([new Uint8Array([137, 80, 78, 71])], 'clip.png', { type: 'image/png' });
      Object.defineProperty(event, 'clipboardData', { value: { files: [file] } });
      shadow.querySelector('.ku-wardrobe, .studio').dispatchEvent(event);
      return event;
    };
    [...shadow.querySelectorAll('.ku-tile:not(.ku-drop)')][1].click();
    assert.ok(shadow.querySelector('.ku-wcard'), 'a card is open');
    paste();
    await flush(); await flush();
    const set = calls.find(([name]) => name === 'onWardrobeSetImage');
    assert.ok(set, 'the open card takes the pasted picture as its own');
    assert.equal(set[1].cardId, jacket.id);
    assert.ok(!calls.some(([name]) => name === 'onWardrobeAddCard'), 'no new card is made behind the open one');
  } finally { studio.destroy(); }
});

test('«Выбрать»: отмеченные карточки описываются и переводятся отдельно от остальных; в карточке есть свой «Перевести»; нет кнопки «+ Картинки»', async () => {
  const { studio, shadow, byText, calls, jacket } = open();
  try {
    byText('Мужское').click();
    assert.equal(byText('+ Картинки'), undefined, 'the only «+» is the one that creates a card');
    assert.ok(byText('+ Создать карточку'));
    byText('Выбрать').click();
    const tiles = () => [...shadow.querySelectorAll('.ku-tile:not(.ku-drop)')];
    tiles()[1].click();
    assert.equal(shadow.querySelector('.ku-wcard'), null, 'while selecting a click ticks, not opens');
    assert.equal(tiles()[1].classList.contains('picked'), true);
    const translate = [...shadow.querySelectorAll('button')].find(node => /^Перевести выбранные \(1\)/.test(node.textContent));
    assert.ok(translate, 'the button says it works on the ticked ones');
    translate.click();
    await flush();
    const asked = calls.find(([name]) => name === 'onWardrobeTranslateMissing');
    assert.equal(asked[1].cardIds.length, 1, 'only the ticked card');
    byText('Готово').click();
    tiles()[1].click();
    const own = [...shadow.querySelectorAll('.ku-wcard button')].find(node => node.textContent === 'Перевести на английский');
    assert.ok(own, 'a card has its own translation button');
    calls.length = 0;
    own.click();
    await flush();
    assert.deepEqual(calls.filter(([name]) => name === 'onWardrobeTranslateMissing').map(([, payload]) => payload.cardIds.length), [1]);
  } finally { studio.destroy(); }
});
