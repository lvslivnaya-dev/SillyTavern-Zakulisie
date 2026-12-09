import test from 'node:test';
import assert from 'node:assert/strict';
import { addEntry, addLink, addMember, addWorld, emptyWorlds, essenceOf } from '../src/core/worlds.js';
import { importNotes } from '../src/integration/worlds-import.js';
import { exportWorldNotes } from '../src/integration/worlds-export.js';

function build() {
  let data = addWorld(emptyWorlds(), { name: 'Тарантрис', kind: 'original' }).data;
  const worldId = data.worlds[0].id;
  const add = spec => { const made = addEntry(data, { worldId, ...spec }); data = made.data; return made.entry; };
  const country = add({ type: 'country', name: 'Вольтанес', essence: 'Страна вечной зимы.', aliases: ['Volt'] });
  const city = add({ type: 'city', name: 'Аспенвич', parentId: country.id, essence: 'Город академии.', sections: [{ kind: 'essence' }, { kind: 'text', title: 'Положение и дорога', text: 'Западные ворота.' }, { kind: 'text', title: 'Пусто', text: '' }] });
  const wolf = add({ type: 'fauna', name: 'Волк', essence: 'Хищник.' });
  const white = add({ type: 'fauna', name: 'Белый волк', kinOf: wolf.id, essence: 'Живёт на севере.' });
  const clan = add({ type: 'clan', name: 'Дом Рейв', essence: 'Старый род.' });
  data = addLink(data, city.id, country.id, 'столица академии');
  data = addMember(data, clan.id, { name: 'Лорд Рейв', role: 'глава', branch: 'старшая' });
  data = addMember(data, clan.id, { name: 'Тея', branch: 'младшая' });
  return { data, worldId };
}

test('a world is written as notes in the shape of the templates, in folders by kind of card', () => {
  const { data, worldId } = build();
  const files = exportWorldNotes(data, worldId);
  assert.deepEqual(files.map(file => file.path).sort(), [
    'Тарантрис/Живой мир/Фауна/Белый волк.md', 'Тарантрис/Живой мир/Фауна/Волк.md', 'Тарантрис/Локации/Города/Аспенвич.md', 'Тарантрис/Локации/Страны/Вольтанес.md', 'Тарантрис/Народы и рода/Рода/Дом Рейв.md',
  ]);
  const city = files.find(file => file.path.endsWith('Аспенвич.md')).text;
  assert.match(city, /^тип: город$/m);
  assert.match(city, /^родитель: "\[\[Вольтанес\]\]"$/m);
  assert.match(city, /^  - "\[\[Вольтанес\]\] — столица академии"$/m);
  assert.match(city, /^кратко: "Город академии\."$/m);
  assert.match(city, /^## Положение и дорога\nкогда: рядом связанное\nЗападные ворота\./m, 'a rule that differs from the rule of the title is written');
  assert.doesNotMatch(city, /Пусто/, 'an empty section is not written');
  assert.match(files.find(file => file.path.endsWith('Белый волк.md')).text, /^разновидность_от: "\[\[Волк\]\]"$/m);
  assert.doesNotMatch(files.find(file => file.path.endsWith('Белый волк.md')).text, /родитель/);
});

test('what is written can be imported again into an empty world and gives the same cards, ties and clan members', () => {
  const { data, worldId } = build();
  const files = exportWorldNotes(data, worldId);
  const empty = addWorld(emptyWorlds(), { name: 'Копия', kind: 'original' });
  const result = importNotes(empty.data, files, { worldId: empty.data.worlds[0].id });
  assert.equal(result.added, 5);
  const byName = name => result.data.entries.find(entry => entry.name === name);
  assert.equal(byName('Аспенвич').parentId, byName('Вольтанес').id);
  assert.equal(byName('Белый волк').kinOf, byName('Волк').id);
  assert.deepEqual(byName('Вольтанес').aliases, ['Volt']);
  assert.equal(essenceOf(byName('Аспенвич')).text, 'Город академии.');
  assert.equal(byName('Аспенвич').sections.find(section => section.title === 'Положение и дорога').text, 'Западные ворота.');
  assert.equal(result.data.links[0].rel, 'столица академии');
  assert.deepEqual(result.data.members.map(member => [member.name, member.role, member.branch]), [['Лорд Рейв', 'глава', 'старшая'], ['Тея', '', 'младшая']]);
});

test('two cards of one name do not overwrite each other, and a name with signs of a path is made safe', () => {
  let { data, worldId } = build();
  data = addEntry(data, { worldId, type: 'city', name: 'Аспенвич' }).data;
  data = addEntry(data, { worldId, type: 'object', name: 'Река: Нижняя/Верхняя' }).data;
  const paths = exportWorldNotes(data, worldId).map(file => file.path);
  assert.ok(paths.includes('Тарантрис/Локации/Города/Аспенвич (2).md'));
  assert.ok(paths.includes('Тарантрис/Локации/Географические объекты/Река Нижняя Верхняя.md'));
  assert.equal(new Set(paths.map(path => path.toLocaleLowerCase('ru'))).size, paths.length);
});

test('a member of a clan bound to a card of the characters is written by the name of the card, so the note holds the whole clan', () => {
  let { data, worldId } = build();
  const clan = data.entries.find(entry => entry.type === 'clan');
  data = addMember(data, clan.id, { cardId: 'c1', role: 'правитель' });
  const without = exportWorldNotes(data, worldId).find(file => file.path.endsWith('Дом Рейв.md')).text;
  assert.doesNotMatch(without, /Безымянный/);
  const withNames = exportWorldNotes(data, worldId, { cardNames: { c1: 'Безымянный правитель' } }).find(file => file.path.endsWith('Дом Рейв.md')).text;
  assert.match(withNames, /Безымянный правитель — правитель/);
});
