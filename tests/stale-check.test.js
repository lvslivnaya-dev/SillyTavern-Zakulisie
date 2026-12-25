import test from 'node:test';
import assert from 'node:assert/strict';
import { applyStale, buildStalePrompt, parseStale, staleCandidates, staleProposals } from '../src/integration/stale-check.js';
import { newHook, updateCard } from '../src/core/between.js';
import { addHeadcanons } from '../src/core/headcanons.js';

const base = () => {
  const state = {
    entities: { a: { id: 'a', name: 'Майки' }, b: { id: 'b', name: 'Ран' }, gone: { id: 'gone', name: 'Исчезнувший' } },
    relationships: { l1: { id: 'l1', from: 'a', to: 'b', scales: {}, tensions: [{ id: 't1', text: 'Спор про деньги', participantIds: ['a', 'b'] }], memories: [] } },
    records: { memories: [], tensions: [{ id: 't2', text: 'Кто возьмёт вину', participantIds: ['a', 'b'] }, { id: 't3', text: 'Давно закрытое', participantIds: ['a', 'b'], disabled: true }] },
    knowledge: { events: [], scene: { presentIds: [] } }, ui: { personaId: 'a' }, operations: [], appliedOperationIds: [],
  };
  state.ui.between = updateCard(state, 'a|b', card => { card.hooks = [newHook('Ран приходит с подарком'), newHook('Майки зовёт на крышу')]; });
  state.ui.headcanons = addHeadcanons(state, 'a|b', [{ text: 'Делят одну чашку' }, { text: 'Майки боится грозы', shelf: 'open' }]).headcanons;
  state.ui.worldNotes = [{ id: 'w1', about: 'Пентхаус', kind: 'place', text: 'Лифт сломан' }, { id: 'w2', about: 'Пентхаус', kind: 'place', text: 'Старая запись', enabled: false }];
  return state;
};

test('what can be asked about: live notes of every kind, switched-off ones are left out', () => {
  const list = staleCandidates(base());
  assert.deepEqual(list.map(entry => entry.kind), ['hook', 'hook', 'tension', 'tension', 'habit', 'fact', 'world']);
  assert.deepEqual(list.map(entry => entry.n), ['s1', 's2', 's3', 's4', 's5', 's6', 's7']);
  assert.ok(!list.some(entry => entry.text.includes('Давно закрытое') || entry.text.includes('Старая запись')));
});

test('the answer: only known numbers and the two verdicts count, the rest is left alone', () => {
  const list = staleCandidates(base());
  const verdicts = parseStale(JSON.stringify({ verdicts: [
    { id: 's1', verdict: 'done', why: 'Ран уже приходил' }, { id: 's1', verdict: 'old' }, { id: 's99', verdict: 'old' }, { id: 's3', verdict: 'maybe' }, { id: 's7', verdict: 'old', why: 'лифт починили' },
  ] }), list);
  assert.deepEqual(verdicts.map(item => item.n), ['s1', 's7']);
  const proposals = staleProposals(list, verdicts);
  assert.equal(proposals[0].action, 'played');
  assert.equal(proposals[1].action, 'off');
  assert.match(buildStalePrompt(list, { chronicle: 'ХРОНИКА', posts: 'ПОСТЫ' }), /s1 \[зацепка\] Майки & Ран: Ран приходит с подарком/);
});

test('what she chose is written: played → «Было», off keeps the note switched off, remove deletes it, the rest stays', () => {
  const state = base();
  const list = staleCandidates(state);
  const proposals = staleProposals(list, list.map(entry => ({ n: entry.n, verdict: 'old', why: '' })));
  const id = text => proposals.find(item => item.text === text).id;
  const next = applyStale(state, proposals, {
    [id('Ран приходит с подарком')]: 'played', [id('Майки зовёт на крышу')]: 'remove',
    [id('Спор про деньги')]: 'off', [id('Кто возьмёт вину')]: 'remove',
    [id('Делят одну чашку')]: 'off', [id('Майки боится грозы')]: 'remove', [id('Лифт сломан')]: 'off',
  });
  assert.deepEqual(next.ui.between['a|b'].hooks, []);
  assert.equal(next.ui.between['a|b'].past.at(-1).text, 'Ран приходит с подарком');
  assert.equal(next.relationships.l1.tensions[0].disabled, true);
  assert.ok(!next.records.tensions.some(item => item.id === 't2'));
  assert.equal(next.ui.headcanons['a|b'].items.find(item => item.text === 'Делят одну чашку').enabled, false);
  assert.ok(!next.ui.headcanons['a|b'].items.some(item => item.text === 'Майки боится грозы'));
  assert.equal(next.ui.worldNotes[0].enabled, false);
  assert.equal(state.ui.worldNotes[0].enabled, undefined, 'the old state is not touched');
  assert.deepEqual(applyStale(state, proposals, {}).ui.between, state.ui.between, 'no choice, no change');
});
