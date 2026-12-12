/** Birth dates reach the model as a standing fact; two cards of one person do not contradict each other on «не склоняется». */
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBirthdaysPrompt } from '../src/core/calendar.js';
import { buildNamesPrompt, cardNameEntry } from '../src/core/name-library.js';

test('birthdays: a date for each person, those on stage first, nobody without a date', () => {
  const block = buildBirthdaysPrompt([
    { name: 'Ран', birthday: '05-01' },
    { name: 'Хаджиме', birthday: '04-01', onStage: true },
    { name: 'Без даты', birthday: '' },
    { name: 'Хаджиме', birthday: '04-02' },
  ]);
  assert.match(block, /^\[KULISY — BIRTHDAYS\]\nХаджиме — 1 апреля\nРан — 1 мая\n/);
  assert.equal((block.match(/Хаджиме/g) ?? []).length, 1);
  assert.doesNotMatch(block, /Без даты/);
  assert.match(block, /Never invent/);
  assert.equal(buildBirthdaysPrompt([{ name: 'Х', birthday: '' }]), '');
});

test('names: when one card says «не склоняется» and another gives forms for the same word, the line is «не склоняется»', () => {
  const declined = cardNameEntry({ id: 'a', name: 'Коко', aliases: ['Коконой'], words: [
    { word: 'Коко', same: true }, { word: 'Коконой', same: false, gen: 'Коконоя', dat: 'Коконою', acc: 'Коконоя', ins: 'Коконоем', pre: 'Коконое' },
  ] });
  const fixed = cardNameEntry({ id: 'b', name: 'Хаджиме', aliases: ['Коконой'], words: [{ word: 'Хаджиме', same: true }, { word: 'Коконой', same: true }] });
  const block = buildNamesPrompt({ version: 1, enabled: true, folders: [], entries: [declined, fixed] }, { entities: {} }, { linkedIds: ['a', 'b'] });
  assert.match(block, /Коконой — НЕ СКЛОНЯЕТСЯ/);
  assert.doesNotMatch(block, /Коконоя/);
});
