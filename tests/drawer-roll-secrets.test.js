import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body><div id="chat"></div></body></html>', { pretendToBeVisual: true });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.Element = dom.window.Element;
const { mountChatOverlay } = await import('../src/integration/chat-overlay.js');

const view = (director = {}, extra = {}) => ({ chips: true, cast: [{ id: 'm', name: 'Майки', present: true }], leaks: [], director, ...extra });

test('the arrow at the foot rolls a drawer up and brings it back, each on its own', () => {
  const rolls = [];
  const overlay = mountChatOverlay({ onRoll: (side, rolled) => rolls.push([side, rolled]) });
  try {
    overlay.render(view({ open: true }));
    const left = document.getElementById('ku-scene-chips');
    left.querySelector('.ku-roll').click();
    assert.deepEqual(rolls, [['left', true]]);
    overlay.render(view({ open: true, hidden: true }));
    assert.ok(left.classList.contains('ku-rolled') && !left.classList.contains('open'));
    assert.equal(document.documentElement.style.getPropertyValue('--ku-rail-left'), '0px');
    assert.equal(document.documentElement.style.getPropertyValue('--ku-rail-right'), '78px');
    left.querySelector('.ku-roll').click();
    assert.deepEqual(rolls.at(-1), ['left', false]);
  } finally { overlay.unmount(); }
});

test('«Секреты» opens in the drawer: who knows is changed by a tap, a waiting one is answered there', async () => {
  const calls = [];
  const overlay = mountChatOverlay({ onToggleOpen: () => {}, onSecret: payload => { calls.push(payload); }, onReveal: (action, payload) => { calls.push([action, payload.entityId]); } });
  try {
    overlay.render(view({ open: true, techOpen: true }, {
      secrets: 1,
      reveals: [{ messageIndex: 3, entityId: 'm', eventId: 'e1', name: 'Майки', eventText: 'про сестру' }],
      secretList: [{ kind: 'chat', eventId: 'e1', title: 'Сестра жива', text: 'подробности', status: 'в сцене никто не знает', people: [{ id: 'm', name: 'Майки', on: false }] }],
    }));
    const bar = document.getElementById('ku-scene-tech');
    bar.querySelector('.ku-tile[data-pane="secrets"]').click();
    const card = bar.querySelector('.ku-dir-secrets');
    assert.match(card.textContent, /Сестра жива/);
    card.querySelector('.ku-dir-knowers button').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual([calls.at(-1).op, calls.at(-1).eventId, calls.at(-1).entityId, calls.at(-1).on], ['know', 'e1', 'm', true]);
    [...bar.querySelectorAll('.ku-dir-secrets button')].find(item => item.textContent === 'Отметить').click();
    assert.deepEqual(calls.at(-1), ['confirm', 'm']);
  } finally { overlay.unmount(); }
});
