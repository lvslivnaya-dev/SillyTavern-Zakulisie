/** Quotes around the selected words of a post being written. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { MARKS, markSelection, mountQuoteChip } from '../src/integration/quote-chip.js';

const [chevrons] = MARKS;
const put = (value, change) => value.slice(0, change.from) + change.text + value.slice(change.to);

test('the selection is wrapped with the spaces left outside, and a second press takes the marks off', () => {
  const value = 'Я устал  сказал он';
  const change = markSelection(value, 0, 9, chevrons);
  assert.equal(put(value, change), '«Я устал»  сказал он');
  const marked = put(value, change);
  assert.equal(put(marked, markSelection(marked, ...change.select, chevrons)), value, 'the marks inside the selection');
  assert.equal(put(marked, markSelection(marked, 1, 8, chevrons)), value, 'the marks just outside it');
  assert.equal(markSelection(value, 7, 9, chevrons), null, 'only spaces');
});

test('the buttons show up over a selection in the input line and wrap it', () => {
  const dom = new JSDOM('<textarea id="send_textarea"></textarea><textarea id="other"></textarea>');
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  const chip = mountQuoteChip();
  const input = document.getElementById('send_textarea');
  let typed = 0;
  input.addEventListener('input', () => { typed += 1; });
  input.value = 'привет всем';
  input.focus();
  input.setSelectionRange(0, 6);
  document.dispatchEvent(new window.Event('selectionchange'));
  const bar = document.getElementById('ku-quote-chip');
  assert.equal(bar.hidden, false);
  bar.querySelector('[data-mark="chevrons"]').click();
  assert.equal(input.value, '«привет» всем');
  assert.equal(typed, 1, 'the tavern is told the text changed');
  input.setSelectionRange(0, 0);
  document.dispatchEvent(new window.Event('selectionchange'));
  assert.equal(bar.hidden, true);
  const other = document.getElementById('other');
  other.value = 'не наше поле';
  other.focus();
  other.setSelectionRange(0, 3);
  document.dispatchEvent(new window.Event('selectionchange'));
  assert.equal(bar.hidden, true);
  chip.unmount();
  assert.equal(document.getElementById('ku-quote-chip'), null);
});
