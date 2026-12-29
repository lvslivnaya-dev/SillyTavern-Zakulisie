/** Окно «Энциклопедия миров» в jsdom: первый мир, запись, карточка, разделы с правилами, тумблер чата, перенос старых локаций. */
import test from 'node:test';
import { addEntry } from '../src/core/worlds.js';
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
const byLabel = (root, start, selector = 'button') => [...root.querySelectorAll(selector)].find(node => (node.getAttribute('aria-label') ?? '').startsWith(start));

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
  studio = createRelationshipStudio({ store: { getSnapshot: () => ({ ...sample(), locationLibrary: library }) }, open: true, layout: { mode: 'window', tab: 'encyclopedia' }, encyclopedia, callbacks, imageSize: async () => ({ width: 4000, height: 3000 }) });
  return { studio, root: studio.element.shadowRoot, encyclopedia, files, ctx };
}

function type(node, value, event = 'change') { node.value = value; node.dispatchEvent(new window.Event(event, { bubbles: true })); }

async function firstWorld(root, name = 'Тарантрис') {
  await flush(); await flush();
  type(root.querySelector('.ke-newworld input'), name, 'input');
  byText(root, 'Создать').click();
  await flush();
  // a world without a narrator card waits for its switch
  root.querySelector('.ke-whead .ke-sw[aria-checked="false"]')?.click();
  await flush(); await flush();
  // a world opens on its characters; the tests that follow work with the records
  await toPlaces(root);
}

async function toPlaces(root) {
  [...root.querySelectorAll('.ke-navitem')].find(node => node.querySelector('.ke-navname')?.textContent === 'Локации')?.click();
  await flush();
}

test('the window exists on the top bar and opens the encyclopedia page', async () => {
  const { WINDOWS } = await import('../src/ui/layout.js');
  assert.ok(WINDOWS.some(item => item.id === 'encyclopedia' && item.tabs.includes('encyclopedia')));
  const { studio, root } = harness();
  try {
    await flush(); await flush();
    assert.equal(studio.scopeId(), 'encyclopedia');
    assert.match(root.querySelector('.ke-page').textContent, /Создайте первый мир/);
  } finally { studio.destroy(); }
});

test('a world, a card, a section with its rule: made and kept, and the file is written', async () => {
  const { studio, root, encyclopedia, files } = harness();
  try {
    await firstWorld(root);
    assert.equal(encyclopedia.data.worlds[0].name, 'Тарантрис');
    byText(root, '＋ Запись').click();
    await flush();
    const name = root.querySelector('.ke-fgrid input[aria-label="Название"]');
    assert.equal(name.value, 'Новая запись');
    type(name, 'Мизарис');
    type(root.querySelector('.ke-secedit textarea'), 'Портовый город на юге.');
    byText(root, '＋ Раздел').click();
    await flush();
    type(root.querySelector('.ke-secrow select'), 'keys');
    await flush();
    const keys = root.querySelector('.ke-secrow input[aria-label="Ключевые слова"]');
    assert.equal(keys.disabled, false, 'keys are asked only for the «by keys» rule');
    type(keys, 'порт, чайки');
    type(root.querySelector('.ke-secedit textarea'), 'Много чаек.');
    await encyclopedia.flush();
    const entry = JSON.parse(files.get('zakulisie-worlds.json')).entries[0];
    assert.equal(entry.name, 'Мизарис');
    assert.equal(entry.sections[0].kind, 'essence');
    assert.equal(entry.sections[0].text, 'Портовый город на юге.');
    assert.equal(entry.sections.at(-1).when, 'keys');
    assert.deepEqual(entry.sections.at(-1).keys, ['порт', 'чайки']);
    assert.equal(entry.sections.at(-1).text, 'Много чаек.');
  } finally { studio.destroy(); }
});

test('a text typed and then the rule changed: the text is not lost', async () => {
  const { studio, root, encyclopedia } = harness();
  try {
    await firstWorld(root);
    byText(root, '＋ Запись').click();
    await flush();
    byText(root, '＋ Раздел').click();
    await flush();
    type(root.querySelector('.ke-secedit textarea'), 'Текст, набранный до смены правила.');
    type(root.querySelector('.ke-secrow select'), 'scene');
    await flush();
    const section = encyclopedia.data.entries[0].sections.at(-1);
    assert.equal(section.when, 'scene');
    assert.equal(section.text, 'Текст, набранный до смены правила.');
  } finally { studio.destroy(); }
});

test('the toggle «в этом чате» writes into the chat, not into the encyclopedia', async () => {
  const { studio, root, encyclopedia, ctx } = harness();
  try {
    await firstWorld(root, 'Мир');
    byText(root, '＋ Запись').click();
    await flush();
    byText(root, '✕ Закрыть').click();
    await flush();
    const tileSwitch = root.querySelector('.ke-tile .ke-sw');
    assert.equal(tileSwitch.getAttribute('aria-checked'), 'true');
    tileSwitch.click();
    await flush(); await flush();
    const entryId = encyclopedia.data.entries[0].id;
    assert.deepEqual(ctx.chatMetadata.zakulisie_worlds.entries, { [entryId]: false });
    assert.equal(root.querySelector('.ke-tile').classList.contains('off'), true);
  } finally { studio.destroy(); }
});

test('old «Локации» are offered for copying and become the first world', async () => {
  let library = emptyLibrary();
  const folder = addFolder(library, { name: 'Тарантрис' });
  library = folder.library ?? folder;
  const placed = addLocation(library, { folderId: library.folders[0].id, name: 'Мизарис', description: 'Портовый город. Чайки.' });
  library = placed.library ?? placed;
  const { studio, root, encyclopedia } = harness({ library });
  try {
    await flush(); await flush();
    assert.match(root.querySelector('.ke-page').textContent, /В старых «Локациях» 1 мест/);
    byText(root, 'Скопировать').click();
    await flush(); await flush(); await flush();
    assert.equal(encyclopedia.data.worlds[0].name, 'Мой мир');
    // the gallery of worlds first; the world is opened by its tile
    root.querySelector('.ke-wtile .ke-tb').click();
    await flush();
    assert.equal(root.querySelector('.ke-navitem.on .ke-navname').textContent, 'Персонажи', 'a world opens on the first line of the menu');
    await toPlaces(root);
    assert.match(root.querySelector('.ke-tile').textContent, /Мизарис/);
    assert.doesNotMatch(root.querySelector('.ke-tile').textContent, /Портовый город/, 'the tile is the picture and the name, not the text');
  } finally { studio.destroy(); }
});

test('a broken file shows a choice instead of an empty encyclopedia', async () => {
  const files = new Map([['zakulisie-worlds.json', '{ nope']]);
  const { studio, root } = harness({ files });
  try {
    await flush(); await flush();
    assert.match(root.querySelector('.ke-page').textContent, /Файл энциклопедии не читается/);
    assert.equal(files.get('zakulisie-worlds.json'), '{ nope', 'the broken file is untouched');
    assert.ok(files.has('zakulisie-worlds-broken.json'));
  } finally { studio.destroy(); }
});

test('translation and declensions on the card: the button asks, the card is marked, forms are typed and saved', async () => {
  const calls = [];
  let encyclopediaRef;
  const callbacks = {
    onEncyclopediaTranslate: async ({ entryId }) => { calls.push(['translate', entryId]); encyclopediaRef.apply(data => ({ ...data, entries: data.entries.map(entry => ({ ...entry, lang: 'en' })) })); },
    onEncyclopediaNamesFill: async ({ name }) => { calls.push(['fill', name]); return [{ word: 'Мизарис', same: false, gen: 'Мизариса', dat: 'Мизарису', acc: 'Мизарис', ins: 'Мизарисом', pre: 'Мизарисе' }]; },
  };
  const { studio, root, encyclopedia } = harness({ callbacks });
  encyclopediaRef = encyclopedia;
  try {
    await firstWorld(root);
    byText(root, '＋ Запись').click();
    await flush();
    type(root.querySelector('.ke-fgrid input[aria-label="Название"]'), 'Мизарис');
    await flush();
    byLabel(root, 'Склонения имени').click();
    await flush();
    assert.ok(root.querySelector('.ke-names'), 'the editor of forms is open');
    byText(root, 'Подобрать склонения (1)').click();
    await flush(); await flush(); await flush();
    assert.deepEqual(calls[0], ['fill', 'Мизарис']);
    assert.equal(encyclopedia.data.entries[0].words[0].ins, 'Мизарисом', 'the forms the model gave are saved with the card');
    const dat = [...root.querySelectorAll('.ke-names input')].find(input => input.getAttribute('aria-label') === 'Мизарис: дат.');
    type(dat, 'Мизарису!', 'input'); // a browser fires input while typing and change when the field is left
    dat.dispatchEvent(new window.Event('change', { bubbles: true }));
    await flush();
    assert.equal(encyclopedia.data.entries[0].words[0].dat, 'Мизарису!', 'a form typed by hand is kept');
    byLabel(root, 'Перевести на английский').click();
    await flush(); await flush(); await flush();
    assert.equal(calls[1][0], 'translate');
    assert.equal(encyclopedia.data.entries[0].lang, 'en');
    assert.ok(byText(root, 'English', 'span'), 'the card shows it is English now');
    assert.equal(byLabel(root, 'Перевести на английский'), undefined);
  } finally { studio.destroy(); }
});

test('the whole world is translated after two presses; what failed is listed with the card and the section', async () => {
  const asked = [];
  let ref;
  const callbacks = {
    onEncyclopediaTranslate: async ({ entryIds }) => {
      asked.push(entryIds);
      const entry = ref.data.entries[0];
      return { translated: 1, cards: 1, failed: [{ entryId: entry.id, name: entry.name, sectionId: entry.sections[0].id, title: 'Базовая информация', reason: 'модель молчит' }] };
    },
  };
  const { studio, root, encyclopedia } = harness({ callbacks });
  ref = encyclopedia;
  try {
    await firstWorld(root);
    const { addEntry } = await import('../src/core/worlds.js');
    const worldId = encyclopedia.data.worlds[0].id;
    encyclopedia.apply(data => addEntry(data, { worldId, name: 'Акула', essence: 'Хищник.' }));
    await flush();
    const press = start => [...root.querySelectorAll('button')].find(node => node.textContent.startsWith(start));
    press('🌐 Перевести весь мир (1)').click();
    await flush();
    assert.equal(asked.length, 0, 'the first press only asks');
    press('Точно?').click();
    await flush(); await flush(); await flush();
    assert.equal(asked[0].length, 1);
    const panel = root.querySelector('.ke-left');
    assert.match(panel.textContent, /Недопереведённые карточки: 1/);
    assert.match(panel.textContent, /Акула.*«Базовая информация» — модель молчит/);
  } finally { studio.destroy(); }
});

test('the describe button waits for a picture; the card has no narrator of its own (the world has)', async () => {
  const { studio, root } = harness();
  try {
    await firstWorld(root);
    byText(root, '＋ Запись').click();
    await flush();
    assert.equal(byLabel(root, 'Описать по картинке').disabled, true, 'no picture: nothing to describe');
    assert.equal([...root.querySelectorAll('select')].some(node => node.getAttribute('aria-label') === 'Нарратор записи'), false, 'the narrator is chosen for the whole world');
  } finally { studio.destroy(); }
});

test('a limit that is too short shouts about it and offers to raise it', async () => {
  const calls = [];
  const { studio, root, encyclopedia } = harness({ callbacks: { onEncyclopediaSettings: payload => { calls.push(payload); } } });
  try {
    await firstWorld(root);
    const { addEntry } = await import('../src/core/worlds.js');
    const worldId = encyclopedia.data.worlds[0].id;
    encyclopedia.apply(data => addEntry(data, { worldId, name: 'Акула', essence: 'Хищник.', sections: [{ kind: 'essence', when: 'always' }, { title: 'Длинное', text: 'слово '.repeat(1500), when: 'always' }] }));
    await flush();
    const warn = root.querySelector('.ke-warn');
    assert.ok(warn, 'the notice is on the page');
    assert.match(warn.textContent, /Не всё влезло в лимит/);
    assert.ok(byText(warn, 'Что не влезло'), 'and leads to the settings page of the encyclopedia');
    const raise = [...warn.querySelectorAll('button')].find(node => /Поднять лимит до/.test(node.textContent));
    assert.ok(raise);
    raise.click();
    await flush();
    assert.equal(calls.length, 1);
    assert.ok(calls[0].tokens > 2500, 'it asks for a bigger limit');
  } finally { studio.destroy(); }
});

test('templates: a new card starts with the sections of its type, a fresh card takes the template of a new type, a written one is left alone', async () => {
  const { SECTION_TEMPLATES } = await import('../src/core/worlds-templates.js');
  const { ENTRY_TYPES } = await import('../src/core/worlds.js');
  for (const type of Object.keys(SECTION_TEMPLATES)) assert.ok(ENTRY_TYPES.includes(type), `template of an unknown type «${type}»`);
  const { studio, root, encyclopedia } = harness();
  try {
    await firstWorld(root);
    byText(root, '＋ Запись').click();
    await flush();
    const titles = () => encyclopedia.data.entries[0].sections.map(section => section.title);
    assert.deepEqual(titles().slice(1), SECTION_TEMPLATES.continent, 'the first type of the tab: continent');
    const type = root.querySelector('select[aria-label="Тип записи"]');
    type.value = 'fauna';
    type.dispatchEvent(new window.Event('change', { bubbles: true }));
    await flush();
    assert.deepEqual(titles().slice(1), SECTION_TEMPLATES.fauna, 'a fresh card: the new type brings its own sections');
    assert.equal(encyclopedia.data.entries[0].sections[1].when, 'named', '«Внешний вид» goes when named');
    // write something: the type may change, the sections stay
    const area = root.querySelector('.ke-secedit textarea');
    type.value = 'flora';
    type.dispatchEvent(new window.Event('change', { bubbles: true }));
    await flush();
    [...root.querySelectorAll('.ke-secbtn')].find(node => node.textContent.startsWith('Внешний вид')).click();
    await flush();
    type_text(root.querySelector('.ke-secedit textarea'), 'Красивая.');
    const typeAgain = root.querySelector('select[aria-label="Тип записи"]');
    typeAgain.value = 'city';
    typeAgain.dispatchEvent(new window.Event('change', { bubbles: true }));
    await flush();
    assert.ok(titles().includes('Внешний вид') && !titles().includes('Районы и устройство'), 'written card: sections stay as they were');
    const add = byLabel(root, 'Добавить разделы по типу');
    assert.ok(add, 'the button offers the missing sections of the new type');
    add.click();
    await flush();
    assert.ok(titles().includes('Районы и устройство'));
    assert.equal(encyclopedia.data.entries[0].sections.find(section => section.title === 'Внешний вид').text, 'Красивая.', 'nothing written is touched');
    assert.ok(area);
  } finally { studio.destroy(); }
});

test('the tiles down the left: a cloud lists the sub-categories with counts, the open category pins them as squares above its list', async () => {
  const { studio, root, encyclopedia } = harness();
  try {
    await firstWorld(root);
    const { addEntry } = await import('../src/core/worlds.js');
    const worldId = encyclopedia.data.worlds[0].id;
    encyclopedia.apply(data => addEntry(data, { worldId, type: 'city', name: 'Аспенвич' }));
    encyclopedia.apply(data => addEntry(data, { worldId, type: 'village', name: 'Бильгесет' }));
    encyclopedia.apply(data => addEntry(data, { worldId, type: 'fauna', name: 'Акула' }));
    await flush();
    const cloud = tile => [...root.querySelectorAll(`.ke-railitem[data-tile="${tile}"] .ke-navitem`)].map(node => `${node.querySelector('.ke-navname').textContent}${node.querySelector('.ke-navn') ? ` ${node.querySelector('.ke-navn').textContent}` : ''}`);
    const squares = () => [...root.querySelectorAll('.ke-sticky .ke-subname')].map(node => node.textContent);
    const square = name => [...root.querySelectorAll('.ke-sub')].find(node => node.querySelector('.ke-subname').textContent === name);
    const face = name => root.querySelector(`.ke-rail[aria-label="${name}"]`);
    assert.deepEqual([...root.querySelectorAll('.ke-rail')].map(node => node.getAttribute('aria-label')), ['Герои', 'Локации', 'Живой мир', 'Народы и расы', 'Общество', 'Предметы и ресурсы', 'Системы мира', 'История', 'Карта']);
    assert.ok(cloud('place').includes('Локации 2') && cloud('place').includes('Город 1') && cloud('living').includes('Фауна 1') && cloud('living').includes('Магическое существо 0'));
    assert.deepEqual(cloud('heroes').map(row => row.replace(/ \d+$/, '')), ['Персонажи', 'Персоны', 'Рода и семьи', 'Компаньоны']);
    face('Локации').click();
    await flush();
    assert.ok(squares().includes('Все') && squares().includes('Деревня') && !squares().includes('Фауна'));
    assert.equal(root.querySelectorAll('.ke-tile').length, 2);
    square('Город').click();
    await flush();
    assert.equal(root.querySelectorAll('.ke-tile').length, 1, 'a type filters the cards');
    assert.ok(square('Город').classList.contains('on'));
    face('Живой мир').click();
    await flush();
    assert.ok(squares().includes('Фауна') && !squares().includes('Деревня'), 'another category pins its own types');
    assert.equal(root.querySelectorAll('.ke-tile').length, 1);
    // a category with one type has no sub-categories: they would repeat it
    face('История').click();
    await flush();
    assert.equal(root.querySelector('.ke-subs'), null);
    face('Герои').click();
    await flush();
    assert.deepEqual(squares(), ['Персонажи', 'Персоны', 'Рода и семьи', 'Компаньоны']);
  } finally { studio.destroy(); }
});

test('the tree of the category: «Все записи» and every record with what is inside it; a click opens that very record, a child as well', async () => {
  const { studio, root, encyclopedia } = harness();
  try {
    await firstWorld(root);
    const { addEntry } = await import('../src/core/worlds.js');
    const worldId = encyclopedia.data.worlds[0].id;
    const bar = encyclopedia.apply(data => addEntry(data, { worldId, type: 'city', name: 'Бар Алиби' })).entry;
    const hall = encyclopedia.apply(data => addEntry(data, { worldId, type: 'room', name: 'Главный зал', parentId: bar.id })).entry;
    encyclopedia.apply(data => addEntry(data, { worldId, type: 'room', name: 'Стойка', parentId: hall.id }));
    await flush();
    const names = () => [...root.querySelectorAll('.ke-tree .ke-node')].map(node => node.textContent);
    assert.ok(root.querySelector('.ke-tree'), 'the tree stands at the left from the start');
    assert.deepEqual([...root.querySelectorAll('.ke-tile .ke-nm')].map(node => node.textContent), ['Бар Алиби'], 'the list shows the top level');
    assert.equal(root.querySelector('.ke-holds').textContent, 'внутри: 1');
    // the tree is open from the start
    assert.deepEqual(names(), ['Все записи', 'Бар Алиби'], 'what is inside starts folded');
    byLabel(root, 'Показать вложенные').click();
    await flush();
    assert.equal(root.querySelector('.ke-blockname').textContent, 'Бар Алиби');
    assert.deepEqual([...root.querySelectorAll('.ke-tile .ke-nm')].map(node => node.textContent).sort(), ['Бар Алиби', 'Главный зал', 'Стойка']);
    assert.equal(root.querySelector('.ke-foldn').textContent, '1', 'a folded record says how many are inside');
    const arrow = () => root.querySelector('.ke-tree .ke-fold:not(.none)');
    arrow().click();
    await flush();
    assert.deepEqual(names(), ['Все записи', 'Бар Алиби', 'Главный зал'], 'one level opens, the next stays folded');
    // a click on a child opens the card of the child, not of its mother
    [...root.querySelectorAll('.ke-tree .ke-node')].find(node => node.textContent === 'Главный зал').click();
    await flush();
    assert.equal(root.querySelector('.ke-fgrid input[aria-label="Название"]').value, 'Главный зал');
    assert.ok(root.querySelector('.ke-tree'), 'the tree stays beside the card');
    assert.ok([...root.querySelectorAll('.ke-tree .ke-node')].find(node => node.textContent === 'Главный зал').classList.contains('on'));
    // «Все записи» comes back to the list
    root.querySelector('.ke-tree .ke-node').click();
    await flush();
    assert.ok(root.querySelector('.ke-tile'));
    arrow().click();
    await flush();
    assert.deepEqual(names(), ['Все записи', 'Бар Алиби'], 'the arrow folds it again');
  } finally { studio.destroy(); }
});

test('a world is renamed from the toolbar; a card is moved to another world with what is inside it', async () => {
  const { studio, root, encyclopedia } = harness();
  try {
    await firstWorld(root, 'Тарантрис');
    const { addEntry, addWorld } = await import('../src/core/worlds.js');
    encyclopedia.apply(data => addWorld(data, { name: 'Токийские мстители', kind: 'fandom' }));
    const [mine, fandom] = encyclopedia.data.worlds;
    // rename
    await flush();
    root.querySelector('button.ke-wname').dispatchEvent(new window.MouseEvent('dblclick', { bubbles: true }));
    await flush();
    const field = root.querySelector('input[aria-label="Новое название мира"]');
    field.value = 'Тарантрис-новый';
    // a press aside keeps what was typed
    await flush();
    root.querySelector('.ke-toolbar').dispatchEvent(new window.MouseEvent('pointerdown', { bubbles: true, composed: true }));
    await flush();
    assert.equal(encyclopedia.data.worlds[0].name, 'Тарантрис-новый');
    assert.equal(root.querySelector('.ke-wname').textContent, 'Тарантрис-новый');
    // move
    const flat = encyclopedia.apply(data => addEntry(data, { worldId: mine.id, type: 'room', name: 'Квартира' })).entry;
    encyclopedia.apply(data => addEntry(data, { worldId: mine.id, type: 'room', name: 'Ванная', parentId: flat.id }));
    await flush();
    const tile = [...root.querySelectorAll('.ke-tile')].find(node => node.textContent.includes('Квартира'));
    tile.querySelector('.ke-tb').click();
    await flush();
    assert.equal(root.querySelector('.ke-move'), null, 'the move block is folded behind a small button');
    byLabel(root, 'Перенести или клонировать в другой мир').click();
    await flush();
    const target = root.querySelector('select[aria-label="В какой мир перенести"]');
    assert.ok(target, 'the move block is on the card');
    assert.match(root.querySelector('.ke-move').textContent, /вместе с вложенными \(1\)/);
    byText(root, 'Перенести').click();
    await flush();
    assert.equal(encyclopedia.data.entries.find(entry => entry.id === flat.id).worldId, mine.id, 'no world chosen: nothing moves');
    target.value = fandom.id;
    byText(root, 'Перенести').click();
    await flush();
    assert.deepEqual(encyclopedia.data.entries.map(entry => entry.worldId), [fandom.id, fandom.id]);
    assert.match(root.querySelector('.ke-cardbar .ke-badge').textContent, /Токийские мстители/);
  } finally { studio.destroy(); }
});

test('related species on the card of an animal: a variant is added, the base is chosen, the family is shown', async () => {
  const { studio, root, encyclopedia } = harness();
  try {
    await firstWorld(root);
    const { addEntry } = await import('../src/core/worlds.js');
    const worldId = encyclopedia.data.worlds[0].id;
    const hare = encyclopedia.apply(data => addEntry(data, { worldId, type: 'fauna', name: 'Заяц' })).entry;
    const city = encyclopedia.apply(data => addEntry(data, { worldId, type: 'city', name: 'Аспенвич' })).entry;
    await flush();
    [...root.querySelectorAll('.ke-navitem')].find(node => node.querySelector('.ke-navname').textContent === 'Живой мир').click();
    await flush();
    root.querySelector('.ke-tile .ke-tb').click();
    await flush();
    assert.ok(root.querySelector('.ke-kin'), 'the block of related species is on the card of an animal');
    byText(root, '＋ Разновидность').click();
    await flush();
    const variant = encyclopedia.data.entries.find(entry => entry.kinOf === hare.id);
    assert.ok(variant, 'a variant was made');
    assert.equal(variant.name, 'Заяц: новая разновидность');
    assert.ok(variant.sections.some(section => section.title === 'Отличия от основного вида'));
    assert.match(root.querySelector('.ke-kin').textContent, /Основной вид:[\s\S]*Заяц/);
    assert.equal(root.querySelector('.ke-kin select').value, hare.id);
    void city;
  } finally { studio.destroy(); }
});

test('the rule «Секрет»: the box «Кто знает этот секрет» appears, names are added and taken out, and they are kept in the section', async () => {
  const { studio, root, encyclopedia } = harness();
  try {
    await firstWorld(root);
    byText(root, '＋ Запись').click();
    await flush();
    byText(root, '＋ Раздел').click();
    await flush();
    assert.equal(root.querySelector('.ke-knows'), null, 'only for the secret rule');
    type(root.querySelector('.ke-secrow select'), 'secret');
    await flush();
    assert.ok(root.querySelector('.ke-knows'));
    assert.match(root.querySelector('.ke-knows').textContent, /Пока никто не отмечен/);
    const add = name => { const field = root.querySelector('.ke-knows input'); field.value = name; byText(root, 'Добавить').click(); };
    add('Рэн');
    await flush();
    add('Мику');
    await flush();
    add('рэн');
    await flush();
    assert.deepEqual(encyclopedia.data.entries[0].sections.at(-1).knows, ['Рэн', 'Мику'], 'a name that is already there is not added twice');
    assert.match(root.querySelector('.ke-knows').textContent, /Раздел уходит модели, пока на сцене есть хотя бы один/);
    byText(root, 'Рэн ✕').click();
    await flush();
    assert.deepEqual(encyclopedia.data.entries[0].sections.at(-1).knows, ['Мику']);
  } finally { studio.destroy(); }
});

test('the page «Секреты» shows the secret sections of the encyclopedia too, with who knows them; the names are changed there', async () => {
  const { studio, root, encyclopedia } = harness();
  try {
    await firstWorld(root);
    byText(root, '＋ Запись').click();
    await flush();
    type(root.querySelector('.ke-fgrid input[aria-label="Название"]'), 'Тайна Мизариса');
    byText(root, '＋ Раздел').click();
    await flush();
    type(root.querySelector('.ke-secedit textarea'), 'Под городом спит дракон.');
    type(root.querySelector('.ke-secrow select'), 'secret');
    await flush();
    studio.show('secrets');
    await flush(); await flush();
    const cards = () => [...root.querySelectorAll('.ku-secret-card')];
    assert.equal(cards().length, 1, 'the secret of the encyclopedia is on the page');
    assert.match(cards()[0].textContent, /Тайна Мизариса · Новый раздел/);
    assert.match(cards()[0].textContent, /энциклопедия · Тарантрис · никто не отмечен: модель не получает/);
    assert.match(cards()[0].textContent, /Под городом спит дракон\./);
    // a name is added on the page and is kept in the section
    const field = cards()[0].querySelector('input');
    field.value = 'Рэн';
    byText(cards()[0], 'Добавить').click();
    await flush();
    assert.deepEqual(encyclopedia.data.entries[0].sections.at(-1).knows, ['Рэн']);
    assert.match(cards()[0].textContent, /в сцене никто не знает: модель молчит/);
    byText(cards()[0], 'Рэн ✕').click();
    await flush();
    assert.deepEqual(encyclopedia.data.entries[0].sections.at(-1).knows, []);
  } finally { studio.destroy(); }
});

test('a clan has its members: a card of the characters is bound to it, a role is written, a plain name is added, a member is taken out', async () => {
  const library = { ...emptyLibrary(), characters: [{ id: 'c1', folderId: '', name: 'Безымянный правитель' }, { id: 'c2', folderId: '', name: 'Старый жрец' }] };
  const { studio, root, encyclopedia } = harness({ library });
  try {
    await firstWorld(root);
    const { addEntry } = await import('../src/core/worlds.js');
    const worldId = encyclopedia.data.worlds[0].id;
    encyclopedia.apply(data => addEntry(data, { worldId, type: 'clan', name: 'Правящий род Вольтанеса' }));
    await flush();
    [...root.querySelectorAll('.ke-nav button, nav button')].find(node => node.textContent.includes('Рода и семьи')).click(); await flush();
    [...root.querySelectorAll('.ke-tile')].find(node => node.textContent.includes('Правящий род')).querySelector('.ke-tb').click(); await flush();
    assert.match(root.querySelector('.ke-members').textContent, /Члены рода/);
    assert.match(root.querySelector('.ke-members').textContent, /Где хранятся люди/);
    assert.match(root.querySelector('.ke-members').textContent, /Состав рода в лоре не определён/);
    const pick = root.querySelector('.ke-members select[aria-label="Карточка персонажа"]');
    assert.equal(pick.querySelectorAll('option').length, 3, 'a hint and the two cards');
    pick.value = 'c1';
    type(root.querySelector('.ke-members input[aria-label="Роль нового члена рода"]'), 'правитель');
    byText(root, '＋ Подвязать карточку').click(); await flush();
    assert.deepEqual(encyclopedia.data.members.map(item => [item.cardId, item.role]), [['c1', 'правитель']]);
    assert.match(root.querySelector('.ke-members').textContent, /Безымянный правитель/);
    assert.equal(root.querySelector('.ke-members select[aria-label="Карточка персонажа"]').querySelectorAll('option').length, 2, 'a bound card is not offered again');
    type(root.querySelector('.ke-members input[aria-label="Ветвь рода"]'), 'старшая');
    assert.equal(encyclopedia.data.members[0].branch, 'старшая');
    type(root.querySelector('.ke-members input[aria-label="Имя без карточки"]'), 'Дальний родич', 'input');
    byText(root, '＋ Добавить имя без карточки').click(); await flush();
    assert.deepEqual(encyclopedia.data.members.map(item => item.name ?? item.cardId), ['c1', 'Дальний родич']);
    byText(root, '✕', '.ke-member button').click(); await flush();
    assert.deepEqual(encyclopedia.data.members.map(item => item.name ?? item.cardId), ['Дальний родич']);
  } finally { studio.destroy(); }
});

test('the card of a place shows the records inside it as a gallery at the bottom (a list by the button) and makes a new one there; several cards are ticked and carried to another world at once', async () => {
  const { studio, root, encyclopedia } = harness();
  try {
    await firstWorld(root, 'Свой');
    const { addEntry, addWorld } = await import('../src/core/worlds.js');
    encyclopedia.apply(data => addWorld(data, { name: 'Токийские мстители', kind: 'fandom' }));
    const [mine, fandom] = encyclopedia.data.worlds;
    const city = encyclopedia.apply(data => addEntry(data, { worldId: mine.id, type: 'city', name: 'Город' })).entry;
    encyclopedia.apply(data => addEntry(data, { worldId: mine.id, type: 'district', name: 'Старый район', parentId: city.id }));
    const lone = encyclopedia.apply(data => addEntry(data, { worldId: mine.id, type: 'city', name: 'Другой город' })).entry;
    await flush();
    const names = () => [...root.querySelectorAll('.ke-tile .ke-nm')].map(node => node.textContent);
    assert.deepEqual(names().sort(), ['Город', 'Другой город'], 'the top level of the category');
    byLabel(root, 'Показать вложенные').click();
    await flush();
    assert.deepEqual(names(), ['Город', 'Старый район', 'Другой город'], 'the mother first, what lies in her after her');
    assert.deepEqual([...root.querySelectorAll('.ke-blockname')].map(node => node.textContent), ['Город', 'Без вложенных']);
    [...root.querySelectorAll('.ke-tile')].find(node => node.querySelector('.ke-nm').textContent === 'Город').querySelector('.ke-tb').click();
    await flush();
    assert.equal(root.querySelector('.ke-kids'), null, 'the sections are the first tab');
    byText(root, 'Внутри · 1').click();
    await flush();
    assert.match(root.querySelector('.ke-kids .ke-mini').textContent, /Старый район/);
    byText(root.querySelector('.ke-kids'), '☰').click();
    await flush();
    assert.match(root.querySelector('.ke-kids .ke-kidrow').textContent, /Старый район/, 'a list by the button');
    byText(root, '＋ Внутри').click();
    await flush();
    byText(root, 'Создать').click();
    await flush();
    const made = encyclopedia.data.entries.find(entry => entry.parentId === city.id && entry.name === 'Новая запись');
    assert.ok(made, 'a new record is made inside the city');
    assert.equal(made.type, 'district', 'a city holds districts by default');
    assert.equal(root.querySelector('.ke-fgrid input[aria-label="Название"]').value, 'Новая запись', 'and it opens at once');
    // the way back: the crumbs lead to what lies inside the city
    byText(root.querySelector('.ke-crumbs'), 'Город').click();
    await flush();
    assert.ok(root.querySelector('.ke-kids'), 'back on the tab «Внутри» of the city');
    // back to the list: choosing mode, tick two, carry
    byText(root, '✕ Закрыть').click();
    await flush();
    byLabel(root, 'Выбрать несколько')?.click();
    await flush();
    const tiles = [...root.querySelectorAll('.ke-tile')];
    assert.ok(tiles.length >= 2, 'the list is back');
    tiles.find(node => node.textContent.includes('Другой город')).querySelector('.ke-tb').click();
    await flush();
    // the list is drawn again after each tick
    [...root.querySelectorAll('.ke-tile')].find(node => /Город/.test(node.querySelector('.ke-nm').textContent) && !node.textContent.includes('Другой')).querySelector('.ke-tb').click();
    await flush();
    assert.match(root.querySelector('.ke-pickbar').textContent, /Отмечено: 2/);
    byText(root, 'Перенести отмеченные').click();
    await flush();
    assert.equal(encyclopedia.data.entries.find(entry => entry.id === lone.id).worldId, mine.id, 'no world chosen: nothing moves');
    root.querySelector('select[aria-label="В какой мир перенести отмеченные"]').value = fandom.id;
    byText(root, 'Перенести отмеченные').click();
    await flush();
    const moved = id => encyclopedia.data.entries.find(entry => entry.id === id).worldId;
    assert.equal(moved(lone.id), fandom.id);
    assert.equal(moved(city.id), fandom.id);
    assert.equal(moved(made.id), fandom.id, 'what sits inside a ticked card goes along');
    assert.ok(encyclopedia.data.entries.every(entry => entry.worldId === fandom.id), 'the district too');
  } finally { studio.destroy(); }
});

test('the plan for the model is made once for the same data, posts and settings, and again after any change', async () => {
  const { studio, root, encyclopedia } = harness({ sceneContext: () => ({ messages: ['Они пришли в Город.'], place: '', narratorIds: [], present: [] }) });
  try {
    await firstWorld(root, 'Мой мир');
    const { addEntry } = await import('../src/core/worlds.js');
    encyclopedia.apply(data => addEntry(data, { worldId: encyclopedia.data.worlds[0].id, type: 'city', name: 'Город' }));
    const first = encyclopedia.plan();
    assert.ok(first, 'the plan exists');
    assert.equal(encyclopedia.plan(), first, 'nothing changed: the same answer, not made again');
    encyclopedia.apply(data => addEntry(data, { worldId: encyclopedia.data.worlds[0].id, type: 'city', name: 'Ещё город' }));
    assert.notEqual(encyclopedia.plan(), first, 'a card was added: made again');
  } finally { studio.destroy(); }
});

test('the system of the world is split into magic and technology, religion stands in society, and several cards get a new type at once (also in a single world)', async () => {
  const { ENTRY_GROUPS } = await import('../src/core/worlds.js');
  assert.deepEqual(ENTRY_GROUPS.system, ['magic', 'technology', 'disease', 'system']);
  assert.ok(ENTRY_GROUPS.society.includes('religion'));
  const { studio, root, encyclopedia } = harness();
  try {
    await firstWorld(root, 'Мой мир');
    const { addEntry } = await import('../src/core/worlds.js');
    const worldId = encyclopedia.data.worlds[0].id;
    const a = encyclopedia.apply(data => addEntry(data, { worldId, type: 'system', name: 'Мана' })).entry;
    const b = encyclopedia.apply(data => addEntry(data, { worldId, type: 'system', name: 'Культ Сестёр' })).entry;
    await flush();
    [...root.querySelectorAll('.ke-navitem')].find(node => node.querySelector('.ke-navname').textContent === 'Системы мира').click();
    await flush();
    byLabel(root, 'Выбрать несколько')?.click();
    await flush();
    assert.equal(encyclopedia.data.worlds.length, 1, 'one world only: the box still works');
    for (const node of root.querySelectorAll('.ke-tile')) node.querySelector('.ke-tb').click(), await flush();
    byText(root, 'Сменить тип').click();
    await flush();
    assert.equal(encyclopedia.data.entries.find(entry => entry.id === a.id).type, 'system', 'no type chosen: nothing changes');
    const pick = value => { const select = root.querySelector('select[aria-label="Новый тип для отмеченных"]'); select.value = value; };
    // the ticks are drawn again after each press, so the card to be changed is ticked once more
    const tick = name => [...root.querySelectorAll('.ke-tile')].find(node => node.querySelector('.ke-nm').textContent === name);
    for (const name of ['Мана', 'Культ Сестёр']) { const node = tick(name); if (node && !node.classList.contains('picked')) node.querySelector('.ke-tb').click(), await flush(); }
    pick('magic');
    byText(root, 'Сменить тип').click();
    await flush();
    assert.equal(encyclopedia.data.entries.find(entry => entry.id === a.id).type, 'magic');
    assert.equal(encyclopedia.data.entries.find(entry => entry.id === b.id).type, 'magic');
    assert.ok(encyclopedia.data.entries.find(entry => entry.id === a.id).sections.some(section => section.title === 'Источник и принцип'), 'the sections of the new type are added');
  } finally { studio.destroy(); }
});

test('a clan in the tree holds its people; a click on a person leads to the library of characters', async () => {
  const { normalizeLibrary } = await import('../src/core/location-library.js');
  const library = normalizeLibrary({ ...emptyLibrary(), characters: [{ id: 'card-1', name: 'Мира', folderId: '', sections: [] }] });
  const { studio, root, encyclopedia } = harness({ library });
  try {
    await firstWorld(root);
    const { addEntry, addMember } = await import('../src/core/worlds.js');
    const worldId = encyclopedia.data.worlds[0].id;
    const clan = encyclopedia.apply(data => addEntry(data, { worldId, type: 'clan', name: 'Род Ортега' })).entry;
    encyclopedia.apply(data => addMember(data, clan.id, { cardId: 'card-1', role: 'наследница' }));
    encyclopedia.apply(data => addMember(data, clan.id, { name: 'Без карточки' }));
    await flush();
    [...root.querySelectorAll('.ke-navitem')].find(node => node.querySelector('.ke-navname').textContent === 'Рода и семьи').click();
    await flush();
    const nodes = () => [...root.querySelectorAll('.ke-tree .ke-node')].map(node => node.textContent);
    // the tree is open from the start
    assert.deepEqual(nodes(), ['Все записи', 'Род Ортега']);
    root.querySelector('.ke-tree .ke-fold:not(.none)').click();
    await flush();
    assert.deepEqual(nodes(), ['Все записи', 'Род Ортега', '👤 Мира', '👤 Без карточки']);
    [...root.querySelectorAll('.ke-tree .ke-person')].find(node => node.textContent.includes('Мира')).click();
    await flush();
    assert.equal(studio.scopeId(), 'encyclopedia', 'the card opens in the encyclopedia itself');
    assert.ok(root.querySelector('.ke-pside'), 'on the shelf of the Archive: it has no world');
    assert.match(root.textContent, /Мира/);
    assert.ok(!root.querySelector('.content').textContent.includes('Не получилось показать страницу'), 'the page of the characters is drawn');
  } finally { studio.destroy(); }
});

test('the gallery of worlds comes first, clean, without the side menu; a world opens by its tile and the way back leads to the gallery', async () => {
  const { studio, root, encyclopedia } = harness();
  try {
    await flush(); await flush();
    await encyclopedia.load();
    const { addWorld } = await import('../src/core/worlds.js');
    encyclopedia.apply(data => addWorld(data, { name: 'Тарантрис', kind: 'original', description: 'Мир магии и летающих островов.' }));
    encyclopedia.apply(data => addWorld(data, { name: 'Токийские мстители', kind: 'fandom' }));
    await flush();
    assert.equal(root.querySelector('.ke-nav'), null, 'no side menu until a world is opened');
    assert.equal(root.querySelectorAll('.ke-wtile:not(.ke-archtile)').length, 2);
    assert.match(root.querySelector('.ke-wtile').textContent, /Мир магии и летающих островов\./, 'the description stands under the world');
    assert.equal(root.querySelector('.ke-wtile .ke-sw'), null, 'no switch on the tile of a world');
    assert.match(root.querySelector('.ke-wtile .ke-wnarr').textContent, /Нарратор не выбран/);
    [...root.querySelectorAll('.ke-wtile')].find(node => node.textContent.includes('Тарантрис')).querySelector('.ke-tb').click();
    await flush();
    assert.ok(root.querySelector('.ke-nav'), 'inside the world the categories stand on the left');
    assert.equal(root.querySelector('.ke-wname').textContent, 'Тарантрис');
    byText(root, '← Все миры').click();
    await flush();
    assert.equal(root.querySelector('.ke-nav'), null);
    assert.equal(root.querySelectorAll('.ke-wtile:not(.ke-archtile)').length, 2);
  } finally { studio.destroy(); }
});

test('the settings of a world: description, kind, folder, narrators of the whole world; folders and sub-folders; the list; ticking several to carry and remove', async () => {
  const { studio, root, encyclopedia } = harness();
  try {
    await flush(); await flush();
    await encyclopedia.load();
    const { addWorld, addEntry } = await import('../src/core/worlds.js');
    const a = encyclopedia.apply(data => addWorld(data, { name: 'Тарантрис', kind: 'original' })).world;
    const b = encyclopedia.apply(data => addWorld(data, { name: 'Токийские мстители', kind: 'fandom' })).world;
    encyclopedia.apply(data => addEntry(data, { worldId: b.id, type: 'city', name: 'Токио' }));
    await flush();
    const tileOf = name => [...root.querySelectorAll('.ke-wtile')].find(node => node.textContent.includes(name));
    // a folder, and a sub-folder in it
    byText(root, '＋ Папка').click();
    await flush();
    type(root.querySelector('input[aria-label="Название папки"]'), 'Фандомы', 'input');
    byText(root, 'Создать папку').click();
    await flush();
    assert.equal(encyclopedia.data.worldFolders.length, 1);
    assert.ok(root.querySelector('.ke-ftile'), 'a folder is a tile');
    root.querySelector('.ke-ftile .ke-tb').click();
    await flush();
    assert.match(root.querySelector('.ke-crumbs').textContent, /Все миры[\s\S]*Фандомы/, 'the way from the top is shown');
    byText(root, '＋ Папка').click();
    await flush();
    type(root.querySelector('input[aria-label="Название папки"]'), 'Аниме', 'input');
    byText(root, 'Создать папку').click();
    await flush();
    assert.equal(encyclopedia.data.worldFolders.find(folder => folder.name === 'Аниме').parentId, encyclopedia.data.worldFolders.find(folder => folder.name === 'Фандомы').id);
    // the settings of a world: the pencil on its tile
    byText(root, 'Все миры').click();
    await flush();
    tileOf('Токийские мстители').querySelector('.ke-wtools button').click();
    await flush();
    assert.ok(root.querySelector('.ke-worldedit'), 'the settings open');
    const description = root.querySelector('textarea[aria-label="Описание мира"]');
    description.value = 'Токио, где мстят.';
    const folder = root.querySelector('select[aria-label="Папка мира"]');
    folder.value = encyclopedia.data.worldFolders.find(folder => folder.name === 'Аниме').id;
    const narrators = [...root.querySelectorAll('.ke-worldedit select')].find(node => node.getAttribute('aria-label') === 'Нарраторы мира');
    assert.ok(narrators, 'the world is bound to narrators here, not every card');
    byText(root, 'Сохранить').click();
    await flush();
    const saved = encyclopedia.data.worlds.find(world => world.id === b.id);
    assert.equal(saved.description, 'Токио, где мстят.');
    assert.equal(saved.folderId, folder.value);
    assert.equal(tileOf('Токийские мстители'), undefined, 'the world went into the folder: it is not at the top any more');
    // the search looks through the folders
    type(root.querySelector('input[aria-label="Поиск мира"]'), 'мстят', 'input');
    assert.ok(tileOf('Токийские мстители'), 'found by a word of the description');
    type(root.querySelector('input[aria-label="Поиск мира"]'), '', 'input');
    // the list
    byText(root, 'Список').click();
    await flush();
    assert.ok(root.querySelector('.ke-wlist'));
    assert.equal(root.querySelectorAll('.ke-wlist .ke-wrow').length, 2, 'the folder and the world at the top');
    // ticks: carry the world to the top folder... then remove
    byText(root, 'Выбрать несколько').click();
    await flush();
    const rowTick = name => [...root.querySelectorAll('.ke-wlist .ke-wrow')].find(row => row.textContent.includes(name)).querySelector('input[type=checkbox]');
    rowTick('Тарантрис').click();
    await flush();
    assert.match(root.querySelector('.ke-pickbar').textContent, /Отмечено: 1/);
    const target = root.querySelector('select[aria-label="Куда перенести отмеченное"]');
    target.value = encyclopedia.data.worldFolders.find(folder => folder.name === 'Фандомы').id;
    byText(root, 'Перенести').click();
    await flush();
    assert.equal(encyclopedia.data.worlds.find(world => world.id === a.id).folderId, encyclopedia.data.worldFolders.find(folder => folder.name === 'Фандомы').id);
    byText(root, 'Все миры').click();
    await flush();
    root.querySelector('.ke-wlist .ke-link').click();
    await flush();
    const ticks = [...root.querySelectorAll('.ke-wlist .ke-wrow input[type=checkbox]')];
    assert.ok(ticks.length >= 1);
    byText(root, 'Все здесь').click();
    await flush();
    byText(root, 'Удалить отмеченные').click();
    await flush();
    assert.ok(encyclopedia.data.worlds.some(world => world.id === a.id), 'it asks first');
    [...root.querySelectorAll('.ke-pickbar button')].find(node => /^Точно удалить/.test(node.textContent)).click();
    await flush();
    assert.equal(encyclopedia.data.worlds.some(world => world.id === a.id), false, 'the ticked world is removed');
  } finally { studio.destroy(); }
});

test('«Внутри»: a ready record is put inside and taken out; what was tied to a section stays until the user decides', async () => {
  const { studio, root, encyclopedia } = harness();
  try {
    await firstWorld(root);
    const { addEntry, attachCard } = await import('../src/core/worlds.js');
    const worldId = encyclopedia.data.worlds[0].id;
    const country = encyclopedia.apply(data => addEntry(data, { worldId, type: 'country', name: 'Вольтанес' })).entry;
    const folk = encyclopedia.apply(data => addEntry(data, { worldId, type: 'folk', name: 'Северяне' })).entry;
    const guild = encyclopedia.apply(data => addEntry(data, { worldId, type: 'organization', name: 'Гильдия' })).entry;
    // made by an earlier version: the guild is tied to a section, it lies nowhere
    encyclopedia.apply(data => attachCard(data, country.id, data.entries.find(item => item.id === country.id).sections[0].id, guild.id));
    const stored = id => encyclopedia.data.entries.find(entry => entry.id === id);
    await flush();
    [...root.querySelectorAll('.ke-tile')].find(node => node.textContent.includes('Вольтанес')).querySelector('.ke-tb').click();
    await flush();
    assert.equal(byText(root, '＋ Подвязать'), undefined, 'sections hold text only');
    byText(root, 'Внутри · 1').click();
    await flush();
    assert.match(root.querySelector('.ke-loose').textContent, /Гильдия[\s\S]*раздел: Базовая информация/);
    byText(root, '＋ Внутри').click();
    await flush();
    byText(root, 'Найти готовую').click();
    await flush();
    type(root.querySelector('select[aria-label="Какую запись положить внутрь"]'), folk.id);
    byText(root, 'Положить внутрь').click();
    await flush();
    assert.equal(stored(folk.id).parentId, country.id);
    byText(root.querySelector('.ke-loose'), 'Перенести внутрь').click();
    await flush();
    assert.equal(stored(guild.id).parentId, country.id);
    assert.equal(root.querySelector('.ke-loose'), null);
    assert.equal(root.querySelectorAll('.ke-kid').length, 2);
    root.querySelector('button[aria-label^="Вынести «Гильдия»"]').click();
    await flush();
    assert.equal(stored(guild.id).parentId, undefined, 'one level up: the top');
    assert.equal(stored(country.id).sections[0].cards, undefined, 'the old tie goes with it');
    assert.ok(stored(guild.id), 'the card itself stayed');
    assert.equal(root.querySelector('.ke-loose'), null, 'and it does not come back as a tie');
  } finally { studio.destroy(); }
});

test('a section is pinned from its list; the pin opens it in the world of the chat', async () => {
  const { studio, root, encyclopedia } = harness({ sceneContext: () => ({ messages: [], narratorIds: ['kira.png'] }) });
  try {
    await firstWorld(root);
    byLabel(root, 'Закрепить раздел «Локации»').click();
    await flush();
    assert.deepEqual(encyclopedia.pins(), [{ group: 'place', type: 'all' }]);
    assert.equal(byLabel(root, 'Открепить раздел «Локации»').textContent, '★');
    byText(root, '← Все миры').click();
    await flush();
    encyclopedia.requestPlace({ group: 'people', type: 'folk' });
    encyclopedia.refresh();
    await flush();
    assert.equal(root.querySelector('.ke-wname').textContent, 'Тарантрис');
    assert.equal(root.querySelector('.ke-navitem.sub.on .ke-navname').textContent, 'Народ');
    byLabel(root, 'Закрепить раздел «Народ»').click();
    await flush();
    assert.equal(encyclopedia.pins().length, 2);
    byLabel(root, 'Открепить раздел «Народ»').click();
    await flush();
    assert.deepEqual(encyclopedia.pins(), [{ group: 'place', type: 'all' }]);
  } finally { studio.destroy(); }
});

test('the list of records is a gallery or rows; several are ticked and removed at once (what was inside them rises)', async () => {
  const { studio, root, encyclopedia } = harness();
  try {
    await firstWorld(root);
    const { addEntry } = await import('../src/core/worlds.js');
    const worldId = encyclopedia.data.worlds[0].id;
    const city = encyclopedia.apply(data => addEntry(data, { worldId, type: 'city', name: 'Город' })).entry;
    encyclopedia.apply(data => addEntry(data, { worldId, type: 'district', name: 'Район', parentId: city.id }));
    encyclopedia.apply(data => addEntry(data, { worldId, type: 'city', name: 'Лишний' }));
    await flush();
    byLabel(root, 'Показать вложенные').click();
    await flush();
    assert.equal(root.querySelectorAll('.ke-tile').length, 3);
    byText(root, '☰').click();
    await flush();
    assert.equal(root.querySelectorAll('.ke-tile').length, 0);
    assert.equal(root.querySelectorAll('.ke-erow').length, 3, 'rows instead of tiles');
    byLabel(root, 'Выбрать несколько').click();
    await flush();
    const tick = name => [...root.querySelectorAll('.ke-erow')].find(row => row.textContent.includes(name)).querySelector('input[type=checkbox]');
    tick('Город').click();
    await flush();
    byText(root, 'Удалить отмеченные').click();
    await flush();
    assert.equal(encyclopedia.data.entries.length, 3, 'it asks first');
    byText(root, 'Точно удалить записей: 1?').click();
    await flush();
    assert.deepEqual(encyclopedia.data.entries.map(entry => entry.name).sort(), ['Лишний', 'Район']);
    assert.equal(encyclopedia.data.entries.find(entry => entry.name === 'Район').parentId, undefined, 'the district rose to the top');
  } finally { studio.destroy(); }
});

function type_text(node, value) { node.value = value; node.dispatchEvent(new window.Event('change', { bubbles: true })); }

test('every record of a big world can be chosen in «Входит в»; the key words are asked only by their rule', async () => {
  const { studio, root, encyclopedia } = harness();
  try {
    await firstWorld(root);
    byText(root, '＋ Запись').click();
    await flush();
    const open = encyclopedia.data.entries[0];
    encyclopedia.apply(data => {
      let next = data;
      for (let i = 0; i < 620; i += 1) next = addEntry(next, { worldId: open.worldId, type: open.type, name: `Место ${i}` }).data;
      return next;
    });
    byText(root, '＋ Раздел').click();
    await flush();
    // «Входит в» finds a card by the letters; a record of a big world is reached by a few of them
    const find = root.querySelector('input[aria-label="Входит в"]');
    find.dispatchEvent(new window.Event('focus'));
    assert.ok(root.querySelector('.ke-find-group'), 'the cards are sorted under headings');
    find.value = 'место 61';
    find.dispatchEvent(new window.Event('input', { bubbles: true }));
    const items = [...root.querySelectorAll('.ke-find-item')].map(node => node.querySelector('.ke-find-name').textContent);
    assert.ok(items.includes('Место 612') && items.every(name => name.toLowerCase().includes('место 61')), items.join());
    [...root.querySelectorAll('.ke-find-item')].find(node => node.textContent.startsWith('Место 612')).dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    await flush();
    assert.equal(encyclopedia.data.entries.find(entry => entry.id === open.id).parentId, encyclopedia.data.entries.find(entry => entry.name === 'Место 612').id);
    assert.equal(root.querySelector('.ke-secrow input[aria-label="Ключевые слова"]').closest('.ke-field').hidden, true);
    type(root.querySelector('.ke-secrow select'), 'keys');
    await flush();
    assert.equal(root.querySelector('.ke-secrow input[aria-label="Ключевые слова"]').closest('.ke-field').hidden, false);
  } finally { studio.destroy(); }
});

test('the card opens beside the list: the arrows walk the list, the card can take the whole width, ✕ closes it', async () => {
  const { studio, root, encyclopedia } = harness();
  try {
    await firstWorld(root);
    const { addEntry } = await import('../src/core/worlds.js');
    const worldId = encyclopedia.data.worlds[0].id;
    for (const name of ['Алая гавань', 'Белый брод']) encyclopedia.apply(data => addEntry(data, { worldId, type: 'city', name }));
    await flush();
    root.querySelector('.ke-tile .ke-tb').click();
    await flush();
    const title = () => root.querySelector('.ke-side input[aria-label="Название"]').value;
    assert.equal(title(), 'Алая гавань');
    assert.equal(root.querySelectorAll('.ke-tile').length, 2, 'the list stays');
    assert.equal(root.querySelector('.ke-tile.open .ke-nm').textContent, 'Алая гавань');
    assert.equal(byText(root, '‹').disabled, true);
    byText(root, '›').click();
    await flush();
    assert.equal(title(), 'Белый брод');
    byText(root, '⇤').click();
    await flush();
    assert.ok(root.querySelector('.ke-pane.wide'));
    byText(root, '✕ Закрыть').click();
    await flush();
    assert.equal(root.querySelector('.ke-side'), null);
    assert.equal(root.querySelectorAll('.ke-tile').length, 2);
  } finally { studio.destroy(); }
});

test('«Паспорт мира»: the technical folder of a world keeps the plan, the queue and the four notes of the AU', async () => {
  const { studio, root, encyclopedia } = harness();
  try {
    await firstWorld(root);

    byLabel(root, 'Паспорт мира').click();
    await flush();
    type(root.querySelector('textarea[aria-label="О мире"]'), 'Портовый город.');
    assert.equal(encyclopedia.data.worlds[0].passport.about, 'Портовый город.');
    type(root.querySelector('select[aria-label="Статус: Основа"]'), 'done');
    await flush();
    assert.equal(encyclopedia.data.worlds[0].passport.plan.base, 'done');
    assert.match(root.querySelector('.ke-passport').textContent, /Следующий шаг: «Мироздание» → «Правила мира»/);
    type(root.querySelector('textarea[aria-label="Что иначе в мире"]'), 'магии нет', 'input');
    byText(root, 'Сохранить АУ').click();
    await flush();
    assert.equal(encyclopedia.data.worlds[0].au.world, 'магии нет');
    [...root.querySelectorAll('.ke-navitem')].find(node => node.querySelector('.ke-navname').textContent === 'Локации').click();
    await flush();
    assert.equal(root.querySelector('.ke-au'), null);
  } finally { studio.destroy(); }
});


test('the Archive is a tile of the gallery: its cards are ticked and carried into a world; there it is shown with its editor beside the list', async () => {
  const { addLibraryCharacter } = await import('../src/core/location-library.js');
  const library = addLibraryCharacter(emptyLibrary(), { name: 'Мира' }).library;
  const moved = [];
  const { studio, root, encyclopedia } = harness({ library, callbacks: { onWorldCardMove: payload => { moved.push(payload); library.characters[0].worldId = payload.worldId || undefined; return Promise.resolve(); } } });
  try {
    await firstWorld(root);
    const worldId = encyclopedia.data.worlds[0].id;
    [...root.querySelectorAll('.ke-navitem')].find(node => node.querySelector('.ke-navname').textContent === 'Персонажи').click();
    await flush();
    byText(root, 'Взять из Архива').click();
    await flush();
    assert.equal(root.querySelector('.ke-wname').textContent, 'Архив');
    root.querySelector('.ke-ptile').click();
    await flush();
    assert.equal(root.querySelector('select[aria-label="В какой мир перенести отмеченных"]').value, worldId, 'the world it was opened from is chosen already');
    byText(root, 'Перенести в мир').click();
    await flush(); await flush();
    assert.deepEqual(moved, [{ cardIds: [library.characters[0].id], worldId }]);
    byText(root, '← Все миры').click();
    await flush();
    assert.match(root.querySelector('.ke-archtile').textContent, /Персонажей: 0/);
    assert.equal(root.querySelector('.ke-archtile .ke-wtools'), null, 'the Archive cannot be removed or renamed');
    root.querySelector('.ke-wtile:not(.ke-archtile) .ke-tb').click();
    await flush();
    [...root.querySelectorAll('.ke-navitem')].find(node => node.querySelector('.ke-navname').textContent === 'Персонажи').click();
    await flush();
    root.querySelector('.ke-ptile').click();
    await flush();
    assert.ok(root.querySelector('.ke-pside .ku-wcard'), 'the editor of the card stands beside the list');
    assert.ok(byText(root, 'В Архив'));
    const card = root.querySelector('.ke-pside .ku-ccard');
    assert.ok(card.children[0].classList.contains('ku-cfoot'), 'the buttons of the card stand first, no scrolling down to them');
  } finally { studio.destroy(); }
});

test('closing the window forgets where one was: it opens on the gallery of worlds again; folding keeps the place', async () => {
  const { studio, root } = harness();
  try {
    await firstWorld(root);
    assert.ok(root.querySelector('.ke-nav'), 'inside the world');
    studio.close(true);
    studio.open();
    await flush();
    assert.ok(root.querySelector('.ke-nav'), 'folded: the same place');
    studio.close();
    studio.open();
    await flush();
    assert.equal(root.querySelector('.ke-nav'), null, 'closed: the gallery');
  } finally { studio.destroy(); }
});

test('the Archive: the term is set there, worlds can be put away and brought back, closets are chosen by world first', async () => {
  const saved = [];
  const { studio, root, encyclopedia } = harness({ callbacks: { onArchiveSettings: patch => { saved.push(patch); } } });
  try {
    await firstWorld(root);
    root.querySelector('.ke-navitem') && [...root.querySelectorAll('button')].find(node => node.textContent.includes('Все миры')).click();
    await flush();
    const { updateWorld } = await import('../src/core/worlds.js');
    const id = encyclopedia.data.worlds[0].id;
    encyclopedia.apply(data => updateWorld(data, id, { archived: true }).data);
    studio.update();
    await flush();
    assert.equal(root.querySelectorAll('.ke-wtile:not(.ke-archtile)').length, 0, 'a world put away leaves the gallery');
    root.querySelector('.ke-archtile .ke-tb').click();
    await flush();
    type(root.querySelector('input[aria-label="Через сколько дней удалять из Архива"]'), '30');
    await flush();
    assert.deepEqual(saved, [{ days: 30 }]);
    byText(root, 'Миры · 1').click();
    await flush();
    byText(root, 'Вернуть').click();
    await flush();
    assert.equal(encyclopedia.data.worlds[0].archived, undefined);
  } finally { studio.destroy(); }
});

test('a record goes into the Archive from its card, waits on the shelf «Записи» and comes back', async () => {
  const { studio, root, encyclopedia } = harness();
  try {
    await firstWorld(root);
    const worldId = encyclopedia.data.worlds[0].id;
    const made = encyclopedia.apply(data => addEntry(data, { worldId, type: 'city', name: 'Сибуя' }));
    encyclopedia.requestFocus(made.entry.id);
    studio.update(); await flush();
    byLabel(root, 'В Архив').click(); await flush();
    assert.equal(encyclopedia.data.entries[0].archived, true);
    assert.equal(root.querySelector('.ke-side'), null, 'the card closed');
    byText(root, '← Все миры').click(); await flush();
    root.querySelector('.ke-archtile .ke-tb').click(); await flush();
    byText(root, 'Записи · 1').click(); await flush();
    assert.match(root.querySelector('.ke-awrow').textContent, /Сибуя/);
    byText(root.querySelector('.ke-awrow'), 'Вернуть').click(); await flush();
    assert.equal(encyclopedia.data.entries[0].archived, undefined);
    assert.equal(root.querySelector('.ke-awrow'), null);
  } finally { studio.destroy(); }
});

test('currency, resources and things stand in a category of their own; an old pin of them follows', async () => {
  const { ENTRY_GROUPS, ENTRY_TYPES } = await import('../src/core/worlds.js');
  const { normalizePins } = await import('../src/core/encyclopedia-pins.js');
  assert.deepEqual(ENTRY_GROUPS.things, ['currency', 'resource', 'item']);
  assert.ok(!ENTRY_GROUPS.things.some(type => ENTRY_GROUPS.society.includes(type)));
  assert.equal(new Set(ENTRY_TYPES).size, ENTRY_TYPES.length);
  assert.deepEqual(normalizePins([{ group: 'society', type: 'item' }, { group: 'society', type: 'all' }]), [{ group: 'things', type: 'item' }, { group: 'society', type: 'all' }]);
});

test('the clans stand under «Герои»; the members of a clan are a gallery or a list', async () => {
  const { normalizePins } = await import('../src/core/encyclopedia-pins.js');
  assert.deepEqual(normalizePins([{ group: 'people', type: 'clan' }]), [{ group: 'kin', type: 'clan' }]);
  const { studio, root, encyclopedia } = harness();
  try {
    await firstWorld(root);
    const { addEntry, addMember } = await import('../src/core/worlds.js');
    const worldId = encyclopedia.data.worlds[0].id;
    const clan = encyclopedia.apply(data => addEntry(data, { worldId, type: 'clan', name: 'Род Ортега' })).entry;
    encyclopedia.apply(data => addMember(data, clan.id, { name: 'Дальний родич' }));
    await flush();
    const heroes = [...root.querySelectorAll('.ke-railitem[data-tile="heroes"] .ke-navname')].map(node => node.textContent);
    assert.deepEqual(heroes, ['Персонажи', 'Персоны', 'Рода и семьи', 'Компаньоны']);
    [...root.querySelectorAll('.ke-navitem')].find(node => node.querySelector('.ke-navname').textContent === 'Рода и семьи').click();
    await flush();
    [...root.querySelectorAll('.ke-tile')].find(node => node.textContent.includes('Род Ортега')).querySelector('.ke-tb').click();
    await flush();
    assert.equal(root.querySelectorAll('.ke-memgrid .ke-member.tile .ke-memcover').length, 1);
    const fold = () => root.querySelector('.ke-members').closest('details');
    assert.equal(fold().open, false, 'folded until opened');
    root.querySelector('button[title="Члены рода списком"]').click();
    await flush();
    assert.equal(root.querySelector('.ke-memgrid'), null);
    assert.equal(root.querySelectorAll('.ke-member').length, 1);
  } finally { studio.destroy(); }
});

test('an organization holds people too; a person of a world opens among the people of that world; the model gets them', async () => {
  const { studio, root, encyclopedia } = harness();
  try {
    await firstWorld(root);
    const { addEntry, addMember, membersOf } = await import('../src/core/worlds.js');
    const worldId = encyclopedia.data.worlds[0].id;
    const gang = encyclopedia.apply(data => addEntry(data, { worldId, type: 'organization', name: 'Бонтен' })).entry;
    encyclopedia.apply(data => addMember(data, gang.id, { name: 'Санзу', role: 'номер два', branch: 'исполнители' }));
    assert.equal(membersOf(encyclopedia.data, gang.id).length, 1);
    await flush();
    [...root.querySelectorAll('.ke-navitem')].find(node => node.querySelector('.ke-navname').textContent === 'Общество').click();
    await flush();
    [...root.querySelectorAll('.ke-tile')].find(node => node.textContent.includes('Бонтен')).querySelector('.ke-tb').click();
    await flush();
    assert.equal(root.querySelector('.ke-members'), null, 'no separate «Участники» block');
    [...root.querySelectorAll('button')].find(node => node.textContent.startsWith('Ключевые лица и управление')).click();
    await flush();
    assert.equal(root.querySelector('.ke-secedit textarea[aria-label="Текст раздела"]'), null, 'no general text');
    assert.ok(root.querySelector('select[aria-label="Когда раздел уходит модели"]'));
    assert.equal(root.querySelectorAll('.ke-orgman').length, 1);
    const duties = root.querySelector('.ke-orgman textarea[aria-label^="Полномочия и обязанности"]');
    duties.value = 'сбор долгов';
    duties.dispatchEvent(new window.Event('change', { bubbles: true }));
    assert.equal(membersOf(encyclopedia.data, gang.id)[0].duties, 'сбор долгов');
  } finally { studio.destroy(); }
});

test('tags and search: a tag set on a record filters the category; the whole encyclopedia is searched by text', async () => {
  const { configureTags } = await import('../src/shared/tag-hub.js');
  const { updateEntry } = await import('../src/core/worlds.js');
  const { studio, root, encyclopedia } = harness();
  configureTags({ entry: { group: entry => entry.type, cards: () => encyclopedia.data?.entries ?? [], write: changes => encyclopedia.apply(data => changes.reduce((next, change) => updateEntry(next, change.id, { tags: change.tags }), data)) } });
  try {
    await firstWorld(root);
    byText(root, '＋ Запись').click();
    await flush();
    const field = root.querySelector('.ke-card input[aria-label="Добавить тег"]');
    field.value = 'порт';
    field.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await flush(); await flush();
    assert.deepEqual(encyclopedia.data.entries[0].tags, ['порт']);
    assert.equal(root.querySelector('.ke-sticky .ku-tagfilter'), null, 'the tags wait behind «#»');
    root.querySelector('.ke-tagbtn').click();
    await flush();
    const bar = root.querySelector('.ke-sticky .ku-tagfilter');
    assert.match(bar.textContent, /#порт/);
    bar.querySelector('button.pick').click();
    await flush();
    assert.match(root.querySelector('.ke-listhost').textContent, /Новая запись/);
    byLabel(root, 'Поиск:').click();
    await flush();
    type(root.querySelector('.ke-everywhere input[type="search"]'), 'новая', 'input');
    const hit = root.querySelector('.ke-hit');
    assert.match(hit.textContent, /Новая запись[\s\S]*Тарантрис[\s\S]*#порт/);
    hit.click();
    await flush();
    assert.equal(root.querySelector('.ke-everywhere'), null);
    assert.ok(root.querySelector('.ke-card'));
    byLabel(root, 'Теги:').click();
    await flush();
    assert.match(root.querySelector('.ke-tagmanager').textContent, /#порт · 1/);
    byText(root.querySelector('.ke-tagmanager'), '← Назад').click();
    await flush();
    assert.equal(root.querySelector('.ke-tagmanager'), null);
  } finally { configureTags({}); studio.destroy(); }
});

test('«По смыслу» orders the records by what the search model answers, and says why when it cannot', async () => {
  let broken = false;
  const { studio, root } = harness({ callbacks: { onSenseSearch: async ({ texts }) => { if (broken) throw new Error('Поиск по смыслу выключен'); return texts.map(() => 0.5); } } });
  const wait = () => new Promise(resolve => setTimeout(resolve, 800));
  try {
    await firstWorld(root);
    byText(root, '＋ Запись').click();
    await flush();
    byLabel(root, 'Поиск:').click();
    await flush();
    byText(root, '≈ По смыслу').click();
    await flush();
    type(root.querySelector('.ke-everywhere input[type="search"]'), 'нечто совсем другое', 'input');
    assert.match(root.querySelector('.ke-found').textContent, /Ищу по смыслу/);
    await wait();
    assert.match(root.querySelector('.ke-hit').textContent, /Новая запись/);
    broken = true;
    type(root.querySelector('.ke-everywhere input[type="search"]'), 'ещё что-то', 'input');
    await wait();
    assert.match(root.querySelector('.ke-found').textContent, /выключен/);
  } finally { studio.destroy(); }
});

test('questionnaires are loaded from the shelf of a world: no way back to the former library', async () => {
  const { studio, root } = harness({});
  try {
    await firstWorld(root);
    for (const label of ['Персонажи', 'Персоны']) {
      [...root.querySelectorAll('.ke-navitem')].find(node => node.querySelector('.ke-navname').textContent === label).click();
      await flush();
      if (!root.querySelector('.ke-notes')) { byText(root, 'Анкеты из заметок').click(); await flush(); }
      assert.ok(root.querySelector('.ke-notes .ku-notesbar'), 'the check of the notes');
      assert.ok(root.querySelector('.ke-notes .ku-import'), 'the loading');
      assert.equal(Boolean(byText(root, 'Из таверны')), label === 'Персоны');
      assert.ok(!root.textContent.includes('Папки и загрузка анкет'));
      byText(root.querySelector('.ke-notes'), 'Закрыть').click();
      await flush();
      assert.equal(root.querySelector('.ke-notes'), null);
    }
  } finally { studio.destroy(); }
});

test('a classic lorebook is loaded from the toolbar: the list is shown first, then the ticked entries become cards with their keys', async () => {
  const { root, encyclopedia } = harness();
  await firstWorld(root);
  byText(root, '📚 Лорбук').click();
  await flush();
  const input = root.querySelector('input[aria-label="Файл лорбука"]');
  const book = { entries: {
    0: { uid: 0, key: ['Аспенвич'], comment: 'Город Аспенвич', content: 'Город на кромке вечной зимы.' },
    1: { uid: 1, key: ['чай', 'обряд'], comment: 'Чайные обряды', content: 'Чай подают гостям первым.' },
    2: { uid: 2, key: ['Война Трёх Королей'], comment: 'Война Трёх Королей', content: 'Длилась девять лет.' },
  } };
  Object.defineProperty(input, 'files', { value: [{ name: 'мир.json', text: async () => JSON.stringify(book) }] });
  input.dispatchEvent(new window.Event('change', { bubbles: true }));
  await flush(); await flush();
  assert.equal(root.querySelectorAll('.ke-lb-row').length, 3);
  assert.equal(encyclopedia.data.entries.length, 0, 'nothing is added before the button');
  // the person turns one entry off and changes the rule of another
  const rows = [...root.querySelectorAll('.ke-lb-row')];
  const off = rows[2].querySelector('input[type=checkbox]');
  off.checked = false;
  off.dispatchEvent(new window.Event('change', { bubbles: true }));
  const rule = rows[0].querySelector('.ke-lb-rule');
  rule.value = 'always';
  rule.dispatchEvent(new window.Event('change', { bubbles: true }));
  byText(root, 'Добавить в мир «Тарантрис»').click();
  await flush(); await flush();
  const names = encyclopedia.data.entries.map(entry => entry.name).sort();
  assert.deepEqual(names, ['Город Аспенвич', 'Чайные обряды']);
  const city = encyclopedia.data.entries.find(entry => entry.name === 'Город Аспенвич');
  assert.equal(city.sections[0].when, 'always');
  assert.deepEqual(city.sections[0].keys, ['Аспенвич']);
  assert.equal(encyclopedia.data.entries.find(entry => entry.name === 'Чайные обряды').sections[0].when, 'keys');
  assert.equal(root.querySelector('.ke-lorebook'), null, 'the page is closed after the import');
});

test('the notebook of a world with a lorebook: every entry is there, the moved ones are muted, a click copies', async () => {
  const { root, encyclopedia } = harness();
  await firstWorld(root);
  byText(root, '📚 Лорбук').click();
  await flush();
  const input = root.querySelector('input[aria-label="Файл лорбука"]');
  const book = { name: 'Мой лорбук', entries: [
    { uid: 0, key: ['Аспенвич'], comment: 'Город Аспенвич', content: 'Город на кромке вечной зимы.' },
    { uid: 1, key: ['Рин'], comment: 'Рин', content: 'Name: Рин\nAge: 19' },
  ] };
  Object.defineProperty(input, 'files', { value: [{ name: 'мир.json', text: async () => JSON.stringify(book) }] });
  input.dispatchEvent(new window.Event('change', { bubbles: true }));
  await flush(); await flush();
  byText(root, 'Добавить в мир «Тарантрис»').click();
  await flush(); await flush();
  const world = encyclopedia.data.worlds[0];
  assert.equal(world.notebook.notes.length, 2, 'both entries are in the notebook, the person too');
  assert.equal(world.notebook.name, 'Мой лорбук');
  const panel = root.querySelector('.ke-notebook');
  assert.ok(panel, 'the panel opens beside the page after the import');
  assert.ok(root.querySelector('.ke-withnotes .ke-nb-main'), 'the page stays, narrower');
  const notes = [...panel.querySelectorAll('.ke-nb-note')];
  assert.equal(notes.length, 2);
  assert.equal(notes.filter(node => node.classList.contains('moved')).length, 1, 'only the entry that became a card is muted');
  assert.match(notes.find(node => !node.classList.contains('moved')).textContent, /Рин/);
  // the button of the header and the list mode
  const toggle = [...root.querySelectorAll('button')].find(node => (node.getAttribute('aria-label') ?? '').startsWith('Блокнот'));
  assert.ok(toggle, 'the header has the notebook button');
  byText(panel, '☰').click();
  await flush();
  assert.ok(root.querySelector('.ke-nb-list.list'));
  // a click on the text copies it
  let copied = '';
  Object.defineProperty(globalThis.navigator ?? (globalThis.navigator = {}), 'clipboard', { configurable: true, value: { writeText: async text => { copied = text; } } });
  root.querySelector('.ke-nb-text').click();
  await flush();
  assert.match(copied, /Город на кромке|Name: Рин/);
  // the panel closes
  byText(root.querySelector('.ke-notebook'), '✕').click();
  await flush();
  assert.equal(root.querySelector('.ke-notebook'), null);
});
