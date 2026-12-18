import test from 'node:test';
import assert from 'node:assert/strict';
import { applyOperations, createDefaultState, createEntity, createOperation, presentIds, rollbackMessage } from '../src/core/index.js';
import { applyAnalysisResult } from '../src/integration/analysis-operations.js';
import { analyzeMessage, parseAnalysis } from '../src/integration/analyzer.js';
import { buildKnowledgeRequest } from '../src/integration/knowledge-analysis.js';
import {
  handPins, namedInText, quoteInText, replyAfter, trimHandMarks, withHandMarks, withPlayerPosts,
} from '../src/integration/scene-presence.js';

const ran = createEntity('Ран', { aliases: ['братья Хайтани'] });
const rindo = createEntity('Риндо', { aliases: ['братья Хайтани'] });
const mikey = createEntity('Майки', { aliases: ['Манджиро'] });
const yozu = createEntity('Йозу');

function world(extra = []) {
  const state = applyOperations(createDefaultState(), [
    ...[ran, rindo, mikey, yozu].map(entity => createOperation('entity.upsert', entity)),
    createOperation('scene.set', { presentIds: [ran.id, rindo.id, mikey.id, yozu.id], location: 'кофейня' }, { messageId: '2', messageIndex: 2 }),
    ...extra,
  ]);
  return { ...state, ui: { ...state.ui, personaId: yozu.id } };
}

const analyse = (state, scene, text, messageIndex = 10) => applyAnalysisResult(state,
  parseAnalysis(JSON.stringify({ operations: [], knowledge: { scene } })),
  { messageId: String(messageIndex), messageIndex }, [], { text });

const REPLY = 'Ран лениво проследил за ней взглядом. "И что же это за место?" протянул Ран. Майки встал и вышел из кофейни, хлопнув дверью.';

test('someone the model forgot stays on stage: silence is not leaving', () => {
  const result = analyse(world(), { presentIds: [rindo.id, mikey.id, yozu.id] }, REPLY);
  assert.ok(presentIds(result.state).includes(ran.id));
  assert.equal(result.operations.length, 0);
  assert.equal(result.sceneMoves, null);
});

test('leaving takes words that are really in the text', () => {
  const proven = analyse(world(), { left: [{ id: mikey.id, quote: 'Майки встал и вышел из кофейни…' }] }, REPLY);
  assert.ok(!presentIds(proven.state).includes(mikey.id));
  assert.deepEqual(proven.sceneMoves.left, [{ entityId: mikey.id, quote: 'Майки встал и вышел из кофейни…' }]);
  for (const left of [[mikey.id], [{ id: mikey.id, quote: 'Майки уехал домой на байке' }], [{ id: mikey.id, quote: 'вышел' }]]) {
    const doubted = analyse(world(), { left }, REPLY);
    assert.ok(presentIds(doubted.state).includes(mikey.id), JSON.stringify(left));
    assert.deepEqual(doubted.sceneMoves.doubts, [mikey.id]);
  }
});

test('a new place: the new cast is trusted, but whoever the text names stays and is doubted', () => {
  const text = 'В минивэне пахло кожей. Ран тихо хмыкнул. Майки сел вперёд.';
  const result = analyse(world(), { presentIds: [mikey.id, yozu.id], location: 'минивэн' }, text);
  assert.deepEqual(presentIds(result.state), [ran.id, mikey.id, yozu.id].sort());
  assert.deepEqual(result.sceneMoves.left, [{ entityId: rindo.id, quote: '' }]);
  assert.deepEqual(result.sceneMoves.doubts, [ran.id]);
  const bare = analyse(world(), { location: 'минивэн' }, text);
  assert.equal(presentIds(bare.state).length, 4, 'no cast list at all: nobody is removed');
});

test('names are whole words, capitalised names only capitalised, shared names nobody', () => {
  const entities = world().entities;
  assert.deepEqual([...namedInText(entities, 'Он странно смотрел на экран, рано встав.')], []);
  assert.deepEqual([...namedInText(entities, 'Плечо Рана и взгляд Манджиро')].sort(), [ran.id, mikey.id].sort());
  assert.deepEqual([...namedInText(entities, 'Братья Хайтани молчали')], []);
  assert.equal(quoteInText('«Ран, тихо — хмыкнул»', 'Тут Ран тихо хмыкнул.'), true);
});

test('what was set by hand outweighs a reading that answers late, not the next replies', () => {
  let state = world([createOperation('scene.set', { presentIds: [rindo.id, mikey.id, yozu.id] })]);
  state = { ...state, ui: withHandMarks(state.ui, [rindo.id, mikey.id, yozu.id], [ran.id, mikey.id, yozu.id], 10) };
  const late = analyse(state, { entered: [rindo.id], left: [{ id: ran.id, quote: 'Ран лениво проследил' }] }, REPLY, 10);
  assert.deepEqual(presentIds(late.state).includes(rindo.id), false);
  assert.equal(handPins(state, 12).size, 0);
  const later = analyse(state, { entered: [rindo.id] }, REPLY, 12);
  assert.ok(presentIds(later.state).includes(rindo.id));
  assert.equal(handPins({ ...state, ui: trimHandMarks(state.ui, 7) }, 8).size, 0);
  assert.equal(rollbackMessage(late.state, '10').ui.sceneHand[ran.id].at, 10, 'a swipe keeps the hand marks');
});

test('the posts since the previous reply are read with the reply', () => {
  const chat = [
    { mes: 'Старый ответ' },
    { is_user: true, name: 'Йозу', mes: 'Села рядом с Раном.' },
    { is_system: true, mes: 'служебное' },
    { is_user: true, name: 'Йозу', mes: 'И положила голову ему на плечо.' },
    { mes: 'Ран хмыкнул.' },
  ];
  const read = withPlayerPosts(chat, 4, chat[4].mes);
  assert.equal(read.posts, 2);
  assert.ok(read.text.indexOf('Села рядом') < read.text.indexOf('положила голову'));
  assert.ok(read.text.indexOf('положила голову') < read.text.indexOf('Ран хмыкнул'));
  assert.doesNotMatch(read.text, /Старый ответ|служебное/);
  assert.deepEqual(withPlayerPosts(chat, 0, 'Привет'), { text: 'Привет', posts: 0 });
  assert.equal(replyAfter(chat, 1), 4);
  assert.equal(replyAfter(chat, 4), -1);
});

test('both analyzer requests say that the player posts count', async () => {
  const calls = [];
  const context = { generateRaw: async options => { calls.push(options.prompt.map(part => part.content).join('\n')); return '{"operations":[]}'; } };
  const settings = { analysisMaxCharacters: 12000 };
  await analyzeMessage(context, world(), { mes: 'текст', playerPosts: 1 }, settings);
  await analyzeMessage(context, world(), { mes: 'текст' }, settings);
  assert.match(calls[0], /player's post\(s\)/);
  assert.doesNotMatch(calls[1], /player's post\(s\)/);
  assert.match(buildKnowledgeRequest(world(), 'текст', [], { playerPosts: true })[1].content, /player's post\(s\)/);
  assert.match(buildKnowledgeRequest(world(), 'текст', [])[0].content, /"left":\[\{"id":"b","quote"/);
});

test('a read player post puts the persona on stage, unless taken off by hand', () => {
  const without = (extra = []) => world([createOperation('scene.set', { presentIds: [ran.id] }), ...extra]);
  const post = `[ПОСТ ИГРОКА]\nПривет.\n[ОТВЕТ РАССКАЗЧИКА]\n${REPLY}`;
  assert.ok(presentIds(analyse(without(), { entered: [] }, post).state).includes(yozu.id));
  assert.ok(!presentIds(analyse(without(), { entered: [] }, REPLY).state).includes(yozu.id), 'no player post: nothing is assumed');
  const out = analyse(without(), { left: [{ id: yozu.id, quote: 'Майки встал и вышел из кофейни' }] }, post);
  assert.ok(presentIds(out.state).includes(yozu.id), 'her own post was read: the scene goes with her');
  let state = without();
  state = { ...state, ui: withHandMarks(state.ui, [ran.id, yozu.id], [ran.id], 10) };
  assert.ok(!presentIds(analyse(state, { entered: [] }, post, 10).state).includes(yozu.id));
});

test('the scene follows the persona: she and whoever goes along stay, those left behind come off', () => {
  const text = '[ПОСТ ИГРОКА]\nИду.\n[ОТВЕТ РАССКАЗЧИКА]\nМайки выволок Йозу из шумной кофейни на крышу и захлопнул люк.';
  const quote = 'Майки выволок Йозу из шумной кофейни';
  const result = analyse(world(), { left: [{ id: yozu.id, quote }, { id: mikey.id, quote }] }, text);
  assert.deepEqual(presentIds(result.state), [mikey.id, yozu.id].sort());
  assert.deepEqual(result.sceneMoves.left.map(item => item.entityId).sort(), [ran.id, rindo.id].sort());
  const named = analyse(world(), { left: [{ id: yozu.id, quote }] }, `${text} Ран пошёл следом.`);
  assert.deepEqual(presentIds(named.state), [ran.id, mikey.id, yozu.id].sort(), 'named in the text: stays and is doubted');
});
