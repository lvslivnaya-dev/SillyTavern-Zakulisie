/** Obsidian в Справочнике (вкладка «Obsidian и ИИ») и «Энциклопедия миров» в настройках: то, что раньше было в окне энциклопедии. */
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
const { createDefaultState, emptyLibrary } = await import('../src/core/index.js');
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

function harness({ library = emptyLibrary(), files = new Map() } = {}) {
  const ctx = { chatMetadata: {}, saveMetadata: async () => {}, getRequestHeaders: () => ({}) };
  const settings = { worldsMigrated: '' };
  let studio;
  const encyclopedia = createEncyclopedia({
    store: createWorldsStore({ context: ctx, fetchImpl: fakeFetch(files), setTimer: fn => { fn(); return 1; } }),
    context: () => ctx, onChange: () => studio?.update(), library: { get: () => library }, settings: () => settings, saveSettings() {},
  });
  studio = createRelationshipStudio({ store: { getSnapshot: sample }, open: true, layout: { mode: 'window', tab: 'help' }, encyclopedia, imageSize: async () => ({ width: 4000, height: 3000 }) });
  return { studio, root: studio.element.shadowRoot, encyclopedia, files, ctx };
}

function type(node, value, event = 'change') { node.value = value; node.dispatchEvent(new window.Event(event, { bubbles: true })); }

/** The help on the tab «Obsidian и ИИ», with a world that has a card (made through the data). */
async function obsidianPage(root, encyclopedia, { world = true } = {}) {
  await flush(); await flush();
  await encyclopedia.load();
  const { addWorld, addEntry } = await import('../src/core/worlds.js');
  if (world) {
    const made = encyclopedia.apply(data => addWorld(data, { name: 'Тарантрис', kind: 'original' }));
    encyclopedia.apply(data => addEntry(data, { worldId: made.world.id, type: 'city', name: 'Мизарис', essence: 'Портовый город на юге.' }));
  }
  [...root.querySelectorAll('.ke-help .ke-navitem')].find(node => node.querySelector('.ke-navname').textContent.includes('Obsidian')).click();
  await flush(); await flush();
}

test('the files of Obsidian live in the help: the set is laid out in a folder, a world is written as notes, and read back from one file', async () => {
  const { readFileSync } = await import('node:fs');
  const set = readFileSync(new URL('../assets/Закулисье-набор.md', import.meta.url), 'utf8');
  const realFetch = globalThis.fetch;
  globalThis.fetch = async url => (decodeURIComponent(String(url)).endsWith('Закулисье-набор.md') ? { ok: true, text: async () => set } : realFetch(url));
  const written = new Map();
  const nested = (prefix = '') => ({
    name: 'Хранилище',
    async getDirectoryHandle(part) { return nested(`${prefix}${part}/`); },
    async getFileHandle(name, { create } = {}) { if (!create) throw new Error('NotFound'); return { async createWritable() { return { async write(text) { written.set(`${prefix}${name}`, text); }, async close() {} }; } }; },
  });
  globalThis.showDirectoryPicker = async () => nested();
  window.URL.createObjectURL = () => 'blob:x';
  window.URL.revokeObjectURL = () => {};
  const { studio, root, encyclopedia } = harness();
  try {
    await obsidianPage(root, encyclopedia);
    assert.match(root.querySelector('.ke-browsernote').textContent, /только в Chrome и Edge/, 'the warning stands before the buttons');
    byText(root, 'Установить набор в папку (Chrome, Edge)').click();
    await flush(); await flush();
    assert.ok(written.has('Закулисье/ЧИТАЙ-МЕНЯ.md'));
    assert.ok(written.has('Закулисье/Шаблоны/Энциклопедия/Карточка страны.md'));
    assert.equal(written.size, 41, 'every file of the set');

    written.clear();
    byText(root, 'Выгрузить мир в папку (Chrome, Edge)').click();
    await flush(); await flush();
    const note = [...written].find(([path]) => path.endsWith('/Мизарис.md'));
    assert.ok(note, `the note of the card is written (${[...written.keys()].join(', ')})`);
    assert.match(note[1], /^кратко: "Портовый город на юге\."$/m);
    assert.ok(written.has('ЧИТАЙ-МЕНЯ.md') && written.has('Шаблоны/Энциклопедия/Карточка города.md'), 'the guide and the templates lie beside the notes');

    // one file: back into the world
    const { serializeSet } = await import('../src/integration/vault-set.js');
    const bundle = serializeSet([...written].map(([path, text]) => ({ path, text })), ['# Мир одним файлом', '']);
    const picker = root.querySelector('input[aria-label="Файл с заметками"]');
    Object.defineProperty(picker, 'files', { value: [{ name: 'Тарантрис.md', size: bundle.length, text: async () => bundle }], configurable: true });
    picker.dispatchEvent(new window.Event('change', { bubbles: true }));
    await flush(); await flush();
    assert.match(root.querySelector('.ke-obsblock').textContent, /Загрузить изменения из папки/);
    assert.match(root.querySelector('.ke-obsblock').textContent, /Всё совпадает/, 'the card that was written is already in the world and does not differ');
    [...root.querySelectorAll('.ke-obsblock button')].filter(node => node.textContent.trim() === 'Закрыть').at(-1).click();
    await flush();

    // a note corrected in Obsidian: shown with what was and what is, taken by the button
    const edited = bundle.replace('Портовый город на юге.', 'Портовый город на юге страны.');
    const again = root.querySelector('input[aria-label="Файл с заметками"]');
    Object.defineProperty(again, 'files', { value: [{ name: 'Тарантрис.md', size: edited.length, text: async () => edited }], configurable: true });
    again.dispatchEvent(new window.Event('change', { bubbles: true }));
    await flush(); await flush();
    const page = root.querySelector('.ke-obsblock').textContent;
    assert.match(page, /изменённых 1/);
    assert.match(page, /Портовый город на юге\.[\s\S]*Портовый город на юге страны\./);
    byText(root, 'Применить выбранное (1)').click();
    await flush(); await flush();
    assert.equal(encyclopedia.data.entries.find(entry => entry.name === 'Мизарис').sections[0].text, 'Портовый город на юге страны.');
  } finally { studio.destroy(); globalThis.fetch = realFetch; delete globalThis.showDirectoryPicker; }
});

test('in a browser that cannot write into a folder: the warning says so, the buttons «в папку» are off, «одним файлом» and reading work', async () => {
  delete globalThis.showDirectoryPicker;
  const { studio, root, encyclopedia } = harness();
  try {
    await obsidianPage(root, encyclopedia);
    assert.match(root.querySelector('.ke-browsernote').textContent, /не работает/);
    assert.equal(byText(root, 'Установить набор в папку (Chrome, Edge)').disabled, true);
    assert.equal(byText(root, 'Выгрузить мир в папку (Chrome, Edge)').disabled, true);
    assert.equal(byText(root, 'Скачать набор одним файлом (любой браузер)').disabled, false);
    assert.equal(byText(root, 'Загрузить изменения из папки').disabled, false);
  } finally { studio.destroy(); }
});

test('every step says in plain words what it is and why; the round «?» stands at the end of the title, not on a line of its own', async () => {
  const { studio, root, encyclopedia } = harness();
  try {
    await obsidianPage(root, encyclopedia);
    const card = [...root.querySelectorAll('.card')].find(node => node.querySelector('.ke-browsernote'));
    assert.ok(card, 'the Obsidian card is in the help');
    const visible = [...card.querySelectorAll('p.keep')].map(node => node.textContent);
    assert.equal(visible.length, 4, 'an intro and one line per step stay on screen');
    assert.ok(visible.every(text => !/^\s*$/.test(text)));
    assert.match(visible.join(' '), /Зачем/);
    assert.equal(card.querySelectorAll('.ku-inforow.alone').length, 0, 'no «?» hangs on a line of its own');
    assert.ok(card.querySelector('h3 .ku-info-dot'), 'the «?» sits at the end of the title');
    const link = card.querySelector('a.ke-obsidian-link');
    assert.equal(link?.getAttribute('href'), 'https://obsidian.md/download', 'a link to download Obsidian itself');
    assert.equal(link.getAttribute('target'), '_blank');
    assert.match(link.getAttribute('rel'), /noopener/);
  } finally { studio.destroy(); }
});

test('a folder of notes is imported: a summary first, then the cards appear; a second run adds nothing; the world is chosen on the spot', async () => {
  const { studio, root, encyclopedia } = harness();
  try {
    await obsidianPage(root, encyclopedia);
    const { addWorld } = await import('../src/core/worlds.js');
    encyclopedia.apply(data => addWorld(data, { name: 'Другой мир', kind: 'original' }));
    await flush();
    assert.ok(root.querySelector('select[aria-label="Мир для Obsidian"]'), 'the world to work with is chosen right in the block');
    const notes = {
      'Тарантрис_v2/География/Страны/Вольтанес.md': '---\nтип: страна\nкратко: "Страна севера."\n---\n# Вольтанес\n\n## Кратко\n\nСтрана севера.\n\n## История\n\nДавно.\n',
      'Тарантрис_v2/География/Города/Аспенвич.md': '---\nтип: город\nстрана: "[[Вольтанес]]"\nкратко: "Город академии."\n---\n## Кратко\n\nГород академии.\n',
      'Тарантрис_v2/Персонажи/Персонажи/Ортега.md': '---\nтип: персонаж\n---\n## Кратко\n\nx\n',
    };
    const pick = () => {
      const input = root.querySelector('input[aria-label="Папка заметок Obsidian"]');
      const files = Object.entries(notes).map(([path, text]) => {
        const file = new window.File([text], path.split('/').pop(), { type: 'text/markdown' });
        Object.defineProperty(file, 'webkitRelativePath', { value: path });
        file.text = async () => text; // jsdom's File has no text()
        return file;
      });
      Object.defineProperty(input, 'files', { value: files, configurable: true });
      input.dispatchEvent(new window.Event('change', { bubbles: true }));
    };
    const before = encyclopedia.data.entries.length;
    pick();
    await flush(); await flush();
    assert.match(root.querySelector('.ke-obsblock').textContent, /Будет добавлено записей: 2/);
    assert.match(root.querySelector('.ke-obsblock').textContent, /1 — персонажи живут в карточках персонажей/);
    assert.equal(encyclopedia.data.entries.length, before, 'nothing is added before the confirmation');
    byText(root, 'Добавить 2').click();
    await flush(); await flush();
    assert.equal(encyclopedia.data.entries.length, before + 2);
    const city = encyclopedia.data.entries.find(entry => entry.name === 'Аспенвич');
    const country = encyclopedia.data.entries.find(entry => entry.name === 'Вольтанес');
    assert.equal(city.parentId, country.id);
    assert.equal(country.sections[1].title, 'История');
    pick();
    await flush(); await flush();
    assert.match(root.querySelector('.ke-obsblock').textContent, /Будет добавлено записей: 0/);
  } finally { studio.destroy(); }
});

test('«Энциклопедия миров» in the settings: what goes to the model and why, the budget, the exact text; the limit is changed there', async () => {
  const { createEncyclopediaModel } = await import('../src/ui/pages/encyclopedia-model.js');
  const calls = [];
  const { encyclopedia } = harness();
  await flush(); await flush();
  await encyclopedia.load();
  const { addWorld, addEntry } = await import('../src/core/worlds.js');
  const made = encyclopedia.apply(data => addWorld(data, { name: 'Мир', kind: 'original' }));
  const worldId = made.world.id;
  await encyclopedia.switchWorld(worldId, true);
  encyclopedia.apply(data => addEntry(data, { worldId, type: 'fauna', name: 'Акула', essence: 'Хищник рифа.', sections: [{ kind: 'essence', when: 'always' }, { title: 'Питание', text: 'Ест рыбу.', when: 'keys', keys: ['рыба'] }] }));
  const opened = [];
  const ctx = { options: { encyclopedia, onOpenTab: tab => opened.push(tab) }, facade: { invoke: async (name, payload) => { calls.push([name, payload]); } }, setStatus() {}, render() {} };
  const model = createEncyclopediaModel(ctx);
  const view = model.render();
  const text = view.textContent;
  assert.match(text, /Уходит: 1 записей, 1 разделов/);
  assert.match(text, /Акула/);
  assert.match(text, /всегда/);
  assert.match(text, /из 2500 ток\./);
  assert.match(text, /ждут своего правила: 1/);
  assert.match(view.querySelector('.ke-pre').textContent, /ESTABLISHED WORLD CANON/);
  const limit = [...view.querySelectorAll('.ke-settings input')].find(input => input.getAttribute('aria-label') === 'Лимит, токенов');
  limit.value = '4000';
  limit.dispatchEvent(new window.Event('change', { bubbles: true }));
  await flush();
  assert.deepEqual(calls[0], ['onEncyclopediaSettings', { tokens: 4000 }]);
  [...view.querySelectorAll('button')].find(node => node.textContent === 'Акула').click();
  assert.deepEqual(opened, ['encyclopedia'], 'a click on a name opens the encyclopedia');
  assert.equal(encyclopedia.takeFocus(), encyclopedia.data.entries[0].id, 'on that record');
});
