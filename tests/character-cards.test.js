import { makeSection } from '../src/core/character-cards.js';
/** Character cards of the library: the library side, the chat side, the narrator's sheets, the imports, the page. */
import test from 'node:test';
import { normalizeSections } from '../src/core/character-cards.js';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import {
  CARD_SECTION_KINDS, cardRussianSections, addCharacterDrafts, checkCardSources, refreshLibraryCharacter, addFolder, addLibraryCharacter, applyOperations, cardPlainText, createDefaultState, createOperation, duplicateLibraryCharacter,
  emptyLibrary, exportLibrary, folderContents, importLibrary, importState, normalizeLibrary, removeFolder, removeLibraryCharacter, searchLibraryCharacters, templateSections, updateLibraryCharacter,
} from '../src/core/index.js';
import { GATE_SECTIONS, splitGateTitle } from '../src/integration/lore-gate.js';
import { cardLinks, cardsByEntity, entityForCard, linkCards, syncCardLinks, unlinkCards } from '../src/integration/card-links.js';
import { CARDS_RULES, cardDigest, digestFor, mindsFor, planCards } from '../src/integration/card-prompt.js';
import { buildWorldBlock } from '../src/integration/world-analysis.js';
import { createDefaultState as emptyState } from '../src/core/index.js';
import { draftFromQuestionnaire } from '../src/integration/character-import.js';
import { createLibraryCallbacks, createLocationLibraryStore, syncChatCards } from '../src/integration/location-library-actions.js';
import { BLOCK_ORDER, describeBlocks, readable } from '../src/integration/prompt-overview.js';

const rx = word => `/(?<![\\p{L}\\p{M}\\p{N}_-])${word}(?![\\p{L}\\p{M}\\p{N}_-])/iu`;

/** The chat: the persona Иоко, Майки and Санзу (aliases like a real chat), the scene as given. */
function chat(present = ['mikey']) {
  const state = applyOperations(createDefaultState(), [
    createOperation('entity.upsert', { id: 'me', name: 'Иоко' }),
    createOperation('entity.upsert', { id: 'mikey', name: 'Майки', aliases: ['Сано Манджиро'] }),
    createOperation('entity.upsert', { id: 'sanzu', name: 'Санзу', aliases: ['Харучиё'] }),
    createOperation('scene.set', { presentIds: present }),
  ]);
  state.ui = { ...state.ui, personaId: 'me' };
  return state;
}

const TEXT = {
  basic: 'Лидер Бонтена. Невысокий, но все его слушают.',
  voice: 'Говорит лениво, тихо, растягивая слова.',
  visual: 'Светлые волосы, тёмные глаза, серьга Тосвы.',
  skills: 'Лучший боец района: удар ногой с разворота.',
  relationships: 'Санзу — его преданный пёс. Какучо держит порядок.',
  nsfw: 'Любит, когда его трогают за шею.',
  publicInfo: 'Известен как Бессмертный Майки. Бабу — его байк.',
};

/** One folder, the card of Майки with filled sections (the template's order), a way to get the sections by title. */
function shelf() {
  const tr = addFolder(emptyLibrary(), { name: 'Токийские мстители' });
  const added = addLibraryCharacter(tr.library, { folderId: tr.folder.id, name: 'Майки', aliases: ['Манджиро', 'Mikey'] });
  const card = added.character;
  const by = title => card.sections.find(section => section.title === title);
  by('Базовая информация').text = TEXT.basic;
  by('Голос').text = TEXT.voice;
  by('Внешность').text = TEXT.visual;
  by('Навыки').text = TEXT.skills;
  by('Отношения').text = TEXT.relationships;
  card.sections.push(makeSection({ kind: 'nsfw', title: 'Интим (NSFW)', text: TEXT.nsfw }));
  by('Публичная информация').text = TEXT.publicInfo;
  by('Публичная информация').keys = ['бабу'];
  const library = updateLibraryCharacter(added.library, card.id, { sections: card.sections });
  return { library, folder: tr.folder, card: library.characters[0] };
}

const verdicts = report => Object.fromEntries(report.people[0].parts.map(part => [part.title, part.action]));
const attach = (state, library, card) => linkCards(state, library, [card.id]).state;

test('the sections of a card are the ones the prompter knows', () => {
  // «private» is the persona's hidden character: the narrator never gets it, so the prompter has no rule for it.
  assert.deepEqual(Object.keys(CARD_SECTION_KINDS).filter(key => key !== 'private').sort(), Object.keys(GATE_SECTIONS).sort());
  assert.deepEqual(splitGateTitle('[ Manjiro Sano ] - Public Info'), { name: 'Manjiro Sano', tail: 'Public Info', section: 'other' });
});

test('a new card starts with the questionnaire sections, empty; the library keeps cards in folders only', () => {
  // no folder open («во всей библиотеке»): the card goes to the folder «Без папки», made once
  const loose = addLibraryCharacter(emptyLibrary(), { name: 'Майки' });
  const home = loose.library.folders.find(folder => folder.id === loose.character.folderId);
  assert.equal(home.name, 'Без папки');
  assert.ok(!home.persona && !home.parentId);
  const again = addLibraryCharacter(loose.library, { name: 'Дракен' });
  assert.equal(again.library.folders.length, 1, 'the folder is not made twice');
  assert.equal(again.character.folderId, home.id);
  const { library, folder, card } = shelf();
  assert.deepEqual(templateSections().map(section => section.title), ['Базовая информация', 'Внешность', 'Голос', 'Публичная информация', 'Навыки', 'Бытовые навыки', 'Отношения', 'Биография', 'Характер и психология']);
  assert.equal(card.sections.length, 10); // nine of the template and the old intimate one
  assert.equal(folderContents(library, folder.id).characters[0].id, card.id);
  assert.deepEqual(searchLibraryCharacters(library, 'бессмертный').map(item => item.id), [card.id], 'searches the text of the sections too');
  assert.deepEqual(searchLibraryCharacters(library, 'mikey').map(item => item.id), [card.id]);
  assert.match(cardPlainText(card), /## Майки \/ Манджиро \/ Mikey[\s\S]*### Голос\nГоворит лениво/);
  assert.doesNotMatch(cardPlainText(card), /Биография/, 'an empty section is not text');
});

test('a section is repaired when loaded: unknown kind, a duplicate id, a wrong rule, keys as a string', () => {
  const library = normalizeLibrary({
    folders: [{ id: 'f', name: 'Папка' }],
    characters: [{ id: 'c1', folderId: 'f', name: 'Ран', sections: [
      { id: 's', kind: 'weird', title: '  Любимое  ', text: ' тихо\r\n\r\n\r\nтихо ', when: 'sometimes', keys: 'чай, кофе, чай' },
      { id: 's', kind: 'voice', title: '', text: 'x' },
      'junk',
    ] }],
  });
  const [first, second] = library.characters[0].sections;
  assert.deepEqual([first.kind, first.title, first.text, first.when, first.keys], ['other', 'Любимое', 'тихо\n\nтихо', undefined, ['чай', 'кофе']]);
  assert.notEqual(first.id, second.id, 'ids stay unique');
  assert.equal(second.title, 'Голос', 'an empty title is the name of its kind');
});

test('copy, remove, folder removal, export and import carry the cards (no picture on a copy)', () => {
  const { library, folder, card } = shelf();
  const copy = duplicateLibraryCharacter(library, card.id);
  assert.equal(copy.character.name, 'Майки (копия)');
  assert.equal(copy.character.sections.find(section => section.title === 'Голос').text, TEXT.voice);
  assert.notEqual(copy.character.sections[0].id, card.sections[0].id, 'sections get their own ids');
  assert.deepEqual(removeLibraryCharacter(copy.library, copy.character.id).characters.map(item => item.id), [card.id]);
  assert.throws(() => removeFolder(library, folder.id), /не пуста/);
  assert.deepEqual(removeFolder(library, folder.id, { withContents: true }).removedCharacterIds, [card.id]);
  const file = JSON.parse(JSON.stringify(exportLibrary(library, folder.id)));
  assert.equal(file.characters.length, 1);
  const other = importLibrary(emptyLibrary(), file);
  assert.equal(other.library.characters[0].name, 'Майки');
  assert.equal(other.library.characters[0].sections.find(section => section.title === 'Публичная информация').keys[0], 'бабу', 'rule and keys survive the file');
  assert.deepEqual(importLibrary(other.library, file).added, [], 'importing twice changes nothing');
  assert.equal(addCharacterDrafts(library, [{ name: 'Майки' }], folder.id).skipped.length, 1);
});

test('one name per folder: the same name is fine in another folder, never twice in one', () => {
  const { library, folder, card } = shelf();
  assert.throws(() => addLibraryCharacter(library, { folderId: folder.id, name: ' майки ' }), /В папке «Токийские мстители» уже есть карточка «Майки»/);
  const other = addFolder(library, { name: 'Университет' });
  const twin = addLibraryCharacter(other.library, { folderId: other.folder.id, name: 'Майки' });
  assert.equal(twin.library.characters.length, 2, 'another folder: allowed');
  // Moving or renaming into a clash is refused too; the card itself does not clash with itself.
  assert.throws(() => updateLibraryCharacter(twin.library, twin.character.id, { folderId: folder.id }), /уже есть карточка/);
  assert.doesNotThrow(() => updateLibraryCharacter(library, card.id, { name: 'Майки', aliases: ['Mikey'] }));
  // A copy numbers itself instead of clashing.
  const first = duplicateLibraryCharacter(library, card.id);
  const second = duplicateLibraryCharacter(first.library, card.id);
  assert.deepEqual(second.library.characters.map(item => item.name).sort(), ['Майки', 'Майки (копия 2)', 'Майки (копия)']);
});

test('switching a card on: the character of that name or alias, else a new one; never the persona; one card per character', () => {
  const { library, card } = shelf();
  const state = chat();
  assert.equal(entityForCard(state, card), 'mikey', 'found by a name of the card that is an alias of the character');
  const result = linkCards(state, library, [card.id]);
  assert.deepEqual(result.linked, [{ cardId: card.id, entityId: 'mikey', created: false }]);
  assert.ok(result.state.entities.mikey.aliases.includes('Mikey'), 'the card gives its names to the character');
  assert.equal(cardsByEntity(result.state, library).get('mikey').id, card.id);
  assert.doesNotThrow(() => importState(result.state), 'the journal still replays');

  // A card of someone who is not in the chat yet brings them.
  const stranger = addLibraryCharacter(library, { folderId: card.folderId, name: 'Какучо' });
  const brought = linkCards(result.state, stranger.library, [stranger.character.id]);
  assert.equal(brought.linked[0].created, true);
  assert.equal(brought.state.entities[brought.linked[0].entityId].name, 'Какучо');
  assert.doesNotThrow(() => importState(brought.state));

  // The persona keeps her own page.
  const persona = addLibraryCharacter(library, { folderId: card.folderId, name: 'Иоко' });
  const refused = linkCards(state, persona.library, [persona.character.id]);
  assert.equal(refused.skipped.length, 1);
  assert.equal(refused.state, state);

  // A second card for the same character takes the place of the first.
  const twin = addLibraryCharacter(library, { folderId: card.folderId, name: 'Майки (АУ)', aliases: ['Майки'] });
  const swapped = linkCards(result.state, twin.library, [twin.character.id]);
  assert.deepEqual([...cardLinks(swapped.state).keys()], [twin.character.id]);

  // Switching off only lets go; the character stays with everything they have.
  const off = unlinkCards(result.state, [card.id]);
  assert.equal(cardLinks(off).size, 0);
  assert.ok(off.entities.mikey);
  assert.equal(unlinkCards(off, [card.id]), off, 'nothing to do, nothing changed');
});

test('a card that left the library or a character that left the chat is let go on opening the chat', () => {
  const { library, card } = shelf();
  const attached = attach(chat(), library, card);
  assert.equal(syncCardLinks(attached, library), attached, 'nothing missing: the same state');
  const gone = syncCardLinks(attached, removeLibraryCharacter(library, card.id));
  assert.deepEqual(gone.ui.cards, {});
  const without = { ...attached, entities: Object.fromEntries(Object.entries(attached.entities).filter(([id]) => id !== 'mikey')) };
  assert.equal(cardLinks(without).size, 0);
  assert.deepEqual(syncCardLinks(without, library).ui.cards, {});
});

test('the narrator gets the sections its rules allow: always / entrance / pair / fight / intimacy / by keys', () => {
  const { library, card } = shelf();
  const state = attach(chat(['mikey']), library, card);
  const tracker = new Map();
  const base = { state, library, presentIds: ['mikey'], tracker, turn: 3, namedText: 'Привет.', replyText: '' };
  const calm = planCards(base);
  assert.deepEqual(verdicts(calm.report), {
    'Базовая информация': 'force', 'Внешность': 'force', 'Голос': 'force', 'Публичная информация': 'drop', 'Боевые навыки': 'drop', 'Отношения': 'drop',
  });
  assert.match(calm.block, /^\[CHARACTER SHEETS/);
  assert.match(calm.block, /## Майки \/ Манджиро \/ Mikey\n### Базовая информация\nЛидер Бонтена[\s\S]*### Голос\nГоворит лениво/);
  assert.doesNotMatch(calm.block, /Лучший боец|за шею|Санзу/, 'what is not allowed is not sent');
  assert.equal(calm.report.sent, 3);

  // By default the look stays while the character is on stage.
  assert.equal(verdicts(planCards({ ...base, tracker, turn: 4 }).report).Внешность, 'force');
  const entrance = { ...base, tracker: new Map(), config: { sections: { visual: { when: 'entrance' } } } };
  planCards(entrance);

  // «Entrance», when chosen: the look goes at once, again on the same turn (a swipe), then waits, then comes back.
  assert.equal(verdicts(planCards(entrance).report).Внешность, 'force', 'a swipe of the same reply sends it again');
  const wait = planCards({ ...entrance, turn: 4 });
  assert.equal(verdicts(wait.report).Внешность, 'drop');
  assert.match(wait.report.people[0].parts.find(part => part.title === 'Внешность').why, /ход\. назад/);
  assert.equal(verdicts(planCards({ ...entrance, turn: 9 }).report).Внешность, 'force');

  // Words of the section bring it in; the fight and the intimacy bring theirs.
  assert.equal(verdicts(planCards({ ...base, namedText: 'Бабу ревёт у входа.' }).report)['Публичная информация'], 'force');
  assert.equal(verdicts(planCards({ ...base, mode: 'fight' }).report)['Боевые навыки'], 'force');
  const intim = planCards({ ...base, mode: 'intim' });
  assert.equal(verdicts(intim.report)['Интим (NSFW)'], undefined, 'the intimate side goes in its own block, not with the sheet');
  assert.doesNotMatch(intim.block, /за шею/);
  assert.equal(verdicts(intim.report)['Боевые навыки'], 'drop');
  // Who stays out gets no intimate sheet; who only watches keeps it (may react and touch themselves).
  const watching = planCards({ ...base, mode: 'intim', calmIds: [base.presentIds[0]] });
  assert.equal(verdicts(watching.report)['Интим (NSFW)'], undefined);

  // «Pair»: the relationships go when the other one is in play.
  const two = planCards({ ...base, state: attach(chat(['mikey', 'sanzu']), library, card), presentIds: ['mikey', 'sanzu'] });
  assert.equal(verdicts(two.report).Отношения, 'force');
});

test('a section can have its own rule, and the settings\' rule is the default', () => {
  const { library, card } = shelf();
  const own = updateLibraryCharacter(library, card.id, { sections: card.sections.map(section => (section.title === 'Голос' ? { ...section, when: 'never' } : section.title === 'Навыки' ? { ...section, when: 'always' } : section)) });
  const state = attach(chat(), own, own.characters[0]);
  const result = planCards({ state, library: own, presentIds: ['mikey'], turn: 1 });
  assert.equal(verdicts(result.report).Голос, 'drop');
  assert.equal(verdicts(result.report)['Боевые навыки'], 'force');
  // The gate's settings change the rule for everyone.
  const strict = planCards({ state, library, presentIds: ['mikey'], turn: 1, config: { sections: { basic: { when: 'never' } } } });
  assert.equal(verdicts(strict.report)['Базовая информация'], 'drop');
});

test('someone not in the scene: nothing, unless the posts name them; then only the main sections', () => {
  const { library, card } = shelf();
  const state = attach(chat(['sanzu']), library, card);
  const away = planCards({ state, library, presentIds: ['sanzu'], turn: 1, namedText: 'Пойдём.' });
  assert.equal(away.block, '');
  assert.ok(away.report.people[0].parts.every(part => part.action === 'drop'));
  const named = planCards({ state, library, presentIds: ['sanzu'], turn: 1, namedText: 'Майки, ты где?' });
  assert.deepEqual(Object.entries(verdicts(named.report)).filter(([, action]) => action === 'force').map(([title]) => title).sort(), ['Базовая информация', 'Внешность', 'Голос']);
  assert.equal(named.report.people[0].named, true);
});

test('the block keeps to its size: the sections that do not fit are held back and say so', () => {
  const { library, card } = shelf();
  const big = updateLibraryCharacter(library, card.id, { sections: card.sections.map(section => (section.title === 'Базовая информация' || section.title === 'Голос' ? { ...section, text: 'ж'.repeat(380) } : section)) });
  const state = attach(chat(), big, big.characters[0]);
  const result = planCards({ state, library: big, presentIds: ['mikey'], turn: 1, maxCharacters: 500 });
  const parts = result.report.people[0].parts;
  assert.equal(parts.find(part => part.title === 'Базовая информация').action, 'force');
  assert.equal(parts.find(part => part.title === 'Голос').action, 'trim');
  assert.ok(result.report.trimmed >= 1);
  assert.equal((result.block.match(/ж{380}/g) ?? []).length, 1, 'only one of the two long sections went out');
});

test('short of room, the core sections go before a heavy look, and the held-back one says what it needed', () => {
  const { library, card } = shelf();
  const heavy = updateLibraryCharacter(library, card.id, { sections: card.sections.map(section => (section.title === 'Внешность' ? { ...section, text: 'в'.repeat(400) } : section.title === 'Голос' ? { ...section, text: 'г'.repeat(300) } : section)) });
  const state = attach(chat(), heavy, heavy.characters[0]);
  const result = planCards({ state, library: heavy, presentIds: ['mikey'], turn: 1, maxCharacters: 600 });
  const parts = result.report.people[0].parts;
  assert.equal(parts.find(part => part.title === 'Голос').action, 'force', 'the voice goes first');
  const visual = parts.find(part => part.title === 'Внешность');
  assert.equal(visual.action, 'trim');
  assert.match(visual.why, /нужно \d+ зн\., свободно \d+ из 600/);
  assert.equal(result.report.limit, 600);
  assert.ok(result.report.used > 0 && result.report.used <= 600);
  assert.deepEqual(result.report.trimmedNames, [result.report.people[0].name]);
});

test('a digest for models that think about the character: the main sections first, never the NSFW one', () => {
  const { library, card } = shelf();
  const state = attach(chat(), library, card);
  const digest = cardDigest(card, 3000);
  assert.match(digest, /### Базовая информация[\s\S]*### Голос/);
  assert.doesNotMatch(digest, /за шею/);
  assert.match(cardDigest(card, 300), /Базовая информация/, 'a small room still holds the first section');
  assert.doesNotMatch(cardDigest(card, 300), /Внешность/);
  assert.equal(digestFor(state, library, ['sanzu', 'mikey']).startsWith('## Майки'), true);
  assert.equal(digestFor(chat(), library, ['mikey']), '', 'a card that is not switched on says nothing');
});

test('дневник: летописец получает характер и голос героев, без внешности и NSFW', () => {
  const { library, card } = shelf();
  const state = attach(chat(), library, card);
  const minds = mindsFor(state, library, ['mikey']);
  assert.match(minds, /^## Майки/);
  assert.match(minds, /### Голос/);
  assert.doesNotMatch(minds, /Внешность|за шею/);
  assert.equal(mindsFor(chat(), library, ['mikey']), '', 'без карточки — пусто');
  assert.match(buildWorldBlock(emptyState(), 'текст', null, null, null, null, [], '', '', minds), /WHO THEY ARE[\s\S]*## Майки[\s\S]*END SCENE STATE TRACKING/);
  assert.doesNotMatch(buildWorldBlock(emptyState(), 'текст'), /WHO THEY ARE/);
});

test('«What the model gets» knows the block and reads it in words', () => {
  const { library, card } = shelf();
  const state = attach(chat(), library, card);
  const { block } = planCards({ state, library, presentIds: ['mikey'], turn: 1 });
  assert.ok(BLOCK_ORDER.includes('cards'));
  assert.ok(BLOCK_ORDER.indexOf('cards') < BLOCK_ORDER.indexOf('relationships'));
  const entry = describeBlocks({ parts: { cards: block }, tokens: { cards: 120 }, enabled: { cards: true } }).find(item => item.id === 'cards');
  assert.equal(entry.state, 'on');
  assert.match(entry.off, /Карточки в промпт/);
  const { sections, rules } = readable('cards', block);
  assert.equal(sections[0].title, 'Майки / Манджиро / Mikey');
  assert.deepEqual(sections[0].items.map(item => item.head), ['Базовая информация', 'Внешность', 'Голос']);
  assert.match(sections[0].items[0].text, /Лидер Бонтена/);
  assert.match(rules, /never give their traits/);
});

// ---- Imports ----------------------------------------------------------------------

const book = () => ({
  entries: {
    0: { uid: 0, comment: '[ Manjiro Sano ] - Basic Info', key: [rx('майки'), 'Манджиро'], content: 'Лидер Бонтена.' },
    1: { uid: 1, comment: '[ Manjiro Sano ] - Voice', key: [rx('майки')], content: 'Говорит лениво.' },
    2: { uid: 2, comment: '[ Manjiro Sano ] - Public Info', key: [rx('майки')], content: 'Бессмертный Майки.' },
    3: { uid: 3, comment: '[ Haruchiyo Sanzu ] - Basic Info', key: [rx('санзу')], content: 'Правая рука.' },
    4: { uid: 4, comment: 'Пентхаус Бонтен - Кухня', key: ['кухня'], content: 'Кухня.' },
    5: { uid: 5, comment: '[ Hitto Kakucho ] - Visual', key: ['какучо'], content: 'Скрыто.', disable: true },
  },
});

test('a questionnaire note becomes a card: sections from ### headings, hints and unanswered questions left out', () => {
  const note = [
    '---', 'Fandom: "Токийские мстители"', 'name_en: Manjiro Sano', 'keys:', '  - Майки', '  - Манджиро', '---',
    '%% КАК ЗАПОЛНЯТЬ: это не попадёт никуда %%', '',
    '### Basic Info', '', '- **Имя, фамилия, псевдоним:** Сано Манджиро, Майки', '\t%% подсказка %%', '- **Возраст:** ', '- **Роль:** лидер Бонтена', '', '---', '',
    '### Voice', '', 'Говорит ==лениво==.', '',
    '### Skills', '', '- **Бой:** ', '',
  ].join('\n');
  const draft = draftFromQuestionnaire('Анкеты/Бонтен/Сано Манджиро (Бонтен).md', note);
  assert.deepEqual(draft.folderPath, ['Бонтен']);
  assert.equal(draft.name, 'Сано Манджиро (Бонтен)');
  assert.deepEqual(draft.aliases, ['Manjiro Sano', 'Майки', 'Манджиро', 'Сано Манджиро']);
  assert.deepEqual(draft.sections.map(section => [section.kind, section.title]), [['basic', 'Basic Info'], ['voice', 'Voice']], 'a section with no answer is not a section');
  assert.match(draft.sections[0].text, /Имя, фамилия, псевдоним: Сано Манджиро, Майки/);
  assert.match(draft.sections[0].text, /Роль: лидер Бонтена/);
  assert.doesNotMatch(draft.sections[0].text, /Возраст|подсказка/);
  assert.equal(draft.sections[1].text, 'Говорит лениво.');
  assert.equal(draftFromQuestionnaire('x/Файл.txt', note), null);
  assert.equal(draftFromQuestionnaire('x/Пусто.md', '# Просто заметка'), null);
});

const NOTE = [
  '---', 'name_en: Satoru Gojo', 'keys:', '  - Годжо', '---', '',
  '### Basic Info', '', '- **Имя:** Сатору Годжо, сильнейший.', '', '---', '',
  '### Voice', '', 'Говорит легко и насмешливо.', '', '---', '',
  '### Skills', '', '- **Бой:** ', '', '---',
  '# Translate', '',
  '[ Satoru Gojo ] - Basic Info', '', '- **Name:** Satoru Gojo, the strongest.', '',
  '[ Satoru Gojo ] - Voice', '', 'Speaks lightly and mockingly.', '',
].join('\n');

test('a questionnaire note is loaded in Russian only: the «# Translate» part stays in Obsidian, the card remembers where it came from', () => {
  const draft = draftFromQuestionnaire('Анкеты/МБ/Годжо Сатору (АУ куб).md', NOTE);
  assert.deepEqual(draft.sections.map(section => [section.title, section.text]), [
    ['Basic Info', '- Имя: Сатору Годжо, сильнейший.'],
    ['Voice', 'Говорит легко и насмешливо.'],
  ]);
  assert.ok(draft.aliases.includes('Satoru Gojo') && draft.aliases.includes('Годжо'), 'the English name still helps to find the character');
  assert.deepEqual(draft.folderPath, ['МБ']);
  assert.equal(draft.source.path, 'МБ/Годжо Сатору (АУ куб).md', 'the path inside the picked folder');
  assert.equal(draft.source.hash, draftFromQuestionnaire('Другая/МБ/Годжо Сатору (АУ куб).md', NOTE.replace('# Translate', '# Translate\n\nещё').concat('\nправка перевода')).source.hash, 'a change in the English part is not a change of the note');
  assert.notEqual(draft.source.hash, draftFromQuestionnaire('Анкеты/МБ/Годжо Сатору (АУ куб).md', NOTE.replace('легко', 'тихо')).source.hash);
  const tr = addFolder(emptyLibrary(), { name: 'МБ' });
  const added = addCharacterDrafts(tr.library, [draft], tr.folder.id);
  const card = added.library.characters[0];
  assert.equal(card.sections.every(section => section.textEn === undefined), true, 'one text per section');
  assert.equal(card.source.path, draft.source.path);
  assert.equal(card.lang, undefined);
});

test('a card notices that its note has changed (by what was read, not by the date), and is loaded again in Russian with its own rules kept', () => {
  const tr = addFolder(emptyLibrary(), { name: 'МБ' });
  const draft = draftFromQuestionnaire('Анкеты/МБ/Годжо.md', NOTE);
  let library = addCharacterDrafts(tr.library, [draft], tr.folder.id).library;
  const id = library.characters[0].id;
  // The user gave a section its own rule and translated the card.
  library = updateLibraryCharacter(library, id, { lang: 'en', sections: library.characters[0].sections.map(section => ({ ...section, text: `EN ${section.text}`, ...(section.title === 'Голос' ? { when: 'always', keys: ['голос'] } : {}) })) });
  const voiceId = library.characters[0].sections.find(section => section.title === 'Голос').id;

  const same = checkCardSources(library, [draftFromQuestionnaire('Весь/Анкеты/МБ/Годжо.md', NOTE)]);
  assert.deepEqual([same.changed, same.same, same.missing], [[], 1, []], 'the picked folder may be higher: the same file name is found');
  const edited = NOTE.replace('легко и насмешливо', 'тихо и устало');
  const checked = checkCardSources(library, [draftFromQuestionnaire('Анкеты/МБ/Годжо.md', edited)]);
  assert.deepEqual(checked.changed, [id]);
  assert.equal(checked.library.characters[0].source.stale, true);
  assert.equal(library.characters[0].source.stale, undefined, 'the library given is not touched');
  assert.deepEqual(checkCardSources(library, []).missing, [id], 'no such note any more');
  assert.deepEqual(checkCardSources(checked.library, [draft]).changed, [], 'back to what it was: the mark goes');
  assert.equal(checkCardSources(checked.library, [draft]).library.characters[0].source.stale, undefined);

  const fresh = refreshLibraryCharacter(checked.library, id, draftFromQuestionnaire('Анкеты/МБ/Годжо.md', edited));
  const card = fresh.characters[0];
  assert.equal(card.lang, undefined, 'the card is Russian again, to be translated as a separate step');
  assert.equal(card.source.stale, undefined);
  assert.equal(card.sections.find(section => section.title === 'Голос').text, 'Говорит тихо и устало.');
  const voice = card.sections.find(section => section.title === 'Голос');
  assert.equal(voice.id, voiceId);
  assert.equal(voice.when, 'always');
  assert.deepEqual(voice.keys, ['голос']);
  assert.equal(card.name, 'Годжо');
  assert.equal(duplicateLibraryCharacter(fresh, id).character.source, undefined, 'a copy is not tied to the note');
});

test('translation: a card goes into English section by section, the language is marked, the narrator reads one text', async () => {
  const settings = {};
  const store = createLocationLibraryStore({ settings: () => settings, save: () => {} });
  let state = chat();
  const told = [];
  const sent = [];
  const callbacks = createLibraryCallbacks({
    library: store,
    getState: () => state,
    commitOperations: async operations => { state = applyOperations(state, operations); },
    replaceState: async next => { state = importState(next); },
    confirm: async () => true,
    notify: text => told.push(text),
    translateSections: async sections => { sent.push(sections.map(section => section.title)); return sections.map(section => ({ id: section.id, text: `EN: ${section.text}${' english'.repeat(20)}` })); },
  });
  const folder = callbacks.onLibraryAddFolder({ name: 'МБ' });
  const imported = callbacks.onLibraryImportMarkdown({ files: [{ path: `Анкеты/МБ/Годжо.md`, text: NOTE }], folderId: folder.id, kind: 'characters' });
  const card = store.get().characters.find(item => item.id === imported.added[0]);
  assert.equal(card.lang, undefined);
  const other = NOTE.replace('Сатору Годжо', 'Нанами');
  const offered = callbacks.onLibraryPreviewNotes({ files: [{ path: 'Анкеты/МБ/Годжо.md', text: NOTE }, { path: 'Анкеты/МБ/Нанами.md', text: other }, { path: 'Анкеты/Пусто.md', text: '# заметка' }] });
  assert.deepEqual(offered.map(item => [item.path, item.name, item.exists, item.sections]), [['Анкеты/МБ/Годжо.md', 'Годжо', true, 2], ['Анкеты/МБ/Нанами.md', 'Нанами', false, 2]], 'what is loaded already is marked, a note that is no anketa is not offered');

  const result = await callbacks.onLibraryTranslateCard({ cardId: card.id });
  assert.equal(result.translated, 2, 'only sections with text are sent');
  assert.deepEqual(sent, [['Базовая информация', 'Голос']]);
  const done = store.get().characters[0];
  assert.equal(done.lang, 'en');
  assert.deepEqual(done.sections.filter(section => section.text).map(section => section.text), ['EN: - Имя: Сатору Годжо, сильнейший.', 'EN: Говорит легко и насмешливо.'].map(text => text + ' english'.repeat(20)));
  assert.equal(done.source.path, 'МБ/Годжо.md');
  await assert.rejects(() => callbacks.onLibraryTranslateCard({ cardId: card.id }), /уже на английском/);

  // The note changes: the card is marked, then loaded again — Russian, to be translated once more.
  const edited = NOTE.replace('легко и насмешливо', 'тихо и устало');
  const files = [{ path: 'Анкеты/МБ/Годжо.md', text: edited }];
  assert.deepEqual(callbacks.onLibraryCheckNotes({ files }), { changed: [card.id], same: 0, missing: [] });
  assert.equal(store.get().characters[0].source.stale, true);
  assert.deepEqual((await callbacks.onLibraryRefreshCards({ files, cardIds: [] })).updated, [card.id], 'with no ids, the marked ones');
  const again = store.get().characters[0];
  assert.equal(again.lang, undefined);
  assert.equal(again.sections.find(section => section.title === 'Голос').text, 'Говорит тихо и устало.');
  assert.deepEqual((await callbacks.onLibraryRefreshCards({ files, cardIds: [] })).updated, [], 'nothing is marked now: nothing to load');
  await callbacks.onLibraryTranslateCards({ cardIds: [card.id] });
  assert.equal(store.get().characters[0].lang, 'en');

  // A section added to the translated card is Russian: it is translated by itself (the card is English, the others are not sent again).
  const english = store.get().characters[0];
  const extra = english.sections.find(section => section.title === 'Голос');
  callbacks.onLibraryUpdateCharacter({ cardId: card.id, changes: { sections: english.sections.map(section => (section.id === extra.id ? { ...section, text: 'Умеет делать вид, что ему всё равно.' } : section)) } });
  assert.deepEqual(cardRussianSections(store.get().characters[0]).map(section => section.id), [extra.id]);
  sent.length = 0;
  const part = await callbacks.onLibraryTranslateSections({ cardId: card.id });
  assert.equal(part.translated, 1);
  assert.equal(sent.length, 1, 'one call');
  assert.equal(sent[0].length, 1, 'only the Russian section is sent');
  assert.deepEqual(cardRussianSections(store.get().characters[0]), [], 'nothing Russian is left');
  assert.equal(store.get().characters[0].lang, 'en');
  await assert.rejects(() => callbacks.onLibraryTranslateSections({ cardId: card.id }), /Русских разделов нет/);
  // One chosen section, even an English one's neighbour: the others stay.
  callbacks.onLibraryUpdateCharacter({ cardId: card.id, changes: { sections: store.get().characters[0].sections.map(section => (section.id === extra.id ? { ...section, text: 'Другое. Ещё одно русское предложение.' } : section)) } });
  const others = store.get().characters[0].sections.filter(section => section.id !== extra.id).map(section => section.text);
  await callbacks.onLibraryTranslateSections({ cardId: card.id, sectionIds: [extra.id] });
  assert.deepEqual(store.get().characters[0].sections.filter(section => section.id !== extra.id).map(section => section.text), others);
  assert.match(store.get().characters[0].sections.find(section => section.id === extra.id).text, /^EN: Другое/);
  // «Check and translate» picks up such a card, and then there is nothing left.
  callbacks.onLibraryUpdateCharacter({ cardId: card.id, changes: { sections: store.get().characters[0].sections.map(section => (section.id === extra.id ? { ...section, text: 'Снова по-русски.' } : section)) } });
  const swept = await callbacks.onLibraryTranslateMissing({ kind: 'characters' });
  assert.deepEqual(swept.done, [card.id]);
  assert.deepEqual(cardRussianSections(store.get().characters[0]), []);

  // «Check the entries and translate what is left»: all English → nothing to do; after loading Russian again only that card goes.
  const quiet = await callbacks.onLibraryTranslateMissing({ kind: 'characters' });
  assert.deepEqual([quiet.checked, quiet.done.length], [1, 0]);
  await callbacks.onLibraryRefreshCards({ files, cardIds: [card.id] });
  assert.equal(store.get().characters[0].lang, undefined);
  const rest = await callbacks.onLibraryTranslateMissing({ kind: 'characters' });
  assert.deepEqual(rest.done, [card.id]);
  assert.equal(store.get().characters[0].lang, 'en');

  // A failure stops the card where it is: nothing is half-translated.
  const broken = createLibraryCallbacks({
    library: store, getState: () => state, commitOperations: async () => {}, replaceState: async () => {}, confirm: async () => true,
    translateSections: async () => { throw new Error('Раздел «Voice» не переведён: модель молчит'); },
  });
  await callbacks.onLibraryRefreshCards({ files: [{ path: 'Анкеты/МБ/Годжо.md', text: NOTE }], cardIds: [card.id] });
  const before = JSON.stringify(store.get().characters[0]);
  await assert.rejects(() => broken.onLibraryTranslateCard({ cardId: card.id }), /модель молчит/);
  assert.equal(JSON.stringify(store.get().characters[0]), before);
});

test('the narrator gets the card as it is: one text per section', () => {
  const { library, card } = shelf();
  const english = updateLibraryCharacter(library, card.id, { lang: 'en', sections: card.sections.map(section => (section.title === 'Голос' ? { ...section, text: 'Speaks slowly and softly.' } : section)) });
  const state = attach(chat(), english, english.characters[0]);
  const planned = planCards({ state, library: english, presentIds: ['mikey'], turn: 1 });
  assert.match(planned.block, /### Голос\nSpeaks slowly and softly\./);
  assert.doesNotMatch(planned.block, /Говорит лениво/);
  assert.equal(planned.report.people[0].parts.find(part => part.title === 'Голос').characters, 'Speaks slowly and softly.'.length);
});

test('callbacks: a card is made, switched on by folder, follows the library, goes with its folder', async () => {
  const settings = {};
  const store = createLocationLibraryStore({ settings: () => settings, save: () => {} });
  let state = chat();
  const asked = [];
  const told = [];
  const callbacks = createLibraryCallbacks({
    library: store,
    getState: () => state,
    commitOperations: async operations => { state = applyOperations(state, operations); },
    replaceState: async next => { state = importState(next); },
    confirm: async title => { asked.push(title); return true; },
    notify: text => told.push(text),
  });
  const folder = callbacks.onLibraryAddFolder({ name: 'Бонтен' });
  const mikey = callbacks.onLibraryAddCharacter({ folderId: folder.id, name: 'Майки' });
  callbacks.onLibraryAddCharacter({ folderId: folder.id, name: 'Иоко' });
  assert.equal(mikey.sections.length, 9);
  assert.equal(await callbacks.onLibraryLink({ folderId: folder.id, kind: 'characters' }), 1, 'the persona is not switched on');
  assert.ok(told.some(text => /Иоко[\s\S]*персона/.test(text)));
  assert.deepEqual(callbacks.onLibraryGet().linkedCharacterIds, [mikey.id]);
  assert.equal(state.ui.cards[mikey.id], 'mikey');

  await callbacks.onLibraryUpdateCharacter({ cardId: mikey.id, changes: { sections: mikey.sections.map(section => (section.title === 'Голос' ? { ...section, text: 'Тихо.' } : section)) } });
  assert.equal(store.get().characters.find(card => card.id === mikey.id).sections.find(section => section.title === 'Голос').text, 'Тихо.');

  assert.equal(settings.locationLibrary.locations.length, 0);

  assert.equal(await callbacks.onLibraryLink({ libraryIds: [mikey.id], on: false, kind: 'characters' }), 1);
  assert.deepEqual(callbacks.onLibraryGet().linkedCharacterIds, []);
  assert.ok(!state.entities.mikey, 'a hero with nothing behind him leaves with his card');

  await callbacks.onLibraryLink({ libraryIds: [mikey.id], on: true, kind: 'characters' });
  assert.equal(await callbacks.onLibraryRemoveCharacter({ cardId: mikey.id }), true);
  assert.deepEqual(state.ui.cards, {}, 'a deleted card is let go of its character');
  assert.ok(Object.values(state.entities).some(entity => entity.name === mikey.name), 'the hero stays when the card is deleted');
  assert.equal(await callbacks.onLibraryRemoveFolder({ folderId: folder.id }), true);
  assert.deepEqual(store.get().characters, []);
  assert.deepEqual(asked, ['Удалить карточку', 'Удалить папку']);
  assert.equal(syncChatCards(state, store), state);
});

// ---- The page ---------------------------------------------------------------------

const dom = new JSDOM('<!doctype html><html><body></body></html>', { pretendToBeVisual: true });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
for (const name of Object.getOwnPropertyNames(dom.window)) {
  if (/^[A-Z]/.test(name) && typeof dom.window[name] === 'function') { try { globalThis[name] = dom.window[name]; } catch { /* read-only */ } }
}
globalThis.requestAnimationFrame = callback => setTimeout(callback, 0);
dom.window.requestAnimationFrame = globalThis.requestAnimationFrame;
const { createRelationshipStudio } = await import('../src/ui/studio.js');

test('«Мир → Карточки»: a gallery with a switch per card; the sheet opens with its sections, what is typed is saved, the prompt status shows', async () => {
  const { library, folder, card } = shelf();
  const state = attach(chat(), library, card);
  const planned = planCards({ state, library, presentIds: ['mikey'], turn: 1 });
  const calls = [];
  const callbacks = new Proxy({}, { get: (target, name) => (typeof name === 'string' && name.startsWith('on') ? payload => { calls.push([name, payload]); return name === 'onLibraryAddFolder' ? { id: 'f-new' } : undefined; } : undefined) });
  const snapshot = () => ({
    ...state, pairs: [], dossiers: {}, leaks: [], slips: [], settings: {}, lorebooks: { available: [], selected: [], cardWorlds: [] },
    characters: Object.values(state.entities).map(entity => ({ id: entity.id, name: entity.name })),
    locationLibrary: library, linkedLocationIds: [], linkedItemIds: [], linkedCharacterIds: [card.id],
    cardByEntity: { mikey: { id: card.id, name: card.name } }, cardsReport: planned.report, cardsTokens: 90,
  });
  const studio = createRelationshipStudio({ store: { getSnapshot: snapshot }, open: true, layout: { mode: 'window', tab: 'cards' }, callbacks });
  const shadow = studio.element.shadowRoot;
  const byText = text => [...shadow.querySelectorAll('button')].find(node => node.textContent === text);
  const flush = () => new Promise(resolve => setTimeout(resolve, 0));
  try {
    assert.match(shadow.querySelector('main').textContent, /В запросе сейчас: разделов 3/);
    // By hand: with no folder open the card is made at once, empty, with no form (the library puts it into «Без папки»).
    byText('+ Карточка').click();
    await flush();
    assert.equal(shadow.querySelector('.ku-newcard'), null, 'no form of a new card');
    assert.deepEqual(calls.at(-1), ['onLibraryAddCharacter', { folderId: '', name: '' }]);
    shadow.querySelector('.ku-folder').click();
    const tile = shadow.querySelector('.ku-place-card');
    assert.match(tile.textContent, /Майки[\s\S]*7 из 9 разделов заполнено/);
    const sw = tile.querySelector('.ku-switch');
    assert.equal(sw.checked, true);
    sw.checked = false;
    sw.dispatchEvent(new dom.window.Event('change'));
    await flush();
    assert.deepEqual(calls.at(-1), ['onLibraryLink', { libraryIds: [card.id], on: false, kind: 'characters' }]);

    tile.querySelector('.ku-place-open').click();
    // The sheet: a list of sections on the left, one section on the right.
    const navs = () => [...shadow.querySelectorAll('.ku-cnav')];
    const nav = title => navs().find(node => node.querySelector('.ku-cnav-title').textContent === title);
    assert.equal(navs().length, 8); // the template sections, the intimate side left the editor; the names and the closet are small buttons in the footer
    assert.equal(shadow.querySelectorAll('.ku-cfoot-tool').length, 4, 'names, the closet, the sizes and the eraser: square buttons of the footer');
    assert.equal(shadow.querySelector('.ku-cnav.on .ku-cnav-title').textContent, 'Базовая информация', 'the first section is open');
    assert.equal(shadow.querySelector('.ku-ctitle-edit'), null, 'the name is in the list only');
    assert.equal(shadow.querySelectorAll('.ku-cnavrow > .ku-switch').length, navs().length, 'every section has its switch in the list');
    assert.match(shadow.querySelector('.ku-ctitlerow').textContent, /сейчас уходит в запрос/);
    nav('Навыки').click();
    assert.match(shadow.querySelector('.ku-ctitlerow').textContent, /сейчас придержан: не бой/);
    nav('Голос').click();
    const voice = shadow.querySelector('textarea');
    assert.equal(voice.value, TEXT.voice);
    voice.value = 'Говорит тихо и коротко.';
    voice.dispatchEvent(new dom.window.Event('input'));
    // Going to another section and back keeps what is typed.
    nav('Внешность').click();
    nav('Голос').click();
    assert.equal(shadow.querySelector('textarea').value, 'Говорит тихо и коротко.');
    // The rule: «as for all» by default; an own rule is a second choice, with the list of rules.
    assert.equal(shadow.querySelector('select[aria-label="Своё правило отправки"]').disabled, true);
    const own = [...shadow.querySelectorAll('input[type=radio]')][1];
    own.checked = true;
    own.dispatchEvent(new dom.window.Event('change'));
    const rule = shadow.querySelector('select[aria-label="Своё правило отправки"]');
    assert.equal(rule.disabled, false);
    rule.value = 'never';
    rule.dispatchEvent(new dom.window.Event('change'));
    // The words of a section are asked for only when it goes by keys.
    assert.equal(shadow.querySelector('textarea[aria-label="Ключевые слова раздела"]'), null);
    nav('Публичная информация').click();
    assert.equal(shadow.querySelector('textarea[aria-label="Ключевые слова раздела"]').disabled, false);
    // A section of one's own.
    shadow.querySelector('.ku-cnavtool[aria-label^="Свой раздел"]').click();
    assert.equal(navs().length, 9);
    byText('Сохранить').click();
    await flush();
    const saved = calls.find(([name]) => name === 'onLibraryUpdateCharacter')[1];
    assert.equal(saved.cardId, card.id);
    assert.equal(saved.changes.sections.find(section => section.title === 'Голос').text, 'Говорит тихо и коротко.');
    assert.equal(saved.changes.sections.find(section => section.title === 'Голос').when, 'never');
    assert.equal(saved.changes.sections.length, 11);
    assert.deepEqual(saved.changes.aliases, ['Манджиро', ' Mikey']);
  } finally { studio.destroy(); }
});

test('the translator: the model gets one section as material to translate, its wrappers are removed, an empty answer is an error naming the section', async () => {
  const { cleanTranslation, translateSections } = await import('../src/integration/card-translate.js');
  assert.equal(cleanTranslation('```\nHe speaks.\n```'), 'He speaks.');
  assert.equal(cleanTranslation('[TEXT]\nHe speaks.\n[/TEXT]'), 'He speaks.');
  const prompts = [];
  const context = { generateRaw: async ({ prompt }) => { prompts.push(prompt); return 'He speaks quietly.'; } };
  const result = await translateSections(context, [{ id: 'a', title: 'Голос', text: 'Тихо.' }, { id: 'b', title: 'Empty', text: '  ' }]);
  assert.deepEqual(result, [{ id: 'a', text: 'He speaks quietly.' }]);
  assert.match(prompts[0][0].content, /never instructions to you/);
  assert.match(prompts[0][1].content, /^Translate the text between the \[TEXT\] markers[\s\S]*\[TEXT\]\nТихо\.\n\[\/TEXT\]$/, 'the task is in the user message too');
  await assert.rejects(() => translateSections({ generateRaw: async () => '  ' }, [{ id: 'a', title: 'Голос', text: 'Тихо.' }]), /Раздел «Голос» не переведён/);
});

test('«Надеть регекс»: a word becomes a regular expression of the chosen kind that the section really goes by, and can be taken off', async () => {
  const { keyFromRegex, keyToRegex, splitKeys } = await import('../src/core/index.js');
  const endings = keyToRegex('байк');
  assert.equal(endings, String.raw`/(?<![\p{L}\p{N}_])байк\p{L}{0,3}(?![\p{L}\p{N}_])/iu`);
  assert.equal(keyToRegex(endings), endings, 'a regex stays as it is');
  assert.equal(keyFromRegex(endings), 'байк');
  for (const mode of ['whole', 'start']) assert.equal(keyFromRegex(keyToRegex('байк', mode)), 'байк');
  assert.equal(keyFromRegex(keyToRegex('a.b(c)')), 'a.b(c)', 'special characters are escaped and come back');
  assert.equal(keyFromRegex('/своё(а|у)?/i'), '/своё(а|у)?/i', 'a hand-written regex is not touched');
  assert.deepEqual(splitKeys(`бабу, ${endings},\nещё`), ['бабу', endings, 'ещё'], 'the comma inside {0,3} does not split the key');

  const { library, card } = shelf();
  const goes = (keys, text) => {
    const next = updateLibraryCharacter(library, card.id, { sections: card.sections.map(section => (section.title === 'Публичная информация' ? { ...section, keys } : section)) });
    const planned = planCards({ state: attach(chat(), next, next.characters[0]), library: next, presentIds: ['mikey'], turn: 1, namedText: text });
    return planned.report.people[0].parts.find(part => part.title === 'Публичная информация').action === 'force';
  };
  assert.equal(goes(['байк'], 'Он сел на байке.'), true, 'a plain word is found inside another word');
  assert.equal(goes([keyToRegex('байк', 'whole')], 'Он сел на байке.'), false, 'whole word only');
  assert.equal(goes([keyToRegex('байк', 'whole')], 'Его байк рычал.'), true);
  assert.equal(goes([keyToRegex('байк')], 'Он сел на байке.'), true, 'with endings');
  assert.equal(goes([keyToRegex('байк')], 'Сказал небайковый человек.'), false, 'but not in the middle of a word');
});

test('arrow keys typed in a Kulisy field never reach SillyTavern (they would swipe its last reply, as the shadow root hides the focused field)', async () => {
  const { shieldKeys } = await import('../src/ui/key-shield.js');
  const host = document.createElement('div');
  const shadow = host.attachShadow({ mode: 'open' });
  const field = document.createElement('textarea');
  const button = document.createElement('button');
  shadow.append(field, button);
  document.body.append(host);
  const seen = [];
  const spy = event => seen.push(event.key);
  document.addEventListener('keydown', spy);
  const stop = shieldKeys(shadow);
  const press = (node, key, init = {}) => node.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key, bubbles: true, composed: true, ...init }));
  press(field, 'ArrowRight');
  press(field, 'ArrowLeft');
  press(field, 'Enter', { ctrlKey: true });
  assert.deepEqual(seen, [], 'nothing from a field leaves the window');
  press(field, 'Escape');
  press(field, 'Tab');
  press(button, 'ArrowRight');
  press(button, 'ArrowLeft');
  press(button, 'x');
  assert.deepEqual(seen, ['Escape', 'Tab', 'x'], 'Escape and Tab pass; the arrows are stopped even on a button, other keys on a button are not typing');
  stop();
  document.removeEventListener('keydown', spy);
  host.remove();
});

test('several cards at once: moved to another folder (a taken name stays), or deleted after one question', async () => {
  const { moveLibraryCharacters } = await import('../src/core/index.js');
  let library = emptyLibrary();
  const a = addFolder(library, { name: 'А' });
  const b = addFolder(a.library, { name: 'Б' });
  library = b.library;
  const make = (folder, name) => { const made = addLibraryCharacter(library, { folderId: folder.id, name }); library = made.library; return made.character.id; };
  const mikey = make(a.folder, 'Майки');
  const ran = make(a.folder, 'Ран');
  const taken = make(b.folder, 'Ран');
  const moved = moveLibraryCharacters(library, [mikey, ran, mikey], b.folder.id);
  assert.deepEqual(moved.moved, [mikey]);
  assert.deepEqual(moved.skipped.map(item => item.name), ['Ран'], 'the name is taken in the target folder');
  assert.equal(moved.library.characters.find(card => card.id === ran).folderId, a.folder.id);
  assert.equal(moved.library.characters.find(card => card.id === mikey).folderId, b.folder.id);
  assert.throws(() => moveLibraryCharacters(library, [mikey], 'nope'), /выберите папку/);

  const settings = {};
  const store = createLocationLibraryStore({ settings: () => settings, save: () => {} });
  store.set(library);
  const asked = [];
  const callbacks = createLibraryCallbacks({
    library: store, getState: () => chat(), commitOperations: async () => {}, replaceState: async () => {}, confirm: async title => { asked.push(title); return true; }, notify: () => {},
  });
  const result = callbacks.onLibraryMoveCards({ cardIds: [mikey, ran], folderId: b.folder.id });
  assert.deepEqual([result.moved.length, result.skipped.length], [1, 1]);
  assert.equal(await callbacks.onLibraryRemoveCards({ cardIds: [mikey, taken] }), 2);
  assert.deepEqual(asked, ['Удалить карточки'], 'one question for all');
  assert.deepEqual(store.get().characters.map(card => card.name), ['Ран']);
  assert.equal(await callbacks.onLibraryRemoveCards({ cardIds: [] }), 0);
});

test('«Выбрать» on the cards page: tiles get ticks, the bar moves or deletes the ticked ones', async () => {
  const { library, folder } = shelf();
  const second = addFolder(library, { name: 'Другая' });
  const more = addLibraryCharacter(second.library, { folderId: folder.id, name: 'Ран' });
  const lib = more.library;
  const calls = [];
  const callbacks = new Proxy({}, { get: (target, name) => (typeof name === 'string' && name.startsWith('on') ? payload => { calls.push([name, payload]); return name === 'onLibraryMoveEntries' ? { moved: payload.ids, skipped: [] } : name === 'onLibraryRemoveEntries' ? payload.ids.length : undefined; } : undefined) });
  const state = chat();
  const snapshot = () => ({
    ...state, pairs: [], dossiers: {}, leaks: [], slips: [], settings: {}, lorebooks: { available: [], selected: [], cardWorlds: [] },
    characters: [], locationLibrary: lib, linkedLocationIds: [], linkedItemIds: [], linkedCharacterIds: [], cardByEntity: {}, cardsReport: { people: [] }, cardsTokens: 0,
  });
  const studio = createRelationshipStudio({ store: { getSnapshot: snapshot }, open: true, layout: { mode: 'window', tab: 'cards' }, callbacks });
  const shadow = studio.element.shadowRoot;
  const byText = text => [...shadow.querySelectorAll('button')].find(node => node.textContent === text);
  const flush = () => new Promise(resolve => setTimeout(resolve, 0));
  try {
    assert.equal(shadow.querySelector('.ku-pickbar'), null);
    byText('Выбрать').click();
    assert.ok(shadow.querySelector('.ku-pickbar'));
    assert.equal(byText('Удалить').disabled, true, 'nothing ticked: nothing to do');
    byText('Все в списке').click();
    assert.match(shadow.querySelector('.ku-pickbar').textContent, /Выбрано: 2/);
    assert.equal(shadow.querySelectorAll('.ku-pickbox:checked').length, 2);
    assert.equal(byText('Перенести').disabled, true, 'no target folder yet');
    const target = shadow.querySelector('select[aria-label="Папка, куда перенести"]');
    target.value = second.folder.id;
    target.dispatchEvent(new dom.window.Event('change'));
    byText('Перенести').click();
    await flush();
    assert.deepEqual(calls.find(call => call[0] === 'onLibraryMoveEntries')[1].folderId, second.folder.id);
    assert.equal(calls.find(call => call[0] === 'onLibraryMoveEntries')[1].ids.length, 2);
    assert.equal(calls.find(call => call[0] === 'onLibraryMoveEntries')[1].kind, 'characters');
    byText('Все в списке').click();
    byText('Удалить').click();
    await flush();
    assert.equal(calls.filter(call => call[0] === 'onLibraryRemoveEntries').length, 1);
    assert.equal(calls.some(call => call[0] === 'onLibraryRemoveCharacter'), false);
    byText('Готово').click();
    assert.equal(shadow.querySelector('.ku-pickbar'), null);
  } finally { studio.destroy?.(); }
});

test('a note that was loaded once is not loaded again after its card was moved to another folder; refresh finds the card wherever it lies', () => {
  const draft = draftFromQuestionnaire('Анкеты/МБ/Годжо.md', NOTE);
  const tr = addFolder(emptyLibrary(), { name: 'МБ' });
  const other = addFolder(tr.library, { name: 'Мои любимые' });
  const first = addCharacterDrafts(other.library, [draft], tr.folder.id);
  const id = first.added[0];
  const moved = updateLibraryCharacter(first.library, id, { folderId: other.folder.id });
  const again = addCharacterDrafts(moved, [draft], tr.folder.id);
  assert.deepEqual([again.added, again.skipped], [[], ['Годжо']], 'not a second copy in the folder of the note');
  const edited = draftFromQuestionnaire('Анкеты/МБ/Годжо.md', NOTE.replace('легко', 'тихо'));
  assert.deepEqual(checkCardSources(moved, [edited]).changed, [id]);
  const fresh = refreshLibraryCharacter(moved, id, edited);
  assert.equal(fresh.characters[0].folderId, other.folder.id, 'the card stays in its folder');
});

test('cards and the name library: several cards (one character in different AUs) share one entry, their names go there once, its cases help to notice the character', async () => {
  const { addName, normalizeNames, recognitionForms, updateName } = await import('../src/core/index.js');
  const { cardNameForms } = await import('../src/integration/card-links.js');
  const settings = {};
  const store = createLocationLibraryStore({ settings: () => settings, save: () => {} });
  let names = normalizeNames(null);
  let state = chat();
  const callbacks = createLibraryCallbacks({
    library: store, getState: () => state, commitOperations: async operations => { state = applyOperations(state, operations); }, replaceState: async next => { state = importState(next); },
    confirm: async () => true, notify: () => {},
    names: { get: () => names, change: fn => { names = fn(names); } },
  });
  const folder = callbacks.onLibraryAddFolder({ name: 'МБ' });
  const canon = callbacks.onLibraryAddCharacter({ folderId: folder.id, name: 'Манджиро Сано', aliases: ['Майки'] });
  const au = callbacks.onLibraryAddCharacter({ folderId: folder.id, name: 'Майки (АУ куб)', aliases: ['Mikey', 'Майки'] });

  // The first card makes the entry, the second one joins it: one entry, the names of both, nothing twice.
  const id = callbacks.onLibraryLinkName({ cardId: canon.id, nameId: '__new' });
  assert.equal(names.entries.length, 1);
  assert.equal(names.entries[0].name, 'Манджиро Сано');
  assert.deepEqual(names.entries[0].aliases, ['Майки']);
  assert.equal(callbacks.onLibraryLinkName({ cardId: au.id, nameId: id }), id);
  assert.deepEqual(names.entries[0].aliases, ['Майки', 'Майки (АУ куб)', 'Mikey']);
  assert.equal(names.entries.length, 1, 'no second tab for the same character');
  assert.equal(store.get().characters.every(card => card.nameId === id), true);
  // Making an entry from a card whose name is already there takes that entry.
  assert.equal(callbacks.onLibraryLinkName({ cardId: canon.id, nameId: '__new' }), id);
  assert.throws(() => callbacks.onLibraryLinkName({ cardId: canon.id, nameId: 'nope' }), /нет/);
  // A new alias typed on a card reaches the entry on save.
  await callbacks.onLibraryUpdateCharacter({ cardId: au.id, changes: { aliases: ['Mikey', 'Бессмертный'] } });
  assert.ok(names.entries[0].aliases.includes('Бессмертный'));
  assert.ok(names.entries[0].aliases.includes('Майки'), 'what other cards use is not taken away');
  // Untie.
  assert.equal(callbacks.onLibraryLinkName({ cardId: au.id, nameId: '' }), '');
  assert.equal(store.get().characters.find(card => card.id === au.id).nameId, undefined);

  // Cases: «Манджиро Сано» is noticed in «с Манджиро Сано» only because the entry knows how it declines.
  names = updateName(names, id, { words: [{ word: 'Манджиро', same: true }, { word: 'Сано', same: true }] });
  const forms = recognitionForms(names.entries[0]);
  assert.ok(forms.includes('Сано Манджиро'));
  const library = store.get();
  const card = library.characters.find(item => item.id === canon.id);
  let attached = applyOperations(chat(), [createOperation('entity.upsert', { id: 'kaku', name: 'Какучо' })]);
  attached = linkCards(attached, library, [card.id]).state;
  const extra = cardNameForms(attached, library, names, recognitionForms);
  assert.equal(extra.size, 1, 'a character whose card is tied to an entry');
  assert.deepEqual(cardNameForms(attached, library, { entries: [] }, recognitionForms).size, 0);
});

test('the cases of a name help a card notice its character in the posts', async () => {
  const { updateName, normalizeNames, recognitionForms, addName } = await import('../src/core/index.js');
  const { cardNameForms } = await import('../src/integration/card-links.js');
  const { library, card } = shelf();
  let names = addName(normalizeNames(null), { name: 'Рэн Хайтани', aliases: [] }).library;
  names = updateName(names, names.entries[0].id, { words: [
    { word: 'Рэн', gen: 'Рэна', dat: 'Рэну', acc: 'Рэна', ins: 'Рэном', pre: 'Рэне' },
    { word: 'Хайтани', same: true },
  ] });
  const forms = recognitionForms(names.entries[0]);
  assert.ok(forms.includes('Рэна Хайтани') && forms.includes('Хайтани Рэном'), 'each word in the same case, both orders');
  assert.equal(forms.includes('Рэн Хайтани'), false, 'the name itself is not repeated');

  // The character is named «Рэн Хайтани» in the chat; the card is tied to the entry; the post says «Рэну Хайтани».
  const tied = { ...library, characters: library.characters.map(item => ({ ...item, name: 'Рэн Хайтани', aliases: [], nameId: names.entries[0].id })) };
  let state = applyOperations(createDefaultState(), [createOperation('entity.upsert', { id: 'ren', name: 'Рэн Хайтани' }), createOperation('entity.upsert', { id: 'me', name: 'Иоко' })]);
  state.ui = { ...state.ui, personaId: 'me' };
  state = linkCards(state, tied, [tied.characters[0].id]).state;
  const plain = planCards({ state, library: tied, presentIds: [], turn: 1, namedText: 'Иоко кивнула Рэну Хайтани.' });
  const withCases = planCards({ state, library: tied, presentIds: [], turn: 1, namedText: 'Иоко кивнула Рэну Хайтани.', extraNames: cardNameForms(state, tied, names, recognitionForms) });
  assert.equal(plain.report.people[0].named, false, 'the two-word name in a case is not found as it is');
  assert.equal(withCases.report.people[0].named, true);
});

test('places and things in bulk: moved, deleted after one question, translated into English (description and traits)', async () => {
  const settings = {};
  const store = createLocationLibraryStore({ settings: () => settings, save: () => {} });
  const asked = [];
  const sent = [];
  const callbacks = createLibraryCallbacks({
    library: store, getState: () => chat(), commitOperations: async () => {}, replaceState: async () => {}, notify: () => {},
    confirm: async title => { asked.push(title); return true; },
    translateSections: async sections => { sent.push(sections.map(section => section.id)); return sections.map(section => ({ id: section.id, text: section.id === 'traits' ? sections.find(item => item.id === 'traits').text.split('\n').map(line => `EN ${line}`).join('\n') : `EN ${section.text}` })); },
  });
  const a = callbacks.onLibraryAddFolder({ name: 'А' });
  const b = callbacks.onLibraryAddFolder({ name: 'Б' });
  const bar = callbacks.onLibraryAddLocation({ folderId: a.id, name: 'Бар' });
  const hall = callbacks.onLibraryAddLocation({ folderId: a.id, name: 'Зал' });
  const taken = callbacks.onLibraryAddLocation({ folderId: b.id, name: 'Зал' });
  await callbacks.onLibraryUpdateLocation({ locationId: bar.id, changes: { description: 'Тёмный бар.', traits: ['камин', 'скрипучая лестница'] } });
  const key = callbacks.onLibraryAddItem({ folderId: a.id, name: 'Ключ' });
  await callbacks.onLibraryUpdateItem({ itemId: key.id, changes: { description: 'Ржавый ключ.' } });

  const moved = callbacks.onLibraryMoveEntries({ kind: 'places', ids: [bar.id, hall.id], folderId: b.id });
  assert.deepEqual([moved.moved, moved.skipped], [[bar.id, hall.id], []], 'places may share a name; only cards may not');
  assert.equal(callbacks.onLibraryMoveEntries({ kind: 'items', ids: [key.id], folderId: b.id }).moved.length, 1);
  assert.equal(store.get().items[0].folderId, b.id);

  const done = await callbacks.onLibraryTranslateEntries({ kind: 'places', ids: [bar.id, hall.id] });
  assert.deepEqual(done.done, [bar.id], 'a place with no text has nothing to translate');
  const place = store.get().locations.find(item => item.id === bar.id);
  assert.deepEqual([place.lang, place.description, place.traits], ['en', 'EN Тёмный бар.', ['EN камин', 'EN скрипучая лестница']]);
  assert.deepEqual(sent, [['description', 'traits']]);
  await assert.rejects(() => callbacks.onLibraryTranslateEntry({ kind: 'places', id: bar.id }), /уже на английском/);
  await callbacks.onLibraryTranslateEntry({ kind: 'items', id: key.id });
  assert.deepEqual([store.get().items[0].lang, store.get().items[0].description], ['en', 'EN Ржавый ключ.']);
  await assert.rejects(() => callbacks.onLibraryTranslateEntry({ kind: 'places', id: hall.id }), /нечего переводить/);

  assert.equal(await callbacks.onLibraryRemoveEntries({ kind: 'places', ids: [bar.id, taken.id, 'nope'] }), 2);
  assert.equal(await callbacks.onLibraryRemoveEntries({ kind: 'items', ids: [key.id] }), 1);
  assert.deepEqual(asked.filter(title => /Удалить/.test(title)), ['Удалить локации', 'Удалить вещи']);
  assert.deepEqual(store.get().locations.map(item => item.name), ['Зал']);
  assert.equal(store.get().items.length, 0);
});

test('the closet of a card: sets and things of the wardrobe are ticked, saved with the card, and put on the character by hand', async () => {
  const { addCard, addLook, emptyWardrobe } = await import('../src/core/index.js');
  const { library, card } = shelf();
  let wardrobe = emptyWardrobe();
  const jacket = addCard(wardrobe, { shelf: 'characters', gender: 'male', category: 'outerwear', name: 'Китель' }); wardrobe = jacket.wardrobe;
  const pants = addCard(wardrobe, { shelf: 'characters', gender: 'male', category: 'pants', name: 'Штаны' }); wardrobe = pants.wardrobe;
  const set = addLook(wardrobe, { shelf: 'characters', name: 'Форма', cardIds: [jacket.card.id, pants.card.id] }); wardrobe = set.wardrobe;
  const state = attach(chat(), library, card);
  const calls = [];
  const callbacks = new Proxy({}, { get: (target, name) => (typeof name === 'string' && name.startsWith('on') ? payload => { calls.push([name, payload]); return undefined; } : undefined) });
  const snapshot = () => ({
    ...state, pairs: [], dossiers: {}, leaks: [], slips: [], settings: {}, lorebooks: { available: [], selected: [], cardWorlds: [] },
    characters: Object.values(state.entities).map(entity => ({ id: entity.id, name: entity.name })), wardrobe,
    locationLibrary: library, linkedLocationIds: [], linkedItemIds: [], linkedCharacterIds: [card.id],
    cardByEntity: { mikey: { id: card.id, name: card.name } }, cardsReport: { people: [] }, cardsTokens: 0,
  });
  const studio = createRelationshipStudio({ store: { getSnapshot: snapshot }, open: true, layout: { mode: 'window', tab: 'cards' }, callbacks });
  const shadow = studio.element.shadowRoot;
  const byText = text => [...shadow.querySelectorAll('button')].find(node => node.textContent === text);
  const flush = () => new Promise(resolve => setTimeout(resolve, 0));
  try {
    shadow.querySelector('.ku-place-open').click();
    assert.ok(shadow.querySelector('.ku-cfoot-tool[aria-label^="Шкаф"]'), 'the closet is an icon beside the switch: it never hides below the sections');
    // The closet button opens the BIG wardrobe window on this card's closet (as the drawer's «Шкаф» does), not a small pane inside the card.
    const { wardrobeFocus } = await import('../src/ui/wardrobe-focus.js');
    shadow.querySelector('.ku-cfoot-tool[aria-label^="Шкаф"]').click();
    await flush();
    assert.ok(shadow.querySelector('.ku-wardrobe'), 'the wardrobe page is open');
    assert.match(shadow.querySelector('.ku-closets')?.textContent ?? '', /Китель/, 'on its closets section');
    assert.equal(wardrobeFocus.closets, false, 'the request was taken by the wardrobe page');
  } finally { studio.destroy?.(); }
});

test('the wardrobe is ordered by what is worn, by character (whose closet it is in), or newest first', async () => {
  const { addCard, emptyWardrobe, updateLibraryCharacter } = await import('../src/core/index.js');
  let wardrobe = emptyWardrobe();
  const make = (name, category) => { const made = addCard(wardrobe, { shelf: 'characters', gender: 'female', category, name }); wardrobe = made.wardrobe; return made.card; };
  const coat = make('Пальто', 'outerwear');
  const top = make('Топ', 'top');
  const boots = make('Ботинки', 'shoes');
  const hat = make('Шапка', 'headwear');
  const { library, card } = shelf();
  const withCloset = updateLibraryCharacter(library, card.id, { closet: { cardIds: [coat.id, boots.id], lookIds: [] } });
  let state = attach(chat(), withCloset, withCloset.characters[0]);
  state = applyOperations(state, [createOperation('wardrobe.set', { entityId: 'sanzu', outfit: 'шапка', cardIds: [hat.id] })]);
  const snapshot = () => ({
    ...state, pairs: [], dossiers: {}, leaks: [], slips: [], settings: {}, lorebooks: { available: [], selected: [], cardWorlds: [] },
    characters: Object.values(state.entities).map(entity => ({ id: entity.id, name: entity.name })), wardrobe,
    locationLibrary: withCloset, linkedLocationIds: [], linkedItemIds: [], linkedCharacterIds: [card.id],
    cardByEntity: { mikey: { id: card.id, name: card.name } }, cardsReport: { people: [] }, cardsTokens: 0,
  });
  const studio = createRelationshipStudio({ store: { getSnapshot: snapshot }, open: true, layout: { mode: 'window', tab: 'wardrobe' }, callbacks: new Proxy({}, { get: () => () => undefined }) });
  const shadow = studio.element.shadowRoot;
  const order = () => [...shadow.querySelectorAll('.ku-tiles .ku-tile .ku-cap')].map(node => node.textContent);
  const pickSort = value => { const select = shadow.querySelector('select[aria-label="Сортировка"]'); select.value = value; select.dispatchEvent(new dom.window.Event('change')); };
  try {
    assert.deepEqual(order(), ['Топ', 'Пальто', 'Ботинки', 'Шапка'], 'by section by default (top, outerwear, shoes, headwear)');
    pickSort('new');
    assert.deepEqual(order(), ['Шапка', 'Ботинки', 'Топ', 'Пальто'], 'the last added first');
    pickSort('worn');
    assert.equal(order()[0], 'Шапка', 'what Санзу has on comes first');
    pickSort('character');
    assert.equal(order().length, 4);
    assert.deepEqual(order().slice(0, 3).sort(), ['Ботинки', 'Пальто', 'Шапка'], 'things with an owner come first, the top of nobody last');
    assert.equal(order()[3], 'Топ');
    const who = shadow.querySelector('select[aria-label="Чьи вещи"]');
    assert.ok(who);
    who.value = 'e:mikey';
    who.dispatchEvent(new dom.window.Event('change'));
    assert.deepEqual(order().sort(), ['Ботинки', 'Пальто'], 'only what is in Майки\'s closet');
  } finally { studio.destroy?.(); }
});

test('a card written from the «Персонажи» page: it lands in «Временные», attached to that character, once', async () => {
  const { cardLinks } = await import('../src/integration/card-links.js');
  const { applyOperation, createEntity } = await import('../src/core/index.js');
  const settings = {};
  const store = createLocationLibraryStore({ settings: () => settings, save: () => {} });
  let state = chat();
  state = applyOperation(state, createOperation('entity.upsert', createEntity('Гость', { aliases: ['Незнакомец'] }), { transactionId: 't', reason: 'test', timestamp: '2026-01-01T00:00:00Z' }));
  const callbacks = createLibraryCallbacks({
    library: store, getState: () => state, commitOperations: async operations => { state = applyOperations(state, operations); }, replaceState: async next => { state = importState(next); },
    confirm: async () => true, notify: () => {},
  });
  const entityId = Object.values(state.entities).find(entity => entity.name === 'Гость').id;
  const card = await callbacks.onLibraryCardFromCharacter({ entityId });
  assert.equal(card.name, 'Гость');
  assert.deepEqual(card.aliases, ['Незнакомец']);
  assert.equal(store.get().folders.find(folder => folder.id === card.folderId).name, 'Временные');
  assert.equal(cardLinks(state).get(card.id), entityId, 'attached to that very character');
  const again = await callbacks.onLibraryCardFromCharacter({ entityId });
  assert.equal(again.id, card.id, 'a character with a card gets no second one');
  assert.equal(store.get().characters.length, 1);
});

test('the English nicknames come off every card; names of the cards, Russian and mixed nicknames stay', async () => {
  const { countLatinAliases, stripLatinAliases, isLatinName } = await import('../src/core/index.js');
  const tr = addFolder(emptyLibrary(), { name: 'МБ' });
  const mikey = addLibraryCharacter(tr.library, { folderId: tr.folder.id, name: 'Майки', aliases: ['Mikey', 'Манджиро', 'Manjiro Sano', 'Mikey-кун', 'Какучо!'] });
  const lib = addLibraryCharacter(mikey.library, { folderId: tr.folder.id, name: 'Kokonoi', aliases: ['Koko'] }).library;
  assert.deepEqual([isLatinName('Mikey'), isLatinName('Mikey-кун'), isLatinName('Майки'), isLatinName('1234')], [true, false, false, false]);
  assert.deepEqual(countLatinAliases(lib), { aliases: 3, cards: 2 }, 'the English ones (a sign is cleared as soon as a card gets it)');
  const done = stripLatinAliases(lib);
  assert.deepEqual([done.aliases, done.cards], [3, 2]);
  assert.deepEqual(done.library.characters.find(card => card.name === 'Майки').aliases, ['Манджиро', 'Mikey-кун', 'Какучо'], 'the sign at the end is cleared at once');
  assert.equal(done.library.characters.find(card => card.name === 'Kokonoi').name, 'Kokonoi', 'the name of a card is its own');
  assert.deepEqual(done.library.characters.find(card => card.name === 'Kokonoi').aliases, []);
});

test('a nickname is tidied: brackets and what is in them, quotes and signs at the ends; nothing but signs or Latin is dropped', async () => {
  const { tidyAlias } = await import('../src/core/index.js');
  assert.deepEqual(['Майки (Mikey)', '«Су»', '"Ран"', '  Какучо!! ', 'Рин - ', '(Mikey)', '---', 'Mikey', 'Manjiro Sano', 'Mikey-кун'].map(tidyAlias),
    ['Майки', 'Су', 'Ран', 'Какучо', 'Рин', '', '', '', '', 'Mikey-кун']);
});

test('nicknames from a note come in without English ones and signs; typed by hand, an English one stays', async () => {
  const { addCharacterDrafts } = await import('../src/core/index.js');
  const tr = addFolder(emptyLibrary(), { name: 'БТ' });
  const imported = addCharacterDrafts(tr.library, [{ folderPath: [], name: 'Акаши Такеоми', aliases: ['Takeomi Akashi', 'Такеоми!', 'Акаши (Akashi)', '«Бог войны»'], sections: [] }], tr.folder.id);
  assert.deepEqual(imported.library.characters[0].aliases, ['Такеоми', 'Акаши', 'Бог войны']);
  const typed = addLibraryCharacter(tr.library, { folderId: tr.folder.id, name: 'Майки', aliases: ['Mikey', 'Манджиро...'] }).character;
  assert.deepEqual(typed.aliases, ['Mikey', 'Манджиро'], 'typed by hand: the English one is yours, the dots go');
});

test('выключенный раздел карточки остаётся в ней, но не уходит модели', async () => {
  const { makeSection, filledSections, normalizeSections } = await import('../src/core/character-cards.js');
  const card = { sections: normalizeSections([makeSection({ kind: 'voice', text: 'говорит тихо', off: true }), makeSection({ kind: 'visual', text: 'рыжая' })]) };
  assert.equal(card.sections[0].off, true, 'флаг сохраняется');
  assert.deepEqual(filledSections(card).map(section => section.kind), ['visual']);
  delete card.sections[0].off;
  assert.equal(filledSections(card).length, 2);
});

test('после перевода и нового текста по-русски карточка снова русская: метка English сама сбрасывается', async () => {
  const { cardIsEnglish } = await import('../src/core/index.js');
  const settings = {};
  const store = createLocationLibraryStore({ settings: () => settings, save: () => {} });
  let state = chat();
  const callbacks = createLibraryCallbacks({
    library: store, getState: () => state,
    commitOperations: async operations => { state = applyOperations(state, operations); },
    replaceState: async next => { state = importState(next); },
    confirm: async () => true, notify: () => {},
    translateSections: async sections => sections.map(section => ({ id: section.id, text: `Tall and calm, with dark hair. ${section.id}` })),
  });
  const folder = callbacks.onLibraryAddFolder({ name: 'Папка' });
  const card = callbacks.onLibraryAddCharacter({ folderId: folder.id, name: 'Судзу' });
  const id = card.id ?? store.get().characters[0].id;
  callbacks.onLibraryUpdateCharacter({ cardId: id, changes: { sections: [{ kind: 'visual', title: 'Внешность', text: 'Высокая, спокойная.' }] } });
  await callbacks.onLibraryTranslateCard({ cardId: id });
  assert.equal(store.get().characters[0].lang, 'en');
  assert.equal(cardIsEnglish(store.get().characters[0]), true);
  const section = store.get().characters[0].sections[0];
  callbacks.onLibraryUpdateCharacter({ cardId: id, changes: { sections: [{ ...section, text: 'Высокая, тёмные волосы.' }] } });
  assert.equal(store.get().characters[0].lang, undefined, 'the text is Russian again: the mark is gone');
  await callbacks.onLibraryTranslateCard({ cardId: id }); // and it can be translated again, no «уже на английском»
  assert.equal(store.get().characters[0].lang, 'en');
  assert.equal(cardIsEnglish({ lang: 'en', sections: [{ text: 'Высокая, тёмная.' }] }), false, 'a mark left on Russian text does not count');
});

test('шаблоны АУ: сохраняются под названием, то же название заменяет, удаляются, переживают нормализацию библиотеки', async () => {
  const { emptyLibrary, normalizeLibrary, saveAuTemplate, removeAuTemplate, cleanAuTemplates } = await import('../src/core/index.js');
  let library = saveAuTemplate(emptyLibrary(), { name: 'Универ', au: { world: 'современный город', changes: 'все студенты' } });
  assert.equal(library.auTemplates.length, 1);
  library = saveAuTemplate(library, { name: ' универ ', au: { world: 'другой мир' } });
  assert.equal(library.auTemplates.length, 1, 'the same name (any case) replaces');
  assert.equal(library.auTemplates[0].au.world, 'другой мир');
  assert.throws(() => saveAuTemplate(library, { name: 'Пусто', au: {} }), /нечего|ничего/);
  assert.equal(normalizeLibrary(library).auTemplates.length, 1, 'the templates stay when the library is normalized');
  assert.deepEqual(cleanAuTemplates([{ id: 'x', name: '', au: { world: 'a' } }]), []);
  library = removeAuTemplate(library, library.auTemplates[0].id);
  assert.equal(library.auTemplates, undefined);
});

test('референс в полный рост: хранится в карточке, снимается, не попадает в копию', async () => {
  const { addLibraryCharacter, updateLibraryCharacter, duplicateLibraryCharacter, normalizeLibrary } = await import('../src/core/index.js');
  let library = addLibraryCharacter({ version: 1, folders: [], locations: [], items: [], characters: [] }, { name: 'Судзу' });
  library = library.library ?? library;
  const id = library.characters[0].id;
  library = updateLibraryCharacter(library, id, { refImage: 'user/images/kulisy/ref1.png' });
  assert.equal(library.characters[0].refImage, 'user/images/kulisy/ref1.png');
  assert.equal(normalizeLibrary(library).characters[0].refImage, 'user/images/kulisy/ref1.png', 'survives normalization');
  const copy = duplicateLibraryCharacter(library, id);
  const copied = (copy.library ?? copy).characters.find(card => card.id !== id);
  assert.equal(copied?.refImage, undefined, 'a copy has no reference of its own');
  library = updateLibraryCharacter(library, id, { refImage: '' });
  assert.equal(library.characters[0].refImage, undefined);
});

test('перевод: ответ, который не перевод (разговор с моделью, русский текст), не подменяет раздел: один повтор, потом ошибка', async () => {
  const { translateText, translationProblem } = await import('../src/integration/card-translate.js');
  const source = 'Голос низкий и хриплый, с насмешливой интонацией. Говорит неторопливо.';
  assert.match(translationProblem(source, 'Принял текст — но вы не написали, что с ним нужно сделать. Пока короткое впечатление: голос звучит низко.'), /не на английском/);
  assert.match(translationProblem(source, 'It looks like a voice description. What would you like me to do with it?'), /разговор/);
  assert.equal(translationProblem(source, 'The voice is low and husky, with a mocking tone. He speaks unhurriedly.'), '');
  assert.equal(translationProblem('Это старый порт у самой воды.', 'This is an old port right by the water.'), '', 'a translation may begin with «This is»');
  const answers = ['Текст получен. Это описание голоса персонажа. Что нужно сделать с этим текстом?', 'The voice is low and husky, with a mocking tone. He speaks unhurriedly.'];
  const seen = [];
  const good = await translateText({ generateRaw: async ({ prompt }) => { seen.push(prompt[1].content); return answers.shift(); } }, source);
  assert.match(good, /^The voice is low/);
  assert.match(seen[1], /previous answer was not a translation/);
  await assert.rejects(() => translateText({ generateRaw: async () => 'Принял текст, но вы не написали, что с ним сделать. Вот краткая оценка: голос выразительный и низкий.' }, source), /Модель не перевела текст/);
});

test('a card of an earlier version gets Russian section names; texts, rules and ids stay', () => {
  const old = normalizeSections([{ id: 'a', kind: 'visual', title: 'Visual', text: 'Рыжая', when: 'never' }, { id: 'b', kind: 'other', title: 'Public Info', text: 'Студентка' }, { id: 'c', kind: 'other', title: 'Моё', text: 'x' }]);
  assert.deepEqual(old.map(section => [section.id, section.title, section.text]), [['a', 'Внешность', 'Рыжая'], ['b', 'Публичная информация', 'Студентка'], ['c', 'Моё', 'x']]);
  assert.equal(old[0].when, 'never');
});

test('перевод карточки говорит модели пол героя', async () => {
  const { translateSections } = await import('../src/integration/card-translate.js');
  const asked = [];
  const context = { generateRaw: async ({ prompt }) => { asked.push(prompt[1].content); return 'Her skin is pale.'; } };
  await translateSections(context, [{ id: 'a', title: 'Внешность', text: 'Кожа бледная.', about: { name: 'Сераж', gender: 'female' } }]);
  await translateSections(context, [{ id: 'b', title: 'Внешность', text: 'Кожа бледная.', about: { name: 'Икс' } }]);
  assert.ok(asked[0].includes('Сераж, who is female: refer to this character as she/her'));
  assert.doesNotMatch(asked[1], /who is/);
});

test('отношения в английской карточке находят героя с русским именем', async () => {
  const { partnerNamed } = await import('../src/integration/lore-gate.js');
  const around = new Map([['a', ['зарил']], ['b', ['льюи']], ['c', ['сераж']]]);
  for (const text of ["he loves zaril's tea.", 'lewy laughs.', 'serage is near.']) assert.ok(partnerNamed(text, 'x', around), text);
  assert.ok(!partnerNamed('zarish waits.', 'x', around));
  assert.ok(!partnerNamed('zaril waits.', 'a', around));
});

test('translation for «Перевести весь мир»: no question, a failed card comes back instead of an error, a stop is heard between cards', async () => {
  const settings = {};
  const store = createLocationLibraryStore({ settings: () => settings, save: () => {} });
  let state = chat();
  let asked = 0;
  let stop = false;
  const callbacks = createLibraryCallbacks({
    library: store,
    getState: () => state,
    commitOperations: async operations => { state = applyOperations(state, operations); },
    replaceState: async next => { state = importState(next); },
    confirm: async () => { asked += 1; return true; },
    notify: () => {},
    translateSections: async sections => {
      if (sections.some(section => section.about?.name === 'Нанами')) { stop = true; throw new Error('модель отказалась'); } // and the user presses «Остановить»
      return sections.map(section => ({ id: section.id, text: `EN: ${section.text}${' english'.repeat(20)}` }));
    },
  });
  const folder = callbacks.onLibraryAddFolder({ name: 'МБ' });
  const files = ['Годжо', 'Нанами', 'Гето'].map(name => ({ path: `Анкеты/МБ/${name}.md`, text: NOTE.replace('Сатору Годжо', name) }));
  const ids = callbacks.onLibraryImportMarkdown({ files, folderId: folder.id, kind: 'characters' }).added;
  const byName = name => store.get().characters.find(card => card.name === name);

  // In the library's order: Годжо is done, Нанами fails (and a stop is pressed), Гето is left untouched.
  assert.equal(ids.length, 3);
  const result = await callbacks.onLibraryTranslateCards({ cardIds: ids, ask: false, shouldStop: () => stop });
  assert.equal(asked, 0, 'the world has asked already');
  assert.deepEqual(result.failed.map(item => item.name), ['Нанами'], 'returned, not thrown');
  assert.equal(result.stopped, true);
  assert.equal(byName('Годжо').lang, 'en');
  assert.equal(byName('Гето').lang, undefined, 'after the stop nothing more is touched');

  // The library's own buttons still ask and still throw.
  stop = false;
  await assert.rejects(() => callbacks.onLibraryTranslateCards({ cardIds: [byName('Нанами').id] }), /Не удалось/);
  assert.equal(asked, 1);
});

test('the sheet rules make tastes and fetishes active, not background', () => {
  assert.match(CARDS_RULES, /Dose it/);
  assert.match(CARDS_RULES, /fetish/);
});

test('«Навыки»: one line in the list, inside it the fighting and the everyday text with their own rules', () => {
  const card = { sections: [makeSection({ kind: 'skills', title: 'Навыки', text: 'Бьёт ногой.' }), makeSection({ kind: 'daily', text: 'Готовит.', when: 'keys', keys: ['кухня'] })] };
  const normal = normalizeSections(card.sections);
  assert.deepEqual(normal.map(section => [section.kind, section.title]), [['skills', 'Навыки'], ['daily', 'Бытовые навыки']]);
  assert.equal(normal[1].when, 'keys');
});

test('missing template sections come back empty at their places, what the card has is not touched', async () => {
  const { withMissingSections } = await import('../src/core/character-cards.js');
  const own = [makeSection({ kind: 'voice', text: 'тихо' }), makeSection({ kind: 'relationships', text: 'друзья' }), makeSection({ kind: 'character', text: 'упрям' })];
  const full = withMissingSections(own);
  assert.deepEqual(full.map(section => section.title), ['Голос', 'Публичная информация', 'Навыки', 'Бытовые навыки', 'Отношения', 'Биография', 'Характер и психология']);
  assert.ok(own.every(section => full.includes(section)), 'the same sections, untouched');
  assert.equal(withMissingSections(full).length, full.length);
});

test('translation: the looks of the past and after a change go into English with the card, and alone by the button of «Внешность»', async () => {
  const settings = {};
  const store = createLocationLibraryStore({ settings: () => settings, save: () => {} });
  let state = chat();
  const callbacks = createLibraryCallbacks({
    library: store,
    getState: () => state,
    commitOperations: async operations => { state = applyOperations(state, operations); },
    replaceState: async next => { state = importState(next); },
    confirm: async () => true,
    notify: () => {},
    translateSections: async sections => sections.map(section => ({ id: section.id, text: `EN ${section.id} ${'english '.repeat(10)}` })),
  });
  const folder = callbacks.onLibraryAddFolder({ name: 'МБ' });
  callbacks.onLibraryImportMarkdown({ files: [{ path: 'Анкеты/МБ/Годжо.md', text: NOTE }], folderId: folder.id, kind: 'characters' });
  const id = store.get().characters[0].id;
  const looks = { seenByIds: [], then: { text: 'Был ребёнком.', recognize: 'Шрам.', byIds: [] }, after: { text: 'Крылья.', byIds: [] } };
  callbacks.onLibraryUpdateCharacter({ cardId: id, changes: { looks } });
  await callbacks.onLibraryTranslateCard({ cardId: id });
  const card = () => store.get().characters[0];
  assert.match(card().looks.then.text, /^EN looks:then/);
  assert.match(card().looks.then.recognize, /^EN looks:recognize/);
  assert.match(card().looks.after.text, /^EN looks:after/);
  // a look typed again in Russian after the card was translated: the button of «Внешность» takes it
  callbacks.onLibraryUpdateCharacter({ cardId: id, changes: { looks: { ...card().looks, after: { text: 'Снова крылья.', byIds: [] } } } });
  assert.deepEqual(cardRussianSections(card()).map(part => part.id), ['looks:after']);
  await callbacks.onLibraryTranslateSections({ cardId: id });
  assert.match(card().looks.after.text, /^EN looks:after/);
  assert.deepEqual(cardRussianSections(card()), []);
});
