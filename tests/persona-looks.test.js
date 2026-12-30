/** The look of a persona: who remembers her as she was does not know her look now, yet may know her again. Chosen by cards, never by typed names. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { looksLines, cleanLooks, buildPersonaPrompt } from '../src/core/persona-card.js';
import { betweenLines } from '../src/core/between.js';

const names = new Map([['c1', 'Майки'], ['c2', 'Ран'], ['c3', 'Сано']]);
const card = looks => ({ name: 'Рика', sections: [{ kind: 'visual', title: 'Visual', text: 'a tall woman of twenty' }], looks: cleanLooks(looks) });
const looks = { seenByIds: ['c2'], then: { text: 'a thin girl of ten with braids', recognize: 'grey eyes, a mole by the temple', byIds: ['c1', 'c2'] } };

test('those who remember the earlier look are named and may recognize', () => {
  const text = looksLines(card(looks), { presentCardIds: ['c1'], cardNames: names }).join('\n');
  assert.match(text, /thin girl of ten/);
  assert.match(text, /remembered like this by: Майки/);
  assert.match(text, /CAN recognize/);
  assert.match(text, /grey eyes, a mole by the temple/);
});

test('names typed in are not read at all: only the cards chosen count', () => {
  assert.deepEqual(cleanLooks({ seenBy: ['Ран'], then: { text: 'x', by: ['Майки'] } }), { seenByIds: [], then: { text: 'x', recognize: '', byIds: [] }, after: { text: '', byIds: [] } });
});

test('nobody marked: the earlier and the new look are unknown to the characters', () => {
  const text = looksLines(card({ then: { text: 'a child' }, after: { text: 'white cropped hair' } }), { presentCardIds: ['c3'], cardNames: names }).join('\n');
  assert.match(text, /nobody in the scene saw or knows of this earlier look/);
  assert.match(text, /white cropped hair/);
  assert.match(text, /nobody in the scene has seen or heard of this new look/);
  assert.deepEqual(looksLines(card(undefined), { presentCardIds: ['c3'], cardNames: names }), []);
});

test('who has seen the usual and the new look is named, only of those on stage', () => {
  const card2 = card({ seenByIds: ['c2'], after: { text: 'a suit', byIds: ['c1'] } });
  const text = looksLines(card2, { presentCardIds: ['c1', 'c2'], cardNames: names }).join('\n');
  assert.match(text, /usual looks already seen by: Ран/);
  assert.match(text, /new look already seen by: Майки/);
  assert.doesNotMatch(looksLines(card2, { presentCardIds: ['c3'], cardNames: names }).join('\n'), /Майки|Ран/);
});

test('the looks go with the persona block, with the rule about who knows', () => {
  const text = buildPersonaPrompt(card(looks), { presentCardIds: ['c1'], cardNames: names });
  assert.match(text, /looks earlier/);
  assert.match(text, /Looks are not common knowledge/);
});

test('the shared past of a pair is settled canon and stands first', () => {
  const state = { entities: { a: { name: 'Ран' }, b: { name: 'Майки' } }, ui: { between: { 'a|b': { past: [{ id: 'p', text: 'they grew up together', at: 1 }], hooks: [] } } }, relationships: {} };
  const [text] = betweenLines(state, new Set(['a', 'b']));
  assert.match(text, /^between\[[^\]]+\] shared past \(settled canon, never to be changed\): they grew up together/);
});
