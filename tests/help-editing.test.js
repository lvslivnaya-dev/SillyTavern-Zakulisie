/** Справочник: правки на месте (✎ Править), своя карточка, скрытие, файл с правками. */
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

function harness({ extra = {}, help, library = emptyLibrary(), files = new Map(), callbacks = {}, travelContext, lastReply, sceneContext, findFacts } = {}) {
  const ctx = { chatMetadata: {}, saveMetadata: async () => {}, getRequestHeaders: () => ({}) };
  const settings = { worldsMigrated: '' };
  let studio;
  const encyclopedia = createEncyclopedia({
    store: createWorldsStore({ context: ctx, fetchImpl: fakeFetch(files), setTimer: fn => { fn(); return 1; } }),
    context: () => ctx, onChange: () => studio?.update(), library: { get: () => library }, settings: () => settings, saveSettings() {}, travelContext, lastReply, sceneContext, findFacts,
  });
  studio = createRelationshipStudio({ store: { getSnapshot: sample }, open: true, layout: { mode: 'window', tab: 'help' }, encyclopedia, callbacks, help, ...extra, imageSize: async () => ({ width: 4000, height: 3000 }) });
  return { studio, root: studio.element.shadowRoot, encyclopedia, files, ctx };
}

function type(node, value, event = 'change') { node.value = value; node.dispatchEvent(new window.Event(event, { bubbles: true })); }

async function firstWorld(root, name = 'Тарантрис') {
  await flush(); await flush();
  type(root.querySelector('.ke-newworld input'), name, 'input');
  byText(root, 'Создать').click();
  await flush();
}


const input = (root, label) => root.querySelector(`input[aria-label="${label}"]`);
const fire = node => node.dispatchEvent(new window.Event('input', { bubbles: true }));

test('a card is corrected in place: the editor, «Сохранить», the badge, «Как было»; hiding and the list of hidden ones; a card of one\'s own', async () => {
  const { studio, root } = harness();
  try {
    await flush(); await flush();
    const row = name => [...root.querySelectorAll('.ke-help .ke-navitem')].find(node => node.querySelector('.ke-navname').textContent.includes(name));
    row('Квесты').click();
    await flush();
    [...root.querySelectorAll('.ke-help .ke-gcard')].find(node => node.querySelector('.ke-gtitle').textContent === 'Квест по ходу игры').click();
    await flush();
    assert.equal(root.querySelector('.ke-gdetail h3').textContent, 'Квест по ходу игры');
    assert.ok(root.querySelector('.ke-gdetail .ke-back'));
    byText(root, '✎ Править').click();
    await flush();
    const title = input(root, 'Заголовок карточки');
    title.value = 'Моя персона';
    fire(title);
    const text = root.querySelector('textarea[aria-label="Текст части 1"]');
    text.value = 'Новый текст про персону.\nВторой абзац.';
    fire(text);
    byText(root, 'Сохранить').click();
    await flush(); await flush();
    assert.match(root.querySelector('.ke-gdetail').textContent, /Моя персона/);
    assert.match(root.querySelector('.ke-gdetail').textContent, /изменена вами/);
    assert.ok(root.querySelectorAll('.ke-gdetail .ke-gp').length >= 2, 'the lines of the text are paragraphs');
    // «as it was»
    byText(root, '↺ Как было').click();
    await flush(); await flush();
    assert.equal(root.querySelector('.ke-gdetail h3').textContent, 'Квест по ходу игры');
    // delete (asks twice), then bring back from the list
    byText(root, '🗑 Удалить').click();
    await flush();
    byText(root, 'Точно удалить?').click();
    await flush(); await flush();
    assert.ok(![...root.querySelectorAll('.ke-help .ke-gcard .ke-gtitle')].some(node => node.textContent === 'Квест по ходу игры'));
    row('Удалённые').click();
    await flush();
    byText(root, 'Вернуть').click();
    await flush(); await flush();
    assert.equal(row('Удалённые'), undefined, 'nothing is deleted any more');
    // a cross on a card of the list takes it away without opening it, from the front page a new card goes into any section
    row('С чего начать').click();
    await flush();
    // the category holds several sections: cards are moved inside one, the first
    const tiles = () => [...root.querySelector('.ke-help .ke-gsec').querySelectorAll('.ke-gwrap')];
    const before = tiles().length;
    assert.ok(before > 1);
    const cross = tiles()[0].querySelector('.ke-gdel');
    cross.click();
    await flush();
    assert.equal(tiles().length, before, 'the first press only asks');
    tiles()[0].querySelector('.ke-gdel').click();
    await flush(); await flush();
    assert.equal(tiles().length, before - 1);
    // the order: a card goes one step on, to the end, to the start; «Порядок как был» takes it back
    const names = () => tiles().map(node => node.querySelector('.ke-gtitle').textContent);
    const original = names();
    tiles()[0].querySelector('.ke-gmv[aria-label="Правее"]').click();
    await flush(); await flush();
    assert.deepEqual(names().slice(0, 2), [original[1], original[0]]);
    tiles()[0].querySelector('.ke-gmv[aria-label="В конец раздела"]').click();
    await flush(); await flush();
    assert.equal(names().at(-1), original[1]);
    tiles().at(-1).querySelector('.ke-gmv[aria-label="В начало раздела"]').click();
    await flush(); await flush();
    assert.equal(names()[0], original[1]);
    byText(root, '↺ Порядок как был').click();
    await flush(); await flush();
    assert.deepEqual(names(), original);
    row('Все разделы').click();
    await flush();
    byText(root, '＋ Новая карточка').click();
    await flush();
    assert.ok(root.querySelector('.ke-editing select[aria-label="В каком разделе будет карточка"]'), 'the section is chosen in the editor');
    byText(root, 'Отмена').click();
    await flush();
    // a card of one's own
    row('С чего начать').click();
    await flush();
    byText(root, '＋ Своя карточка').click();
    await flush();
    byText(root, 'Сохранить').click();
    await flush();
    assert.ok(root.querySelector('.ke-editing'), 'no title: the editor stays');
    const mineTitle = input(root, 'Заголовок карточки');
    mineTitle.value = 'Моя заметка';
    fire(mineTitle);
    const mine = root.querySelector('textarea[aria-label="Текст части 1"]');
    mine.value = 'Что-то важное.';
    fire(mine);
    byText(root, 'Сохранить').click();
    await flush(); await flush();
    assert.match(root.querySelector('.ke-gdetail').textContent, /Моя заметка[\s\S]*моя карточка/);
    byText(root, '🗑 Удалить').click();
    await flush();
    byText(root, 'Точно удалить?').click();
    await flush(); await flush();
    assert.ok(![...root.querySelectorAll('.ke-help .ke-gcard .ke-gtitle')].some(node => node.textContent === 'Моя заметка'));
  } finally { studio.destroy(); }
});

test('the corrections are kept in a file of their own: loaded on the first look, written on every change, a broken file is not overwritten', async () => {
  const { createHelpStore } = await import('../src/integration/help-store.js');
  const { hideCard, setCardEdit } = await import('../src/core/help-edits.js');
  const files = new Map();
  const fetchImpl = async (url, options = {}) => {
    if (url === '/api/files/upload') { const { name, data } = JSON.parse(options.body); files.set(name, Buffer.from(data, 'base64').toString('utf8')); return { ok: true, status: 200 }; }
    const name = String(url).replace('/user/files/', '');
    return files.has(name) ? { ok: true, status: 200, text: async () => files.get(name) } : { ok: false, status: 404 };
  };
  const make = () => createHelpStore({ context: { getRequestHeaders: () => ({}) }, fetchImpl });
  const store = make();
  await store.load();
  assert.equal(store.status, 'ready');
  await store.apply(edits => setCardEdit(edits, 'start-persona', { title: 'Моя персона' }));
  await store.apply(edits => hideCard(edits, 'faq-slow'));
  const saved = JSON.parse(files.get('zakulisie-help.json'));
  assert.equal(saved.cards['start-persona'].title, 'Моя персона');
  assert.deepEqual(saved.hidden, ['faq-slow']);
  // a new session reads it back
  const again = make();
  await again.load();
  assert.equal(again.data.cards['start-persona'].title, 'Моя персона');
  // a broken file stays as it is
  files.set('zakulisie-help.json', '{ broken');
  const broken = make();
  await broken.load();
  assert.equal(broken.status, 'broken');
  await assert.rejects(broken.apply(edits => hideCard(edits, 'x')), /не читается/);
  assert.equal(files.get('zakulisie-help.json'), '{ broken');
});

test('a picture can be put into a part (a file or the clipboard), is shown in the card, and a picture taken out goes off the server', async () => {
  const { createMemoryHelpStore } = await import('../src/integration/help-store.js');
  const sent = [];
  const dropped = [];
  const help = Object.assign(createMemoryHelpStore(), { uploadImage: async dataUrl => { sent.push(dataUrl.slice(0, 22)); return `user/images/help/pic${sent.length}.png`; }, dropImage: path => dropped.push(path) });
  const { studio, root } = harness({ help });
  try {
    await flush(); await flush();
    [...root.querySelectorAll('.ke-help .ke-navitem')].find(node => node.textContent.includes('С чего начать')).click();
    await flush();
    byText(root, '＋ Своя карточка').click();
    await flush();
    const title = input(root, 'Заголовок карточки');
    title.value = 'С картинкой';
    fire(title);
    // files: several at once; only pictures and no text is enough for a part
    const file = root.querySelector('input[type=file][aria-label^="Файлы картинок"]');
    const png = new window.File([Uint8Array.from([137, 80, 78, 71])], 'a.png', { type: 'image/png' });
    const jpg = new window.File([Uint8Array.from([255, 216])], 'b.jpg', { type: 'image/jpeg' });
    Object.defineProperty(file, 'files', { value: [png, jpg], configurable: true });
    file.dispatchEvent(new window.Event('change', { bubbles: true }));
    await flush(); await flush(); await flush();
    assert.equal(sent.length, 2);
    assert.equal(root.querySelectorAll('.ke-epart img.ke-gimg').length, 2, 'both previews are in the editor');
    // the clipboard adds a third; the first one is taken out with its cross
    const text = root.querySelector('textarea[aria-label="Текст части 1"]');
    const paste = new window.Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(paste, 'clipboardData', { value: { files: [new window.File([Uint8Array.from([1, 2, 3])], 'b.png', { type: 'image/png' })] } });
    text.dispatchEvent(paste);
    await flush(); await flush(); await flush();
    assert.equal(sent.length, 3);
    assert.equal(paste.defaultPrevented, true);
    assert.equal(root.querySelectorAll('.ke-epart img.ke-gimg').length, 3);
    root.querySelector('.ke-eimg button').click();
    await flush();
    assert.equal(root.querySelectorAll('.ke-epart img.ke-gimg').length, 2);
    byText(root, 'Сохранить').click();
    await flush(); await flush();
    assert.deepEqual([...root.querySelectorAll('.ke-gdetail img.ke-gimg')].map(node => node.getAttribute('src')), ['/user/images/help/pic2.png', '/user/images/help/pic3.png'], 'the card shows all the pictures');
    assert.deepEqual(dropped, ['user/images/help/pic1.png'], 'the picture taken out goes off the server');
    // a click opens it big over the window: the arrows go through both pictures, the wheel and the buttons zoom, Esc closes the picture and not the window
    root.querySelector('.ke-gdetail img.ke-gimg').click();
    const box = root.querySelector('.ke-lb');
    assert.ok(box, 'the picture is seen big');
    assert.equal(box.querySelector('.ke-lb-img').getAttribute('src'), '/user/images/help/pic2.png');
    assert.ok(box.querySelector('.ke-lb-count').textContent.includes('1 / 2'));
    box.querySelector('.ke-lb-nav.next').click();
    assert.equal(box.querySelector('.ke-lb-img').getAttribute('src'), '/user/images/help/pic3.png');
    box.querySelector('button[aria-label="Увеличить (+)"]').click();
    assert.ok(box.querySelector('.ke-lb-img').style.transform.includes('scale(1.5)'));
    box.querySelector('button[aria-label^="Вписать"]').click();
    assert.ok(box.querySelector('.ke-lb-img').style.transform.includes('scale(1)'));
    window.document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    assert.equal(root.querySelector('.ke-lb'), null, 'Esc closes the picture');
    assert.ok(root.querySelector('.ke-gdetail'), 'the card is still there');
  } finally { studio.destroy(); }
});

test('the text of a card is formatted: the toolbar, Ctrl+B, the preview, and the card shows bold, a list and a safe link; the search ignores the marks', async () => {
  const { studio, root } = harness();
  try {
    await flush(); await flush();
    [...root.querySelectorAll('.ke-help .ke-navitem')].find(node => node.textContent.includes('С чего начать')).click();
    await flush();
    byText(root, '＋ Своя карточка').click();
    await flush();
    const title = input(root, 'Заголовок карточки');
    title.value = 'Оформленная';
    fire(title);
    const text = root.querySelector('textarea[aria-label="Текст части 1"]');
    text.value = 'важное слово\nпервый\nвторой';
    fire(text);
    text.setSelectionRange(0, 6);
    root.querySelector('.ke-fmt-bold').click();
    assert.equal(text.value.split('\n')[0], '**важное** слово');
    text.setSelectionRange(text.value.indexOf('первый'), text.value.length);
    root.querySelector('.ke-fmt-ul').click();
    assert.match(text.value, /\n- первый\n- второй$/);
    // Ctrl+B on a selection
    text.setSelectionRange(text.value.indexOf('слово'), text.value.indexOf('слово') + 5);
    text.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'b', ctrlKey: true, bubbles: true, cancelable: true }));
    assert.match(text.value, /\*\*важное\*\* \*\*слово\*\*/);
    // a link line: only http(s) is a link
    text.value += '\n[сайт](https://example.com) и [плохо](javascript:alert(1))';
    fire(text);
    byText(root, '👁 Как будет выглядеть').click();
    await flush();
    assert.ok(root.querySelector('.ke-gpreview strong'), 'the preview shows the bold');
    byText(root, 'Сохранить').click();
    await flush(); await flush();
    const detail = root.querySelector('.ke-gdetail');
    assert.equal(detail.querySelectorAll('strong').length, 2);
    assert.equal(detail.querySelectorAll('ul.ke-glist li').length, 2);
    const links = [...detail.querySelectorAll('a')];
    assert.equal(links.length, 1, 'a javascript: address is no link');
    assert.equal(links[0].getAttribute('href'), 'https://example.com');
    assert.equal(links[0].getAttribute('rel'), 'noopener noreferrer');
    assert.ok(!detail.innerHTML.includes('**'), 'no raw marks left in the card');
    // the short line on the card and the search do not show the marks
    root.querySelector('.ke-gdetail button').click();
    await flush();
    assert.ok(![...root.querySelectorAll('.ke-gsum')].some(node => node.textContent.includes('**')));
  } finally { studio.destroy(); }
});

test('steps inside a part: «Добавить шаг», each step has its own text and pictures, shown numbered with the pictures beside the text; the other parts stay as they are', async () => {
  const { createMemoryHelpStore } = await import('../src/integration/help-store.js');
  let count = 0;
  const help = Object.assign(createMemoryHelpStore(), { uploadImage: async () => `user/images/help/s${++count}.png`, dropImage() {} });
  const { studio, root } = harness({ help });
  try {
    await flush(); await flush();
    [...root.querySelectorAll('.ke-help .ke-navitem')].find(node => node.textContent.includes('С чего начать')).click();
    await flush();
    byText(root, '＋ Своя карточка').click();
    await flush();
    const title = input(root, 'Заголовок карточки');
    title.value = 'Как сделать';
    fire(title);
    assert.equal(root.querySelector('input[type=checkbox]'), null, 'no switch for the whole card: the steps are inside a part');
    const intro = root.querySelector('textarea[aria-label="Текст части 1"]');
    intro.value = 'Вступление.';
    fire(intro);
    byText(root, '🪜 Добавить шаг').click();
    await flush();
    byText(root, '🪜 Добавить шаг').click();
    await flush();
    assert.equal(root.querySelectorAll('.ke-estep').length, 2);
    // step 1: two pictures and a text
    const png = name => new window.File([Uint8Array.from([137, 80])], name, { type: 'image/png' });
    const file = root.querySelector('input[aria-label="Файлы картинок для шага 1 части 1"]');
    Object.defineProperty(file, 'files', { value: [png('a.png'), png('b.png')], configurable: true });
    file.dispatchEvent(new window.Event('change', { bubbles: true }));
    await flush(); await flush(); await flush();
    assert.equal(root.querySelectorAll('.ke-estep')[0].querySelectorAll('img').length, 2, 'the pictures belong to the first step only');
    assert.equal(root.querySelectorAll('.ke-estep')[1].querySelectorAll('img').length, 0);
    const first = root.querySelector('textarea[aria-label="Текст шага 1 части 1"]');
    first.value = 'Нажмите **кнопку**.';
    fire(first);
    const second = root.querySelector('textarea[aria-label="Текст шага 2 части 1"]');
    second.value = 'Готово.';
    fire(second);
    // a second part without steps
    byText(root, '＋ Ещё часть').click();
    await flush();
    const other = root.querySelector('textarea[aria-label="Текст части 2"]');
    other.value = 'Просто часть.';
    fire(other);
    byText(root, 'Сохранить').click();
    await flush(); await flush();
    const parts = [...root.querySelectorAll('.ke-gdetail .ke-gpart')];
    assert.equal(parts.length, 2);
    const steps = [...parts[0].querySelectorAll('.ke-step')];
    assert.deepEqual(steps.map(step => step.querySelector('.ke-stepnum').textContent), ['1', '2']);
    assert.equal(steps[0].querySelectorAll('.ke-steppics img').length, 2, 'both pictures stand with the text of step 1');
    assert.ok(steps[0].querySelector('.ke-steptext strong'));
    assert.equal(steps[1].querySelectorAll('img').length, 0);
    assert.equal(steps[1].querySelector('.ke-steptext').textContent, 'Готово.');
    assert.equal(parts[1].querySelectorAll('.ke-step').length, 0);
    assert.match(parts[0].textContent, /^Вступление\./, 'the text of the part comes before its steps');
    // the steps come back into the editor; one is taken out, the other stays
    byText(root, '✎ Править').click();
    await flush();
    assert.equal(root.querySelectorAll('.ke-estep').length, 2);
    byText(root, '✕ Убрать шаг').click();
    await flush();
    assert.equal(root.querySelectorAll('.ke-estep').length, 1);
    byText(root, 'Сохранить').click();
    await flush(); await flush();
    assert.equal(root.querySelectorAll('.ke-gdetail .ke-step').length, 1);
  } finally { studio.destroy(); }
});

test('words can be links inside the extension: the list «Ссылка на страницу», a click goes to a card, a page or a section of the settings; unknown places only say so', async () => {
  const opened = [];
  const { studio, root } = harness({ extra: { onOpenTab: tab => opened.push(['tab', tab]), onOpenWindow: id => opened.push(['window', id]), onOpenButton: id => { opened.push(['button', id]); return true; }, onMoved: (page, extra) => { opened.push(['moved', page, extra.section]); return true; } } });
  try {
    await flush(); await flush();
    [...root.querySelectorAll('.ke-help .ke-navitem')].find(node => node.textContent.includes('С чего начать')).click();
    await flush();
    byText(root, '＋ Своя карточка').click();
    await flush();
    const title = input(root, 'Заголовок карточки');
    title.value = 'Со ссылками';
    fire(title);
    const text = root.querySelector('textarea[aria-label="Текст части 1"]');
    const pick = value => {
      const select = root.querySelector('select.ke-placepick');
      select.value = value;
      select.dispatchEvent(new window.Event('change', { bubbles: true }));
    };
    // a selected word becomes a link; nothing selected: the name of the place
    text.value = 'Откройте энциклопедию';
    fire(text);
    text.setSelectionRange(9, 21);
    pick('window:encyclopedia');
    assert.equal(text.value, 'Откройте [энциклопедию](go:window:encyclopedia)');
    text.value += '\nВкладка: ';
    text.setSelectionRange(text.value.length, text.value.length);
    pick('tab:secrets');
    assert.match(text.value, /\[Секреты\]\(go:tab:secrets\)$/, 'nothing selected: the name of the tab');
    text.value += '\nПерсоны: ';
    text.setSelectionRange(text.value.length, text.value.length);
    pick('window:personas');
    assert.match(text.value, /\[Библиотека персон\]\(go:window:personas\)$/);
    text.value += '\nНастройки: ';
    text.setSelectionRange(text.value.length, text.value.length);
    pick('settings:loregate');
    assert.match(text.value, /\[Суфлёр\]\(go:settings:loregate\)$/);
    text.value += '\nДанные: ';
    text.setSelectionRange(text.value.length, text.value.length);
    pick('hub:k-data');
    assert.match(text.value, /\[Данные\]\(go:hub:k-data\)$/);
    text.value += '\nСм. ';
    text.setSelectionRange(text.value.length, text.value.length);
    pick('card:start-model');
    assert.match(text.value, /\(go:card:start-model\)$/);
    text.value += '\n[неизвестная](go:tab:nope) и [чужая](go:evil:x)';
    fire(text);
    // the preview only shows the links
    byText(root, '👁 Как будет выглядеть').click();
    await flush();
    root.querySelector('.ke-gpreview .ke-golink').click();
    assert.equal(opened.length, 0, 'in the preview a link does not lead anywhere');
    byText(root, 'Сохранить').click();
    await flush(); await flush();
    const links = () => [...root.querySelectorAll('.ke-gdetail .ke-golink')];
    assert.equal(links().length, 7, 'seven links inside the extension (one of them to an unknown tab); an unknown kind is plain text');
    assert.ok(!root.querySelector('.ke-gdetail').textContent.includes('go:window:encyclopedia'), 'no raw address is shown for a link');
    assert.ok(root.querySelector('.ke-gdetail').textContent.includes('[чужая](go:evil:x)'), 'an unknown kind stays plain text');
    links()[0].click();
    assert.deepEqual(opened.at(-1), ['window', 'encyclopedia']);
    links()[1].click();
    assert.deepEqual(opened.at(-1), ['tab', 'secrets']);
    links()[2].click();
    assert.deepEqual(opened.at(-1), ['button', 'pud-persona-button'], 'a button of the top bar that has a window of its own');
    links()[3].click();
    assert.deepEqual(opened.at(-1), ['moved', 'k-modules', 'loregate']);
    links()[4].click();
    assert.deepEqual(opened.at(-1), ['moved', 'k-data', '']);
    // a card of the help opens in place
    const before = opened.length;
    links()[5].click();
    await flush();
    assert.equal(opened.length, before, 'a card of the help opens inside the help');
    assert.equal(root.querySelector('.ke-gdetail h3').textContent, 'Что уходит модели');
  } finally { studio.destroy(); }
});

test('the sections of a category: renamed with the line under them, a section of your own, a card put into another section, a section taken away gives its cards to the first one, and comes back', async () => {
  const { studio, root } = harness();
  try {
    await flush(); await flush();
    const row = name => [...root.querySelectorAll('.ke-help .ke-navitem')].find(node => node.querySelector('.ke-navname').textContent.includes(name));
    row('Энциклопедия').click();
    await flush();
    const heads = () => [...root.querySelectorAll('.ke-help .ke-sechead h3')].map(node => node.textContent);
    const sectionsNow = () => [...root.querySelectorAll('.ke-help section.ke-gsec')];
    assert.ok(heads().length > 1, 'a category of several sections shows the headings');
    // rename (the line under it too)
    root.querySelector('.ke-sechead .ke-sectool[title="Переименовать раздел"]').click();
    await flush();
    const title = input(root, 'Название раздела');
    title.value = 'Моё название';
    const note = input(root, 'Строка под названием раздела');
    note.value = 'Моя строка под названием';
    byText(root, 'Сохранить').click();
    await flush(); await flush();
    assert.equal(heads()[0], 'Моё название');
    assert.match(root.querySelector('.ke-help .ke-gnote').textContent, /Моя строка под названием/);
    // a section of your own is made and opens for its name
    byText(root, '＋ Раздел').click();
    await flush(); await flush();
    const own = input(root, 'Название раздела');
    own.value = 'Мой раздел';
    byText(root, 'Сохранить').click();
    await flush(); await flush();
    assert.equal(heads().at(-1), 'Мой раздел');
    assert.match(root.querySelector('.ke-help').textContent, /Здесь пока пусто/);
    // a card goes into it through the editor
    const tile = root.querySelector('.ke-help .ke-gcard');
    const movedTitle = tile.querySelector('.ke-gtitle').textContent;
    tile.click();
    await flush();
    byText(root, '✎ Править').click();
    await flush();
    const where = root.querySelector('select[aria-label="В каком разделе будет карточка"]');
    where.value = [...where.options].find(option => option.textContent.includes('Мой раздел')).value;
    where.dispatchEvent(new window.Event('change', { bubbles: true }));
    await flush();
    byText(root, 'Сохранить').click();
    await flush(); await flush();
    byText(root, '← Назад').click();
    await flush();
    const last = sectionsNow().at(-1);
    assert.match(last.querySelector('.ke-sechead h3').textContent, /Мой раздел/);
    assert.ok([...last.querySelectorAll('.ke-gtitle')].some(node => node.textContent === movedTitle), 'the card stands in the new section');
    // the section is taken away: asks twice, the card goes to the first section
    const before = heads().length;
    [...last.querySelectorAll('.ke-sechead button')].find(node => node.textContent === '🗑').click();
    await flush();
    sectionsNow().at(-1).querySelector('.ke-sechead button.danger').click();
    await flush(); await flush();
    assert.equal(heads().length, before - 1);
    assert.ok(sectionsNow()[0].textContent.includes(movedTitle), 'the card is in the first section now');
    // a built-in section: taken away and brought back from «Удалённые»
    const name = sectionsNow()[1].querySelector('.ke-sechead h3').textContent;
    sectionsNow()[1].querySelector('.ke-sechead button.danger').click();
    await flush();
    sectionsNow()[1].querySelector('.ke-sechead button.danger').click();
    await flush(); await flush();
    assert.ok(!heads().includes(name));
    row('Удалённые').click();
    await flush();
    assert.match(root.querySelector('.ke-help').textContent, /Удалённые разделы/);
    byText(root, 'Вернуть').click();
    await flush(); await flush();
  } finally { studio.destroy(); }
});

test('the cover of a card can be a picture of your own: loaded from a file, shown on the tile and in the card, taken back to a sign; the old picture goes off the server', async () => {
  const { createMemoryHelpStore } = await import('../src/integration/help-store.js');
  const sent = [];
  const dropped = [];
  const help = Object.assign(createMemoryHelpStore(), { uploadImage: async () => { sent.push(1); return `user/images/help/icon${sent.length}.png`; }, dropImage: path => dropped.push(path) });
  const { studio, root } = harness({ help });
  try {
    await flush(); await flush();
    [...root.querySelectorAll('.ke-help .ke-navitem')].find(node => node.textContent.includes('С чего начать')).click();
    await flush();
    byText(root, '＋ Своя карточка').click();
    await flush();
    const title = input(root, 'Заголовок карточки');
    title.value = 'С иконкой';
    fire(title);
    const text = root.querySelector('textarea[aria-label="Текст части 1"]');
    text.value = 'Текст.';
    fire(text);
    const file = root.querySelector('input[type=file][aria-label="Файл картинки для значка"]');
    Object.defineProperty(file, 'files', { value: [new window.File([Uint8Array.from([137, 80, 78, 71])], 'i.png', { type: 'image/png' })], configurable: true });
    file.dispatchEvent(new window.Event('change', { bubbles: true }));
    await flush(); await flush(); await flush();
    assert.equal(sent.length, 1);
    assert.ok(root.querySelector('.ke-covpic img'), 'the picture stands in the place of the sign');
    byText(root, 'Сохранить').click();
    await flush(); await flush();
    assert.ok(root.querySelector('.ke-gdetail .ke-gbig img'), 'the card shows the picture as its sign');
    // another picture: the first one goes off the server; then back to a sign
    byText(root, '✎ Править').click();
    await flush();
    byText(root, '✕ Вернуть значок-символ').click();
    await flush();
    assert.ok(root.querySelector('input[aria-label="Значок на обложке"]'), 'the field for a sign is back');
    byText(root, 'Сохранить').click();
    await flush(); await flush();
    assert.ok(!root.querySelector('.ke-gdetail .ke-gbig img'));
    assert.deepEqual(dropped, ['user/images/help/icon1.png'], 'the picture that no card shows goes off the server');
  } finally { studio.destroy(); }
});

test('the sign and the name of a category (the list on the left): a symbol or a picture of your own, a new name, «Как было»', async () => {
  const { createMemoryHelpStore } = await import('../src/integration/help-store.js');
  const sent = [];
  const dropped = [];
  const help = Object.assign(createMemoryHelpStore(), { uploadImage: async () => { sent.push(1); return `user/images/help/cat${sent.length}.png`; }, dropImage: path => dropped.push(path) });
  const { studio, root } = harness({ help });
  try {
    await flush(); await flush();
    const row = name => [...root.querySelectorAll('.ke-help .ke-navitem')].find(node => node.querySelector('.ke-navname').textContent.includes(name));
    row('Энциклопедия').click();
    await flush();
    byText(root, '✎ Значок и название').click();
    await flush();
    const name = input(root, 'Название категории');
    name.value = 'Мой мир';
    fire(name);
    const file = root.querySelector('input[type=file][aria-label="Файл картинки для значка категории"]');
    Object.defineProperty(file, 'files', { value: [new window.File([Uint8Array.from([137, 80, 78, 71])], 'c.png', { type: 'image/png' })], configurable: true });
    file.dispatchEvent(new window.Event('change', { bubbles: true }));
    await flush(); await flush(); await flush();
    assert.ok(root.querySelector('.ke-cateditor .ke-covpic img'), 'the picture stands in the editor');
    byText(root, 'Сохранить').click();
    await flush(); await flush();
    assert.ok(row('Мой мир'), 'the new name is in the list');
    assert.ok(row('Мой мир').querySelector('.ke-navico img'), 'and the picture too');
    // a sign typed instead: the picture goes off the server
    byText(root, '✎ Значок и название').click();
    await flush();
    byText(root, '✕ Вернуть значок-символ').click();
    await flush();
    const sign = input(root, 'Значок категории');
    sign.value = '🌸';
    fire(sign);
    byText(root, 'Сохранить').click();
    await flush(); await flush();
    assert.match(row('Мой мир').querySelector('.ke-navico').textContent, /🌸/);
    assert.deepEqual(dropped, ['user/images/help/cat1.png']);
    // as it was
    byText(root, '✎ Значок и название').click();
    await flush();
    byText(root, '↺ Как было').click();
    await flush(); await flush();
    assert.ok(row('Энциклопедия миров'), 'the built-in name is back');
  } finally { studio.destroy(); }
});

test('every row of the list on the left has a pencil: the sign and the name of «Все разделы» and of a section are changed right there', async () => {
  const { createMemoryHelpStore } = await import('../src/integration/help-store.js');
  const help = Object.assign(createMemoryHelpStore(), { uploadImage: async () => 'user/images/help/x.png', dropImage: () => {} });
  const { studio, root } = harness({ help });
  try {
    await flush(); await flush();
    const line = name => [...root.querySelectorAll('.ke-help .ke-navline')].find(node => node.querySelector('.ke-navname').textContent.includes(name));
    assert.ok(line('Все разделы').querySelector('.ke-navpen'), 'the first row has a pencil');
    assert.ok([...root.querySelectorAll('.ke-help .ke-navline')].length >= 3, 'so have the sections');
    // «Все разделы»: another sign and another name
    line('Все разделы').querySelector('.ke-navpen').click();
    await flush();
    const sign = input(root, 'Значок категории');
    sign.value = '🧭';
    fire(sign);
    const name = input(root, 'Название категории');
    name.value = 'Всё сразу';
    fire(name);
    byText(root, 'Сохранить').click();
    await flush(); await flush();
    assert.ok(line('Всё сразу'), 'the new name stands in the list');
    assert.match(line('Всё сразу').querySelector('.ke-navico').textContent, /🧭/);
    assert.equal(help.data.categories.__all.icon, '🧭', 'it is kept with the other corrections');
    assert.equal(root.querySelector('.ke-cateditor'), null, 'the editor closed');
    // a section from its pencil: the page of the section opens with the editor over it
    line('Энциклопедия').querySelector('.ke-navpen').click();
    await flush();
    assert.ok(root.querySelector('.ke-cateditor'), 'the editor of the section is open');
    byText(root, 'Отмена').click();
    await flush();
    // «Все разделы» as it was
    line('Всё сразу').querySelector('.ke-navpen').click();
    await flush();
    byText(root, '↺ Как было').click();
    await flush(); await flush();
    assert.ok(line('Все разделы'), 'the built-in name is back');
    assert.equal(help.data.categories?.__all, undefined);
  } finally { studio.destroy(); }
});
