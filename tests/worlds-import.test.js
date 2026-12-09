import test from 'node:test';
import assert from 'node:assert/strict';
import { addWorld, emptyWorlds, essenceOf, pathOf } from '../src/core/worlds.js';
import { importNotes, parseNote, ruleForTitle, splitSections } from '../src/integration/worlds-import.js';

const ASPENVICH = `---
тип: город
мир: "[[Тарантрис]]"
статус: частично
обложка:
кратко: "Город на кромке вечной зимы; здесь Магическая академия."
связанные_сущности:
  - "[[Вольтанес]]"
тип_поселения: город
страна: "[[Вольтанес]]"
регион: "[[Пояс вечной зимы Вольтанеса]]"
роль_поселения: "город магической академии"
---
# Аспенвич

> [!abstract] Навигация
> Страна: [[Вольтанес]]

## Кратко

Город на кромке вечной зимы; здесь Магическая академия.

## Положение и дорога

Западные ворота к [[Гиофан|Гиофану]].

## Районы и устройство

Верхний квартал занимает академия.

## Непроработанное

- Численность.

## Теги

#Тарантрис

## Для лорбука
%% основные: %%
%% 100–250 слов о том, что знает житель мира. %%
`;

const note = (type, extra = '') => `---\nтип: ${type}\nкратко: "Суть."\n${extra}---\n# X\n\n## Кратко\n\nСуть.\n\n## Внешний вид\n\nКрасивый.\n`;

function world() {
  const made = addWorld(emptyWorlds(), { name: 'Тарантрис', kind: 'original' });
  return { data: made.data, worldId: made.world.id };
}

test('a city note: the essence is the «кратко» field, sections keep their text, service sections and empty ones are left out', () => {
  const { spec, parentName } = parseNote('География/Города/Аспенвич.md', ASPENVICH);
  assert.equal(spec.name, 'Аспенвич');
  assert.equal(spec.type, 'city');
  assert.equal(spec.essence, 'Город на кромке вечной зимы; здесь Магическая академия.');
  assert.deepEqual(spec.sections.map(section => section.title ?? 'essence'), ['essence', 'Положение и дорога', 'Районы и устройство']);
  assert.equal(spec.sections[1].text, 'Западные ворота к Гиофану.');
  assert.equal(spec.sections[1].when, 'travel');
  assert.equal(spec.sections[2].when, 'scene');
  assert.equal(parentName, 'Пояс вечной зимы Вольтанеса', 'the region wins over the country');
  assert.equal(spec.fields['роль_поселения'], 'город магической академии');
  assert.equal(spec.fields['страна'], undefined, 'what became the parent is not kept as a field as well');
});

test('«Кратко» is never written twice: not as a section beside the essence', () => {
  const { spec } = parseNote('a/X.md', note('фауна'));
  assert.equal(spec.sections.filter(section => /кратко/i.test(section.title ?? '')).length, 0);
  assert.equal(spec.essence, 'Суть.');
});

test('the essence falls back to the «## Кратко» section when the field is missing', () => {
  const { spec } = parseNote('a/X.md', '---\nтип: флора\n---\n## Кратко\n\nИз раздела.\n');
  assert.equal(spec.essence, 'Из раздела.');
});

test('notes that are not cards are skipped with a reason: characters, routes, service pages, folders', () => {
  const cases = [
    ['Персонажи/Персонажи/Ортега.md', note('персонаж'), /карточках персонажей/],
    ['География/Маршруты/Путь.md', note('маршрут'), /дорогами позже/],
    ['Разделы/Все.md', note('город'), /служебная/],
    ['Тарантрис.md', note('фандом'), /страница мира/],
    ['x/Без типа.md', '# просто текст', /нет поля/],
    ['x/Странный.md', note('что_то'), /неизвестный тип/],
    ['x/pic.png', '', /не заметка/],
  ];
  for (const [path, text, reason] of cases) assert.match(parseNote(path, text).skip, reason, path);
});

test('the import links places by name, parents first, and a place sits only in a place', () => {
  const { data, worldId } = world();
  const files = [
    { path: 'Г/Города/Аспенвич.md', text: ASPENVICH },
    { path: 'Г/Регионы/Пояс вечной зимы Вольтанеса.md', text: note('регион', 'страна: "[[Вольтанес]]"\n') },
    { path: 'Г/Страны/Вольтанес.md', text: note('страна') },
    { path: 'Ж/Фауна/Волк.md', text: note('фауна', 'регион: "[[Вольтанес]]"\nредкость: обычное\n') },
  ];
  const result = importNotes(data, files, { worldId });
  assert.equal(result.added, 4);
  const byName = name => result.data.entries.find(entry => entry.name === name);
  assert.deepEqual(pathOf(result.data, byName('Аспенвич').id).map(entry => entry.name), ['Вольтанес', 'Пояс вечной зимы Вольтанеса', 'Аспенвич']);
  assert.equal(byName('Волк').parentId, undefined, 'a wolf is not «inside» a country');
  assert.equal(byName('Волк').fields['редкость'], 'обычное');
  assert.equal(essenceOf(byName('Аспенвич')).text.startsWith('Город на кромке'), true);
});

test('a second import adds nothing: same name and type in the world are skipped', () => {
  const { data, worldId } = world();
  const files = [{ path: 'Г/Страны/Вольтанес.md', text: note('страна') }];
  const first = importNotes(data, files, { worldId });
  const second = importNotes(first.data, files, { worldId });
  assert.equal(second.added, 0);
  assert.equal(second.duplicates, 1);
  assert.equal(second.data.entries.length, 1);
});

test('a loop of places (A in B, B in A) is cut, nothing hangs', () => {
  const { data, worldId } = world();
  const files = [
    { path: 'a/А.md', text: note('регион', 'регион: "[[Б]]"\n') },
    { path: 'a/Б.md', text: note('регион', 'регион: "[[А]]"\n') },
  ];
  const result = importNotes(data, files, { worldId });
  assert.equal(result.added, 2);
  const parents = result.data.entries.map(entry => entry.parentId).filter(Boolean);
  assert.equal(parents.length, 1, 'only one of the two keeps a parent');
});

test('rules by section title', () => {
  assert.equal(ruleForTitle('Внешний вид'), 'named');
  assert.equal(ruleForTitle('Опасность и защита'), 'named');
  assert.equal(ruleForTitle('Власть, закон и безопасность'), 'scene', '«безопасность» is not «опасность»');
  assert.equal(ruleForTitle('Питание'), 'keys');
  assert.equal(ruleForTitle('Культура и быт'), 'near');
  assert.equal(ruleForTitle('Обзор мира'), 'always');
  assert.deepEqual(splitSections('до\n\n## А\n\nтекст\n\n## Б\n\n').map(part => part.title), ['А', 'Б']);
});

test('the new template: родитель, разновидность_от, связи with a word, члены of a clan, алиасы and the old «основные» line', () => {
  const { data, worldId } = world();
  const card = (type, name, front, body = '') => ({ path: `Мир/${name}.md`, text: `---\nтип: ${type}\nкратко: "Суть ${name}."\n${front}---\n${body}` });
  const files = [
    card('страна', 'Вольтанес', ''),
    card('город', 'Аспенвич', 'родитель: "[[Вольтанес]]"\nалиасы: [Аспен]\nсвязи:\n  - "[[Вольтанес]] — столица академии"\n', '## Положение и дорога\nЗападные ворота.\n'),
    card('фауна', 'Волк', ''),
    card('фауна', 'Белый волк', 'разновидность_от: "[[Волк]]"\n'),
    card('род', 'Дом Рейв', 'члены:\n  - "Лорд Рейв — глава — старшая ветвь"\n  - "Тея"\n'),
    card('страна', 'Рейв', '', '## Для лорбука\n%% основные: Рейв, Reyv, республика %%\nТорговая республика.\n'),
  ];
  const result = importNotes(data, files, { worldId });
  const byName = name => result.data.entries.find(entry => entry.name === name);
  assert.equal(byName('Аспенвич').parentId, byName('Вольтанес').id);
  assert.deepEqual(byName('Аспенвич').aliases, ['Аспен']);
  assert.equal(byName('Белый волк').kinOf, byName('Волк').id);
  const tie = result.data.links.find(link => link.fromId === byName('Аспенвич').id);
  assert.equal(tie.toId, byName('Вольтанес').id);
  assert.equal(tie.rel, 'столица академии');
  const members = result.data.members.filter(member => member.clanId === byName('Дом Рейв').id);
  assert.deepEqual(members.map(member => [member.name, member.role, member.branch]), [['Лорд Рейв', 'глава', 'старшая ветвь'], ['Тея', '', '']]);
  assert.deepEqual(byName('Рейв').aliases, ['Reyv', 'республика'], 'the lorebook key words are other names; the name itself is not repeated');
  assert.ok(byName('Рейв').sections.some(section => section.title === 'Общеизвестное'), 'the old «Для лорбука» is «Общеизвестное»');
  assert.equal(result.data.entries.filter(entry => entry.fields?.['разновидность_от'] !== undefined).length, 0, 'the new keys are not left as loose fields');
  const again = importNotes(result.data, files, { worldId });
  assert.equal(again.added, 0);
  assert.equal(again.data.members.length, result.data.members.length, 'a second run does not repeat the members');
});

test('templates, instructions and archives lying among the notes are not cards', () => {
  const text = '---\nтип: страна\nкратко: ""\n---\n## Территория и границы\nТекст\n';
  for (const folder of ['Шаблоны/Энциклопедия', 'Templates', '99_Templates', 'ИИ', 'Архив', '.trash']) {
    assert.equal(parseNote(`${folder}/Карточка страны.md`, text).skip !== undefined, true, folder);
  }
  assert.equal(parseNote('Миры/Тарантрис/Рейв.md', text).spec.name, 'Рейв');
});
