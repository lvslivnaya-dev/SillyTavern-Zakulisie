import test from 'node:test';
import assert from 'node:assert/strict';
import { applyOperations, createDefaultState, createEntity, createOperation } from '../src/core/index.js';
import { buildThoughtsBlock, thoughtPages, buildWhereabouts, cooledDown, initiativeIdeas, offstageNow, parseForks, positionsNow, replySpeed, wishPrompt } from '../src/core/turn-extras.js';
import { applyAnalysisResult } from '../src/integration/analysis-operations.js';
import { parseAnalysis } from '../src/integration/analyzer.js';

const note = (positions, offstage) => ({ mes: 'ответ', extra: { k: { positions, offstage } } });

test('where everyone is: only the newest reply; the absent keep their newest line', () => {
  const chat = [
    note([{ entityId: 'a', text: 'у окна' }], [{ entityId: 'c', text: 'на сделке' }, { entityId: 'd', text: 'спит' }]),
    { mes: 'пост', is_user: true },
    note([{ entityId: 'a', text: 'на диване' }, { entityId: 'b', text: 'в дверях' }], [{ entityId: 'c', text: 'едет домой' }]),
  ];
  assert.deepEqual(positionsNow(chat, 'k', ['a']), [{ entityId: 'a', text: 'на диване' }]);
  assert.deepEqual(positionsNow(chat, 'k', ['a'], 2), [{ entityId: 'a', text: 'у окна' }], 'a swipe does not see what it replaces');
  assert.deepEqual(offstageNow(chat, 'k', ['a', 'd']), [{ entityId: 'c', text: 'едет домой' }]);
  const block = buildWhereabouts({ positions: positionsNow(chat, 'k', ['a']), offstage: offstageNow(chat, 'k', ['a']) }, id => id.toUpperCase());
  assert.match(block, /A: на диване/);
  assert.match(block, /OFF STAGE[\s\S]*C: едет домой/);
  assert.equal(buildWhereabouts({}, () => ''), '');
});

test('speed: a reply twice as slow as usual is flagged, with the change of model', () => {
  const start = '2026-11-29T10:00:00.000Z';
  const reply = (seconds, model) => ({ mes: 'х', gen_started: start, gen_finished: new Date(Date.parse(start) + seconds * 1000).toISOString(), extra: { model, reasoning_duration: 15000 } });
  const chat = [reply(40, 'g/argon'), reply(45, 'g/argon'), reply(50, 'g/argon'), reply(150, 'g/carbon')];
  assert.equal(replySpeed(chat, 2).warn, '');
  const slow = replySpeed(chat, 3);
  assert.equal(slow.text, '⏱ 2 мин 30 с · думала 15 с · carbon');
  assert.match(slow.warn, /3,3 раза: сменилась модель \(была argon\)/);
  assert.equal(replySpeed([{ mes: 'без времени' }], 0), null);
});

test('forks keep only what makes sense', () => {
  assert.equal(parseForks({ options: [{ title: 'Звонок', text: 'Звонит Коко', steps: ['раз'] }, { text: '' }] }).length, 1);
  assert.throws(() => parseForks({}), /не предложила/);
});

test('the chronicler: positions come back with known IDs; writing for the persona counts only in the reply itself', () => {
  const ran = createEntity('Ран');
  const me = createEntity('Йозу');
  let state = applyOperations(createDefaultState(), [ran, me].map(entity => createOperation('entity.upsert', entity)));
  state = { ...state, ui: { ...state.ui, personaId: me.id } };
  const analyse = quote => applyAnalysisResult(state, parseAnalysis(JSON.stringify({ operations: [], world: {
    positions: [{ entityId: 'Ран', text: 'на диване' }, { entityId: 'nobody', text: 'где-то' }],
    thoughts: [{ entityId: 'Ран', text: 'Чайник бы не забыть.' }, { entityId: 'Йозу', text: 'мысль персоны' }],
    slips: [{ kind: 'persona', quote, note: 'решили за неё' }],
  } })), { messageId: '3', messageIndex: 3 }, [], { text: '[ПОСТ]\nЯ села рядом.\n\nЙозу испуганно отшатнулась.', reply: 'Йозу испуганно отшатнулась.' });
  const result = analyse('Йозу испуганно отшатнулась');
  assert.deepEqual(result.positions, [{ entityId: ran.id, text: 'на диване' }]);
  assert.deepEqual(result.thoughts, [{ entityId: ran.id, text: 'Чайник бы не забыть.' }]);
  assert.deepEqual(result.slips, [{ kind: 'persona', entityId: me.id, quote: 'Йозу испуганно отшатнулась', note: 'решили за неё' }]);
  assert.deepEqual(analyse('Я села рядом.').slips, []);
});

test('wishes, the thoughts, ideas and the cooldown', () => {
  assert.match(wishPrompt('shorter'), /noticeably shorter/);
  assert.match(wishPrompt('пусть Ран не уступает'), /пусть Ран не уступает/);
  assert.equal(wishPrompt(''), '');
  const pages = [note([], []), { mes: 'пост', is_user: true }, note([], [])];
  pages[0].extra.k.thoughts = [{ entityId: 'a', text: 'старое' }];
  pages[2].extra.k.thoughts = [{ entityId: 'a', text: 'боюсь за неё' }, { entityId: 'b', text: 'чужое' }];
  assert.deepEqual(thoughtPages(pages, 'k').map(page => page.index), [2, 0]);
  const block = buildThoughtsBlock(pages, 'k', ['a'], () => 'Ран');
  assert.match(block, /Ран: боюсь за неё/);
  assert.doesNotMatch(block, /старое|чужое/);
  assert.match(buildThoughtsBlock(pages, 'k', ['a'], () => 'Ран', 2), /старое/, 'a swipe does not see what it replaces');
  const state = { entities: { a: {}, b: {}, me: {} }, records: { tensions: [{ text: 'не договорили', participantIds: ['a', 'me'] }] }, world: { quests: [{ status: 'active', name: 'Долг', participantIds: ['b'], steps: [{ text: 'позвонить' }] }] } };
  const ideas = initiativeIdeas(state, { present: ['a'], personaId: 'me', offstage: [{ entityId: 'b', text: 'в порту' }] });
  assert.deepEqual(ideas.map(item => [item.entityId, item.away]), [['a', false], ['b', true], ['b', true]]);
  assert.equal(initiativeIdeas(state, { present: ['a'], personaId: 'me', seen: ideas.map(item => item.key) }).length, 0);
  const chat = [{ extra: { f: 1 } }, { is_user: true }, {}, {}, {}];
  assert.equal(cooledDown(chat, 4, 'f', 3), true);
  assert.equal(cooledDown(chat, 3, 'f', 4), false);
  assert.equal(cooledDown(chat, 4, 'f', 0), false);
});

test('pruneThoughts keeps the thoughts of the last replies only', async () => {
  const { pruneThoughts, thoughtPages } = await import('../src/core/turn-extras.js');
  const chat = [];
  for (let i = 0; i < 8; i += 1) {
    chat.push({ is_user: true, mes: 'u' });
    chat.push({ mes: `r${i}`, extra: { k: { thoughts: [{ entityId: 'a', text: `t${i}` }], other: 1 } } });
  }
  assert.equal(pruneThoughts(chat, 'k', 5), 3);
  assert.equal(thoughtPages(chat, 'k').length, 5);
  assert.equal(chat[1].extra.k.thoughts, undefined);
  assert.equal(chat[1].extra.k.other, 1);
  assert.ok(chat[15].extra.k.thoughts);
});
