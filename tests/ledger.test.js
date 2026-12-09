import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { firstEvents, foldLedger, ledgerConfig, ledgerCue, ledgerNote, ledgerPrompt, ledgerRequest, parseLedger, resolveLedger, rumorAllowed, rumorTurn } from '../src/core/ledger.js';
import { buildCalendarPrompt, clockOf, occursOn } from '../src/core/calendar.js';
import { applyOperations, createDefaultState, createEntity, createOperation } from '../src/core/index.js';
import { applyAnalysisResult } from '../src/integration/analysis-operations.js';
import { parseAnalysis } from '../src/integration/analyzer.js';
import { buildWorldBlock } from '../src/integration/world-analysis.js';
import { registerLedgerPanes } from '../src/integration/overlay-ledger.js';

const answer = {
  deals: [{ who: ['a', 'b'], text: 'заберу после пар', due: 'в пятницу' }, { who: [], text: '' }],
  echoes: [{ who: ['b'], text: 'прогуляла пару' }],
  rumors: [{ who: ['a'], text: 'Ран кого-то избил', where: 'в школе', truth: 'выдумка' }, { text: 'второй слух' }],
  firsts: [{ who: ['a', 'b'], text: 'первый поцелуй' }],
  needs: [{ entityId: 'a', energy: 140, food: '20', text: 'не спал сутки' }],
};
const names = { a: 'Ран', b: 'Судзу' };
const nameOf = id => names[id] ?? '';
const reply = ledger => ({ mes: 'ответ', extra: { k: ledger ? { ledger } : {} } });

test('the answer of the chronicler is cleaned: one rumour, empty things dropped, «силы» are gone', () => {
  const parsed = parseLedger(answer);
  assert.equal(parsed.deals.length, 1);
  assert.equal(parsed.rumors.length, 1);
  assert.equal(parsed.rumors[0].truth, 'distorted');
  assert.equal(parsed.needs, undefined, 'силы больше не записываются');
  assert.equal(parseLedger({}), null);
  assert.deepEqual(resolveLedger(parsed, id => (id === 'a' ? 'A' : null)).deals[0].who, ['A']);
});

test('the note drops what is switched off and a rumour out of turn; the same words get the same ID', () => {
  const parsed = parseLedger(answer);
  const note = ledgerNote(parsed, { config: ledgerConfig({ echoes: false }), allowRumor: false, date: '2026-04-08' });
  assert.equal(note.echoes, undefined);
  assert.equal(note.rumors, undefined);
  assert.equal(note.firsts[0].date, '2026-04-08');
  assert.equal(note.deals[0].id, ledgerNote(parseLedger({ deals: [{ text: 'Заберу после пар!' }] })).deals[0].id);
  assert.equal(ledgerNote(null), null);
});

test('the lists are folded from the replies; a swipe forgets its reply; what is marked by hand wins', () => {
  const first = ledgerNote(parseLedger(answer), {});
  const chat = [reply(first), { mes: 'пост', is_user: true }, reply({ dealsDone: [{ id: first.deals[0].id, status: 'broken' }], echoesDone: [first.echoes[0].id] })];
  const lists = foldLedger(chat, 'k', null);
  assert.equal(lists.deals[0].status, 'broken');
  assert.equal(lists.echoes[0].status, 'done');
  assert.equal(foldLedger(chat, 'k', null, 2).deals[0].status, 'open');
  const hand = { added: [{ id: 'rumors-x', kind: 'rumors', text: 'свой слух', who: [] }], status: { [first.deals[0].id]: 'open', [first.rumors[0].id]: 'removed' } };
  const marked = foldLedger(chat, 'k', hand);
  assert.equal(marked.deals[0].status, 'open');
  assert.deepEqual(marked.rumors.map(item => item.text), ['свой слух']);
});

test('rumours are born and surface rarely', () => {
  const born = reply({ rumors: [{ id: 'r', text: 'слух', who: [] }] });
  const chat = [born, reply(), reply(), reply()];
  assert.equal(rumorAllowed(chat, 'k', 3, 4), false, 'one was born three replies ago');
  assert.equal(rumorAllowed(chat, 'k', 3, 3), true);
  assert.equal(rumorAllowed(chat, 'k', 3, 0), false, 'never by itself');
  assert.deepEqual([1, 2, 3, 4].map(count => rumorTurn(chat.slice(0, count), 'k', 4)), [false, false, false, true]);
  const lists = foldLedger(chat, 'k', null);
  assert.match(ledgerPrompt({ lists, nameOf, surface: false }), /Do not bring any of them up/);
  assert.match(ledgerPrompt({ lists, nameOf, surface: true }), /at most ONE/);
});

test('the narrator and the chronicler are told what is open', () => {
  const chat = [reply(ledgerNote(parseLedger(answer), {}))];
  const lists = foldLedger(chat, 'k', null);
  const prompt = ledgerPrompt({ lists, nameOf, present: ['a', 'b'] });
  assert.match(prompt, /Ран, Судзу: заберу после пар \(when: в пятницу\)/);
  assert.match(prompt, /CONSEQUENCES STILL AHEAD[\s\S]*прогуляла пару/);
  assert.doesNotMatch(prompt, /HOW THEY FEEL/);
  assert.equal(ledgerPrompt({ lists, nameOf, config: ledgerConfig({ deals: false, echoes: false, rumors: false }) }), '');
  const asked = ledgerRequest({ lists, nameOf, allowRumor: false });
  assert.doesNotMatch(asked, /"needs"/);
  assert.match(asked, new RegExp(lists.deals[0].id));
  assert.match(asked, /No new rumours this time/);
  assert.match(ledgerRequest({ lists, nameOf, allowRumor: true }), /AT MOST ONE/);
  assert.equal(ledgerRequest({ lists, nameOf, config: ledgerConfig({ deals: false, echoes: false, rumors: false, firsts: false }) }), '');
  assert.match(buildWorldBlock(createDefaultState(), 'текст', null, null, null, null, [], '', asked), /STORY LEDGER[\s\S]*END SCENE STATE TRACKING/);
  assert.match(ledgerCue('echoes', lists.echoes[0]), /прогуляла пару/);
});

test('the chronicler’s answer comes back with known IDs', () => {
  const ran = createEntity('Ран');
  const state = applyOperations(createDefaultState(), [createOperation('entity.upsert', ran)]);
  const result = applyAnalysisResult(state, parseAnalysis(JSON.stringify({ operations: [], world: { deals: [{ who: ['Ран', 'никто'], text: 'позвоню' }], needs: [{ entityId: 'Ран', energy: 10 }] } })), { messageId: '1', messageIndex: 1 }, [], {});
  assert.deepEqual(result.ledger.deals[0].who, [ran.id]);
  assert.equal(result.ledger.needs, undefined);
});

test('a first time comes back every year, from the year after', () => {
  const events = firstEvents([{ id: 'f', text: 'первый поцелуй', who: ['a'], date: '2026-04-08' }, { id: 'g', text: 'без даты', who: [] }], clockOf({}), nameOf);
  assert.equal(events.length, 1);
  assert.equal(events[0].date, '2027-04-08');
  assert.equal(occursOn(events[0], '2026-04-08'), false, 'not on the day itself');
  assert.equal(occursOn(events[0], '2028-04-08'), true);
  const state = { ...createDefaultState(), ui: { calendar: { anchor: '2027-04-08', events } }, world: { clock: { day: 1 } } };
  assert.match(buildCalendarPrompt(state), /Годовщина: первый поцелуй/);
});

test('the pages: rumours and the cards under «Нити», every button reports what was pressed', async () => {
  const dom = new JSDOM('<div id="host"></div>');
  globalThis.document = dom.window.document;
  const chat = [reply(ledgerNote(parseLedger(answer), {}))];
  const calls = [];
  const panes = new Map();
  const sections = { render: null };
  const stop = registerLedgerPanes({
    panes, sections, rerender: () => {}, notify: () => {},
    act: async (op, payload) => { calls.push([op, payload]); },
    view: () => ({ enabled: true, config: ledgerConfig(), lists: foldLedger(chat, 'k', null), nameOf, present: ['a'] }),
  });
  const host = dom.window.document.getElementById('host');
  const press = label => [...host.querySelectorAll('button')].find(item => item.textContent === label).click();
  panes.get('rumors').render(host);
  assert.match(host.textContent, /Ран кого-то избил[\s\S]*Говорят: в школе/);
  press('▶ Пусть дойдёт');
  const field = host.querySelector('input[type="text"]');
  field.value = ' новый слух ';
  field.dispatchEvent(new dom.window.Event('input'));
  press('+');
  assert.equal(panes.has('needs'), false, 'страницы «Силы» больше нет');
  host.replaceChildren();
  sections.render(host);
  assert.match(host.textContent, /Договорённости[\s\S]*заберу после пар[\s\S]*Ещё аукнется[\s\S]*Первые разы[\s\S]*первый поцелуй/);
  press('✗');
  press('▶ Пусть аукнется');
  assert.deepEqual(calls.map(([op]) => op), ['cue', 'add', 'status', 'cue']);
  assert.deepEqual(calls[1][1], { kind: 'rumors', text: 'новый слух' });
  assert.equal(calls[2][1].status, 'broken');
  stop();
  assert.equal(panes.size, 0);
  assert.equal(sections.render, null);
});
