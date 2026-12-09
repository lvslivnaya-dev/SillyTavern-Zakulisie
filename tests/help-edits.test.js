import test from 'node:test';
import assert from 'node:assert/strict';
import { addCustomCard, applyHelpEdits, clearCardEdit, emptyHelpEdits, hideCard, isEmptyEdits, moveCard, clearOrder, sectionKey, normalizeHelpEdits, removeCustomCard, setCardEdit, showCard, updateCustomCard } from '../src/core/help-edits.js';

const base = () => [
  { id: 'a', title: 'Первый', icon: '1', sections: [{ id: 's', title: 'Первый', note: '', cards: [
    { id: 'c1', cover: '🅰', title: 'Карточка 1', badge: '', summary: 'Старая строка.', parts: [['', 'Старый текст. Второе предложение.']] },
    { id: 'c2', cover: '🅱', title: 'Карточка 2', badge: '', summary: 'Две.', parts: [['', 'Две.']] },
  ] }] },
  { id: 'b', title: 'Второй', icon: '2', sections: [{ id: 't', title: 'Второй', note: '', cards: [{ id: 'c3', cover: '🅲', title: 'Карточка 3', badge: '', summary: 'Три.', parts: [['', 'Три.']] }] }] },
];

test('a correction is laid over the built-in card, the built-in text is not touched, «as it was» takes it away', () => {
  const original = base();
  let edits = setCardEdit(emptyHelpEdits(), 'c1', { title: 'Новое имя', parts: [['Подпись', 'Новый текст. Ещё предложение.']] });
  const { categories } = applyHelpEdits(original, edits);
  const card = categories[0].sections[0].cards[0];
  assert.equal(card.title, 'Новое имя');
  assert.equal(card.edited, true);
  assert.equal(card.summary, 'Новый текст.', 'the short line follows the new text');
  assert.equal(card.cover, '🅰', 'what was not changed stays');
  assert.equal(original[0].sections[0].cards[0].title, 'Карточка 1', 'the built-in data is not changed');
  // a short line of one's own wins
  edits = setCardEdit(edits, 'c1', { title: 'Новое имя', summary: 'Моя строка', parts: [['', 'Текст.']] });
  assert.equal(applyHelpEdits(original, edits).categories[0].sections[0].cards[0].summary, 'Моя строка');
  const back = clearCardEdit(edits, 'c1');
  assert.equal(applyHelpEdits(original, back).categories[0].sections[0].cards[0].title, 'Карточка 1');
  assert.equal(isEmptyEdits(back), true);
  // an empty correction is no correction
  assert.equal(isEmptyEdits(setCardEdit(emptyHelpEdits(), 'c1', { title: '  ', parts: [['x', '   ']] })), true);
});

test('a card can be hidden and shown again; the hidden ones are listed', () => {
  const edits = hideCard(emptyHelpEdits(), 'c2');
  const { categories, hiddenCards } = applyHelpEdits(base(), edits);
  assert.deepEqual(categories[0].sections[0].cards.map(card => card.id), ['c1']);
  assert.deepEqual(hiddenCards.map(item => [item.card.id, item.category.id]), [['c2', 'a']]);
  assert.deepEqual(applyHelpEdits(base(), showCard(edits, 'c2')).categories[0].sections[0].cards.map(card => card.id), ['c1', 'c2']);
});

test('a card of one\'s own: made in a section, changed, removed; no title or no text is refused', () => {
  const made = addCustomCard(emptyHelpEdits(), { category: 'b', cover: '🧩', title: 'Своя', parts: [['', 'Мой текст.\nВторой абзац.']] });
  const cards = applyHelpEdits(base(), made.edits).categories[1].sections[0].cards;
  assert.deepEqual(cards.map(card => card.id), ['c3', made.id]);
  const mine = cards[1];
  assert.equal(mine.custom, true);
  assert.equal(mine.summary, 'Мой текст.');
  assert.equal(mine.parts[0][1], 'Мой текст.\nВторой абзац.', 'the lines of the person are kept');
  const changed = updateCustomCard(made.edits, made.id, { title: 'Переименована', parts: [['', 'Другое.']] });
  assert.equal(changed.added[0].title, 'Переименована');
  assert.equal(removeCustomCard(changed, made.id).added.length, 0);
  assert.throws(() => addCustomCard(emptyHelpEdits(), { category: 'b', cover: '🧩', title: '', parts: [['', 'Текст']] }), /название и текст/);
  assert.throws(() => addCustomCard(emptyHelpEdits(), { category: 'b', cover: '🧩', title: 'Имя', parts: [['', '  ']] }), /название и текст/);
});

test('a file with junk is cleaned: limits, unknown shapes and repeated ids go', () => {
  const clean = normalizeHelpEdits({ cards: { x: { title: 'T'.repeat(500), parts: 'no' }, y: 5 }, added: [{ id: 'k', category: 'a', title: 'Ok', parts: [['', 'Текст']] }, { id: 'k', title: 'Дубль', parts: [['', 'Текст']] }, { title: 'Без id', parts: [['', 'x']] }], hidden: ['c1', 'c1', ''] });
  assert.equal(clean.cards.x.title.length, 120);
  assert.equal(clean.cards.y, undefined);
  assert.equal(clean.added.length, 1);
  assert.deepEqual(clean.hidden, ['c1']);
  assert.deepEqual(normalizeHelpEdits(null), emptyHelpEdits());
});

test('a part may hold a picture: a path inside the tavern is kept, a picture alone is a part, foreign addresses are dropped', () => {
  const edits = setCardEdit(emptyHelpEdits(), 'c1', { parts: [
    ['Вид', '', ['user/images/help/a.png', 'user/images/help/b.png', 'user/images/help/a.png', 'https://example.com/x.png']],
    ['', 'Текст', 'https://example.com/x.png'],
    ['', 'Ещё', 'data:image/png;base64,AAAA'],
    ['', 'Путь', '../secret.png'],
    ['', '   '],
  ] });
  assert.deepEqual(edits.cards.c1.parts, [['Вид', '', ['user/images/help/a.png', 'user/images/help/b.png']], ['', 'Текст'], ['', 'Ещё'], ['', 'Путь']]);
  const card = applyHelpEdits(base(), edits).categories[0].sections[0].cards[0];
  assert.equal(card.summary, 'Текст', 'the short line comes from the first text, not from a part that is only a picture');
  // a card of one's own can be only pictures
  const made = addCustomCard(emptyHelpEdits(), { category: 'a', cover: '🖼', title: 'Схема', parts: [['', '', 'user/images/help/s.png']] });
  assert.deepEqual(made.edits.added[0].parts, [['', '', ['user/images/help/s.png']]], 'an old single path becomes a list of one');
});

test('a part can hold steps: each one a text with its own pictures; empty steps go, the steps ride with their part', () => {
  const edits = setCardEdit(emptyHelpEdits(), 'c1', { parts: [
    ['Раздел', 'Вступление', [], [
      ['Нажмите кнопку', ['user/images/help/a.png', 'user/images/help/b.png']],
      ['Только текст', []],
      ['', []],
      ['', ['user/images/help/c.png']],
    ]],
    ['Без шагов', 'Просто текст'],
  ] });
  const [first, second] = edits.cards.c1.parts;
  assert.deepEqual(first[3], [['Нажмите кнопку', ['user/images/help/a.png', 'user/images/help/b.png']], ['Только текст', []], ['', ['user/images/help/c.png']]]);
  assert.equal(second.length, 2, 'a part without steps stays short');
  // a part may be only steps
  const onlySteps = setCardEdit(emptyHelpEdits(), 'c1', { parts: [['', '', [], [['Раз', []]]]] });
  assert.equal(onlySteps.cards.c1.parts.length, 1);
  const made = addCustomCard(emptyHelpEdits(), { category: 'a', cover: '🪜', title: 'Инструкция', parts: [['', 'Текст', [], [['Шаг', ['user/images/help/s.png']]]]] });
  assert.equal(made.edits.added[0].parts[0][3][0][0], 'Шаг');
  assert.equal(applyHelpEdits(base(), made.edits).categories[0].sections[0].cards.at(-1).parts[0][3].length, 1);
});

test('the cards of a section can be moved: the order is kept whole, the new ones stand after it, a card of your own can change its section', () => {
  const ids = ['c1', 'c2'];
  const made = addCustomCard(emptyHelpEdits(), { category: 'a', cover: '🧩', title: 'Своя', parts: [['', 'Текст']] });
  const all = [...ids, made.id];
  const key = sectionKey('a', 's');
  const moved = moveCard(made.edits, key, all, made.id, 0);
  assert.deepEqual(moved.order[key], [made.id, 'c1', 'c2']);
  const shown = applyHelpEdits(base(), moved).categories[0].sections[0].cards.map(card => card.id);
  assert.deepEqual(shown.slice(0, 1), [made.id]);
  assert.deepEqual(moveCard(emptyHelpEdits(), key, ids, 'c1', 99).order[key], ['c2', 'c1'], 'past the end is the end');
  assert.throws(() => moveCard(emptyHelpEdits(), key, ids, 'zzz', 0), /нет в этом разделе/);
  assert.equal(isEmptyEdits(moved), false);
  assert.equal(isEmptyEdits(clearOrder(emptyHelpEdits(), key)), true);
  assert.deepEqual(normalizeHelpEdits({ order: { k: ['x', 'x', '', 'y'], '': ['z'], e: [] } }).order, { k: ['x', 'y'] });
  const elsewhere = updateCustomCard(made.edits, made.id, { category: 'b' });
  assert.equal(elsewhere.added[0].category, 'b');
});

test('sections: renamed, added, moved, taken away; a card put into one; nothing is lost when a section goes', async () => {
  const { setSectionEdit, addSection, removeSection, showSection, moveSection, placeCard } = await import('../src/core/help-edits.js');
  const cats = () => [{ id: 'a', title: 'Первый', icon: '1', sections: [
    { id: 's1', title: 'Раздел 1', note: 'Строка 1', cards: [{ id: 'c1', cover: '🅰', title: 'К1', badge: '', summary: '.', parts: [['', 'Т1']] }] },
    { id: 's2', title: 'Раздел 2', note: '', cards: [{ id: 'c2', cover: '🅱', title: 'К2', badge: '', summary: '.', parts: [['', 'Т2']] }] },
  ] }];
  let edits = setSectionEdit(emptyHelpEdits(), 'a/s2', { title: 'Новое имя', note: 'Новая строка' });
  let result = applyHelpEdits(cats(), edits).categories[0].sections;
  assert.deepEqual(result.map(section => [section.title, section.note]), [['Раздел 1', 'Строка 1'], ['Новое имя', 'Новая строка']]);
  assert.equal(cats()[0].sections[1].title, 'Раздел 2', 'the built-in text is not touched');
  const made = addSection(edits, { category: 'a', title: 'Мой' });
  edits = placeCard(made.edits, 'c1', `a/${made.id}`);
  result = applyHelpEdits(cats(), edits).categories[0].sections;
  assert.deepEqual(result.map(section => section.cards.map(card => card.id)), [[], ['c2'], ['c1']]);
  edits = moveSection(edits, 'a', result.map(section => section.id), made.id, 0);
  assert.equal(applyHelpEdits(cats(), edits).categories[0].sections[0].title, 'Мой');
  // the own section goes: its card does not vanish, it goes back to its own place
  const gone = applyHelpEdits(cats(), removeSection(edits, `a/${made.id}`)).categories[0].sections;
  assert.deepEqual(gone.map(section => section.cards.map(card => card.id)), [['c1'], ['c2']]);
  // a built-in section goes: its cards go to the first one, and it comes back
  const hiddenEdits = removeSection(emptyHelpEdits(), 'a/s2');
  const applied = applyHelpEdits(cats(), hiddenEdits);
  assert.deepEqual(applied.categories[0].sections.map(section => section.cards.map(card => card.id)), [['c1', 'c2']]);
  assert.equal(applied.hiddenSections[0].key, 'a/s2');
  assert.equal(applyHelpEdits(cats(), showSection(hiddenEdits, 'a/s2')).categories[0].sections.length, 2);
  assert.deepEqual(normalizeHelpEdits({ sectionsAdded: [{ id: 'x', category: 'a', title: '' }, { id: 'y', category: 'a', title: 'Ok' }], placed: { c: 'nokey', d: 'a/b' } }).placed, { d: 'a/b' });
});

test('a cover is a few signs or a picture of your own (a safe path); anything else is cut or dropped', async () => {
  const { isImageCover } = await import('../src/core/help-edits.js');
  assert.equal(isImageCover('user/images/help/a.png'), true);
  assert.equal(isImageCover('🙂'), false);
  assert.equal(isImageCover('abc'), false);
  const made = addCustomCard(emptyHelpEdits(), { category: 'a', cover: 'user/images/help/icon.gif', title: 'Ик', parts: [['', 'Т']] });
  assert.equal(made.edits.added[0].cover, 'user/images/help/icon.gif');
  const bad = normalizeHelpEdits({ added: [{ id: 'x', category: 'a', cover: 'https://evil.example/a.png', title: 'Ик', parts: [['', 'Т']] }] });
  assert.equal(bad.added[0].cover, '📄', 'a foreign address is not kept as a picture');
  assert.equal(setCardEdit(emptyHelpEdits(), 'c1', { cover: 'user/images/help/i.webp' }).cards.c1.cover, 'user/images/help/i.webp');
  assert.equal(setCardEdit(emptyHelpEdits(), 'c1', { cover: 'длинная-подпись-слишком' }).cards.c1.cover.length, 12);
});

test('a category has its own sign and name; a category that is one section under its own name keeps the two together', async () => {
  const { setCategoryEdit } = await import('../src/core/help-edits.js');
  const cats = () => [
    { id: 'a', title: 'Первый', icon: '1', sections: [{ id: 's', title: 'Первый', note: '', cards: [{ id: 'c1', cover: '🅰', title: 'К1', badge: '', summary: '.', parts: [['', 'Т']] }] }] },
    { id: 'b', title: 'Второй', icon: '2', sections: [{ id: 't', title: 'Раздел', note: '', cards: [] }, { id: 'u', title: 'Второй', note: '', cards: [] }] },
  ];
  const edits = setCategoryEdit(setCategoryEdit(emptyHelpEdits(), 'a', { icon: 'user/images/help/i.png', title: 'Новое' }), 'b', { title: 'Другое' });
  const result = applyHelpEdits(cats(), edits).categories;
  assert.deepEqual([result[0].icon, result[0].title, result[0].edited], ['user/images/help/i.png', 'Новое', true]);
  assert.equal(result[0].sections[0].title, 'Новое', 'one section under its own name goes with the category');
  assert.deepEqual(result[1].sections.map(section => section.title), ['Раздел', 'Второй'], 'a category of several sections keeps its sections as they are');
  assert.equal(cats()[0].title, 'Первый', 'the built-in text is not touched');
  assert.equal(isEmptyEdits(setCategoryEdit(edits, 'a', {})), false);
  assert.equal(isEmptyEdits(setCategoryEdit(setCategoryEdit(edits, 'a', {}), 'b', {})), true, 'empty values take the built-in ones back');
});
