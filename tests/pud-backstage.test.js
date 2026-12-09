/** Закулисный декор: плёнка на хвосте гуляющего котика. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { startHub } from '../src/pud/ui/hub.js';
import { startWalkCat } from '../src/pud/ui/walkcat.js';

test('хаб настроек: эквалайзера нет, ссылки внизу на месте; кота, чиби, пульта и спящего котика нет', () => {
  const { document } = new JSDOM('<!doctype html><body><div id="top-settings-holder"></div></body>', { pretendToBeVisual: true }).window;
  const undo = startHub(document, { settings: { windows: {} }, save() {}, stopAll() {} });
  assert.ok(document.querySelector('.pud-hub .pud-links a'));
  for (const gone of ['.pud-eq-spot', '.pud-eq', '.pud-sleepcat', '.pud-chibi-spot', '.pud-cat-spot', '.pud-con-spot', '[data-companion-field]']) assert.equal(document.querySelector(gone), null, gone);
  undo();
});

test('гуляющий котик: на кончике хвоста катушка с плёнкой, и хвост с ней виляет вместе', () => {
  const { document } = new JSDOM('<!doctype html><body><div id="send_form"></div></body>', { pretendToBeVisual: true }).window;
  const context = { eventTypes: { STREAM_TOKEN_RECEIVED: 'tok' }, eventSource: { on() {}, removeListener() {} } };
  const undo = startWalkCat(document, { context });
  const tail = document.querySelector('.pud-cat-tail');
  assert.ok(tail.querySelector('.pud-film-reel'), 'катушка внутри группы хвоста');
  assert.ok(tail.querySelector('.pud-film-ribbon'), 'плёнка тянется следом');
  undo();
});
