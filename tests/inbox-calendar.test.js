/** A calendar of a world through the inbox, and «пол» / «день_рождения» of a questionnaire read by the world's calendar. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyWorlds } from '../src/core/worlds.js';
import { emptyLibrary } from '../src/core/location-library.js';
import { applyPending, runInbox } from '../src/integration/inbox.js';
import { genderOf, readBirthday, readCalendarNote } from '../src/integration/calendar-note.js';

const block = (path, text) => ({ path, text });
const CAL = {
  name: 'Круг стихий', era: 'после Геноцида', startWeekday: 1,
  weekdays: [{ name: 'День воды' }, { name: 'День земли' }, { name: 'День огня' }, { name: 'День воздуха' }],
  seasons: [{ id: 'spring', name: 'Весна' }],
  months: [{ name: 'Месяц ветров', of: 'Ветров', days: 30, season: 'spring' }, { name: 'Месяц цветения', of: 'Цветения', days: 31, season: 'spring' }],
};
const calendarNote = cal => `---\nтип: календарь\n---\n\`\`\`json\n${JSON.stringify(cal)}\n\`\`\`\n`;

test('a gender and an earthly birthday are read the ways a note may write them', () => {
  assert.equal(genderOf('ж'), 'female');
  assert.equal(genderOf('Мужской'), 'male');
  assert.equal(genderOf('?'), '');
  assert.equal(readBirthday('21.03'), '03-21');
  assert.equal(readBirthday('21 марта'), '03-21');
  assert.equal(readBirthday('03-21'), '03-21');
  assert.equal(readBirthday('31.02'), '', 'not a day of the year');
});

test('a calendar note without an id gets the same id each time; a broken one is told', () => {
  assert.equal(readCalendarNote(calendarNote(CAL)).system.id, readCalendarNote(calendarNote(CAL)).system.id);
  assert.match(readCalendarNote('---\nтип: календарь\n---\nнет json').problems[0], /json/);
  assert.equal(readCalendarNote(calendarNote({ name: 'x', weekdays: [], months: [] })).system, null);
});

test('the calendar comes into the library and to the world; a birthday is read by it, the gender is kept', () => {
  const done = runInbox(emptyWorlds(), emptyLibrary(), [
    block('Мир/Персонажи/Аанг.md', '---\nпол: м\nдень_рождения: 5 Ветров\n---\n### Voice\nЗвонкий.\n'),
    block('Мир/Календарь/Круг.md', calendarNote(CAL)),
  ], { calendars: [] });
  assert.deepEqual(done.problems, []);
  assert.equal(done.calendars.length, 1);
  const world = done.data.worlds[0];
  assert.equal(world.calendarId, done.calendars[0].id);
  const card = done.library.characters[0];
  assert.equal(card.gender, 'male');
  assert.equal(card.birthday, '01-05');
  assert.equal(card.birthCalendar, done.calendars[0].id);
});

test('a wrong day is told and skipped; a changed card waits for the word; a changed calendar too', () => {
  const first = runInbox(emptyWorlds(), emptyLibrary(), [block('Мир/Календарь/Круг.md', calendarNote(CAL)), block('Мир/Персонажи/Тоф.md', '---\nпол: ж\n---\n### Voice\nХриплый.\n')]);
  const bad = runInbox(first.data, first.library, [block('Мир/Персонажи/Катара.md', '---\nдень_рождения: 21 марта\n---\n### Voice\nМягкий.\n')], { calendars: first.calendars });
  assert.match(bad.problems[0].reason, /не день календаря «Круг стихий»/);
  assert.equal(bad.library.characters.find(card => card.name === 'Катара').birthday, undefined);

  const next = runInbox(first.data, first.library, [
    block('Мир/Персонажи/Тоф.md', '---\nпол: ж\nдень_рождения: 9 Цветения\n---\n### Voice\nХриплый.\n'),
    block('Мир/Календарь/Круг.md', calendarNote({ ...CAL, era: 'нового мира' })),
  ], { calendars: first.calendars });
  assert.deepEqual(next.pending.map(item => item.kind).sort(), ['calendar', 'card']);
  const card = next.pending.find(item => item.kind === 'card');
  assert.deepEqual(card.changes.map(change => change.title), ['День рождения']);
  const ids = new Set(next.pending.flatMap(item => item.changes.map(change => change.id)));
  const taken = applyPending(next.data, next.library, next.pending, ids, { calendars: next.calendars });
  assert.equal(taken.library.characters[0].birthday, '02-09');
  assert.equal(taken.calendars[0].era, 'нового мира');
});
