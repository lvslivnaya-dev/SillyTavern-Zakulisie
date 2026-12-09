import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const { window } = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = window;
globalThis.document = window.document;
const { setBigView, watchBigViewExit } = await import('../src/ui/pages/big-view.js');

function page() {
  const host = document.createElement('div');
  document.body.append(host);
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = '<div class="backdrop"><div class="studio"><button id="b">x</button></div></div>';
  return { host, root, button: root.getElementById('b') };
}

test('the window of the page becomes as big as the screen and goes back; the full-screen API of the browser is asked for on the window itself', () => {
  const { host, root, button } = page();
  const asked = [];
  host.requestFullscreen = () => { asked.push('request'); return Promise.resolve(); };
  setBigView(button, true);
  assert.ok(root.querySelector('.backdrop').classList.contains('ke-bigview'));
  assert.deepEqual(asked, ['request']);
  setBigView(button, false);
  assert.ok(!root.querySelector('.backdrop').classList.contains('ke-bigview'));
});

test('without the full-screen API (or when the browser refuses) the window is still big; nothing throws', async () => {
  const { host, root, button } = page();
  host.requestFullscreen = () => Promise.reject(new Error('not allowed'));
  setBigView(button, true);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.ok(root.querySelector('.backdrop').classList.contains('ke-bigview'));
  setBigView(null, true);
});

test('the exit of the browser from the full screen is told to the page', () => {
  let exits = 0;
  const stop = watchBigViewExit(() => { exits += 1; });
  document.dispatchEvent(new window.Event('fullscreenchange'));
  assert.equal(exits, 1);
  stop();
  document.dispatchEvent(new window.Event('fullscreenchange'));
  assert.equal(exits, 1);
});
