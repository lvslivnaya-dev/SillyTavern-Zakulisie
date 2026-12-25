import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { registerChroniclePane } from '../src/integration/overlay-chronicle.js';

function setup() {
  const dom = new JSDOM('<div id="host"></div>');
  globalThis.document = dom.window.document;
  const host = dom.window.document.getElementById('host');
  const press = label => { const found = [...host.querySelectorAll('button')].find(item => item.textContent === label || item.title === label); assert.ok(found, `no button «${label}»`); found.click(); };
  return { dom, host, press };
}

test('the chronicle pane: summaries, new ones are marked, every action reports what was pressed', async () => {
  const { host, press } = setup();
  const panes = new Map();
  const calls = [];
  let summaries = [{ id: 's1', level: 0, text: 'Первая сцена', seq: 1, messageCount: 6 }];
  const info = () => ({ config: { enabled: true }, stats: { messages: 12, scenes: summaries.length, chapters: 0, arcs: 0, pending: 3, untilNext: 2 }, chronicle: { summaries }, refused: [], running: false });
  registerChroniclePane({
    panes, rerender: () => {}, get: info, call: async (op, payload) => { calls.push([op, payload]); return true; },
    chatKey: () => 'chat', nextText: () => 'скоро', openSettings: () => calls.push(['settings']), notify: () => {},
  });
  const pane = panes.get('chronicle');
  pane.render(host);
  assert.match(host.textContent, /Сводки · 1[\s\S]*Первая сцена/);
  assert.doesNotMatch(host.textContent, /новое/, 'the first look marks nothing');
  assert.equal(pane.value(), '1');
  summaries = [...summaries, { id: 's2', level: 0, text: 'Вторая сцена', seq: 2, messageCount: 4 }];
  pane.render(host);
  assert.match(host.textContent, /новое/);
  assert.ok(host.textContent.indexOf('Вторая сцена') < host.textContent.indexOf('Первая сцена'), 'the newest on top');
  press('Сжать сейчас');
  press('⚙');
  press('Закрепить: не сжимать');
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(calls.map(call => call[0]), ['onChronicleRun', 'settings', 'onChroniclePin']);
  // edit: the text is kept in a draft and saved by the button
  press('Изменить текст');
  pane.render(host);
  const field = host.querySelector('textarea');
  assert.ok(field);
  field.value = 'Правка';
  field.dispatchEvent(new host.ownerDocument.defaultView.Event('input'));
  press('Сохранить');
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(calls.at(-1)[0], 'onChronicleEdit');
  assert.equal(calls.at(-1)[1].text, 'Правка');
});


test('the chronicle pane in the manual mode: chapters and arcs, the window of a record, «с #» goes on from the last chapter', async () => {
  const { dom, host, press } = setup();
  const panes = new Map();
  const calls = [];
  const chapter = (id, seq, text) => ({ id, level: 0, text, seq, messageCount: 15, title: `Глава ${seq}` });
  let summaries = [chapter('c1', 1, 'Первая глава'), chapter('c2', 2, 'Вторая глава')];
  const info = () => ({
    config: { enabled: true }, mode: 'manual', stats: { messages: 70, scenes: 0, chapters: 0, arcs: 0, pending: 0 },
    chronicle: { summaries }, refused: [], running: false, cast: ['Мочи'],
    ranges: { c1: { from: 1, to: 15 }, c2: { from: 16, to: 30 } }, span: { from: 31, to: 70, count: 40, characters: 20000 },
  });
  registerChroniclePane({
    panes, rerender: () => panes.get('chronicle').render(host), get: info,
    call: async (op, payload) => {
      calls.push([op, payload]);
      if (op === 'onChronicleChapterDraft') return { from: payload.from, to: payload.to, title: 'Ссора', text: 'Текст новой главы.' };
      if (op === 'onChronicleArcDraft') return { ids: payload.ids, title: 'Большая арка', text: 'Текст арки.' };
      return true;
    },
    chatKey: () => 'chat', nextText: () => '', openSettings: () => {}, notify: () => {},
  });
  const pane = panes.get('chronicle');
  pane.render(host);
  assert.match(host.textContent, /70 сообщ\. → 2 глав → 0 арок/);
  assert.match(host.textContent, /Не записано: 40 сообщ\./);
  assert.equal(host.querySelector('[data-ku-field="chron-from"]').value, '31', 'goes on after the last chapter');
  assert.equal(host.querySelector('[data-ku-field="chron-to"]').value, '70');
  assert.doesNotMatch(host.textContent, /Сжать сейчас|Подготовить сводку|Что было в сцене/);
  // a chapter: the window opens at the top and waits for «Написать», so the size can be picked first
  press('Глава');
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(calls.length, 0, 'the model is not asked yet');
  [...dom.window.document.querySelector('.ku-cw').querySelectorAll('button')].find(item => item.textContent === 'Написать').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(calls.at(-1), ['onChronicleChapterDraft', { from: 31, to: 70, volume: 'normal' }]);
  const win = dom.window.document.querySelector('.ku-cw');
  assert.ok(win, 'the window is there');
  assert.equal(win.querySelector('.ku-cw-text').value, 'Текст новой главы.');
  assert.equal(win.querySelector('.ku-cw-title').value, 'Ссора');
  const save = [...win.querySelectorAll('button')].find(item => item.textContent === 'Сохранить');
  save.click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(calls.at(-1), ['onChronicleDraftAccept', { text: 'Текст новой главы.', title: 'Ссора' }]);
  assert.equal(dom.window.document.querySelector('.ku-cw'), null, 'closed after saving');
  // no arcs by hand any more: no «Арка», no ticks on chapters
  assert.ok(![...host.querySelectorAll('button')].some(item => /^Арка/.test(item.textContent)), 'there is no «Арка» button');
  assert.equal(host.querySelectorAll('.ku-ch-card input[type=checkbox]').length, 0, 'chapters have no ticks');
  // «✂ В записи» is on a chapter: its text is read into short records
  const sawSplit = [];
  press('✂ В записи');
  await new Promise(resolve => setTimeout(resolve, 0));
  sawSplit.push(...calls.filter(item => item[0] === 'onArcSplitRead'));
  assert.equal(sawSplit.length, 1, 'the window asks for the records of the chapter');
  dom.window.document.querySelector('.ku-as [aria-label="Закрыть"], .ku-as .ku-lg-del')?.click();
  // the same chronicle as cards: only the names; a press opens the record
  press('Карточки');
  assert.equal(host.querySelectorAll('.ku-ch-tile').length, 2);
  assert.doesNotMatch(host.querySelector('.ku-ch-tiles').textContent, /Текст/, 'a card shows only the name');
  host.querySelector('.ku-ch-tile').click();
  assert.ok(dom.window.document.querySelector('.ku-cw'), 'the record opens in the window');
  dom.window.document.querySelector('.ku-cw .ku-lg-del').click();
  press('Список');
  // chapters in an arc leave the drawer, the arc stays; deleting the arc keeps the chapters
  summaries = [{ ...chapter('c1', 1, 'Первая глава'), parentId: 'a1' }, { ...chapter('c2', 2, 'Вторая глава'), parentId: 'a1' }, { id: 'a1', level: 1, seq: 1, text: 'Текст арки.', title: 'Большая арка', childIds: ['c1', 'c2'] }];
  pane.render(host);
  assert.doesNotMatch(host.textContent, /Первая глава/);
  assert.match(host.textContent, /Большая арка[\s\S]*Текст арки\./);
  press('🗑');
  press('Точно удалить?');
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(calls.at(-1), ['onChronicleUnfold', { id: 'a1' }]);
  // many chapters: no reminder to gather an arc any more
  summaries = Array.from({ length: 15 }, (_, index) => chapter(`k${index}`, index + 1, `Глава номер ${index + 1}`));
  pane.render(host);
  assert.doesNotMatch(host.textContent, /пора собрать арку/);
});
