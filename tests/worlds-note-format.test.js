import test from 'node:test';
import assert from 'node:assert/strict';
import { addEntry, addWorld, emptyWorlds, essenceOf, putInside } from '../src/core/worlds.js';
import { importNotes, parseNote } from '../src/integration/worlds-import.js';
import { exportWorldNotes } from '../src/integration/worlds-export.js';
import { applySync, compareNotes } from '../src/integration/worlds-sync.js';
import { entryTemplate } from '../src/integration/vault-set.js';
import { checkNotes } from '../src/integration/notes-check.js';

function build() {
  let data = addWorld(emptyWorlds(), { name: 'Мир', kind: 'original' }).data;
  const worldId = data.worlds[0].id;
  const add = spec => { const made = addEntry(data, { worldId, ...spec }); data = made.data; return made.entry; };
  const school = add({ type: 'organization', name: 'Академия "Роза"', essence: 'Школа, путь C:\тут.' });
  const root = add({
    type: 'flora', name: 'Лунный корень: ночной', aliases: ['лунник'], tags: ['яды', 'север'], lang: 'en',
    words: [{ word: 'лунник', same: false, gen: 'лунника', dat: 'луннику', acc: 'лунник', ins: 'лунником', pre: 'луннике' }],
    sections: [{ kind: 'essence', text: 'Корень.', when: 'always' }, { kind: 'text', title: 'Свойства и применение', text: 'Снотворное.', when: 'keys', keys: ['отвар', '/сон{0,3}/iu'] }, { kind: 'text', title: 'Тайна', text: 'Ядовит.', when: 'secret', knows: ['Аня', 'Лео'] }, { kind: 'text', title: 'Внешний вид', text: 'Белый.', when: 'never' }],
  });
  add({ type: 'room', name: 'Теплица', parentId: school.id });
  data = putInside(data, school.id, root.id);
  return { data, worldId };
}
const blank = () => { const made = addWorld(emptyWorlds(), { name: 'Копия', kind: 'original' }); return { data: made.data, worldId: made.world.id }; };
const shape = (data, name) => {
  const entry = data.entries.find(item => item.name === name);
  return { aliases: entry.aliases, tags: entry.tags, lang: entry.lang, words: entry.words, parent: data.entries.find(item => item.id === entry.parentId)?.name,
    sections: entry.sections.map(({ title, text, when, keys, knows }) => ({ title, text, when, keys, knows })) };
};

test('everything a card has in words comes back from its note: settings of sections, tags, forms, nesting of any card', () => {
  const { data, worldId } = build();
  const files = exportWorldNotes(data, worldId);
  const copy = blank();
  const result = importNotes(copy.data, files, { worldId: copy.worldId });
  assert.equal(result.added, 3);
  for (const entry of data.entries) assert.deepEqual(shape(result.data, entry.name), shape(data, entry.name), entry.name);
  assert.equal(essenceOf(result.data.entries.find(item => item.name.startsWith('Академия'))).text, 'Школа, путь C:\тут.');
  assert.deepEqual(compareNotes(data, files, { worldId }).changed, [], 'an unchanged export differs in nothing');
});

test('a filled template: empty lines of settings change nothing, words alone send a section by words, names alone make a secret', () => {
  const template = entryTemplate('flora').replace('кратко: ""', 'кратко: "Суть."');
  const plain = parseNote('М/Корень.md', template.replace(/^%% (?!Как заполнять).+ %%$/gm, 'Текст.'));
  assert.equal(plain.spec.name, 'Корень');
  assert.ok(plain.spec.sections.every(section => !section.said?.when && !section.keys?.length));
  assert.equal(plain.spec.sections.find(section => section.title === 'Внешний вид').when, 'named');
  const filled = parseNote('М/Корень.md', '---\nтип: флора\nкратко: "x"\n---\n## Питание\nкогда:\nслова: яд, укус\nКогда: весной.\n## Тайна\nзнают: [[Аня]]\nТекст.\n').spec.sections;
  assert.deepEqual([filled[1].when, filled[1].keys, filled[1].text], ['keys', ['яд', 'укус'], 'Когда: весной.']);
  assert.deepEqual([filled[2].when, filled[2].knows], ['secret', ['Аня']]);
});

test('a note that changes only the settings of a section is offered as a change and applied', () => {
  const { data, worldId } = build();
  const files = exportWorldNotes(data, worldId).map(file => ({ ...file, text: file.text.replace('слова: отвар, /сон{0,3}/iu', 'слова: зелье').replace('  - "яды"', '  - "яды"\n  - "новый"') }));
  const plan = compareNotes(data, files, { worldId });
  const changes = plan.changed.flatMap(card => card.changes);
  assert.deepEqual(changes.map(change => change.kind).sort(), ['section-rule', 'tags']);
  const done = applySync(data, files, plan, { changeIds: new Set(changes.map(change => change.id)) });
  const root = done.data.entries.find(item => item.type === 'flora');
  assert.deepEqual(root.sections.find(section => section.when === 'keys').keys, ['зелье']);
  assert.ok(root.tags.includes('новый'));
});

test('the checker tells about a rule it does not know and about «по словам» without words', () => {
  const text = '---\nтип: город\nкратко: "x"\n---\n## Своё\nкогда: иногда\nа\n## Другое\nкогда: по словам\nб\n';
  const warnings = checkNotes([{ path: 'М/Город.md', text }]).problems.map(item => item.text).join('\n');
  assert.match(warnings, /не понял «когда: иногда»/);
  assert.match(warnings, /слов нет/);
});

test('the checker refuses key words that the card would cut or drop, and notices a section that is «по словам» by its name', () => {
  const head = ['---', 'тип: фауна', 'кратко: "x"', '---', '## Питание'];
  const note = (...lines) => checkNotes([{ path: 'М/Зверь.md', text: [...head, ...lines, 'трава', ''].join('\n') }]).problems;
  const said = problems => problems.map(item => item.text).join(' | ');
  const long = note(`слова: /${'а'.repeat(200)}/iu`);
  assert.equal(long.filter(item => item.level === 'error').length, 1);
  assert.match(said(long), /ключ длиной 204/);
  assert.match(said(note(`слова: ${Array.from({ length: 21 }, (_, i) => `слово${i}`).join(', ')}`)), /ключей 21/);
  assert.match(said(note()), /слов нет/);
  assert.deepEqual(note('слова: корм, /пас[еу]/iu'), []);
});
