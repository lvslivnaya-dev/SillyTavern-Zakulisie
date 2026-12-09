import test from 'node:test';
import assert from 'node:assert/strict';
import { applyFormat, linkTo, parseBlocks, parseGoTarget, parseInline, stripMarkup } from '../src/core/rich-text.js';

test('marks of a line: bold, italic, strike, code, a link, an escaped sign; snake_case is left alone', () => {
  const kinds = source => parseInline(source).map(kid => kid.t);
  assert.deepEqual(kinds('a **b** *c* ~~d~~ `e` [f](https://x.y/z)'), ['text', 'b', 'text', 'i', 'text', 's', 'text', 'code', 'text', 'a']);
  assert.deepEqual(parseInline('сло_во_снова'), [{ t: 'text', text: 'сло_во_снова' }]);
  assert.deepEqual(parseInline('_курсив_ тут').map(kid => kid.t), ['i', 'text']);
  assert.deepEqual(parseInline('\\*не курсив\\*'), [{ t: 'text', text: '*не курсив*' }]);
  assert.deepEqual(parseInline('**жирный *и* курсив**')[0].kids.map(kid => kid.t), ['text', 'i', 'text']);
  // only http(s) links are links: nothing else becomes an address
  assert.deepEqual(parseInline('[x](javascript:alert(1))').map(kid => kid.t), ['text']);
  assert.equal(parseInline('[x](https://a.b)')[0].href, 'https://a.b');
});

test('blocks: headings, lists (grouped), a quote, a line; a text without line breaks goes by sentences; every line is a paragraph', () => {
  const blocks = parseBlocks('# Раз\n## Два\n- а\n- б\n1. в\n2. г\n> цитата\n---\nпросто строка');
  assert.deepEqual(blocks.map(block => block.type + (block.level ?? '')), ['h1', 'h2', 'ul', 'ol', 'quote', 'hr', 'p']);
  assert.equal(blocks[2].items.length, 2);
  assert.equal(blocks[3].items.length, 2);
  assert.equal(parseBlocks('Первое предложение. Второе предложение.').length, 2);
  assert.equal(parseBlocks('Строка один\nСтрока два').length, 2);
  assert.deepEqual(parseBlocks(''), []);
});

test('without the marks: for the search and the short line', () => {
  assert.equal(stripMarkup('**Жирный** и *курсив*\n- пункт\n[ссылка](https://a.b)'), 'Жирный и курсив пункт ссылка');
});

test('the editor puts marks on and takes them off', () => {
  assert.deepEqual(applyFormat('привет мир', 0, 6, 'bold'), { value: '**привет** мир', start: 2, end: 8 });
  assert.equal(applyFormat('**привет** мир', 0, 10, 'bold').value, 'привет мир', 'a second press takes the mark off');
  assert.equal(applyFormat('', 0, 0, 'italic').value, '*курсив*', 'nothing chosen: a word to type over');
  assert.deepEqual(applyFormat('слово', 0, 5, 'link'), { value: '[слово](https://)', start: 8, end: 16 });
  assert.equal(applyFormat('a\nb', 0, 3, 'ul').value, '- a\n- b');
  assert.equal(applyFormat('a\nb', 0, 3, 'ol').value, '1. a\n2. b');
  assert.equal(applyFormat('- a\n- b', 0, 7, 'ul').value, 'a\nb', 'the list is taken off');
  assert.equal(applyFormat('Заголовок', 3, 3, 'h1').value, '# Заголовок');
  assert.equal(applyFormat('# Заголовок', 3, 3, 'h2').value, '## Заголовок', 'another level replaces the old one');
  assert.equal(applyFormat('x\ny', 0, 1, 'quote').value, '> x\ny', 'only the lines the selection touches');
  assert.equal(applyFormat('текст', 5, 5, 'hr').value, 'текст\n---\n');
});

test('links inside the extension: only the three known kinds, nothing else becomes an address', () => {
  const [link] = parseInline('[карта](go:card:e-worlds)');
  assert.equal(link.t, 'a');
  assert.deepEqual(parseGoTarget(link.href), { kind: 'card', id: 'e-worlds' });
  assert.deepEqual(parseGoTarget('go:tab:encyclopedia'), { kind: 'tab', id: 'encyclopedia' });
  assert.deepEqual(parseGoTarget('go:settings:loregate'), { kind: 'settings', id: 'loregate' });
  for (const bad of ['go:evil:x', 'go:tab:', 'javascript:alert(1)', 'https://a.b', '', null]) assert.equal(parseGoTarget(bad), null, String(bad));
  assert.deepEqual(parseInline('[x](go:evil:x)').map(kid => kid.t), ['text']);
  assert.equal(stripMarkup('[слово](go:tab:cards) тут'), 'слово тут');
  assert.deepEqual(linkTo('привет мир', 7, 10, 'tab:cards'), { value: 'привет [мир](go:tab:cards)', start: 7, end: 26 });
  assert.equal(linkTo('', 0, 0, 'tab:cards', 'Карточки').value, '[Карточки](go:tab:cards)', 'nothing selected: the name of the place');
});
