import test from 'node:test';
import assert from 'node:assert/strict';
import { addEntry, addLink, addMember, addWorld, emptyWorlds, essenceOf, updateEntry } from '../src/core/worlds.js';
import { exportWorldNotes } from '../src/integration/worlds-export.js';
import { applySync, compareNotes } from '../src/integration/worlds-sync.js';

function build() {
  let data = addWorld(emptyWorlds(), { name: 'Тарантрис', kind: 'original' }).data;
  const worldId = data.worlds[0].id;
  const add = spec => { const made = addEntry(data, { worldId, ...spec }); data = made.data; return made.entry; };
  const country = add({ type: 'country', name: 'Вольтанес', essence: 'Страна вечной зимы.', aliases: ['Volt'] });
  const city = add({ type: 'city', name: 'Аспенвич', parentId: country.id, essence: 'Город академии.', sections: [{ kind: 'essence' }, { kind: 'text', title: 'Положение и дорога', text: 'Западные ворота.', when: 'scene' }] });
  const wolf = add({ type: 'fauna', name: 'Волк', essence: 'Хищник.' });
  const clan = add({ type: 'clan', name: 'Дом Рейв', essence: 'Старый род.' });
  data = addLink(data, city.id, country.id, 'столица академии');
  data = addMember(data, clan.id, { name: 'Лорд Рейв', role: 'глава' });
  return { data, worldId, ids: { country: country.id, city: city.id, wolf: wolf.id, clan: clan.id } };
}

const edit = (files, name, change) => files.map(file => (file.path.endsWith(`/${name}.md`) ? { ...file, text: change(file.text) } : file));

test('the notes just exported differ from the world in nothing', () => {
  const { data, worldId } = build();
  const result = compareNotes(data, exportWorldNotes(data, worldId), { worldId });
  assert.deepEqual(result.added, []);
  assert.deepEqual(result.changed, []);
  assert.equal(result.same, 4);
  assert.equal(result.onlyHere, 0);
});

test('a corrected section, a new section, a new name and a new tie are shown with what was and what is', () => {
  const { data, worldId } = build();
  let files = exportWorldNotes(data, worldId);
  files = edit(files, 'Аспенвич', text => text.replace('Западные ворота.', 'Западные и южные ворота.').replace('тип: город', 'тип: город\nалиасы: ["Аспен"]').replace(/\n---\n/, '\n---\n\n## Власть и закон\nГородской совет.\n'));
  const result = compareNotes(data, files, { worldId });
  assert.equal(result.changed.length, 1);
  const kinds = result.changed[0].changes.map(change => change.kind).sort();
  assert.deepEqual(kinds, ['aliases', 'section', 'section-add']);
  const section = result.changed[0].changes.find(change => change.kind === 'section');
  assert.equal(section.before, 'Западные ворота.');
  assert.equal(section.after, 'Западные и южные ворота.');
});

test('only the chosen changes are taken; the rule, the secret and the rest of the card stay', () => {
  const { data, worldId, ids } = build();
  let files = exportWorldNotes(data, worldId);
  files = edit(files, 'Аспенвич', text => text.replace('Западные ворота.', 'Новые ворота.').replace('Город академии.', 'Город старой академии.'));
  files = edit(files, 'Вольтанес', text => text.replace('Страна вечной зимы.', 'Страна зимы.'));
  const plan = compareNotes(data, files, { worldId });
  assert.equal(plan.changed.length, 2);
  const city = plan.changed.find(card => card.entryId === ids.city);
  const take = new Set(city.changes.map(change => change.id));
  const result = applySync(data, files, plan, { changeIds: take });
  assert.equal(result.applied, 2);
  const after = result.data.entries.find(entry => entry.id === ids.city);
  assert.equal(essenceOf(after).text, 'Город старой академии.');
  const section = after.sections.find(item => item.title === 'Положение и дорога');
  assert.equal(section.text, 'Новые ворота.');
  assert.equal(section.when, 'scene', 'the rule of the section is not touched');
  assert.equal(essenceOf(result.data.entries.find(entry => entry.id === ids.country)).text, 'Страна вечной зимы.', 'what was not chosen stays');
});

test('a card that is only in the folder is offered; a chosen one is added with its place and ties, a not chosen one is not', () => {
  const { data, worldId, ids } = build();
  const files = [...exportWorldNotes(data, worldId),
    { path: 'Тарантрис/География/Нордвик.md', text: '---\nтип: город\nродитель: "[[Вольтанес]]"\nсвязи:\n  - "[[Аспенвич]] — соседний город"\nкратко: "Порт."\n---\n\n## Положение и дорога\nНа берегу.\n' },
    { path: 'Тарантрис/География/Эльмар.md', text: '---\nтип: город\nкратко: "Другой."\n---\n' }];
  const plan = compareNotes(data, files, { worldId });
  assert.deepEqual(plan.added.map(item => item.name).sort(), ['Нордвик', 'Эльмар']);
  const nord = plan.added.find(item => item.name === 'Нордвик');
  const result = applySync(data, files, plan, { addedIds: new Set([nord.id]) });
  assert.equal(result.added, 1);
  const made = result.data.entries.find(entry => entry.name === 'Нордвик');
  assert.equal(made.parentId, ids.country);
  assert.ok(!result.data.entries.some(entry => entry.name === 'Эльмар'));
  assert.ok(result.data.links.some(link => link.fromId === made.id && link.toId === ids.city && link.rel === 'соседний город'));
});

test('a place, a species and clan members from the notes are changed when they differ', () => {
  const { data, worldId, ids } = build();
  let more = addEntry(data, { worldId, type: 'country', name: 'Мизарис' }).data;
  more = addEntry(more, { worldId, type: 'fauna', name: 'Белый волк' }).data;
  let files = exportWorldNotes(more, worldId);
  files = edit(files, 'Аспенвич', text => text.replace('[[Вольтанес]]', '[[Мизарис]]'));
  files = edit(files, 'Белый волк', text => text.replace('кратко:', 'разновидность_от: "[[Волк]]"\nкратко:'));
  files = edit(files, 'Дом Рейв', text => text.replace('члены:', 'члены:\n  - "Тея — - — младшая"'));
  const plan = compareNotes(more, files, { worldId });
  const kinds = plan.changed.flatMap(card => card.changes.map(change => `${card.name}:${change.kind}`)).sort();
  assert.ok(kinds.includes('Аспенвич:parent'), kinds.join());
  assert.ok(kinds.includes('Белый волк:kin'), kinds.join());
  assert.ok(kinds.includes('Дом Рейв:members'), kinds.join());
  const all = new Set(plan.changed.flatMap(card => card.changes.map(change => change.id)));
  const result = applySync(more, files, plan, { changeIds: all });
  assert.equal(result.failed.length, 0);
  assert.equal(result.data.entries.find(entry => entry.name === 'Аспенвич').parentId, result.data.entries.find(entry => entry.name === 'Мизарис').id);
  assert.equal(result.data.entries.find(entry => entry.name === 'Белый волк').kinOf, ids.wolf);
  assert.ok(result.data.members.some(member => member.clanId === ids.clan && member.name === 'Тея'));
});

test('the cards that are only in the encyclopedia are counted and kept; notes that are not cards are told apart', () => {
  const { data, worldId } = build();
  const files = [...exportWorldNotes(data, worldId).slice(0, 1), { path: 'Тарантрис/Заметка.md', text: 'просто текст' }, { path: 'Шаблоны/Карточка.md', text: '---\nтип: город\n---\n' }];
  const plan = compareNotes(data, files, { worldId });
  assert.equal(plan.onlyHere, 3);
  assert.equal(plan.skipped.length, 2);
  const result = applySync(data, files, plan, {});
  assert.equal(result.data.entries.length, data.entries.length);
});

test('a change that cannot be made is told and the others still go on', () => {
  const { data, worldId, ids } = build();
  let files = exportWorldNotes(data, worldId);
  files = edit(files, 'Вольтанес', text => text.replace('кратко:', 'родитель: "[[Аспенвич]]"\nкратко:').replace('Страна вечной зимы.', 'Страна зимы.'));
  const plan = compareNotes(data, files, { worldId });
  const all = new Set(plan.changed.flatMap(card => card.changes.map(change => change.id)));
  const result = applySync(data, files, plan, { changeIds: all });
  assert.equal(result.failed.length, 1);
  assert.equal(result.applied, 1);
  assert.equal(essenceOf(result.data.entries.find(entry => entry.id === ids.country)).text, 'Страна зимы.');
  assert.ok(updateEntry);
});

test('two sections with one title in a note are matched in order, so a note just written does not differ from its own card', () => {
  const { data, worldId } = build();
  const text = '---\nтип: город\nкратко: "Порт."\n---\n\n## Позиция\nПервая.\n\n## Позиция\nВторая.\n';
  const files = [{ path: 'М/Порт.md', text }];
  const plan = compareNotes(data, files, { worldId });
  const added = applySync(data, files, plan, { addedIds: new Set(plan.added.map(item => item.id)) });
  assert.equal(added.added, 1);
  assert.deepEqual(compareNotes(added.data, files, { worldId }).changed, []);
  const changed = compareNotes(added.data, [{ path: 'М/Порт.md', text: text.replace('Вторая.', 'Третья.') }], { worldId });
  assert.deepEqual(changed.changed[0].changes.map(change => [change.kind, change.before, change.after]), [['section', 'Вторая.', 'Третья.']]);
});

test('a new section that waits twice is written once; the later text wins', () => {
  const { data, worldId, ids } = build();
  const note = text => edit(exportWorldNotes(data, worldId), 'Аспенвич', file => file.replace(/\n---\n/, `\n---\n\n## Власть и закон\n${text}\n`));
  const first = compareNotes(data, note('Городской совет.'), { worldId });
  const second = compareNotes(data, note('Совет и бургомистр.'), { worldId });
  const all = plan => new Set(plan.changed.flatMap(card => card.changes.map(change => change.id)));
  let out = applySync(data, [], first, { changeIds: all(first) }).data;
  out = applySync(out, [], first, { changeIds: all(first) }).data;
  out = applySync(out, [], second, { changeIds: all(second) }).data;
  const found = out.entries.find(entry => entry.id === ids.city).sections.filter(section => section.title === 'Власть и закон');
  assert.deepEqual(found.map(section => section.text), ['Совет и бургомистр.']);
});
