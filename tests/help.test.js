/** Окно «Справочник»: карточки по всем возможностям, поиск по словам, обложка-значок у каждой карточки. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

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
const { createDefaultState, emptyLibrary, addLocation, addFolder } = await import('../src/core/index.js');
const { createWorldsStore } = await import('../src/integration/worlds-store.js');
const { createEncyclopedia } = await import('../src/integration/encyclopedia.js');

const sample = () => ({ ...createDefaultState(), pairs: [], tavernPersonas: [], lorebooks: { available: [], selected: [], cardWorlds: [], status: '' }, settings: {}, promptPreview: '', analysisTokens: {} });
const flush = () => new Promise(resolve => setTimeout(resolve, 5));
const byText = (root, text, selector = 'button') => [...root.querySelectorAll(selector)].find(node => node.textContent.trim() === text);

function fakeFetch(files) {
  return async (url, options = {}) => {
    if (url === '/api/files/upload') { const { name, data } = JSON.parse(options.body); files.set(name, Buffer.from(data, 'base64').toString('utf8')); return { ok: true, status: 200 }; }
    const name = String(url).replace('/user/files/', '');
    return files.has(name) ? { ok: true, status: 200, text: async () => files.get(name) } : { ok: false, status: 404 };
  };
}

function harness({ library = emptyLibrary(), files = new Map(), callbacks = {}, travelContext, lastReply, sceneContext, findFacts } = {}) {
  const ctx = { chatMetadata: {}, saveMetadata: async () => {}, getRequestHeaders: () => ({}) };
  const settings = { worldsMigrated: '' };
  let studio;
  const encyclopedia = createEncyclopedia({
    store: createWorldsStore({ context: ctx, fetchImpl: fakeFetch(files), setTimer: fn => { fn(); return 1; } }),
    context: () => ctx, onChange: () => studio?.update(), library: { get: () => library }, settings: () => settings, saveSettings() {}, travelContext, lastReply, sceneContext, findFacts,
  });
  studio = createRelationshipStudio({ store: { getSnapshot: sample }, open: true, layout: { mode: 'window', tab: 'help' }, encyclopedia, callbacks, imageSize: async () => ({ width: 4000, height: 3000 }) });
  return { studio, root: studio.element.shadowRoot, encyclopedia, files, ctx };
}

function type(node, value, event = 'change') { node.value = value; node.dispatchEvent(new window.Event(event, { bubbles: true })); }

async function firstWorld(root, name = 'Тарантрис') {
  await flush(); await flush();
  type(root.querySelector('.ke-newworld input'), name, 'input');
  byText(root, 'Создать').click();
  await flush();
}

test('the help window is on the top bar and shows the front page with the sections', async () => {
  const { WINDOWS } = await import('../src/ui/layout.js');
  assert.ok(WINDOWS.some(item => item.id === 'help' && item.tabs.includes('help')));
  const { studio, root } = harness();
  try {
    await flush(); await flush();
    assert.equal(studio.scopeId(), 'help');
    assert.ok(root.querySelector('.ke-help'));
    assert.ok(root.querySelectorAll('.ke-help .ke-gcard').length >= 8, 'a big card for every section');
    assert.ok(root.querySelector('.ke-help .ke-nav'), 'the sections stand down the left');
  } finally { studio.destroy(); }
});

test('the sections of the help stand like the top bar: a button each, and inside it the tabs of that window; no card is lost or repeated', async () => {
  const { helpCategories } = await import('../src/ui/pages/help-content.js');
  const { ENTRY_GROUPS } = await import('../src/core/worlds.js');
  const { WINDOWS } = await import('../src/ui/layout.js');
  const categories = helpCategories({ typeLabels: {}, groupLabels: {}, entryGroups: ENTRY_GROUPS });
  const byId = new Map(categories.map(category => [category.id, category]));
  // every button of the top bar that has a page of its own is a section of the help, in the order of the bar
  const bar = ['settings', 'scene', 'relations', 'encyclopedia', 'wardrobe', 'quests', 'calendar', 'media'];
  for (const id of bar) assert.ok(byId.has(id), `the button «${id}» has its section`);
  const order = categories.map(category => category.id);
  assert.deepEqual(bar.map(id => order.indexOf(id)), [...bar.map(id => order.indexOf(id))].sort((a, b) => a - b), 'the sections go in the order of the top bar');
  for (const window of WINDOWS.filter(item => !item.hidden && ['scene', 'relations', 'media'].includes(item.id))) assert.ok(byId.get(window.id), window.title);
  // inside a window the sections are named by its tabs
  assert.deepEqual(byId.get('scene').sections.map(item => item.title), ['Сейчас', 'Персонажи', 'Хроника и события', 'Секреты', 'Настройка чата']);
  assert.deepEqual(byId.get('relations').sections.map(item => item.title), ['Обзор пар', 'Записи', 'Треугольники']);
  assert.deepEqual(byId.get('media').sections.map(item => item.title), ['Плеер', 'Песни']);
  assert.ok(byId.has('rail'), 'the drawer is a section of its own');
  assert.ok(!categories.flatMap(category => category.sections.flatMap(section => section.cards.map(card => card.id))).includes('start-help'), 'the card about the search and the own edits of the help is gone');
  // the settings go like their menu: a button, and its tab inside
  assert.deepEqual(byId.get('settings').sections.map(item => item.title), ['Таверна', 'Помощники → Ассистенты и телефон', 'Помощники → Кнопки, промпты, повторы', 'Помощники → Имена', 'Модули', 'Диагностика и проверки', 'Вспомогательное соединение', 'Что получает модель', 'Данные', 'Кубик, отношения, нити, Слива', 'Оформление']);
  assert.ok(!byId.has('analysis') && !byId.has('world') && !byId.has('other'), 'the old mixed sections are gone and nothing is left over');
  const ids = categories.flatMap(category => category.sections.flatMap(section => section.cards.map(card => card.id)));
  assert.equal(new Set(ids).size, ids.length, 'a card stands in one place');
  assert.ok(!ids.includes('scene-heat'), 'the separate «Накал» card is gone');
  for (const id of ['scene-rail', 'start-setup', 'rel-overview', 'w-dice', 'an-aux']) assert.ok(ids.includes(id), `the card ${id} is still there`);
});

test('every card of the help has an id, a cover, a title and a short line; ids do not repeat; every type of record and every rule is explained', async () => {
  const { helpCategories } = await import('../src/ui/pages/help-content.js');
  const { ENTRY_GROUPS, ENTRY_TYPES, SECTION_RULES } = await import('../src/core/worlds.js');
  const { TYPE_LABELS, GROUP_LABELS } = await import('../src/ui/pages/encyclopedia.js');
  const { TYPE_GUIDE, RULES_GUIDE, WHERE_TO_PUT } = await import('../src/ui/pages/encyclopedia-guide.js');
  for (const type of ENTRY_TYPES) { assert.ok(TYPE_GUIDE[type], `type «${type}» has no explanation`); assert.ok(TYPE_LABELS[type], `type «${type}» has no label`); }
  assert.equal(RULES_GUIDE.length, SECTION_RULES.length, 'every rule «when it goes» is explained');
  assert.ok(WHERE_TO_PUT.length >= 25);
  const categories = helpCategories({ typeLabels: TYPE_LABELS, groupLabels: GROUP_LABELS, entryGroups: ENTRY_GROUPS });
  const cards = categories.flatMap(category => category.sections.flatMap(section => section.cards));
  assert.ok(cards.length >= 100, `a card for every feature (${cards.length})`);
  assert.equal(new Set(cards.map(card => card.id)).size, cards.length, 'ids are unique');
  for (const card of cards) {
    assert.ok(card.id && card.cover && card.title && card.summary, `the card «${card.title}» is complete`);
    assert.ok(card.summary.length <= 121, `the short line of «${card.title}» is short`);
    assert.ok(card.parts.length && card.parts.every(([, body]) => String(body).trim()), `the card «${card.title}» has a text`);
  }
});

test('the tab «Obsidian и ИИ» is there, and every link to a card of the help leads to a card that exists', async () => {
  const { helpCategories } = await import('../src/ui/pages/help-content.js');
  const { ENTRY_GROUPS } = await import('../src/core/worlds.js');
  const { TYPE_LABELS, GROUP_LABELS } = await import('../src/ui/pages/encyclopedia.js');
  const categories = helpCategories({ typeLabels: TYPE_LABELS, groupLabels: GROUP_LABELS, entryGroups: ENTRY_GROUPS });
  const obsidian = categories.find(category => category.id === 'obsidian');
  const instruction = obsidian?.sections.flatMap(section => section.cards) ?? [];
  assert.ok(instruction.length >= 10, 'the tab has the whole instruction');
  const ids = new Set(categories.flatMap(category => category.sections.flatMap(section => section.cards.map(card => card.id))));
  const text = JSON.stringify(categories);
  const targets = [...text.matchAll(/go:card:([\w.-]+)/g)].map(match => match[1]);
  assert.ok(targets.length >= 4);
  for (const id of targets) assert.ok(ids.has(id), `the link «${id}» leads nowhere`);
  assert.match(instruction.map(card => JSON.stringify(card.parts)).join(' '), /Chrome и Edge/, 'the browser warning is in the instruction');
});

test('a section opens its cards, a card opens whole, «Назад» goes back', async () => {
  const { studio, root } = harness();
  try {
    await flush(); await flush();
    const row = name => [...root.querySelectorAll('.ke-help .ke-navitem')].find(node => node.querySelector('.ke-navname').textContent.includes(name));
    row('Энциклопедия миров').click();
    await flush();
    const card = [...root.querySelectorAll('.ke-help .ke-gcard')].find(node => node.querySelector('.ke-gtitle').textContent === 'Предметы и ресурсы');
    assert.ok(card, 'the encyclopedia section has a card for every category');
    assert.ok(card.querySelector('.ke-gcover').textContent.length > 0, 'a cover on the card');
    card.click();
    await flush();
    assert.equal(root.querySelectorAll('.ke-help .ke-gcard').length, 0, 'the opened card is shown alone');
    assert.match(root.querySelector('.ke-gdetail').textContent, /Клинок Рассвета[\s\S]*Валюта[\s\S]*Готовые разделы/);
    byText(root, '← Назад').click();
    await flush();
    assert.ok(root.querySelectorAll('.ke-help .ke-gcard').length > 10);
  } finally { studio.destroy(); }
});

test('the search offers the topics that fit while one types (best first, with the place of the words), Enter shows them all, a pick opens the card', async () => {
  const { studio, root } = harness();
  try {
    await flush(); await flush();
    const field = () => root.querySelector('.ke-help input[type=search]');
    const type = value => { field().value = value; field().dispatchEvent(new window.Event('input', { bubbles: true })); };
    const before = field();
    type('булав');
    await flush();
    assert.equal(field(), before, 'the field is the same node: the focus is not lost');
    const list = root.querySelector('.ke-suggest');
    assert.equal(list.hidden, false);
    const titles = [...list.querySelectorAll('.ke-stitle')].map(node => node.textContent);
    assert.ok(titles.includes('Булавка не ставится'), `offered: ${titles.join(' | ')}`);
    assert.ok(list.querySelector('.ke-ssnip mark'), 'the word that was hit is marked');
    assert.equal(root.querySelectorAll('.ke-help .ke-gcard').length > 0, true, 'the page under the field stays as it was until Enter');
    // an ending is no obstacle: «булавки» finds the same
    type('булавки');
    assert.ok([...list.querySelectorAll('.ke-stitle')].some(node => node.textContent === 'Булавка не ставится'));
    // the arrows and Enter pick one
    const key = name => field().dispatchEvent(new window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
    key('ArrowDown');
    assert.ok(list.querySelector('.ke-sitem.on'));
    key('Enter');
    await flush();
    assert.ok(root.querySelector('.ke-gdetail'), 'the card is open');
    assert.equal(root.querySelector('.ke-suggest').hidden, true);
    assert.equal(field().value, '');
    // Enter with nothing chosen: all the results as cards
    type('булав');
    key('Enter');
    await flush();
    assert.match(root.querySelector('.ke-help .ke-gsec h3').textContent, /Найдено: \d+/);
    assert.ok([...root.querySelectorAll('.ke-help .ke-gcard .ke-gtitle')].some(node => node.textContent === 'Булавка не ставится'));
    // the field emptied: the results go
    type('');
    await flush();
    assert.equal(root.querySelectorAll('.ke-help .ke-gsec h3').length > 0 && /Найдено/.test(root.querySelector('.ke-help .ke-gsec h3').textContent), false);
    // nothing fits
    type('ёёёнетакого');
    assert.match(root.querySelector('.ke-suggest').textContent, /Такой темы нет/);
  } finally { studio.destroy(); }
});
