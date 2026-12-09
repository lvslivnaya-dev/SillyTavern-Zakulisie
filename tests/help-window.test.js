import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { startHelpWindow } from '../src/pud/ui/help-window.js';

const page = () => new JSDOM('<!doctype html><body></body>', { pretendToBeVisual: true }).window;

test('the help is a window of its own: it opens from the bridge, is drawn once, stays open, and tells the top bar', () => {
  const { document } = page();
  const calls = [];
  const bridge = {
    createPage: (container, spec, isVisible) => { calls.push({ container, spec, visibleAtStart: isVisible() }); return { refresh: () => calls.push('refresh'), destroy: () => calls.push('destroy') }; },
    onHelpToggle: open => calls.push(`toggle:${open}`),
  };
  const settings = { windows: {} };
  const stop = startHelpWindow(document, { settings, save() {}, bridge });
  assert.equal(bridge.helpWindow.isOpen, false);
  bridge.helpWindow.toggle();
  assert.equal(bridge.helpWindow.isOpen, true);
  assert.equal(calls.find(item => item?.spec)?.spec.tab, 'help');
  assert.equal(calls.find(item => item?.spec)?.visibleAtStart, true);
  // another window is pressed on the top bar, the document is clicked, Esc: the help stays
  document.body.click();
  assert.equal(bridge.helpWindow.isOpen, true);
  // the cross closes it, the next open only redraws the same page
  document.querySelector('.pud-win-close').click();
  assert.equal(bridge.helpWindow.isOpen, false);
  bridge.helpWindow.open();
  assert.equal(calls.filter(item => item?.spec).length, 1);
  assert.ok(calls.includes('refresh'));
  assert.deepEqual(calls.filter(item => typeof item === 'string' && item.startsWith('toggle')), ['toggle:true', 'toggle:false', 'toggle:true']);
  // it can be resized: the native corner of the window
  assert.ok(document.querySelector('.pud-helpwin'));
  assert.ok(document.querySelector('#pud-help-layer .pud-helpwin'), 'the window has a layer of its own, above the windows of the Studio');
  stop();
  assert.equal(bridge.helpWindow, undefined);
  assert.equal(document.querySelector('.pud-helpwin'), null);
  assert.equal(document.querySelector('#pud-help-layer'), null, 'the layer goes with it');
});

test('without the page of the Studio there is no window (the old tab stays)', () => {
  const { document } = page();
  const bridge = {};
  startHelpWindow(document, { settings: { windows: {} }, save() {}, bridge });
  assert.equal(bridge.helpWindow, undefined);
});
