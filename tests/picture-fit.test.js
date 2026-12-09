import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { attachPictureRoot, configurePictureFit, dragged, faceCss, fitCss, movable, normalizeFit } from '../src/shared/picture-fit.js';

test('only files of the tavern are moved; the choice becomes one rule per file', () => {
  assert.ok(movable('/user/images/a%20b.png'));
  for (const src of ['data:image/png;base64,AA', 'https://x/y.png', '//x/y.png', '/scripts/extensions/x.png', '']) assert.ok(!movable(src), src);
  assert.deepEqual(normalizeFit({ x: 140, y: -3, z: 9 }), { x: 100, y: 0, z: 4 });
  const css = fitCss({ '/user/images/a.png': { x: 20, y: 80, z: 2 }, 'data:x': { x: 1 } });
  assert.ok(css.startsWith('img[src="/user/images/a.png"], img[src^="/user/images/a.png?t="] {'));
  assert.match(css, /object-position: 20% 80%/);
  assert.match(css, /object-view-box: inset\(40% 40% 10% 10%\)/);
  assert.doesNotMatch(css, /data:x/);
  assert.match(fitCss({ '/a.png': { whole: true } }, '.scope'), /\.scope img\[src="\/a\.png"\][^{]*\{ object-fit: contain/);
  assert.doesNotMatch(fitCss({ '/a".png': {} }), /\/a"\.png/, 'a quote cannot break the rule');
});

test('dragging moves the picture only where it does not fit', () => {
  const wide = { dx: -50, dy: -50, frameWidth: 100, frameHeight: 100, width: 200, height: 100 };
  assert.deepEqual(dragged(normalizeFit({}), wide), { x: 100, y: 50, z: 1 });
  assert.equal(dragged(normalizeFit({ z: 2 }), wide).y, 100, 'zoomed in, it moves both ways');
});

test('the button over a picture opens the frame; the choice is kept and reaches every attached root', () => {
  const dom = new JSDOM('<div id="ku-scene-chips"><img src="/user/images/a.png"></div><div class="mes"><img id="chat" src="/user/images/a.png"></div><div id="host"></div>', { pretendToBeVisual: true });
  const doc = dom.window.document;
  dom.window.HTMLElement.prototype.getBoundingClientRect = function () { return { left: 10, top: 10, right: 210, bottom: 270, width: 200, height: 260 }; };
  let saved = {};
  configurePictureFit({ read: () => saved, write: next => { saved = next; } });
  const shadow = doc.getElementById('host').attachShadow({ mode: 'open' });
  shadow.innerHTML = '<img src="/user/images/a.png">';
  const stops = [attachPictureRoot(doc), attachPictureRoot(shadow)];
  const over = element => element.dispatchEvent(new dom.window.MouseEvent('pointerover', { bubbles: true, composed: false, clientX: 20, clientY: 20 }));
  try {
    over(doc.getElementById('chat'));
    assert.equal(doc.querySelector('.ku-fit-btn'), null, 'a picture of the chat itself is left alone');
    over(doc.querySelector('#ku-scene-chips img'));
    doc.querySelector('.ku-fit-btn').click();
    const editor = doc.querySelector('.ku-fit-back');
    assert.ok(editor);
    assert.deepEqual(saved, {}, 'opening alone changes nothing');
    const whole = editor.querySelector('input[type="checkbox"]');
    whole.checked = true;
    whole.dispatchEvent(new dom.window.Event('change'));
    assert.equal(saved['/user/images/a.png'].whole, true);
    for (const root of [doc.head, shadow]) assert.match(root.querySelector('style[data-ku-picture-fit]').textContent, /object-fit: contain !important/);
    [...editor.querySelectorAll('button')].find(item => item.textContent === 'Как было').click();
    assert.deepEqual(saved, {});
    assert.equal(doc.querySelector('.ku-fit-back'), null);
    over(shadow.querySelector('img'));
    assert.ok(shadow.querySelector('.ku-fit-btn'), 'inside a window too');
  } finally { for (const stop of stops) stop(); }
  assert.equal(doc.querySelector('style[data-ku-picture-fit]'), null);
});

test('a persona framed in its card is framed the same wherever the tavern shows it', () => {
  const fit = { x: 20, y: 0, z: 2 };
  const css = faceCss([{ avatar: '1-.png', image: '/api/card.png' }, { avatar: '2-.png', image: '/api/other.png' }], { '/api/card.png': fit });
  assert.match(css, /type=persona&file=1-\.png/);
  assert.match(css, /content: url\("\/api\/card\.png"\)/);
  assert.match(css, /object-view-box: inset/);
  assert.doesNotMatch(css, /2-\.png/, 'a card that was never framed leaves the face alone');
  assert.match(faceCss([{ avatar: '3-.png', image: '' }], { '/User Avatars/3-.png': fit }), /content: url\("\/User Avatars\/3-\.png"\)/);
  assert.match(fitCss({ '/User Avatars/3-.png?t=5': fit }), /img\[src\^="\/User Avatars\/3-\.png\?t="\]/, 'a fresh copy of the file is the same picture');
});
