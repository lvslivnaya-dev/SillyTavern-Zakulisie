import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body><div id="chat"></div></body></html>', { pretendToBeVisual: true });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.Element = dom.window.Element;
const { mountChatOverlay } = await import('../src/integration/chat-overlay.js');

const view = (director = {}, extra = {}) => ({ chips: true, cast: [{ id: 'm', name: 'Майки', present: true }], leaks: [], director, ...extra });

test('there is no rolled-up drawer any more: the dock is always there and an old rolled state is ignored', () => {
  const overlay = mountChatOverlay({ onRoll: () => {} });
  try {
    overlay.render(view({ open: true, hidden: true }));
    const left = document.getElementById('ku-scene-chips');
    assert.equal(left.classList.contains('ku-rolled'), false);
    assert.ok(left.classList.contains('open'));
    assert.ok(document.getElementById('ku-dock'), 'the dock with the scene card is there');
    assert.equal(document.documentElement.style.getPropertyValue('--ku-rail-left'), '0px');
    assert.equal(document.documentElement.style.getPropertyValue('--ku-rail-right'), '0px');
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
    const bar = document.getElementById('ku-scene-chips');
    document.querySelector('.ku-tile[data-pane="secrets"]').click();
    const card = bar.querySelector('.ku-dir-secrets');
    assert.match(card.textContent, /Сестра жива/);
    card.querySelector('.ku-dir-knowers button').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual([calls.at(-1).op, calls.at(-1).eventId, calls.at(-1).entityId, calls.at(-1).on], ['know', 'e1', 'm', true]);
    [...bar.querySelectorAll('.ku-dir-secrets button')].find(item => item.textContent === 'Отметить').click();
    assert.deepEqual(calls.at(-1), ['confirm', 'm']);
  } finally { overlay.unmount(); }
});
