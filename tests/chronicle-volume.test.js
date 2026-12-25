/** The chapter window: how long the chapter comes out. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { buildSummaryRequest } from '../src/integration/scene-close.js';
import { createChronicleWindow } from '../src/integration/chronicle-window.js';

const flush = () => new Promise(resolve => setTimeout(resolve, 0));

test('volume: «Коротко» asks to compress, the usual size keeps every item', () => {
  const items = [{ text: 'Пришли домой.' }];
  const usual = buildSummaryRequest('', items, { words: 200 })[1].content;
  assert.match(usual, /no fewer than 140/);
  assert.match(usual, /Every numbered item/);
  const short = buildSummaryRequest('', items, { words: 80, brief: true })[1].content;
  assert.match(short, /no more than 104/);
  assert.doesNotMatch(short, /Every numbered item/);
});

test('window: the size goes to the model, another size rewrites from the same list, a hand-edited text stays', async () => {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost/' });
  const before = { document: globalThis.document, localStorage: globalThis.localStorage };
  globalThis.document = dom.window.document;
  Object.defineProperty(globalThis, 'localStorage', { value: dom.window.localStorage, configurable: true, writable: true });
  try {
    const calls = [];
    const window = createChronicleWindow({
      call: async (op, payload) => { calls.push([op, payload]); return { from: 1, to: 4, text: `текст ${calls.length}`, title: 'Глава' }; },
      notify: () => {},
    });
    window.open({ kind: 'chapter', from: 1, to: 4, read: true });
    await flush();
    const chip = label => [...document.querySelectorAll('.ku-cw-volume button')].find(node => node.textContent === label);
    assert.deepEqual(calls[0], ['onChronicleChapterDraft', { from: 1, to: 4, volume: 'normal' }]);
    chip('Коротко').click();
    await flush();
    assert.deepEqual(calls[1], ['onChronicleDraftSummary', { volume: 'short' }]);
    assert.equal(chip('Коротко').getAttribute('aria-pressed'), 'true');
    assert.equal(localStorage.getItem('ku-chronicle-volume'), 'short');
    document.querySelector('.ku-cw-text').value = 'мои слова';
    chip('Подробно').click();
    await flush();
    assert.equal(calls.length, 2, 'her own text is not written over');
    assert.equal(document.querySelector('.ku-cw-text').value, 'мои слова');
    window.close();
  } finally {
    globalThis.document = before.document;
    Object.defineProperty(globalThis, 'localStorage', { value: before.localStorage, configurable: true, writable: true });
  }
});
