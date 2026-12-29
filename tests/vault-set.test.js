import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { buildSetFiles, entryTemplate, parseSet, serializeSet, PROFILES } from '../src/integration/vault-set.js';
import { SECTION_TEMPLATES } from '../src/core/worlds-templates.js';
import { TYPE_INFO } from '../src/core/worlds-hints.js';
import { parseNote } from '../src/integration/worlds-import.js';
import { draftFromQuestionnaire, draftFromPersonaNote } from '../src/integration/character-import.js';
import { TEMPLATE_SECTIONS, russianTitle } from '../src/core/character-cards.js';

const read = path => readFileSync(new URL(`../set/${path}`, import.meta.url), 'utf8');
const sources = () => ({
  guide: read('ЧИТАЙ-МЕНЯ.md'), character: read('templates/Анкета персонажа.md'), persona: read('templates/Анкета персоны.md'), chatPrompt: read('Один промт для чата.md'), skillFiles: { 'mir/karkas.md': read('skills/mir/karkas.md') },
  skills: Object.fromEntries(readdirSync(new URL('../set/skills', import.meta.url)).filter(name => { try { read(`skills/${name}/SKILL.md`); return true; } catch { return false; } }).map(name => [name, read(`skills/${name}/SKILL.md`)])),
});

test('a template of a card has exactly the sections of the card, and every section of a filled one is read back', () => {
  for (const type of Object.keys(TYPE_INFO)) {
    const template = entryTemplate(type);
    assert.deepEqual([...template.matchAll(/^## (.+)$/gm)].map(match => match[1]), SECTION_TEMPLATES[type], `${type}: the same sections in the same order`);
    // filled in: every hint is replaced by a text, the essence is written
    const filled = template.replace(/^%% (?!Как заполнять).+ %%$/gm, 'Текст раздела.').replace('кратко: ""', 'кратко: "Суть."');
    const parsed = parseNote(`Мир/Название ${type}.md`, filled);
    assert.ok(parsed.spec, `${type}: read as a card (${parsed.skip ?? ''})`);
    assert.equal(parsed.spec.type, type);
    assert.deepEqual(parsed.spec.sections.filter(section => section.kind === 'text').map(section => section.title), SECTION_TEMPLATES[type], `${type}: every section arrives`);
    assert.deepEqual(parsed.spec.aliases, [], `${type}: the instructions are not taken for names`);
    assert.deepEqual(parsed.spec.fields, {}, `${type}: nothing is left as a loose field`);
    // an empty template is a card with nothing in it: its sections do not arrive
    assert.deepEqual(parseNote(`Мир/Пусто.md`, template.replace('кратко: ""', 'кратко: "Суть."')).spec.sections.filter(section => section.kind === 'text'), []);
  }
});

test('the front matter has only what the card has: a place has a parent, a species a variant of, a clan its members', () => {
  assert.match(entryTemplate('city'), /^родитель: ""$/m);
  assert.doesNotMatch(entryTemplate('item'), /родитель|разновидность_от|члены/);
  assert.match(entryTemplate('fauna'), /^разновидность_от: ""$/m);
  assert.doesNotMatch(entryTemplate('fauna'), /родитель/);
  assert.match(entryTemplate('clan'), /^члены: \[\]$/m);
});

test('the questionnaires: the template has the sections of the card plus the intimate side, and its note is read as a card', () => {
  const character = read('templates/Анкета персонажа.md');
  assert.deepEqual([...character.matchAll(/^### (.+)$/gm)].map(match => russianTitle(match[1])), [...TEMPLATE_SECTIONS.map(section => section.title), 'Интим (NSFW)']);
  assert.doesNotMatch(character, /лорбук|==|Fandom|keys|glossary|romance/i);
  const filled = character.replace(/^### Basic Info$/m, '### Basic Info\nЗоро Ророноа');
  const draft = draftFromQuestionnaire('Персонажи/Ван Пис/Зоро.md', filled);
  assert.equal(draft.sections[0].title, 'Basic Info');
  assert.deepEqual(draft.folderPath, ['Ван Пис']);
  const persona = read('templates/Анкета персоны.md').replace(/\r\n/g, '\n').replace('### Visual\n', '### Visual\nВысокая, светлые волосы.\n').replace('### Voice\n', '### Voice\nТихий голос.\n');
  const note = draftFromPersonaNote('Персоны/Тёру.md', persona);
  assert.deepEqual(note.sections.map(section => section.kind), ['visual', 'voice']);
});

test('the set: both profiles are built, no placeholder is left, no lorebook is mentioned, and one file holds it all and splits back', () => {
  for (const profile of Object.values(PROFILES)) {
    const files = buildSetFiles(sources(), profile);
    assert.equal(files.filter(file => file.path.includes('Энциклопедия/Карточка ')).length, Object.keys(TYPE_INFO).length, 'a template per type');
    assert.equal(new Set(files.map(file => file.path)).size, files.length, 'no path twice');
    for (const file of files) {
      assert.doesNotMatch(file.text, /\{\{/, `${file.path}: placeholders filled`);
      assert.doesNotMatch(file.text, /лорбук|lorebook/i, `${file.path}: no lorebooks`);
    }
    assert.ok(files.some(file => file.skill && file.path.endsWith('anketa/SKILL.md')));
  }
  const generic = buildSetFiles(sources(), PROFILES.generic);
  const back = parseSet(serializeSet(generic));
  assert.deepEqual(back.map(file => file.path), generic.map(file => file.path));
  assert.deepEqual(back.map(file => file.text.trim()), generic.map(file => file.text.trim()));
  assert.ok(generic.every(file => !file.path.startsWith('/') && !file.path.includes('..')));
});

test('a set with a path that leaves the folder is refused file by file', () => {
  const text = '=== ФАЙЛ: ../вне.md ===\nx\n=== ФАЙЛ: /абс.md ===\nx\n=== ФАЙЛ: C:/абс.md ===\nx\n=== ФАЙЛ: а/б.md ===\nтекст\n';
  assert.deepEqual(parseSet(text).map(file => file.path), ['а/б.md']);
});

test('the file of the set in assets/ is the one the sources give now (run: node tools/build-set.mjs)', () => {
  const asset = readFileSync(new URL('../assets/Закулисье-набор.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(asset, serializeSet(buildSetFiles(sources(), PROFILES.generic)).replace(/\r\n/g, '\n'));
});
