import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { openPopout, popoutSupported } from '../src/shared/popout.js';

function pages() {
  const main = new JSDOM('<!doctype html><html class="theme"><head><style id="t">.a{color:red}</style></head><body class="pud-on"><section id="w" class="pud-win"><button id="b">ок</button></section><p id="after"></p></body></html>', { pretendToBeVisual: true });
  const popup = new JSDOM('<!doctype html><html><head></head><body></body></html>', { pretendToBeVisual: true });
  return { main, popup };
}

test('a window is carried to a window of the browser with the styles and the classes of the page, and comes back to its own place', () => {
  const { main, popup } = pages();
  const doc = main.window.document;
  let asked = '';
  main.window.open = (url, name, features) => { asked = features; return popup.window; };
  assert.equal(popoutSupported(doc), true);
  const node = doc.getElementById('w');
  let clicked = 0;
  node.querySelector('#b').addEventListener('click', () => { clicked += 1; });
  let out = 0, back = 0;
  const result = openPopout(node, { title: 'Окно', width: 800, height: 600, onOut: () => { out += 1; }, onBack: () => { back += 1; } });
  assert.ok(result?.isOpen);
  assert.match(asked, /popup=yes,width=800,height=600/);
  assert.equal(node.ownerDocument, popup.window.document, 'the element stands in the new window');
  assert.equal(popup.window.document.title, 'Окно');
  assert.equal(popup.window.document.documentElement.className, 'theme', 'the classes of <html> are copied');
  assert.equal(popup.window.document.body.classList.contains('pud-on'), true, 'the classes of <body> are copied');
  assert.ok([...popup.window.document.head.querySelectorAll('style')].some(style => style.textContent === '.a{color:red}'), 'the styles of the page are copied');
  assert.equal(node.classList.contains('zk-popped'), true);
  node.querySelector('#b').click();
  assert.equal(clicked, 1, 'the buttons of the window still work');
  assert.equal(out, 1);
  result.close();
  assert.equal(result.isOpen, false);
  assert.equal(node.ownerDocument, doc, 'the element is home again');
  assert.equal(node.nextElementSibling?.id, 'after', 'in its own place');
  assert.equal(node.classList.contains('zk-popped'), false);
  assert.equal(back, 1);
  result.close();
  assert.equal(back, 1, 'the second close does nothing');
});

test('while a window is out, a style that the page changes follows into it; a blocked popup gives null and changes nothing', async () => {
  const { main, popup } = pages();
  const doc = main.window.document;
  main.window.open = () => popup.window;
  const node = doc.getElementById('w');
  const result = openPopout(node, {});
  doc.getElementById('t').textContent = '.a{color:blue}';
  doc.body.classList.add('night');
  await new Promise(resolve => setTimeout(resolve, 300));
  assert.ok([...popup.window.document.head.querySelectorAll('style')].some(style => style.textContent === '.a{color:blue}'), 'the new text of a style');
  assert.equal(popup.window.document.body.classList.contains('night'), true, 'the new class of the body');
  result.close();
  const blocked = pages().main.window;
  blocked.open = () => null;
  const other = blocked.document.getElementById('w');
  assert.equal(openPopout(other, {}), null);
  assert.equal(other.ownerDocument, blocked.document, 'nothing moved');
});

test('a window of Закулисье: the button carries it out, the same button or the cross brings it back, the place on the page is not touched', async () => {
  const { createWindow } = await import('../src/pud/ui/window.js');
  const { main, popup } = pages();
  const doc = main.window.document;
  main.window.open = () => popup.window;
  const store = {};
  const api = createWindow(doc, { id: 'demo', title: 'Демо', icon: 'card', width: 600, height: 400, store, save() {} });
  api.open();
  const before = { ...api.rect };
  doc.querySelector('.pud-win-pop').click();
  assert.equal(api.isPopped, true);
  assert.equal(api.element.ownerDocument, popup.window.document);
  assert.equal(doc.querySelector('.pud-win-pop')?.classList.contains('on') ?? true, true);
  api.open();
  assert.equal(api.isPopped, true, 'opening a window that is out only looks for it');
  popup.window.document.querySelector('.pud-win-pop').click();
  assert.equal(api.isPopped, false, 'the same button brings it back');
  assert.equal(api.element.ownerDocument, doc);
  assert.deepEqual(api.rect, before, 'the place and the size on the page are as they were');
  assert.deepEqual(store, {}, 'nothing of the new window was remembered as the place of the window');
  doc.querySelector('.pud-win-pop').click();
  api.close();
  assert.equal(api.isPopped, false, 'closing brings it back and hides it');
  assert.equal(api.isOpen, false);
  api.destroy();
});
