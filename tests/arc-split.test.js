import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { applyArcSplit, arcRecordProblem, buildArcSplitPrompt, parseArcSplit } from '../src/integration/arc-split.js';
import { createArcSplitWindow } from '../src/integration/arc-split-window.js';

const base = () => ({
  entities: { a: { id: 'a', name: 'Майки' }, b: { id: 'b', name: 'Ран' }, c: { id: 'c', name: 'Коко' } },
  ui: { personaId: 'a', between: {}, headcanons: {}, worldNotes: [] },
});

const ANSWER = JSON.stringify({ records: [
  { kind: 'past', ids: ['a', 'b'], text: 'Майки и Ран поклялись не врать друг другу.' },
  { kind: 'past', ids: ['a'], text: 'Один человек: не годится.' },
  { kind: 'fact', about: ['a'], knowers: ['a', 'b'], text: 'Майки скрывал болезнь.' },
  { kind: 'habit', ids: ['a', 'c'], text: 'Делят одну чашку.' },
  { kind: 'world', about: 'Пентхаус', type: 'place', text: 'Лифт сломан.' },
  { kind: 'nonsense', text: 'чужой вид' },
  { kind: 'fact', about: ['ghost'], knowers: [], text: 'Нет такого человека.' },
] });

test('the answer: only records that fit the people and the kinds are kept', () => {
  const records = parseArcSplit(ANSWER, base());
  assert.deepEqual(records.map(record => record.kind), ['past', 'past', 'fact', 'habit', 'world', 'fact']);
  assert.equal(arcRecordProblem(records[1]), '', 'one person is fine');
  assert.match(arcRecordProblem(records[5]), /о ком/);
  assert.ok(records.every(record => record.on));
  assert.deepEqual(records[2].knowers, ['a', 'b']);
});

test('a long record is kept whole, a record without people is a problem', () => {
  const records = parseArcSplit(JSON.stringify({ records: [{ kind: 'past', ids: ['a', 'b'], text: 'я'.repeat(900) }] }), base());
  assert.equal(records[0].text.length, 900);
  assert.match(arcRecordProblem({ kind: 'past', ids: [], text: 'x' }), /кто/);
  assert.match(arcRecordProblem({ kind: 'fact', ids: [], text: 'x' }), /о ком/);
  assert.equal(arcRecordProblem({ kind: 'world', ids: [], text: 'x' }), '');
});

test('the ticked records land where they belong; duplicates and unticked ones are not written', () => {
  const state = base();
  const records = parseArcSplit(ANSWER, state);
  records[1].on = false;
  records[5].on = false;
  records[3].on = false;
  const result = applyArcSplit(state, records);
  assert.equal(result.written, 3);
  records[3].on = true;
  assert.equal(result.between['a|b'].past[0].text, 'Майки и Ран поклялись не врать друг другу.');
  const fact = result.headcanons.a.items[0];
  assert.equal(fact.shelf, 'open');
  assert.deepEqual(fact.knowers, ['a', 'b']);
  assert.equal(result.worldNotes[0].about, 'Пентхаус');
  assert.equal(result.headcanons['a|c'], undefined);
  assert.equal(state.ui.worldNotes.length, 0, 'the old state is not changed');
  const again = applyArcSplit({ ...state, ui: { ...state.ui, between: result.between, headcanons: result.headcanons, worldNotes: result.worldNotes } }, parseArcSplit(ANSWER, state));
  assert.equal(again.skipped >= 2, true);
});

test('the prompt carries the arc, its chapters and what is already written', () => {
  const state = base();
  state.ui.worldNotes = [{ id: 'w', about: 'Пентхаус', kind: 'place', text: 'Есть бассейн' }];
  const text = buildArcSplitPrompt(state, { title: 'Клятва', text: 'ТЕКСТ АРКИ' }, [{ title: 'Глава 1', text: 'ТЕКСТ ГЛАВЫ' }]);
  assert.match(text, /a = Майки \(user persona\)/);
  assert.match(text, /ТЕКСТ АРКИ/);
  assert.match(text, /ТЕКСТ ГЛАВЫ/);
  assert.match(text, /Пентхаус: Есть бассейн/);
});

test('the window shows the records, lets her change one, and applies only what is ticked', async () => {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost/' });
  globalThis.document = dom.window.document;
  globalThis.Option = dom.window.Option;
  const calls = [];
  const people = [{ id: 'a', name: 'Майки', persona: true }, { id: 'b', name: 'Ран' }];
  const records = [
    { id: 'r1', kind: 'past', text: 'Клятва.', on: true, ids: ['a', 'b'], knowers: [], about: '', type: 'other' },
    { id: 'r2', kind: 'world', text: 'Лифт сломан.', on: true, ids: [], knowers: [], about: 'Пентхаус', type: 'place' },
  ];
  const win = createArcSplitWindow({
    call: async (op, payload) => { calls.push([op, payload]); return op === 'onArcSplitRead' ? { records, people } : { written: payload.records.length, skipped: 0 }; },
    notify: () => {}, changed: () => {},
  });
  win.open({ id: 'arc1', title: 'Клятва' });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(document.querySelectorAll('.ku-as-card').length, 2);
  document.querySelectorAll('.ku-as-card input[type=checkbox]')[1].click();
  const save = [...document.querySelectorAll('button')].find(button => button.textContent.startsWith('Записать'));
  assert.equal(save.textContent, 'Записать (1)');
  save.click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(calls.at(-1)[0], 'onArcSplitApply');
  assert.deepEqual(calls.at(-1)[1].records.map(record => record.id), ['r1']);
  assert.equal(win.isOpen(), false);
});
