import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createHud } from '../src/integration/overlay-hud.js';

test('a drawer she is typing in stays the same element with the focus through a redraw of the dock', () => {
  const dom = new JSDOM('<div id="chat"></div><div id="send_form"></div>');
  const previous = { window: globalThis.window, document: globalThis.document, Element: globalThis.Element };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, Element: dom.window.Element });
  try {
    const hud = createHud({});
    const draw = nodes => hud.render({ show: true, dock: nodes, left: [], right: [], book: { open: false } });
    const drawer = document.createElement('section');
    const field = document.createElement('textarea');
    drawer.append(field);
    draw([document.createElement('section'), drawer]);
    field.focus();
    let blurred = 0;
    field.addEventListener('blur', () => { blurred += 1; });
    const before = document.createElement('section');
    const card = document.createElement('div');
    draw([before, drawer, card]);
    assert.equal(document.activeElement, field);
    assert.equal(blurred, 0);
    assert.deepEqual([...document.getElementById('ku-dock').children], [before, drawer, card]);
  } finally { Object.assign(globalThis, previous); }
});
