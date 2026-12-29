import test from 'node:test';
import assert from 'node:assert/strict';
import { addEntry, addMember, emptyWorlds, normalizeWorlds, updateEntry, updateMember, PEOPLE_TITLE } from '../src/core/worlds.js';

const world = () => { const data = emptyWorlds(); data.worlds.push({ id: 'w', name: 'Мир', kind: 'original', narrators: 'all' }); return data; };
const people = entry => entry.sections.filter(section => section.kind === 'people');

test('the old texts of an organization are folded into «Ключевые лица и управление», nothing is lost', () => {
  const made = addEntry(world(), { worldId: 'w', type: 'organization', name: 'Бонтен', sections: [
    { kind: 'essence', text: 'банда' }, { title: 'Тип и назначение', text: 'синдикат' },
    { title: 'Структура и управление', text: 'Глава решает.', when: 'near' }, { title: 'История', text: 'давно' },
    { title: 'Ключевые лица', text: 'Коко: деньги.', when: 'mention' }, { title: 'Свой', text: 'x' },
  ] });
  const [only, ...more] = people(made.entry);
  assert.equal(more.length, 0);
  assert.equal(only.title, PEOPLE_TITLE);
  assert.equal(only.text, 'Глава решает.\n\nКоко: деньги.');
  assert.equal(only.when, 'near');
  assert.deepEqual(made.entry.sections.map(section => section.title), ['Базовая информация', 'Тип и назначение', PEOPLE_TITLE, 'История', 'Свой']);
  // loaded again: the same
  assert.deepEqual(normalizeWorlds(made.data).entries[0].sections, made.entry.sections);
});

test('a secret text stays apart; another type keeps the words as a plain text', () => {
  const made = addEntry(world(), { worldId: 'w', type: 'organization', name: 'Орден', sections: [
    { title: 'Структура и управление', text: 'открытое', when: 'near' }, { title: 'Ключевые лица', text: 'тайное', when: 'secret', knows: ['Ран'] },
  ] });
  assert.equal(people(made.entry)[0].text, 'открытое');
  assert.equal(made.entry.sections.find(section => section.title === 'Ключевые лица').text, 'тайное');
  const after = updateEntry(made.data, made.entry.id, { type: 'clan' });
  const moved = (after.data ?? after).entries?.[0] ?? after.entry;
  assert.equal(people(moved).length, 0);
  assert.ok(moved.sections.some(section => section.kind === 'text' && section.text === 'открытое'));
});

test('a person keeps the position, the powers and how they are seen', () => {
  const made = addEntry(world(), { worldId: 'w', type: 'organization', name: 'Орден' });
  assert.equal(people(made.entry).length, 1);
  let data = addMember(made.data, made.entry.id, { name: 'Коко' });
  data = updateMember(data, made.entry.id, { name: 'Коко' }, { role: 'казначей', duties: 'деньги', view: 'боятся' });
  assert.deepEqual(normalizeWorlds(data).members[0], { clanId: made.entry.id, name: 'Коко', role: 'казначей', branch: '', duties: 'деньги', view: 'боятся' });
});

test('one person, one line: a plain name that is also a linked card is folded into the card', async () => {
  const { tidyMembers } = await import('../src/core/worlds.js');
  const cards = [{ id: 'k', name: 'Каэль', aliases: [] }, { id: 't', name: 'Тоф', aliases: ['Бандитка'] }];
  const data = { members: [
    { clanId: 'a', cardId: 'k', role: '' },
    { clanId: 'a', name: 'Астерран Каэль', role: 'младший принц' },
    { clanId: 'a', name: 'Астерран', role: '' },
    { clanId: 'b', name: 'Каэль', role: '' },
    { clanId: 'b', name: 'бандитка', role: '' },
    { clanId: 'b', cardId: 't', role: 'дочь' },
  ] };
  assert.deepEqual(tidyMembers(data, cards).members, [
    { clanId: 'a', cardId: 'k', role: 'младший принц' }, { clanId: 'a', name: 'Астерран', role: '' },
    { clanId: 'b', name: 'Каэль', role: '' }, { clanId: 'b', cardId: 't', role: 'дочь' },
  ]);
  const clean = { members: [{ clanId: 'a', cardId: 'k', role: '' }] };
  assert.equal(tidyMembers(clean, cards), clean);
});
