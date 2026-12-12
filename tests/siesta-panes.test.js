/** Вкладки окна Сиесты: таймер (с часами-заглушкой), блокнот, бесплатный перевод, вкладка «Мир»; и они же внутри мессенджера. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createTimerController, createTimerPane, createTranslatePane, createPrompterPane, translateFree, siestaBox } from '../src/pud/ui/siesta-panes.js';
import { createWorldPane } from '../src/pud/ui/siesta-world.js';
import { startMessenger, MESSENGER_BUTTON_ID, MESSENGER_ID } from '../src/pud/ui/messenger.js';
import { normalizeGm, normalizeGmSettings, resolveAssistant } from '../src/core/gm-assistant.js';
import { migrateSettings } from '../src/pud/core/settings.js';

const page = () => new JSDOM('<!doctype html><body class="pud-on"><div id="form_sheld"><div id="send_form"></div></div></body>', { pretendToBeVisual: true, url: 'http://localhost/' });
const later = () => new Promise(resolve => setImmediate(resolve));

test('настройки Пудреницы получают таймер и блокнот Сиесты', () => {
  const settings = migrateSettings({});
  assert.deepEqual(settings.siesta.timer, { work: 25, short: 5, long: 15, every: 4 });
  assert.deepEqual(settings.siesta.notes, []);
  assert.equal(migrateSettings({ siesta: { notes: [{ id: 'n1', title: 'a', text: 'b' }] } }).siesta.notes.length, 1, 'сохранённое не теряется');
});

test('таймер: идёт по кругу, говорит голосом Сиесты и держит её за столом', () => {
  const { window: view } = page();
  const signals = [];
  const said = [];
  let clock = 1_000_000;
  const settings = {};
  const ctrl = createTimerController({ view, settings, save: () => {}, say: (text, spec) => said.push([text, spec]), signal: (type, state, extra) => signals.push([type, state, extra?.sticky]), now: () => clock });
  assert.equal(ctrl.state(), null);
  ctrl.start();
  assert.equal(ctrl.state().phase, 'work');
  assert.ok(signals.some(([type, state, sticky]) => type === 'zk-siesta-state' && state === 'work' && sticky), 'сидит за столом, пока идёт работа');
  assert.equal(said.length, 1, 'сказала, что начали');
  assert.equal(ctrl.left(), 25 * 60_000);
  clock += 5 * 60_000;
  ctrl.pause();
  assert.ok(signals.some(([type, state]) => type === 'zk-siesta-state' && state === 'timer'), 'на паузе стоит у таймера');
  clock += 99 * 60_000; // пока пауза, время не идёт
  assert.equal(ctrl.left(), 20 * 60_000);
  ctrl.resume();
  assert.equal(ctrl.left(), 20 * 60_000);
  // конец работы: сам переходит на перерыв
  ctrl.skip();
  assert.equal(ctrl.state().phase, 'short');
  assert.ok(signals.some(([type, state]) => type === 'zk-siesta-free' && state === 'work'), 'на перерыве её отпускают отдыхать');
  assert.ok(settings.siesta.timerState, 'состояние сохраняется между перезагрузками');
  ctrl.reset();
  assert.equal(ctrl.state(), null);
  assert.equal(settings.siesta.timerState, null);
  ctrl.destroy();
});

test('таймер: после перезагрузки продолжается; просроченный не оживает', () => {
  const { window: view } = page();
  const make = (timerState, now) => createTimerController({ view, settings: { siesta: { timerState } }, save: () => {}, say: () => {}, signal: () => {}, now: () => now });
  const alive = make({ phase: 'work', round: 3, endsAt: 5_000_000, left: null }, 4_000_000);
  assert.equal(alive.state().round, 3);
  assert.equal(alive.left(), 1_000_000);
  alive.destroy();
  const dead = make({ phase: 'work', round: 3, endsAt: 1_000_000, left: null }, 9_000_000);
  assert.equal(dead.state(), null);
  const paused = make({ phase: 'short', round: 2, endsAt: null, left: 120_000 }, 9_000_000);
  assert.equal(paused.left(), 120_000);
  paused.destroy();
  assert.equal(make('мусор', 1).state(), null);
});

test('окно таймера: кнопки и настройки длительности', () => {
  const dom = page();
  const { document } = dom.window;
  const host = document.body.appendChild(document.createElement('div'));
  const settings = {};
  const ctrl = createTimerController({ view: dom.window, settings, save: () => {}, say: () => {}, signal: () => {} });
  const pane = createTimerPane(document, host, ctrl);
  assert.match(host.textContent, /Таймер не запущен/);
  assert.match(host.querySelector('.pud-st-clock').textContent, /25:00/);
  host.querySelector('.pud-st-go').click();
  assert.match(host.textContent, /Работаем/);
  assert.ok([...host.querySelectorAll('button')].some(node => /Пауза/.test(node.textContent)));
  const work = host.querySelector('input.pud-st-num');
  work.value = '50';
  work.dispatchEvent(new dom.window.Event('change'));
  assert.equal(settings.siesta.timer.work, 50);
  pane.destroy();
  ctrl.destroy();
});

test('перевод: идёт через переводчик таверны, без модели; направление по тексту', async () => {
  const calls = [];
  const view = {
    SillyTavern: { getContext: () => ({ getRequestHeaders: () => ({ 'X-Test': '1' }) }) },
    fetch: async (url, init) => { const body = JSON.parse(init.body); calls.push([url, body.lang, init.headers['X-Test']]); return { ok: true, status: 200, text: async () => `[${body.lang}] ${body.text}` }; },
  };
  const ru = await translateFree(view, 'Привет, мир');
  assert.equal(ru.target, 'en');
  assert.equal(ru.text, '[en] Привет, мир');
  const en = await translateFree(view, 'Hello there');
  assert.equal(en.target, 'ru');
  assert.deepEqual(calls[0], ['/api/translate/google', 'en', '1']);
  await assert.rejects(() => translateFree({ ...view, fetch: async () => ({ ok: false, status: 500, text: async () => '' }) }, 'Привет'), /не ответил/);
  // длинный текст уходит кусками
  calls.length = 0;
  await translateFree(view, Array.from({ length: 12 }, () => 'слово '.repeat(150)).join('\n\n'));
  assert.ok(calls.length > 1);
});

test('окно перевода: нажали — получили перевод; Сиеста на это время переводит', async () => {
  const dom = page();
  const { document } = dom.window;
  const host = document.body.appendChild(document.createElement('div'));
  const signals = [];
  const view = Object.assign(Object.create(dom.window), {});
  Object.defineProperty(view, 'fetch', { value: async (url, init) => ({ ok: true, status: 200, text: async () => `перевод:${JSON.parse(init.body).lang}` }) });
  const pane = createTranslatePane(document, host, { view, signal: (type, state) => signals.push([type, state]) });
  host.querySelector('.pud-sx-in').value = 'Hello';
  host.querySelector('.pud-st-go').click();
  await later(); await later();
  assert.equal(host.querySelector('.pud-sx-out').value, 'перевод:ru');
  assert.deepEqual(signals[0], ['zk-siesta-state', 'translate']);
  assert.deepEqual(signals.at(-1), ['zk-siesta-free', 'translate']);
  // «Стереть всё» чистит оба поля, а окно, открытое заново, пустое
  const wipe = [...host.querySelectorAll('button')].find(node => /Стереть всё/.test(node.textContent));
  assert.ok(wipe, 'кнопка «Стереть всё» есть');
  wipe.click();
  assert.equal(host.querySelector('.pud-sx-in').value, '');
  assert.equal(host.querySelector('.pud-sx-out').value, '');
  host.querySelector('.pud-sx-in').value = 'остаток';
  host.querySelector('.pud-sx-out').value = 'остаток';
  pane.show();
  assert.equal(host.querySelector('.pud-sx-in').value, '');
  assert.equal(host.querySelector('.pud-sx-out').value, '');
  pane.destroy();
});

function fakeWorld(extra = {}) {
  const calls = [];
  return {
    calls,
    tasks: [{ id: 'place', label: 'Куда записать', placeholder: 'Опиши' }, { id: 'empty', label: 'Что пустует', free: true, placeholder: '' }],
    chatId: () => 'chat1',
    lastPost: () => 4,
    secrets: () => false, setSecrets: on => calls.push(['secrets', on]),
    script: () => true, setScript: on => calls.push(['script', on]),
    openCard: id => calls.push(['open', id]),
    ask: async args => { calls.push(['ask', args.question, args.mode ?? 'ask', args.task ?? '']); return { answer: '**Ответ** про мир', used: ['Эльфы'], note: '', posts: null }; },
    search: async ({ query }) => { calls.push(['search', query]); return { total: 1, results: [{ id: 'e1', name: 'Эльфы', kind: 'Раса', world: 'Йорлуг', brief: 'лесной народ', hits: [{ title: 'Быт', before: 'они живут в ', hit: 'лесу', after: '.' }], more: 0 }] }; },
    ...extra,
  };
}

test('вкладка «Мир»: спросить, найти, помочь; Сиеста в углу ищет и находит', async () => {
  const dom = page();
  const { document } = dom.window;
  const host = document.body.appendChild(document.createElement('div'));
  const world = fakeWorld();
  const signals = [];
  const pane = createWorldPane(document, host, { world, signal: (type, state) => signals.push([type, state]) });
  pane.show();
  assert.match(host.textContent, /отвечаю только по тому, что записано/);
  // вопрос
  host.querySelector('.pud-sw-input').value = 'Где живут эльфы?';
  host.querySelector('.pud-sw-send').click();
  await later(); await later();
  assert.deepEqual(world.calls.find(call => call[0] === 'ask'), ['ask', 'Где живут эльфы?', 'ask', '']);
  assert.match(host.querySelector('.pud-sw-log').textContent, /Ответ про мир/, 'разметка из ответа убрана');
  assert.match(host.querySelector('.pud-sw-log').textContent, /Смотрела: Эльфы/);
  assert.deepEqual(signals[0], ['zk-siesta-state', 'book']);
  assert.deepEqual(signals.at(-1), ['zk-siesta-state', 'found']);
  // поиск скриптом без модели
  [...host.querySelectorAll('.pud-sw-tab')].find(node => /Найти/.test(node.textContent)).click();
  host.querySelector('.pud-sw-input').value = 'лес';
  host.querySelector('.pud-sw-send').click();
  await later(); await later();
  assert.deepEqual(world.calls.find(call => call[0] === 'search'), ['search', 'лес']);
  assert.match(host.querySelector('.pud-sw-log').textContent, /Эльфы/);
  assert.equal(host.querySelector('mark').textContent, 'лесу');
  host.querySelector('.pud-sw-open').click();
  assert.deepEqual(world.calls.at(-1), ['open', 'e1']);
  // помощь: «Что пустует» можно спросить с пустым полем
  [...host.querySelectorAll('.pud-sw-tab')].find(node => /Помочь/.test(node.textContent)).click();
  [...host.querySelectorAll('.pud-sw-task')].find(node => /пустует/.test(node.textContent)).click();
  host.querySelector('.pud-sw-input').value = '';
  host.querySelector('.pud-sw-send').click();
  await later(); await later();
  assert.deepEqual(world.calls.filter(call => call[0] === 'ask').at(-1), ['ask', '', 'help', 'empty']);
  // другой чат: старый разговор забыт
  world.chatId = () => 'chat2';
  [...host.querySelectorAll('.pud-sw-tab')].find(node => /Спросить/.test(node.textContent)).click();
  pane.show();
  assert.doesNotMatch(host.querySelector('.pud-sw-log').textContent, /Ответ про мир/);
  pane.destroy();
});

test('вкладка «Мир»: ошибка показывается, Сиеста пугается', async () => {
  const dom = page();
  const { document } = dom.window;
  const host = document.body.appendChild(document.createElement('div'));
  const signals = [];
  const pane = createWorldPane(document, host, { world: fakeWorld({ ask: async () => { throw new Error('Энциклопедия не открылась'); } }), signal: (type, state) => signals.push([type, state]) });
  pane.show();
  host.querySelector('.pud-sw-input').value = 'вопрос';
  host.querySelector('.pud-sw-send').click();
  await later(); await later();
  assert.match(host.querySelector('.pud-sw-log').textContent, /Энциклопедия не открылась/);
  assert.deepEqual(signals.at(-1), ['zk-siesta-state', 'error']);
  assert.equal(host.querySelector('.pud-sw-send').disabled, false, 'кнопка снова доступна');
});

test('суфлёр: подсказывает только в своём окне, в игровой чат и рассказчику ничего не уходит', async () => {
  const dom = page();
  const { document } = dom.window;
  const host = document.createElement('div');
  document.body.append(host);
  const asked = [];
  const signals = [];
  const pane = createPrompterPane(document, host, {
    prompter: async payload => { asked.push(payload); return { text: '**Тема:** латынь\n* вариант раз' }; },
    signal: (type, state) => signals.push([type, state]),
    chatId: () => 'chat-1',
  });
  pane.show();
  assert.match(host.textContent, /Только предложения/, 'сказано, что она не пишет за автора');
  const buttons = [...host.querySelectorAll('.pud-sp-kind')].map(node => node.textContent);
  assert.deepEqual(buttons, ['Объясни тему', 'Дай варианты ответа', 'Что тут важно знать']);
  host.querySelector('.pud-sp-kind').click();
  await later();
  assert.equal(asked.length, 1);
  assert.equal(asked[0].kind, 'explain');
  assert.deepEqual(asked[0].history, [], 'прошлого разговора ещё нет');
  assert.match(host.querySelector('.pud-sp-log').textContent, /Объясни тему/, 'видно, о чём попросили');
  assert.match(host.querySelector('.pud-sp-log').textContent, /Тема: латынь/, 'разметка убрана');
  assert.ok(!host.querySelector('.pud-sp-log').textContent.includes('**'));
  assert.ok(signals.some(([type, state]) => type === 'zk-siesta-state' && state === 'think'), 'пока думает, Сиеста в углу думает');
  assert.ok(signals.some(([type, state]) => type === 'zk-siesta-free' && state === 'think'));
  // своими словами; прошлый разговор уходит ей же, чтобы она его помнила
  host.querySelector('.pud-sp-input').value = 'как бы ответил врач';
  host.querySelector('.pud-st-go').click();
  await later();
  assert.equal(asked[1].text, 'как бы ответил врач');
  assert.equal(asked[1].history.length, 2);
  pane.destroy();
});

test('суфлёр: ошибка показывается словами, другой чат начинает разговор заново', async () => {
  const dom = page();
  const { document } = dom.window;
  const host = document.createElement('div');
  document.body.append(host);
  let chat = 'a';
  let fail = true;
  const pane = createPrompterPane(document, host, { prompter: async () => { if (fail) throw new Error('Профиль не ответил'); return { text: 'ответ' }; }, chatId: () => chat });
  pane.show();
  host.querySelector('.pud-sp-kind').click();
  await later();
  assert.match(host.querySelector('.pud-sp-log').textContent, /Профиль не ответил/);
  fail = false;
  chat = 'b';
  pane.show();
  assert.match(host.querySelector('.pud-sp-log').textContent, /Нажми кнопку выше/, 'в другом чате разговор пуст');
  pane.destroy();
});

const fakeBridge = (extra = {}) => {
  const gmSettings = normalizeGmSettings({});
  const sent = [];
  const bridge = {
    assistant: {
      world: fakeWorld(),
      prompter: async () => ({ text: 'x' }),
      view: () => ({ ...normalizeGm({}), busy: false, name: 'Сиеста', assistant: resolveAssistant(gmSettings), settings: gmSettings, profiles: [], model: { own: false, text: 'основная модель чата' }, ...extra }),
      subscribe: () => () => {},
      send: async text => { sent.push(text); },
      answer: async () => {}, conclusion: async () => {}, clear: async () => {}, saveSettings: async () => {},
    },
  };
  return { bridge, sent };
};

test('окна Сиесты: у каждой кнопки своё окно со своим видом, повторное нажатие закрывает', () => {
  const dom = page();
  const { document } = dom.window;
  const { bridge } = fakeBridge();
  const shared = {};
  const undo = startMessenger(document, { bridge, shared, settings: migrateSettings({}), save: () => {} });
  assert.ok(document.getElementById(MESSENGER_BUTTON_ID).hidden, 'своей кнопки у чата больше нет: окна открывают кнопки под Сиестой');
  assert.equal(document.querySelectorAll('.pud-msgr-tab').length, 0, 'вкладок нет');
  const kinds = ['chat', 'prompter', 'ask', 'find', 'help', 'translate'];
  for (const kind of kinds) {
    assert.equal(shared.siestaTools.toggle(kind) ?? true, true, kind);
    const win = document.querySelector(`.pud-msgr[data-kind="${kind}"]`);
    assert.ok(win && !win.hidden, `окно «${kind}» открылось`);
    assert.ok(shared.siestaTools.isOpen(kind));
  }
  assert.equal(document.querySelectorAll('.pud-msgr:not([hidden])').length, kinds.length, 'все окна живут вместе, у каждого свой вид');
  assert.match(document.querySelector('[data-kind="ask"] .pud-msgr-name').textContent, /Спросить о мире/);
  assert.match(document.querySelector('[data-kind="find"] .pud-msgr-name').textContent, /Поиск по миру/);
  assert.match(document.querySelector('[data-kind="help"] .pud-msgr-name').textContent, /Помощь с энциклопедией/);
  // режимы мира разведены по окнам: переключателя внутри нет
  assert.ok(document.querySelector('[data-kind="ask"] .pud-sw-tabs').hidden);
  assert.match(document.querySelector('[data-kind="find"] .pud-sw-send').textContent, /Найти/);
  assert.match(document.querySelector('[data-kind="help"] .pud-sw-send').textContent, /Помоги/);
  assert.match(document.querySelector('[data-kind="ask"] .pud-sw-send').textContent, /Спросить/);
  assert.equal(document.querySelector('[data-kind="timer"]'), null, 'у таймера окна нет: часы над Сиестой');
  assert.equal(document.querySelectorAll('.pud-msgr-model').length, 0, 'строки «кто отвечает» в окнах нет');
  assert.equal(document.querySelectorAll('.pud-msgr:not([hidden]) .pud-msgr-gear').length, kinds.length, 'в каждом окне шестерёнка настроек');
  assert.ok(document.querySelector('[data-kind="prompter"] .pud-sp-kind'));
  assert.ok(document.querySelector('[data-kind="translate"] .pud-sx-in'));
  // повторное нажатие закрывает; крестик в шапке тоже
  shared.siestaTools.toggle('find');
  assert.ok(document.querySelector('[data-kind="find"]').hidden);
  document.querySelector('[data-kind="translate"] [data-act="close"]').click();
  assert.ok(document.querySelector('[data-kind="translate"]').hidden);
  // старый вызов с вкладкой «мир» и режимом открывает нужное окно
  shared.siestaTools.openTab('world', { mode: 'find' });
  assert.ok(shared.siestaTools.isOpen('find'));
  undo();
  assert.equal(document.querySelectorAll('.pud-msgr').length, 0, 'при откате все окна убраны');
  assert.equal(shared.siestaTools, undefined);
});

test('окна Сиесты: окна мира без моста мира не открываются', () => {
  const dom = page();
  const { document } = dom.window;
  // без «мира» в мосте окон мира нет
  const bare = fakeBridge();
  delete bare.bridge.assistant.world;
  const shared2 = {};
  const undo2 = startMessenger(document, { bridge: bare.bridge, shared: shared2, settings: migrateSettings({}), save: () => {} });
  assert.equal(shared2.siestaTools.open('ask'), false);
  assert.equal(shared2.siestaTools.open('find'), false);
  assert.equal(shared2.siestaTools.open('prompter'), true);
  assert.equal(document.querySelector('[data-kind="ask"]'), null);
  undo2();
});

test('окна Сиесты: место и размер каждого запоминаются отдельно, таймер шлёт часы, видно, чья модель отвечает', () => {
  const dom = page();
  const { document } = dom.window;
  const { bridge } = fakeBridge({ model: { own: true, text: 'профиль «Быстрый»' } });
  const clocks = [];
  document.addEventListener('zk-siesta-clock', event => clocks.push(event.detail));
  const shared = {};
  const settings = migrateSettings({ siestaWins: { translate: { pos: { left: 40, top: 50 }, size: { width: 300, height: 400 } } } });
  const undo = startMessenger(document, { bridge, shared, settings, save: () => {} });
  shared.siestaTools.open('translate');
  const moved = document.querySelector('[data-kind="translate"]');
  assert.equal(moved.style.left, '40px', 'окно встало туда, куда его унесли');
  assert.equal(moved.style.width, '300px');
  shared.siestaTools.open('prompter');
  assert.notEqual(document.querySelector('[data-kind="prompter"]').style.left, '40px', 'у суфлёра своё место');
  assert.match(document.querySelector('[data-kind="prompter"] .pud-msgr-gear').title, /своя модель: профиль «Быстрый»/);
  assert.equal(document.querySelector('[data-kind="find"]'), null, 'ненужные окна не создаются');
  // таймер
  assert.equal(shared.siestaTools.clock(), null);
  assert.equal(shared.siestaTools.timer(), 'opened');
  assert.ok(clocks.at(-1) && clocks.at(-1).idle && !clocks.at(-1).running, 'кнопка показывает часы, таймер сам не идёт');
  shared.siestaTools.clockDo('toggle');
  assert.ok(/^\d\d:\d\d$/.test(clocks.at(-1).text) && clocks.at(-1).running && !clocks.at(-1).idle, 'запуск с часов');
  shared.siestaTools.clockDo('toggle');
  assert.equal(clocks.at(-1).running, false, 'остановка с часов');
  shared.siestaTools.clockDo('toggle');
  assert.ok(clocks.at(-1).running, 'продолжение');
  shared.siestaTools.clockDo('reset');
  assert.ok(clocks.at(-1).idle, 'сброс: часы остались, таймер не идёт');
  shared.siestaTools.setTimerConfig({ work: 40 });
  assert.equal(shared.siestaTools.timerConfig().work, 40, 'длительность из настроек');
  assert.equal(clocks.at(-1).text, '40:00');
  shared.siestaTools.clockDo('hide');
  assert.equal(clocks.at(-1), null, '«убрать» гасит часы');
  undo();
  assert.equal(clocks.at(-1), null, 'при откате часы гаснут');
});
