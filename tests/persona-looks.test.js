/** The look of a persona: who remembers her as she was does not know her look now, yet may know her again. Chosen by cards, never by typed names. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { looksLines, cleanLooks, buildPersonaPrompt } from '../src/core/persona-card.js';
import { betweenLines } from '../src/core/between.js';

const names = new Map([['c1', 'Майки'], ['c2', 'Ран'], ['c3', 'Сано']]);
const card = looks => ({ name: 'Рика', sections: [{ kind: 'visual', title: 'Visual', text: 'a tall woman of twenty' }], looks: cleanLooks(looks) });
const looks = { seenByIds: ['c2'], then: { text: 'a thin girl of ten with braids', recognize: 'grey eyes, a mole by the temple', byIds: ['c1', 'c2'] } };

test('those who remember her as she was, and have not seen her now, are told so, and may know her again', () => {
  const lines = looksLines(card(looks), { presentCardIds: ['c1'], cardNames: names });
  assert.equal(lines.length, 3);
  assert.match(lines[0], /thin girl of ten/);
  assert.match(lines[1], /Майки/);
  assert.match(lines[1], /do not know what she looks like now/);
  assert.match(lines[2], /CAN be known/);
  assert.match(lines[2], /grey eyes, a mole by the temple/);
});

test('without the signs written, the model still gets to let her be known', () => {
  const lines = looksLines(card({ then: { text: 'a girl of ten', byIds: ['c1'] } }), { presentCardIds: ['c1'], cardNames: names });
  assert.match(lines[2], /her eyes, her voice/);
});

test('names typed in are not read at all: only the cards chosen count', () => {
  assert.deepEqual(cleanLooks({ seenBy: ['Ран'], then: { text: 'x', by: ['Майки'] } }), { seenByIds: [], then: { text: 'x', recognize: '', byIds: [] } });
});

test('nobody who remembers her on stage: nothing about the earlier look goes out', () => {
  assert.deepEqual(looksLines(card(looks), { presentCardIds: ['c3'], cardNames: names }), []);
  assert.deepEqual(looksLines(card({ seenByIds: ['c2'] }), { presentCardIds: ['c2'], cardNames: names }), []);
});

test('one who has seen her as she is now is named apart from the rest', () => {
  const lines = looksLines(card(looks), { presentCardIds: ['c1', 'c2'], cardNames: names });
  assert.match(lines[1], /except those who have already seen her as she is now: Ран/);
});

test('the earlier look goes with the persona block', () => {
  assert.match(buildPersonaPrompt(card(looks), { presentCardIds: ['c1'], cardNames: names }), /looks earlier/);
  assert.doesNotMatch(buildPersonaPrompt(card(looks), { presentCardIds: ['c3'], cardNames: names }), /looks earlier/);
});

test('the shared past of a pair is settled canon and stands first', () => {
  const state = { entities: { a: { name: 'Ран' }, b: { name: 'Майки' } }, ui: { between: { 'a|b': { past: [{ id: 'p', text: 'they grew up together', at: 1 }], hooks: [] } } }, relationships: {} };
  const [text] = betweenLines(state, new Set(['a', 'b']));
  assert.match(text, /^between\[[^\]]+\] shared past \(settled canon, never to be changed\): they grew up together/);
});
