import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { watchSpaces } from '../src/integration/chat-spaces.js';

test('special spaces in messages are shown as ordinary ones, also in what arrives later; the rest of the page is left alone', async () => {
  const { window } = new JSDOM('<div id="chat"><div class="mes_text">один\u2007два\u202Fтри</div><div class="name">а\u202Fб</div></div>');
  const chat = window.document.getElementById('chat');
  const stop = watchSpaces(chat);
  const text = chat.querySelector('.mes_text');
  assert.equal(text.textContent, 'один два три');
  assert.equal(chat.querySelector('.name').textContent, 'а\u202Fб');
  text.innerHTML = '<p><q>сно\u202Fва</q></p>';
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(text.textContent, 'сно ва');
  text.querySelector('q').firstChild.nodeValue = 'пе\u2007чать';
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(text.textContent, 'пе чать');
  stop();
});
