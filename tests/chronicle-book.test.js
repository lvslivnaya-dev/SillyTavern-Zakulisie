import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createChronicleBook } from '../src/integration/chronicle-book.js';
import { editSummaryMeta, addScene, emptyChronicle, mergeSummaries, summaryLabel, tagList } from '../src/core/index.js';

const wait = () => new Promise(resolve => setTimeout(resolve, 0));

test('the book: every record with its tags, search by words, by tag and by meaning, edit with the people marked', async () => {
  const dom = new JSDOM('<body></body>');
  globalThis.document = dom.window.document;
  const calls = [];
  let summaries = [
    { id: 'c1', level: 0, seq: 1, text: 'Аанг и Зуко поспорили о власти у башни.', title: 'Спор о власти', tags: ['власть'], cast: ['Аанг', 'Зуко'], parentId: 'a1' },
    { id: 'c2', level: 0, seq: 2, text: 'Сокка требовал мяса, Катара смеялась.', title: 'Ужин', tags: ['быт'], parentId: 'a1' },
    { id: 'c3', level: 0, seq: 3, text: 'Тоф ушла одна на рассвете.', title: 'Уход Тоф', tags: ['власть', 'тоф'] },
    { id: 'a1', level: 1, seq: 1, text: 'Спор и ужин.', title: 'Первый вечер', childIds: ['c1', 'c2'] },
  ];
  const book = createChronicleBook({
    get: () => ({ chronicle: { summaries }, ranges: { c1: { from: 1, to: 15 } }, cast: ['Аанг', 'Зуко'], mode: 'manual' }),
    call: async (op, payload) => {
      calls.push([op, payload]);
      if (op === 'onSenseSearch') return payload.texts.map(text => (/Тоф/.test(text) ? 0.9 : 0.1));
      return true;
    },
    notify: () => {}, changed: () => {},
  });
  book.open();
  const body = () => dom.window.document.querySelector('.ku-bk').textContent;
  const press = label => { const found = [...dom.window.document.querySelectorAll('.ku-bk button')].find(item => item.textContent === label || item.title === label); assert.ok(found, `no button «${label}»`); found.click(); };
  // not a search: arcs and free chapters, an arc shows its chapters inside
  assert.match(body(), /Первый вечер[\s\S]*Спор о власти[\s\S]*Ужин/);
  assert.match(body(), /Уход Тоф/);
  assert.match(body(), /#1–#15/);
  // by tag
  press('#власть');
  assert.doesNotMatch(body(), /Ужин/);
  assert.match(body(), /Спор о власти/);
  assert.match(body(), /Уход Тоф/);
  press('сбросить');
  // by words
  const input = dom.window.document.querySelector('.ku-bk input[aria-label="Поиск"]');
  input.value = 'мяса';
  input.dispatchEvent(new dom.window.Event('input'));
  assert.match(body(), /Ужин/);
  assert.doesNotMatch(body(), /Уход Тоф/);
  // by meaning: the closest first
  const mode = dom.window.document.querySelector('.ku-bk select');
  mode.value = 'sense';
  mode.dispatchEvent(new dom.window.Event('change'));
  input.value = 'кто ушёл в одиночку';
  input.dispatchEvent(new dom.window.Event('input'));
  press('Найти');
  await wait();
  assert.equal(calls.at(-1)[0], 'onSenseSearch');
  assert.ok(body().indexOf('Уход Тоф') < body().indexOf('Ужин'));
  // edit: title, tags and the four lists of people are sent
  press('✎ Править');
  const fields = [...dom.window.document.querySelectorAll('.ku-bk-edit input')];
  const byLabel = label => fields.find(field => field.getAttribute('aria-label') === label);
  byLabel('Знают').value = 'Катара';
  byLabel('Знают').dispatchEvent(new dom.window.Event('input'));
  byLabel('Теги').value = 'власть, #Тоф';
  byLabel('Теги').dispatchEvent(new dom.window.Event('input'));
  press('Сохранить');
  await wait();
  const [op, payload] = calls.at(-1);
  assert.equal(op, 'onChronicleMeta');
  assert.equal(payload.knows, 'Катара');
  assert.equal(payload.tags, 'власть, #Тоф');
});

test('the people of a record are cleaned, tags are lower-case words, and the model gets them in the label of the chapter', () => {
  let chronicle = addScene(emptyChronicle(), { id: 'a', text: 'Первая глава.', messageCount: 3, title: 'Начало', tags: ['#Бой', 'бой'], cast: 'Аанг, Зуко, Аанг' });
  chronicle = addScene(chronicle, { id: 'b', text: 'Вторая глава.', messageCount: 3 });
  chronicle = editSummaryMeta(chronicle, 'a', { knows: 'Тоф', away: ['Катара'] });
  assert.deepEqual(chronicle.summaries[0].cast, ['Аанг', 'Зуко']);
  assert.deepEqual(chronicle.summaries[0].tags, ['бой']);
  assert.equal(summaryLabel(chronicle.summaries[0], 1, true), 'Глава 1 «Начало» (были: Аанг, Зуко · не было: Катара · знают: Тоф)');
  const arc = mergeSummaries(chronicle, ['a', 'b'], { id: 'arc', text: 'Арка.', title: 'Первая арка' });
  assert.equal(summaryLabel(arc.summaries.at(-1), 1, true), 'Арка 1 «Первая арка»');
  assert.deepEqual(tagList('Тоф, #тоф, Бой'), ['тоф', 'бой']);
  assert.throws(() => editSummaryMeta(chronicle, 'a', { text: '  ' }), /не может быть пустым/);
});
