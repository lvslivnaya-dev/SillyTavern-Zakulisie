import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { betweenLines, cardOf, updateCard, newHook } from '../src/core/between.js';
import { addHeadcanons, selectHeadcanons } from '../src/core/headcanons.js';
import { mentionScorer } from '../src/integration/headcanon-retrieval.js';
import { applyReview, parseReview } from '../src/integration/between-ai.js';
import { createBetween } from '../src/integration/overlay-between.js';

const base = () => ({
  entities: { zoi: { id: 'zoi', name: 'Зои', aliases: [] }, souya: { id: 'souya', name: 'Соуя', aliases: [] }, nahoya: { id: 'nahoya', name: 'Нахоя', aliases: [] } },
  relationships: { a: { id: 'a', from: 'souya', to: 'zoi', scales: { family: 56 }, factors: [{ text: 'Заботится:\n• приносит еду' }] } },
  records: { tensions: [] }, knowledge: { events: [], scene: { presentIds: [] } }, ui: { personaId: 'zoi' },
});

test('a fact about one person: known to them alone unless said otherwise, sent only when someone concerned is there', () => {
  const state = base();
  state.ui.headcanons = addHeadcanons(state, 'souya', [{ text: 'Точит свои ножи сам', shelf: 'open' }]).headcanons;
  assert.deepEqual(state.ui.headcanons.souya.items[0].knowers, ['souya']);
  const here = selectHeadcanons(state, { score: mentionScorer(state, 'Соуя сидит на кухне') });
  assert.equal(here[0], 'fact[Соуя] (known only to Соуя): Точит свои ножи сам');
  assert.deepEqual(selectHeadcanons(state, { score: mentionScorer(state, 'Нахоя один') }), []);
});

test('the card: old factors stand in for hooks until touched; the lines carry the course and what must not happen', () => {
  const state = base();
  assert.match(cardOf(state, 'souya|zoi').hooks[0].text, /приносит еду/);
  state.ui.between = updateCard(state, 'souya|zoi', card => { card.course = 'пусть влюбится'; card.avoid = 'признаний'; card.hooks = [newHook('Соуя видит, как она плачет')]; });
  const text = betweenLines(state, new Set(['souya', 'zoi'])).join('\n');
  assert.match(text, /course[^\n]*пусть влюбится/);
  assert.match(text, /MUST NOT happen: признаний/);
  assert.match(text, /плачет/);
  assert.deepEqual(betweenLines(state, new Set(['zoi'])), []);
});

test('the review of a chapter: only what she ticked is written', () => {
  const state = base();
  state.ui.headcanons = addHeadcanons(state, 'souya', [{ text: 'Боится собак', shelf: 'open' }]).headcanons;
  const factId = state.ui.headcanons.souya.items[0].id;
  const changes = parseReview(JSON.stringify({ changes: [
    { kind: 'now', ids: ['souya', 'zoi'], text: 'Потеплело' },
    { kind: 'habit-add', ids: ['souya', 'zoi'], text: 'Оставляет ему торт' },
    { kind: 'fact-known', factId, who: 'zoi' },
    { kind: 'course', ids: ['souya', 'zoi'], text: 'к дружбе' },
    { kind: 'now', ids: ['nobody'], text: 'мимо' },
  ] }), state);
  assert.deepEqual(changes.map(change => [change.tag, change.on]), [['сейчас', true], ['появилось', true], ['узнали', true], ['курс', false]]);
  const written = applyReview(state, changes);
  assert.equal(written.between['souya|zoi'].now, 'Потеплело');
  assert.equal(written.between['souya|zoi'].course ?? '', '', 'курс без галочки не тронут');
  assert.equal(written.headcanons['souya|zoi'].items[0].status, 'forming');
  assert.deepEqual(written.headcanons.souya.items[0].knowers, ['souya', 'zoi']);
});

test('the page: the list, a card, the facts; a press reaches the callbacks', async () => {
  const dom = new JSDOM('<div id="host"></div>');
  globalThis.document = dom.window.document;
  const host = dom.window.document.getElementById('host');
  const panes = new Map();
  const calls = [];
  const state = base();
  const page = createBetween({
    panes, rerender: () => pane.render(host), chatKey: () => 'chat', openStudio: null, notify: () => {},
    call: async (op, payload) => { calls.push([op, payload]); },
    view: () => ({ enabled: true, state, present: new Set(['souya']), personaId: 'zoi', review: null, bonds: [], cards: new Map() }),
  });
  const pane = panes.get('records');
  const press = label => { const found = [...host.querySelectorAll('button')].find(item => item.textContent.includes(label)); assert.ok(found, label); found.click(); };
  pane.render(host);
  press('Зои · Соуя');
  assert.match(host.textContent, /Сейчас[\s\S]*Заведено[\s\S]*Куда идёт[\s\S]*Зацепки[\s\S]*Не решено/);
  press('▶ сейчас');
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(calls.at(-1)[0], 'onRecallRecord');
  panes.get('canon').render(host);
  assert.equal(host.querySelectorAll('.ku-cn-tile').length, Object.keys(state.entities).length);
  host.querySelector('.ku-cn-tile[data-hero="souya"]').click();
  panes.get('canon').render(host);
  assert.match(host.textContent, /Цель сейчас[\s\S]*Статус[\s\S]*Новый факт[\s\S]*Канон[\s\S]*Имя и фамилия/);
  press('знает и мир');
  panes.get('canon').render(host);
  const fact = host.querySelector('[data-ku-field="btw-fact-souya"]');
  fact.value = 'любит баблти';
  fact.dispatchEvent(new dom.window.Event('input'));
  press('＋ Добавить');
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(calls.at(-1)[0], 'onAddFact');
  assert.equal(calls.at(-1)[1].reach, 'world');
  assert.deepEqual(calls.at(-1)[1].ids, ['souya']);
  page.renderWindow(host);
  assert.match(host.textContent, /Пары[\s\S]*Герои[\s\S]*Мир/);
});

test('by posts: the counter waits, asks for what came since, and keeps the waiting changes', async () => {
  const { reviewDue, postsText, mergeChanges, reviewEvery } = await import('../src/core/between.js');
  assert.deepEqual(reviewDue(undefined, 30, 10, false), { at: 30 });
  assert.deepEqual(reviewDue(30, 20, 10, false), { at: 20 });
  assert.equal(reviewDue(30, 39, 10, false), null);
  assert.equal(reviewDue(30, 41, 10, true), null);
  assert.equal(reviewDue(30, 90, 0, false), null);
  assert.deepEqual(reviewDue(30, 42, 10, false), { at: 42, read: 12 });
  assert.equal(reviewEvery(undefined), 5);
  assert.equal(reviewEvery(7), 7);
  assert.equal(reviewEvery(0), 0);
  assert.equal(reviewEvery(-3), 5);
  assert.equal(postsText([{ name: 'А', mes: 'раз' }, { name: 'Б', mes: 'два', is_system: true }], 5), 'А: раз\n\nБ: два');
  const merged = mergeChanges([{ kind: 'now', key: 'a|b', label: 'старое' }, { kind: 'hook-add', key: 'a|b', label: 'зацепка' }], [{ kind: 'now', key: 'a|b', label: 'новое' }]);
  assert.deepEqual(merged.map(change => change.label), ['зацепка', 'новое']);
});

test('the shared past of a pair goes to the model with the pair', async () => {
  const { betweenLines, updateCard, newPast } = await import('../src/core/between.js');
  const state = { entities: { a: { id: 'a', name: 'Ран' }, b: { id: 'b', name: 'Судзу' } }, relationships: {}, ui: {} };
  state.ui.between = updateCard(state, 'a|b', card => { card.past.push(newPast('в детстве вместе сбежали из приюта')); });
  const lines = betweenLines(state, new Set(['a', 'b'])).join('\n');
  assert.match(lines, /shared past[^\n]*сбежали из приюта/);
  assert.equal(betweenLines(state, new Set(['a'])).length, 0);
});

test('«Было»: a long memory is kept whole, and too many of them do not drop the pair', async () => {
  const { betweenLines, updateCard, newPast } = await import('../src/core/between.js');
  const state = { entities: { a: { name: 'А' }, b: { name: 'Б' } }, relationships: {}, ui: {} };
  const long = 'x'.repeat(1500);
  state.ui.between = updateCard(state, 'a|b', card => { card.now = 'дружат'; for (let i = 0; i < 6; i += 1) card.past.push(newPast(`${i} ${long}`)); });
  assert.equal(state.ui.between['a|b'].past[5].text.length, 1502);
  const text = betweenLines(state, new Set(['a', 'b']), { maxCharacters: 4000 }).join('\n');
  assert.match(text, /дружат/);
  assert.ok(text.includes(`5 ${long}`) && !text.includes(`0 ${long}`), 'the newest stay');
});
