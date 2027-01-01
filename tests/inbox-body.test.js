/** «возраст», «рост», «вес» of a questionnaire through the inbox: they fill the card's own numeric fields; a change of a card waits for the word. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyWorlds } from '../src/core/worlds.js';
import { emptyLibrary } from '../src/core/location-library.js';
import { applyPending, runInbox } from '../src/integration/inbox.js';

const note = front => `---\n${front}---\n### Visual\nВысокий.\n`;
const path = 'Мир/Персонажи/Эйвард.md';

test('a new card gets its age, height and weight as numbers', () => {
  const done = runInbox(emptyWorlds(), emptyLibrary(), [{ path, text: note('возраст: 230\nрост: 193\nвес: 98\n') }]);
  assert.deepEqual(done.problems, []);
  const card = done.library.characters[0];
  assert.equal(card.age, 230);
  assert.equal(card.height, 193);
  assert.equal(card.weight, 98);
});

test('a changed number of a card waits for the word, the others stay; the same numbers change nothing', () => {
  const first = runInbox(emptyWorlds(), emptyLibrary(), [{ path, text: note('возраст: 230\nрост: 193\n') }]);
  const again = runInbox(first.data, first.library, [{ path, text: note('рост: 195\nвес: 98\n') }]);
  const [item] = again.pending;
  assert.deepEqual(item.changes.map(change => change.kind), ['body']);
  assert.match(item.changes[0].after, /рост 195 см/);
  const applied = applyPending(again.data, again.library, again.pending, new Set(item.changes.map(change => change.id)));
  const card = applied.library.characters[0];
  assert.deepEqual([card.age, card.height, card.weight], [230, 195, 98], 'the age not sent is kept');
  const same = runInbox(applied.data, applied.library, [{ path, text: note('рост: 195\nвес: 98\n') }]);
  assert.equal(same.pending.length, 0);
});

test('a number that is not a number is told and skipped', () => {
  const done = runInbox(emptyWorlds(), emptyLibrary(), [{ path, text: note('возраст: бессмертный\nрост: 193\n') }]);
  assert.equal(done.problems.length, 1);
  assert.match(done.problems[0].reason, /возраст/);
  assert.equal(done.library.characters[0].age, undefined);
  assert.equal(done.library.characters[0].height, 193);
});
