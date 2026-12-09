/** «склонения» of a questionnaire through the inbox: forms of the name and the nicknames, a change of a card waits for the word. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyWorlds } from '../src/core/worlds.js';
import { emptyLibrary } from '../src/core/location-library.js';
import { applyPending, runInbox } from '../src/integration/inbox.js';

const note = lines => `---\naliases:\n  - "мастер Катара"\nсклонения:\n${lines.map(line => `  - "${line}"\n`).join('')}---\n### Voice\nРовный.\n`;

test('a new card gets its forms; a word that is not its name is told and skipped', () => {
  const done = runInbox(emptyWorlds(), emptyLibrary(), [{ path: 'Мир/Персонажи/Катара.md', text: note(['Катара: Катары, Катаре, Катару, Катарой, Катаре', 'Зуко: не склоняется', 'Сокка: Сокки']) }]);
  const card = done.library.characters[0];
  assert.deepEqual(card.words.find(item => item.word === 'Катара'), { word: 'Катара', same: false, gen: 'Катары', dat: 'Катаре', acc: 'Катару', ins: 'Катарой', pre: 'Катаре' });
  assert.equal(done.problems.length, 2, 'the bad line and the foreign word');
});

test('changed forms of a card wait for the word; the forms not sent are kept', () => {
  const first = runInbox(emptyWorlds(), emptyLibrary(), [{ path: 'Мир/Персонажи/Катара.md', text: note(['мастер Катара: мастера Катары, мастеру Катаре, мастера Катару, мастером Катарой, мастере Катаре']) }]);
  const again = runInbox(first.data, first.library, [{ path: 'Мир/Персонажи/Катара.md', text: note(['Катара: Катары, Катаре, Катару, Катарой, Катаре']) }]);
  const [item] = again.pending;
  assert.deepEqual(item.changes.map(change => change.kind), ['words']);
  const applied = applyPending(again.data, again.library, again.pending, new Set(item.changes.map(change => change.id)));
  const words = applied.library.characters[0].words;
  assert.equal(words.find(w => w.word === 'Катара').gen, 'Катары');
  assert.equal(words.find(w => w.word === 'мастер Катара').gen, 'мастера Катары');
  const same = runInbox(applied.data, applied.library, [{ path: 'Мир/Персонажи/Катара.md', text: note(['Катара: Катары, Катаре, Катару, Катарой, Катаре']) }]);
  assert.equal(same.pending.length, 0, 'the same forms change nothing');
});
