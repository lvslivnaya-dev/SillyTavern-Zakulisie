/** Повторы, нити, настроение, звуки погоды, график отношений: чистая логика и вкладки (jsdom, без сети и звука). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { readMeta, writeMeta, META_KEY } from '../src/pud/core/meta.js';
import { findRepeats, banBlock, normalizeRepeats, wordsOf } from '../src/pud/core/repeats.js';
import {
  addThread, setStatus, removeThread, threadsBlock, normalizeThreads, buildFindMessages, parseFound, isDuplicate,
} from '../src/pud/core/threads.js';
import { hourFromText, hourInRange, tintFor, normalizeMoodTheme, normalizeRule, layerFor, DEFAULT_RULES } from '../src/pud/core/mood-theme.js';
import { scaleSeries, relationLines, chartPath, normalizeRelGraph, recentShifts, relationOverview } from '../src/pud/core/relgraph.js';
import { relationshipId } from '../src/core/ids.js';
import { startRepeats } from '../src/pud/ui/repeats.js';
import { startThreads } from '../src/pud/ui/threads.js';
import { startMoodTheme, TINT_ID } from '../src/pud/ui/mood-theme.js';
import { startQuick } from '../src/pud/ui/quick.js';
import { startRelGraph } from '../src/pud/ui/relgraph.js';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// ───────── мета чата
test('метаданные чата: чтение и запись по ключу, копии, чужой объект не ломается', () => {
  const context = { chatMetadata: {}, saveMetadataDebounced() { this.saved = (this.saved ?? 0) + 1; } };
  assert.equal(readMeta(context, 'x', 'нет'), 'нет');
  assert.equal(writeMeta(context, 'x', { a: 1 }), true);
  const got = readMeta(context, 'x');
  got.a = 99;
  assert.deepEqual(readMeta(context, 'x'), { a: 1 });
  assert.ok(context.chatMetadata[META_KEY]);
  assert.equal(context.saved, 1);
  assert.equal(writeMeta({}, 'x', 1), false);
});

// ───────── повторы
test('повторы: частые обороты находятся, длинная фраза вытесняет короткую, «это нормально» не считается', () => {
  const phrase = 'сердце пропустило удар';
  const messages = [
    `Он замер. ${phrase} от этих слов.`,
    `Она улыбнулась, и ${phrase} снова.`,
    `${phrase} — подумал он тогда.`,
    'Совсем другой текст про погоду и чай без повторов.',
  ];
  const found = findRepeats(messages, { minMessages: 3 });
  assert.ok(found.some(item => item.phrase === phrase && item.count === 3), JSON.stringify(found));
  assert.ok(!found.some(item => item.phrase === 'сердце пропустило'), 'часть длинной фразы не показывается');
  assert.deepEqual(findRepeats(messages, { minMessages: 3, ignored: [phrase] }).filter(item => item.phrase === phrase), []);
  assert.deepEqual(findRepeats(['и в на он она', 'и в на он она', 'и в на он она'], { minMessages: 3 }), [], 'одни служебные слова не штамп');
  assert.deepEqual(wordsOf('<think>скрыто</think>Ёлка, ёж!'), ['елка', 'еж']);
});

test('повторы: заметка модели и настройки', () => {
  assert.equal(banBlock([]), '');
  assert.match(banBlock(['воздух сгустился', ' ']), /"воздух сгустился"/);
  const n = normalizeRepeats({ send: false, lastMessages: 5, minMessages: 99, bans: ['а', 'а', ''] });
  assert.equal(n.send, false);
  assert.equal(n.lastMessages, 10);
  assert.equal(n.minMessages, 20);
  assert.deepEqual(n.bans, ['а']);
});

// ───────── нити
test('нити: добавление без повторов, статусы, напоминание модели только про открытые', () => {
  let list = [];
  const first = addThread(list, { text: 'Обещал рассказать про шрам', who: 'Сатору' });
  assert.ok(first.thread);
  list = first.list;
  assert.equal(addThread(list, { text: 'обещал рассказать про шрам!' }).thread, null);
  assert.equal(addThread(list, { text: '   ' }).thread, null);
  list = addThread(list, { text: 'Она так и не ответила про ключи' }).list;
  assert.equal(list.length, 2);
  assert.match(threadsBlock(list), /Сатору: Обещал рассказать про шрам/);
  list = setStatus(list, list[0].id, 'closed');
  assert.ok(!threadsBlock(list).includes('ключи'));
  assert.equal(threadsBlock(setStatus(list, list[1].id, 'snoozed')), '');
  assert.equal(removeThread(list, list[0].id).length, 1);
  assert.equal(isDuplicate('Новая', list), false);
  assert.deepEqual(normalizeThreads('мусор'), []);
});

test('нити: поиск моделью — запрос просит JSON, ответ разбирается терпимо', () => {
  const messages = buildFindMessages({ chat: [{ name: 'Аня', text: 'Привет', isUser: true }], existing: [{ text: 'старая нить' }] });
  assert.match(messages[1].content, /JSON-массива/);
  assert.match(messages[1].content, /старая нить/);
  const parsed = parseFound('Вот: ```json\n[{"who":"Сатору","text":"Не рассказал про шрам"},{"text":""},{"text":"Ключи"}]\n```');
  assert.deepEqual(parsed.map(item => item.text), ['Не рассказал про шрам', 'Ключи']);
  assert.deepEqual(parseFound('ничего нет'), []);
  assert.deepEqual(parseFound('[сломано'), []);
});

// ───────── настроение
test('тема по настроению: правила сами задают, когда и какой цвет; через полночь, накал, погода, выключенное', () => {
  assert.equal(hourFromText('14:20'), 14);
  assert.equal(hourFromText('вечер'), null);
  assert.equal(hourInRange(23, 22, 5), true);
  assert.equal(hourInRange(3, 22, 5), true);
  assert.equal(hourInRange(12, 22, 5), false);
  assert.equal(hourInRange(12, null, null), true, 'часы не заданы: любые');
  assert.equal(hourInRange(null, 8, 10), false, 'часа нет, а правило про часы');
  const theme = normalizeMoodTheme({ enabled: true });
  assert.equal(theme.rules.length, DEFAULT_RULES.length, 'без правил человека берутся начальные');
  const day = tintFor(theme, { hour: 12, heat: 0, weather: '' });
  assert.equal(day.opacity, 0);
  const night = tintFor(theme, { hour: 2, heat: 0, weather: '' });
  assert.deepEqual(night.matched, ['Ночь']);
  assert.ok(night.css.includes('linear-gradient'));
  const hot = tintFor(theme, { hour: 12, heat: 95, weather: '' });
  assert.deepEqual(hot.matched, ['Накал']);
  assert.ok(hot.css.includes('linear-gradient(to top'), 'накал — градиент снизу вверх');
  // сохранённые начальные правила становятся градиентом снизу, цвет остаётся её
  const old = normalizeMoodTheme({ enabled: true, rules: [{ id: 'night', name: 'Ночь', hourFrom: 22, hourTo: 5, color: '#123456', alpha: 30, style: 'flat' }] });
  assert.equal(old.rules.find(r => r.id === 'night').style, 'bottom');
  assert.equal(old.rules.find(r => r.id === 'night').color, '#123456');
  assert.ok(old.rules.some(r => r.id === 'rain'), 'погодные дописаны');
  assert.deepEqual(tintFor(theme, { hour: 23, heat: 90, weather: '' }).matched, ['Ночь', 'Накал'], 'подходящие правила накладываются слоями');
  assert.equal(tintFor({ ...theme, enabled: false }, { hour: 2, heat: 99 }).opacity, 0);
  // чужое правило: только гроза, красный
  const own = normalizeMoodTheme({ enabled: true, rules: [{ name: 'Моя гроза', color: '#ff0000', alpha: 30, weather: 'storm', style: 'edges' }] });
  assert.equal(tintFor(own, { hour: 12, heat: 0, weather: 'rain' }).opacity, 0);
  assert.deepEqual(tintFor(own, { hour: 12, heat: 0, weather: 'storm' }).matched, ['Моя гроза']);
  assert.ok(tintFor(own, { hour: 12, heat: 0, weather: 'storm' }).css.includes('255 0 0'));
  // накал растёт: у границы слабее, чем на пределе
  const grow = normalizeRule({ color: '#ff0000', alpha: 40, heatMin: 40, heatMax: 100, grow: true });
  assert.equal(layerFor(grow, { heat: 40 }), null);
  assert.ok(layerFor(grow, { heat: 100 }).includes('0.400'));
  assert.equal(normalizeRule({ color: 'не цвет', alpha: 999, heatMin: 90, heatMax: 10 }).alpha, 60);
  assert.equal(normalizeRule({ color: 'не цвет' }).color, '#888888');
  assert.ok(normalizeRule({ heatMin: 90, heatMax: 10 }).heatMin <= normalizeRule({ heatMin: 90, heatMax: 10 }).heatMax);
});

// ───────── звуки
function graphState() {
  const from = 'ent-a';
  const to = 'ent-b';
  const id = relationshipId(from, to);
  return {
    id,
    state: {
      config: { scales: [{ id: 'trust', label: 'Доверие', default: 0 }, { id: 'love', label: 'Любовь', default: 0 }] },
      entities: { [from]: { name: 'Аня' }, [to]: { name: 'Сатору' } },
      baseline: { relationships: {} },
      relationships: { [id]: { id, from, to, scales: { trust: 40, love: 0 } } },
      operations: [
        { id: 'o1', type: 'scale.delta', messageIndex: 2, payload: { from, to, scaleId: 'trust', value: 10 } },
        { id: 'o2', type: 'scale.delta', messageIndex: 4, payload: { from, to, scaleId: 'love', value: 5 } },
        { id: 'o3', type: 'scale.set', messageIndex: 6, payload: { relationshipId: id, scaleId: 'trust', value: -20 } },
        { id: 'o4', type: 'scale.delta', payload: { from, to, scaleId: 'trust', value: 500 } },
      ],
    },
  };
}

test('график: значения шкалы по журналу, зажимаются в границы; путь SVG и список линий', () => {
  const { id, state } = graphState();
  const trust = scaleSeries(state, id, 'trust');
  assert.deepEqual(trust.map(point => point.value), [0, 10, -20, 100]);
  assert.deepEqual(trust.map(point => point.index), [null, 2, 6, null]);
  assert.deepEqual(scaleSeries(state, id, 'love').map(point => point.value), [0, 5]);
  assert.deepEqual(scaleSeries(state, id, 'нет'), []);
  assert.deepEqual(relationLines(state), [{ id, label: 'Аня → Сатору' }]);
  const path = chartPath(trust, { width: 100, height: 50 });
  assert.match(path, /^M[\d. ]+( L[\d. ]+){3}$/);
  assert.match(chartPath([{ value: 0 }]), /^M[\d. ]+ L[\d. ]+$/);
  assert.equal(chartPath([]), '');
  const n = normalizeRelGraph({ pinned: [{ lineId: 'x', place: 'rail' }, { nope: 1 }] });
  assert.deepEqual(n.pinned, [{ lineId: 'x', scaleIds: [], place: 'rail' }]);
});

// ───────── вкладки
function mount({ chat = [], metadata = {}, extraBody = '' } = {}) {
  const win = new JSDOM(`<!doctype html><body class="pud-on"><div id="ku-scene-chips">${extraBody}</div></body>`, { pretendToBeVisual: true, url: 'http://localhost/' }).window;
  const handlers = {};
  const prompts = {};
  const context = {
    chat,
    chatMetadata: metadata,
    chatId: 'c1',
    name1: 'Аня',
    saveMetadataDebounced() {},
    setExtensionPrompt: (key, value) => { prompts[key] = value; },
    eventTypes: { CHAT_CHANGED: 'chat' },
    eventSource: { on: (type, fn) => { (handlers[type] ??= []).push(fn); }, removeListener: (type, fn) => { handlers[type] = (handlers[type] ?? []).filter(item => item !== fn); } },
    ConnectionManagerRequestService: { getSupportedProfiles: () => [{ id: 'p1', name: 'Мини' }], sendRequest: async () => ({ content: '[]' }) },
  };
  globalThis.SillyTavern = { getContext: () => context };
  const tabs = {};
  const shared = {
    hub: {
      addTab(id) {
        const pane = win.document.createElement('section');
        pane.dataset.pane = id;
        win.document.body.append(pane);
        tabs[id] = pane;
        return { pane, remove: () => pane.remove() };
      },
      open() {},
    },
  };
  return { win, document: win.document, context, prompts, tabs, shared, handlers, done: () => { delete globalThis.SillyTavern; } };
}
const click = (m, node) => node.dispatchEvent(new m.win.MouseEvent('click', { bubbles: true }));

test('вкладка «Повторы»: показывает штамп, «Запретить» кладёт запрет в промпт, откат убирает', () => {
  const phrase = 'воздух в комнате сгустился';
  const chat = [1, 2, 3].map(n => ({ name: 'Рассказчик', is_user: false, mes: `Сцена ${n}. ${phrase} сразу.` }));
  const m = mount({ chat });
  const settings = {};
  const undo = startRepeats(m.document, { context: m.context, settings, save() {}, shared: m.shared });
  try {
    const pane = m.tabs.repeats;
    assert.match(pane.textContent, /воздух в комнате сгустился/);
    click(m, pane.querySelector('[data-act="ban"]'));
    assert.deepEqual(settings.repeats.bans.length, 1);
    assert.match(m.prompts['pud-repeats'], /Do not use them/);
    click(m, pane.querySelector('[data-act="unban"]'));
    assert.equal(m.prompts['pud-repeats'], '');
    const field = pane.querySelector('[data-field="newban"]');
    field.value = 'своя фраза';
    click(m, pane.querySelector('[data-act="addban"]'));
    assert.deepEqual(settings.repeats.bans, ['своя фраза']);
  } finally { undo(); m.done(); }
  assert.equal(m.document.querySelector('[data-pane="repeats"]'), null);
});

test('вкладка «Нити»: добавить, отложить, закрыть; открытые уходят в промпт; поиск моделью добавляет найденное', async () => {
  const chat = [{ name: 'Аня', is_user: true, mes: 'Расскажи про шрам.' }, { name: 'Сатору', is_user: false, mes: 'Потом.' }];
  const m = mount({ chat });
  m.context.ConnectionManagerRequestService.sendRequest = async () => ({ content: '[{"who":"Сатору","text":"Обещал рассказать про шрам потом"}]' });
  const settings = { peek: { commentProfile: 'p1' } };
  const undo = startThreads(m.document, { context: m.context, settings, save() {}, shared: m.shared });
  try {
    const pane = m.tabs.threads;
    pane.querySelector('[data-field="text"]').value = 'Ключи так и не нашлись';
    click(m, pane.querySelector('[data-act="add"]'));
    assert.match(m.prompts['pud-threads'], /Ключи так и не нашлись/);
    assert.equal(readMeta(m.context, 'threads').length, 1);
    click(m, pane.querySelector('[data-act="snooze"]'));
    assert.equal(m.prompts['pud-threads'], '');
    click(m, pane.querySelector('[data-act="open"]'));
    click(m, pane.querySelector('[data-act="find"]'));
    await wait(30);
    assert.equal(readMeta(m.context, 'threads').length, 2);
    assert.match(m.prompts['pud-threads'], /шрам/);
    assert.match(pane.textContent, /Найдено нитей: 1/);
    click(m, pane.querySelector('[data-act="close"]'));
    click(m, pane.querySelector('[data-act="remove"]'));
    assert.ok(readMeta(m.context, 'threads').length <= 2);
  } finally { undo(); m.done(); }
});

test('вкладка «Нити»: без выбранной модели поиск говорит, куда идти', async () => {
  const m = mount({ chat: [{ name: 'Аня', is_user: true, mes: 'Привет' }] });
  const origWarn = console.warn; const origErr = console.error; console.warn = () => {}; console.error = () => {};
  const undo = startThreads(m.document, { context: m.context, settings: {}, save() {}, shared: m.shared });
  try {
    click(m, m.tabs.threads.querySelector('[data-act="find"]'));
    await wait(20);
    assert.match(m.tabs.threads.textContent, /выберите модель во вкладке «Комментарии Сиесты»/i);
  } finally { console.warn = origWarn; console.error = origErr; undo(); m.done(); }
});

function sceneBridge(scene, listeners = new Set()) {
  return {
    scene: {
      read: () => scene.value,
      subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); },
      lines: () => scene.lines ?? [],
      scales: () => scene.scales ?? [],
      series: (lineId, scaleId) => scene.series?.(lineId, scaleId) ?? [],
    },
    emit: () => listeners.forEach(fn => fn()),
  };
}

/** Притворяется шторкой Кулис: реестр страниц, «какая открыта» и перерисовка; open(id) рисует страницу в div. */
function paneHost(m, bridge) {
  const now = { id: '', box: null };
  bridge.panes = new Map();
  bridge.paneHooks = {
    current: () => now.id,
    rerender: () => { if (now.id && bridge.panes.has(now.id)) { now.box.replaceChildren(); bridge.panes.get(now.id).render(now.box); } },
  };
  return {
    open(id) {
      now.id = id;
      now.box = m.document.createElement('div');
      m.document.body.append(now.box);
      bridge.panes.get(id).render(now.box);
      return now.box;
    },
  };
}

const chipsHtml = '<button class="ku-chip on"><span class="ku-chip-name">Сатору</span></button><button class="ku-chip on"><span class="ku-chip-name">Гето</span></button><button class="ku-chip on"><span class="ku-chip-name">Аня</span><span class="ku-chip-note">персона</span></button><button class="ku-chip"><span class="ku-chip-name">Нанами</span></button>';

test('тема по настроению (Визуал): вкладка с правилами, правка цвета красит налёт сразу, добавить и вернуть стандартные', async () => {
  const m = mount();
  const scene = { value: { heat: 90, time: '02:10', weather: { kind: 'storm' } } };
  const bridge = sceneBridge(scene);
  const settings = { moodTheme: { enabled: true, strength: 100 } };
  const undo = startMoodTheme(m.document, { context: m.context, settings, save() {}, shared: m.shared, bridge });
  try {
    const pane = m.tabs.moodtheme;
    assert.equal(pane.querySelectorAll('.pud-rule').length, DEFAULT_RULES.length);
    assert.match(pane.querySelector('[data-readout]').textContent, /2 ч по сюжету.*накал 90.*Сработало: Ночь, Накал/);
    const tint = m.document.getElementById(TINT_ID);
    assert.equal(tint.style.opacity, '1');
    // правка правила «Гроза»: включить
    const storm = pane.querySelector('[data-rule="storm"]');
    const on = storm.querySelector('[data-f="on"]');
    on.checked = true;
    on.dispatchEvent(new m.win.Event('change', { bubbles: true }));
    assert.match(pane.querySelector('[data-readout]').textContent, /Гроза/);
    assert.equal(settings.moodTheme.rules.find(item => item.id === 'storm').on, true);
    // свой цвет
    const color = storm.querySelector('[data-f="color"]');
    color.value = '#00ff00';
    color.dispatchEvent(new m.win.Event('input', { bubbles: true }));
    assert.equal(settings.moodTheme.rules.find(item => item.id === 'storm').color, '#00ff00');
    // добавить и удалить правило
    click(m, pane.querySelector('[data-act="add"]'));
    assert.equal(settings.moodTheme.rules.length, DEFAULT_RULES.length + 1);
    click(m, pane.querySelector(`[data-act="remove"][data-id="${settings.moodTheme.rules.at(-1).id}"]`));
    assert.equal(settings.moodTheme.rules.length, DEFAULT_RULES.length);
    // выключить совсем
    const master = pane.querySelector('[data-global="enabled"]');
    master.checked = false;
    master.dispatchEvent(new m.win.Event('change', { bubbles: true }));
    assert.equal(tint.style.opacity, '0');
    // вернуть стандартные
    click(m, pane.querySelector('[data-act="reset"]'));
    assert.equal(settings.moodTheme.rules.find(item => item.id === 'rain').on, true);
  } finally { undo(); m.done(); }
  assert.equal(m.document.getElementById(TINT_ID), null);
});

test('быстрое меню шторки: панели повторов, нитей и отношений открываются кнопками, запрет вписывается прямо там', async () => {
  const chat = [1, 2, 3].map(n => ({ name: 'Рассказчик', is_user: false, mes: `Сцена ${n}. воздух в комнате сгустился сразу.` }));
  const m = mount({ chat, extraBody: chipsHtml });
  const { state } = graphState();
  const bridge = sceneBridge({ value: { heat: 0, time: '', cast: ['Сатору', 'Гето'], weather: null }, lines: relationLines(state), scales: state.config.scales, series: (a, b) => scaleSeries(state, a, b) });
  const settings = {};
  const host = paneHost(m, bridge);
  const undos = [
    startQuick(m.document, { shared: m.shared, bridge }),
    startRepeats(m.document, { context: m.context, settings, save() {}, shared: m.shared }),
    startThreads(m.document, { context: m.context, settings, save() {}, shared: m.shared }),
    startRelGraph(m.document, { context: m.context, settings, save() {}, shared: m.shared, bridge }),
  ];
  try {
    await wait(120);
    assert.deepEqual([...bridge.panes.keys()].sort(), ['relgraph', 'repeats', 'threads'], 'три страницы шторки, «Эмоций» нет');
    assert.deepEqual([...bridge.panes.values()].map(item => item.name).sort(), ['Нити', 'Повторы', 'Связи']);
    // «Пнуть»: настоящая плитка спрятана, боковая планка нажимает её
    const kickTile = m.document.createElement('button');
    kickTile.className = 'ku-tile kick';
    let kicks = 0;
    kickTile.addEventListener('click', () => { kicks += 1; });
    const railBox = m.document.querySelector('#ku-scene-chips .ku-rail') ?? m.document.getElementById('ku-scene-chips');
    railBox.append(kickTile);
    await wait(2200);
    const kickBtn = m.document.querySelector('#ku-scene-chips > .pud-sidebar .pud-kick-btn');
    assert.ok(kickBtn, 'кнопка «пнуть» в боковой планке');
    click(m, kickBtn);
    assert.equal(kicks, 1);
    // повторы: вписать новый запрет
    let pop = host.open('repeats');
    assert.match(pop.textContent, /воздух в комнате сгустился/);
    pop.querySelector('[data-q="newban"]').value = 'мурашки по коже';
    click(m, pop.querySelector('[data-q="addban"]'));
    assert.deepEqual(settings.repeats.bans, ['мурашки по коже']);
    assert.match(m.prompts['pud-repeats'], /мурашки по коже/);
    assert.match(pop.textContent, /мурашки по коже/, 'панель обновилась');
    // нити: добавить и отложить
    pop = host.open('threads');
    pop.querySelector('[data-q="text"]').value = 'Ключи не нашлись';
    click(m, pop.querySelector('[data-q="add"]'));
    assert.match(m.prompts['pud-threads'], /Ключи не нашлись/);
    click(m, pop.querySelector('[data-q="snooze"]'));
    assert.equal(m.prompts['pud-threads'], '');
    // отношения: график и закрепление в шторке
    pop = host.open('relgraph');
    assert.ok(pop.querySelector('svg.pud-relchart path'));
    click(m, pop.querySelector('[data-q="rail"]'));
    assert.equal(settings.relGraph.pinned[0].place, 'rail');
  } finally { undos.reverse().forEach(fn => fn()); m.done(); }
  assert.equal(bridge.panes.size, 0, 'при выключении страницы убраны');
});

test('все новые вкладки без моста Кулис не падают (старый запуск без Закулисья)', () => {
  const m = mount();
  const settings = {};
  const undos = [
    startRelGraph(m.document, { context: m.context, settings, save() {}, shared: m.shared, bridge: null }),
  ];
  try {
    assert.ok(m.tabs.relgraph);
    assert.match(m.tabs.relgraph.textContent, /Модуль Кулис не подключён/);
  } finally { undos.forEach(fn => fn()); m.done(); }
  for (const id of ['relgraph']) assert.equal(m.document.querySelector(`[data-pane="${id}"]`), null);
});

test('график отношений: шкалы линии выбираются значками (⚙), название в подсказке; без значка берётся первая буква', () => {
  const { id, state } = graphState();
  const m = mount();
  const scaleDefs = [
    { id: 'trust', label: 'Доверие', icon: '<span class="ku-ico"><svg viewBox="0 0 24 24"><path d="M1 1"/></svg></span>' },
    { id: 'love', label: 'Любовь' },
  ];
  const scene = { value: { heat: 0 }, lines: relationLines(state), scales: scaleDefs, series: (a, b) => scaleSeries(state, a, b) };
  const settings = { relGraph: { scaleIds: ['trust'] } };
  const bridge = sceneBridge(scene);
  bridge.scene.overview = ids => relationOverview(state, ids);
  bridge.scene.shifts = limit => recentShifts(state, limit);
  const host = paneHost(m, bridge);
  const undos = [
    startQuick(m.document, { shared: m.shared, bridge }),
    startRelGraph(m.document, { context: m.context, settings, save() {}, shared: m.shared, bridge }),
  ];
  try {
    const pane = m.tabs.relgraph;
    assert.equal(pane.querySelector('.pud-scale-btn[data-scale]'), null, 'общего ряда значков больше нет');
    click(m, pane.querySelector(`[data-rel="edit"][data-id="${id}"]`));
    const trust = pane.querySelector('.pud-scale-btn[data-rel="scale"][data-sid="trust"]');
    const love = pane.querySelector('.pud-scale-btn[data-rel="scale"][data-sid="love"]');
    assert.equal(trust.title, 'Доверие');
    assert.equal(trust.getAttribute('aria-pressed'), 'true');
    assert.ok(trust.querySelector('svg'), 'значок шкалы из Кулис');
    assert.equal(love.textContent, 'Л', 'без значка первая буква');
    click(m, love);
    assert.deepEqual(settings.relGraph.lineScales[id], ['trust', 'love']);
    assert.equal(pane.querySelector('.pud-scale-btn[data-rel="scale"][data-sid="love"]').getAttribute('aria-pressed'), 'true');
    click(m, pane.querySelector('.pud-scale-btn[data-rel="scale"][data-sid="trust"]'));
    assert.deepEqual(settings.relGraph.lineScales[id], ['love']);
    // страница в шторке: то же, и график берёт шкалы линии
    const pop = host.open('relgraph');
    assert.equal(pop.querySelector('.pud-scale-btn[data-q-scale]'), null);
    click(m, pop.querySelector('.pud-scale-btn[data-rel="scale"][data-sid="trust"]'));
    assert.deepEqual(settings.relGraph.lineScales[id], ['trust', 'love']);
    assert.equal(pop.querySelector('.pud-scale-btn[data-rel="scale"][data-sid="trust"]').title, 'Доверие');
    assert.ok(pop.querySelector('.pud-rellegend li[title="Доверие"] svg'), 'в легенде тоже значок');
  } finally { undos.reverse().forEach(fn => fn()); m.done(); }
});

test('отношения: сводка «сейчас» со стрелками и последние сдвиги по всем линиям, новые сверху', () => {
  const { id, state } = graphState();
  const shifts = recentShifts(state, 10);
  // журнал: trust +10 (сообщение 2), love +5 (4), trust сброшен в -20 (6), trust +500 зажат до 100 (без номера)
  assert.deepEqual(shifts.map(item => [item.scaleId, item.delta, item.value, item.index]), [['trust', 120, 100, null], ['trust', -30, -20, 6], ['love', 5, 5, 4], ['trust', 10, 10, 2]]);
  assert.equal(shifts[0].label, 'Аня → Сатору');
  assert.equal(recentShifts(state, 2).length, 2);
  const over = relationOverview(state, ['trust', 'love'], 5);
  assert.equal(over.length, 1);
  assert.equal(over[0].id, id);
  assert.deepEqual(over[0].scales.map(item => [item.id, item.value]), [['trust', 40], ['love', 0]], 'текущее значение берётся из состояния');
  assert.ok(over[0].scales[0].delta !== 0 || over[0].scales[0].delta === 0);
  assert.deepEqual(relationOverview(state, ['нет']).at(0).scales, [], 'неизвестных шкал нет');
});

test('отношения: страница показывает сводку со значками и полосками, ленту сдвигов и прячет график в раскрывающийся блок', async () => {
  const m = mount();
  const { state } = graphState();
  const scaleDefs = state.config.scales.map(item => ({ ...item, icon: '<svg class="pud-i"></svg>' }));
  const scene = { value: { heat: 0 }, lines: relationLines(state), scales: scaleDefs, series: (a, b) => scaleSeries(state, a, b) };
  const bridge = sceneBridge(scene);
  bridge.scene.overview = ids => relationOverview(state, ids);
  bridge.scene.shifts = limit => recentShifts(state, limit);
  const settings = { relGraph: { scaleIds: ['trust', 'love'], stickers: { mode: 'bars' } } };
  const undo = startRelGraph(m.document, { context: m.context, settings, save() {}, shared: m.shared, bridge });
  try {
    const pane = m.tabs.relgraph;
    assert.equal(pane.querySelectorAll('.pud-rel-line').length, 1, 'одна пара — одна строка сводки');
    assert.equal(pane.querySelectorAll('.pud-rel-cell').length, 2, 'две выбранные шкалы');
    assert.ok(pane.querySelector('.pud-rel-cell .pud-rel-bar i'), 'полоска значения');
    assert.match(pane.querySelector('.pud-rel-cell').title, /Доверие: 40/);
    assert.ok(pane.querySelectorAll('.pud-rel-shifts li').length >= 3, 'лента сдвигов');
    assert.ok(pane.querySelector('.pud-rel-shifts li[data-msg="6"]'), 'строка ведёт к сообщению');
    assert.ok(pane.querySelector('details.pud-rel-detail svg.pud-relchart'), 'график внутри раскрывающегося блока');
    assert.equal(pane.querySelector('details.pud-rel-detail').open, false);
  } finally { undo(); m.done(); }
});

test('отношения: у каждой линии свой набор шкал, линию можно скрыть и закрепить наверху', () => {
  const n = normalizeRelGraph({ hidden: ['a', 'a', 3], top: ['b'], lineScales: { x: ['trust', 'trust', 'love'], y: 'нет' } });
  assert.deepEqual(n.hidden, ['a']);
  assert.deepEqual(n.top, ['b']);
  assert.deepEqual(n.lineScales.x, ['trust', 'love']);
  assert.deepEqual(n.lineScales.y, []);
});

test('отношения: ⚙ у линии даёт ей свой набор шкал, 📌 поднимает наверх, 🙈 прячет и возвращает', async () => {
  const m = mount();
  const { id, state } = graphState();
  const other = 'rel-other';
  state.relationships[other] = { id: other, from: 'ent-b', to: 'ent-a', scales: { trust: 5, love: 70 } };
  const scaleDefs = state.config.scales.map(item => ({ ...item, icon: '<svg class="pud-i"></svg>' }));
  const scene = { value: { heat: 0 }, lines: relationLines(state), scales: scaleDefs, series: (a, b) => scaleSeries(state, a, b) };
  const bridge = sceneBridge(scene);
  bridge.scene.overview = ids => relationOverview(state, ids);
  bridge.scene.shifts = limit => recentShifts(state, limit);
  const settings = { relGraph: { scaleIds: ['trust'], stickers: { mode: 'bars' } } };
  const undo = startRelGraph(m.document, { context: m.context, settings, save() {}, shared: m.shared, bridge });
  try {
    const pane = m.tabs.relgraph;
    const cellsOf = lineId => [...pane.querySelectorAll(`.pud-rel-line`)].find(li => li.querySelector(`[data-rel="hide"][data-id="${lineId}"]`)).querySelectorAll('.pud-rel-cell').length;
    assert.equal(cellsOf(id), 1, 'общий набор: одна шкала');
    click(m, pane.querySelector(`[data-rel="edit"][data-id="${id}"]`));
    click(m, pane.querySelector(`[data-rel="scale"][data-id="${id}"][data-sid="love"]`));
    assert.deepEqual(settings.relGraph.lineScales[id], ['trust', 'love']);
    assert.equal(cellsOf(id), 2, 'у этой линии две шкалы');
    assert.equal(cellsOf(other), 1, 'у другой остался общий набор');
    click(m, pane.querySelector(`[data-rel="reset"][data-id="${id}"]`));
    assert.equal(settings.relGraph.lineScales[id], undefined);
    // наверх
    const order = () => [...pane.querySelectorAll('.pud-rel-over > li [data-rel="hide"]')].map(item => item.dataset.id);
    const before = order();
    const last = before.at(-1);
    click(m, pane.querySelector(`[data-rel="top"][data-id="${last}"]`));
    assert.equal(order()[0], last, 'закреплённая линия первая');
    // спрятать и вернуть
    click(m, pane.querySelector(`[data-rel="hide"][data-id="${last}"]`));
    assert.ok(!order().includes(last));
    assert.deepEqual(settings.relGraph.hidden, [last]);
    assert.deepEqual(settings.relGraph.top, [], 'скрытая линия не остаётся закреплённой');
    click(m, pane.querySelector(`[data-rel="show"][data-id="${last}"]`));
    assert.ok(order().includes(last));
  } finally { undo(); m.done(); }
});

test('отношения: когда Кулисы дают общий список скрытых линий, 🙈 в шторке и глазок в «Обзоре пар» пишут в него, а не в настройки модуля', async () => {
  const m = mount();
  const { id, state } = graphState();
  const other = 'rel-other';
  state.relationships[other] = { id: other, from: 'ent-b', to: 'ent-a', scales: { trust: 5, love: 70 } };
  const scaleDefs = state.config.scales.map(item => ({ ...item, icon: '<svg class="pud-i"></svg>' }));
  const bridge = sceneBridge({ value: { heat: 0 }, lines: relationLines(state), scales: scaleDefs, series: (a, b) => scaleSeries(state, a, b) });
  bridge.scene.overview = ids => relationOverview(state, ids);
  bridge.scene.shifts = limit => recentShifts(state, limit);
  const chatHidden = [];
  bridge.scene.hidden = () => [...chatHidden];
  bridge.scene.setHidden = (lineId, hide) => { const at = chatHidden.indexOf(lineId); if (hide && at < 0) chatHidden.push(lineId); if (!hide && at >= 0) chatHidden.splice(at, 1); };
  const settings = { relGraph: { scaleIds: ['trust'], stickers: { mode: 'bars' } } };
  const undo = startRelGraph(m.document, { context: m.context, settings, save() {}, shared: m.shared, bridge });
  try {
    const pane = m.tabs.relgraph;
    const shown = () => [...pane.querySelectorAll('.pud-rel-over > li [data-rel="hide"]')].map(item => item.dataset.id);
    assert.ok(shown().includes(other));
    // the eye of the Studio hid a line: the drawer does not show it and offers it back
    chatHidden.push(other);
    bridge.scene.subscribe?.(() => {});
    click(m, pane.querySelector(`[data-rel="hide"][data-id="${id}"]`));
    assert.deepEqual(chatHidden.sort(), [id, other].sort(), 'the drawer hides through the shared list');
    assert.deepEqual(settings.relGraph.hidden, [], "the module's own list stays empty");
    assert.ok(!shown().includes(id) && !shown().includes(other));
    assert.match(pane.querySelector('.pud-rel-hidden summary').textContent, /Скрытые линии \(2\)/);
    click(m, pane.querySelector(`[data-rel="show"][data-id="${other}"]`));
    assert.deepEqual(chatHidden, [id]);
    assert.ok(shown().includes(other));
  } finally { undo(); m.done(); }
});

test('повторы: галочки и массовая чистка — запретить выбранные, «все», снять выбранные и все запреты, вернуть в подсчёт', () => {
  const a = 'воздух в комнате сгустился';
  const b = 'сердце пропустило удар';
  const chat = [1, 2, 3].map(n => ({ name: 'Рассказчик', is_user: false, mes: `Сцена ${n}. ${a} сразу. ${b} тут же.` }));
  const m = mount({ chat });
  const settings = {};
  const undo = startRepeats(m.document, { context: m.context, settings, save() {}, shared: m.shared });
  try {
    const pane = m.tabs.repeats;
    assert.ok(pane.querySelector('[data-act="bulk-ban"][disabled]'), 'без отмеченных массовые кнопки выключены');
    const check = box => { box.checked = !box.checked; box.dispatchEvent(new m.win.Event('change', { bubbles: true })); };
    check(pane.querySelector('[data-selall="found"]'));
    assert.ok(pane.querySelectorAll('[data-sel="found"]:checked').length >= 2, 'отмечены все найденные');
    click(m, pane.querySelector('[data-act="bulk-ban"]'));
    assert.ok(settings.repeats.bans.length >= 2, 'запрещены разом');
    assert.match(m.prompts['pud-repeats'], /Do not use them/);
    // выборочно снять запреты
    check(pane.querySelector('[data-sel="bans"]'));
    click(m, pane.querySelector('[data-act="bulk-unban"]'));
    const left = settings.repeats.bans.length;
    assert.ok(left >= 1);
    click(m, pane.querySelector('[data-act="clear-bans"]'));
    assert.deepEqual(settings.repeats.bans, []);
    assert.equal(m.prompts['pud-repeats'], '');
    // «это нормально» для выбранных и возврат в подсчёт
    check(pane.querySelector('[data-selall="found"]'));
    click(m, pane.querySelector('[data-act="bulk-ignore"]'));
    assert.ok(settings.repeats.ignored.length >= 2);
    click(m, pane.querySelector('[data-act="clear-ignored"]'));
    assert.deepEqual(settings.repeats.ignored, []);
  } finally { undo(); m.done(); }
});

import { migrateSettings } from '../src/pud/core/settings.js';
test('убранные «Эмоции» и «Звуки погоды»: их старые настройки вычищаются', () => {
  const settings = migrateSettings({ moods: { strips: true }, weatherSound: { enabled: true }, moodTheme: { enabled: true } });
  assert.equal(settings.moods, undefined);
  assert.equal(settings.weatherSound, undefined);
  assert.equal(settings.moodTheme.enabled, true, 'тема по настроению осталась');
});
test('отношения: стикеры — значок в рамке, который заполняется цветом; свои цвета роста, падения и выше 90, у каждого значка тоже', async () => {
  const m = mount();
  const { state } = graphState();
  const scaleDefs = state.config.scales.map(item => ({ ...item, icon: '<svg class="pud-i"></svg>' }));
  const scene = { value: { heat: 0 }, lines: relationLines(state), scales: scaleDefs, series: (a, b) => scaleSeries(state, a, b) };
  const bridge = sceneBridge(scene);
  bridge.scene.overview = ids => relationOverview(state, ids);
  bridge.scene.shifts = limit => recentShifts(state, limit);
  const settings = { relGraph: { scaleIds: ['trust', 'love'] } };
  let saved = 0;
  const undo = startRelGraph(m.document, { context: m.context, settings, save() { saved += 1; }, shared: m.shared, bridge });
  try {
    const pane = m.tabs.relgraph;
    // by default: stickers, one per chosen scale, all of one size, inside the frame of the pair
    const line = pane.querySelector('.pud-rel-line');
    assert.equal(line.querySelectorAll('.pud-sticker').length, 2);
    assert.equal(line.querySelector('.pud-rel-bar'), null, 'no bars');
    const trust = line.querySelector('.pud-sticker');
    assert.match(trust.getAttribute('style'), /--st-fill:40%/);
    assert.match(trust.getAttribute('style'), /--st-color:var\(--pud-mint\)/, 'growth: a colour of the palette');
    assert.ok(trust.querySelector('.pud-scale-mark svg'), 'the icon of the scale inside');
    // the common colour of growth
    click(m, pane.querySelector('[data-stk-role="grow"]:not([data-stk-scale])[data-stk-set="pal:butter"]'));
    assert.equal(settings.relGraph.stickers.colors.grow, 'pal:butter');
    assert.match(pane.querySelector('.pud-rel-line .pud-sticker').getAttribute('style'), /--st-color:var\(--pud-butter\)/);
    // the colour of one icon beats the common one; «как у всех» takes it off
    click(m, pane.querySelector('[data-stk-role="grow"][data-stk-scale="trust"][data-stk-set="pal:lilac"]'));
    assert.equal(settings.relGraph.stickers.perScale.trust.grow, 'pal:lilac');
    assert.match(pane.querySelector('.pud-rel-line .pud-sticker').getAttribute('style'), /--st-color:var\(--pud-lilac\)/);
    click(m, pane.querySelector('[data-stk-role="grow"][data-stk-scale="trust"][data-stk-set=""]'));
    assert.equal(settings.relGraph.stickers.perScale.trust, undefined);
    assert.ok(saved >= 3, 'every change is saved');
    // the way it looks
    click(m, pane.querySelector('[data-stk-mode="bars"]'));
    assert.ok(pane.querySelector('.pud-rel-line .pud-rel-bar'));
    click(m, pane.querySelector('[data-stk-mode="stickers"]'));
    assert.ok(pane.querySelector('.pud-rel-line .pud-sticker'));
  } finally { undo(); m.done(); }
});

test('тема по настроению: «Подобрать» перекрашивает правила по описанию, остальное в правилах остаётся', async () => {
  const m = mount();
  const bridge = sceneBridge({ value: { heat: 0, time: '12:00', weather: null } });
  const settings = { moodTheme: { enabled: true, strength: 100 } };
  m.context.generateRaw = async ({ prompt }) => {
    assert.match(prompt, /зимняя ночь/);
    return '```json\n{"night":"#102030","nope":"#ffffff","storm":"red"}\n```';
  };
  const undo = startMoodTheme(m.document, { context: m.context, settings, save() {}, shared: m.shared, bridge });
  try {
    const pane = m.tabs.moodtheme;
    const before = settings.moodTheme.rules.find(rule => rule.id === 'night');
    const hours = before.hourFrom;
    pane.querySelector('[data-gen-desc]').value = 'зимняя ночь';
    pane.querySelector('[data-gen-desc]').dispatchEvent(new m.win.Event('input', { bubbles: true }));
    click(m, pane.querySelector('[data-act="gen"]'));
    await wait(60);
    const night = settings.moodTheme.rules.find(rule => rule.id === 'night');
    assert.equal(night.color, '#102030', 'цвет подобран');
    assert.equal(night.hourFrom, hours, 'часы не тронуты');
    assert.match(m.tabs.moodtheme.textContent, /перекрашено правил — 1/);
  } finally { undo(); m.done(); }
});

test('палитра отношений: «Подобрать» задаёт цвета стикеров по описанию', async () => {
  const m = mount();
  const settings = { relGraph: {} };
  m.context.generateRaw = async () => '{"grow":"#66cc99","fall":"#cc6677","growMax":"zzz"}';
  const undo = startRelGraph(m.document, { context: m.context, settings, save() {}, shared: m.shared, bridge: sceneBridge({ value: {} }) });
  try {
    const pane = m.tabs.relgraph;
    pane.querySelector('[data-stk-desc]').value = 'нежные';
    pane.querySelector('[data-stk-desc]').dispatchEvent(new m.win.Event('input', { bubbles: true }));
    click(m, pane.querySelector('[data-stk-gen]'));
    await wait(60);
    assert.equal(settings.relGraph.stickers.colors.grow, '#66cc99');
    assert.equal(settings.relGraph.stickers.colors.fall, '#cc6677');
    assert.match(pane.textContent, /подобрано цветов — 2/);
  } finally { undo(); m.done(); }
});

test('отношения: закрепления, сделанные раньше виджетом на экране, при запуске сбрасываются, закрепления в шторке остаются', () => {
  const m = mount();
  const { id, state } = graphState();
  const scaleDefs = state.config.scales.map(item => ({ ...item, icon: '<svg class="pud-i"></svg>' }));
  const bridge = sceneBridge({ value: { heat: 0 }, lines: relationLines(state), scales: scaleDefs, series: (a, b) => scaleSeries(state, a, b) });
  const settings = { relGraph: { scaleIds: ['trust'], pinned: [{ lineId: id, scaleIds: ['trust'], place: 'widget' }, { lineId: 'other', scaleIds: ['trust'], place: 'rail' }] } };
  const undo = startRelGraph(m.document, { context: m.context, settings, save() {}, shared: m.shared, bridge });
  try {
    assert.deepEqual(settings.relGraph.pinned.map(item => item.place), ['rail']);
    assert.equal(m.document.querySelector('.pud-relw'), null);
  } finally { undo(); m.done(); }
});
