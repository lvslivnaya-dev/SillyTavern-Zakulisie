import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { registerChroniclePane } from '../src/integration/overlay-chronicle.js';
import { registerRecordsPane } from '../src/integration/overlay-records.js';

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

test('the records pane: tensions and headcanons in one list (memories are milestones now), new ones marked, add, edit, pin, switch off, delete after a second press', async () => {
  const { dom, host, press } = setup();
  const panes = new Map();
  const calls = [];
  const people = [{ id: 'a', name: 'Ран' }, { id: 'b', name: 'Судзу' }];
  let tensions = [{ id: 't0', text: 'Он пришёл первым', participantIds: ['a', 'b'], relationshipId: null, intensity: 3 }, { id: 't1', text: 'Ссора', participantIds: ['a'], relationshipId: null, intensity: 4, disabled: true }];
  registerRecordsPane({
    panes, rerender: () => {}, chatKey: () => 'chat', notify: () => {}, openStudio: tab => calls.push(['studio', tab]),
    view: () => ({ enabled: true, people, memories: [{ id: 'm1', text: 'Старое воспоминание', participantIds: ['a', 'b'] }], tensions, headcanons: [{ key: 'a|b', ids: ['a', 'b'], items: [{ id: 'h1', text: 'Любит чай', enabled: true }] }] }),
    call: async (op, payload) => { calls.push([op, payload]); return op === 'onHeadcanonKey' ? 'a|b' : true; },
  });
  const pane = panes.get('records');
  pane.render(host);
  assert.equal(host.querySelectorAll('.ku-rc-card').length, 3);
  assert.match(host.textContent, /Все · 3/);
  assert.equal(pane.value(), '3');
  assert.doesNotMatch(host.textContent, /Воспомин|Старое воспоминание/);
  tensions = [...tensions, { id: 't2', text: 'Новое напряжение', participantIds: [], relationshipId: null }];
  pane.render(host);
  assert.equal(host.querySelectorAll('.ku-ch-new').length, 1);
  // the tabs and the filter
  press('Хедканоны · 1');
  pane.render(host);
  assert.equal(host.querySelectorAll('.ku-rc-card').length, 1);
  press('Все · 4');
  pane.render(host);
  // add a tension for two people (the first kind of the form now)
  press('＋ Новая запись');
  pane.render(host);
  const field = host.querySelector('textarea');
  field.value = 'Подарил шарф';
  field.dispatchEvent(new dom.window.Event('input'));
  press('Ран');
  pane.render(host);
  press('Судзу');
  pane.render(host);
  press('Добавить');
  await new Promise(resolve => setTimeout(resolve, 0));
  const add = calls.find(call => call[0] === 'onAddTension');
  assert.deepEqual(add[1], { participantIds: ['a', 'b'], knownBy: ['a', 'b'], text: 'Подарил шарф', intensity: 3 });
  // a headcanon asks for two people
  calls.length = 0;
  pane.render(host);
  press('# Хедканон');
  pane.render(host);
  press('Добавить');
  assert.equal(calls.length, 0, 'the text was cleared after the memory: nothing to add');
  // actions on the first card (no dates: the headcanon, written last)
  pane.render(host);
  press('Закрепить: отправлять всегда, мимо отбора и лимита');
  press('Вспомнить сейчас: в следующем ответе это всплывёт в сцене');
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(calls.map(call => call[0]), ['onUpdateHeadcanon', 'onRecallRecord']);
  // delete asks twice
  calls.length = 0;
  press('Удалить запись');
  assert.equal(calls.length, 0);
  pane.render(host);
  press('Точно удалить?');
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(calls[0][0], 'onRemoveHeadcanon');
  press('В окне ▸');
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
  // a chapter: the window opens at the top and the model reads at once
  press('Глава');
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(calls.at(-1), ['onChronicleChapterDraft', { from: 31, to: 70 }]);
  const win = dom.window.document.querySelector('.ku-cw');
  assert.ok(win, 'the window is there');
  assert.equal(win.querySelector('.ku-cw-text').value, 'Текст новой главы.');
  assert.equal(win.querySelector('.ku-cw-title').value, 'Ссора');
  const save = [...win.querySelectorAll('button')].find(item => item.textContent === 'Сохранить');
  save.click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(calls.at(-1), ['onChronicleDraftAccept', { text: 'Текст новой главы.', title: 'Ссора' }]);
  assert.equal(dom.window.document.querySelector('.ku-cw'), null, 'closed after saving');
  // an arc: tick the chapters, «Арка»
  assert.ok([...host.querySelectorAll('button')].find(item => item.textContent === 'Арка').disabled, 'needs two chapters');
  press('Отметить все главы шторки для арки');
  press('Арка (2)');
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(calls.at(-1), ['onChronicleArcDraft', { ids: ['c1', 'c2'] }]);
  const arcWin = dom.window.document.querySelector('.ku-cw');
  assert.equal(arcWin.querySelector('.ku-cw-text').value, 'Текст арки.');
  [...arcWin.querySelectorAll('button')].find(item => item.textContent === 'Сохранить').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(calls.at(-1), ['onChronicleArcSave', { ids: ['c1', 'c2'], text: 'Текст арки.', title: 'Большая арка' }]);
  // chapters in an arc leave the drawer, the arc stays; deleting the arc keeps the chapters
  summaries = [{ ...chapter('c1', 1, 'Первая глава'), parentId: 'a1' }, { ...chapter('c2', 2, 'Вторая глава'), parentId: 'a1' }, { id: 'a1', level: 1, seq: 1, text: 'Текст арки.', title: 'Большая арка', childIds: ['c1', 'c2'] }];
  pane.render(host);
  assert.doesNotMatch(host.textContent, /Первая глава/);
  assert.match(host.textContent, /Большая арка[\s\S]*Текст арки\./);
  press('🗑');
  press('Точно удалить?');
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(calls.at(-1), ['onChronicleUnfold', { id: 'a1' }]);
  // 15 free chapters: the reminder
  summaries = Array.from({ length: 15 }, (_, index) => chapter(`k${index}`, index + 1, `Глава номер ${index + 1}`));
  pane.render(host);
  assert.match(host.textContent, /пора собрать арку/);
});
