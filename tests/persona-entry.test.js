import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { ENTRY_ID, startPersonaEntry } from '../src/pud/ui/persona-entry.js';

const wait = () => new Promise(resolve => setTimeout(resolve, 20));

function setup(world) {
  const dom = new JSDOM('<!doctype html><body></body>');
  const handlers = [];
  const chat = { id: 'chat-1' };
  const context = { eventTypes: { CHAT_CHANGED: 'chat_changed' }, eventSource: { on: (_t, fn) => handlers.push(fn), removeListener() {} }, getCurrentChatId: () => chat.id };
  let opened = 0;
  const bridge = { worldPersonas: async () => world, openEncyclopedia: () => { opened += 1; } };
  const go = async id => { chat.id = id; for (const fn of handlers) fn(); await wait(); };
  return { doc: dom.window.document, context, bridge, go, opened: () => opened };
}

test('окно персон мира: включённая и отключённые отдельно, надеть отсюда нельзя, одна кнопка ведёт в энциклопедию', async () => {
  const t = setup({ worldName: 'Бонтен', personas: [{ name: 'Анна', on: true, image: '' }, { name: 'Мику', on: false, image: '' }] });
  const stops = [startPersonaEntry(t.doc, { context: t.context, bridge: t.bridge, quietMs: -1 }), startPersonaEntry(t.doc, { context: t.context, bridge: t.bridge, quietMs: -1 })];
  await t.go('chat-2');
  assert.equal(t.doc.querySelectorAll(`#${ENTRY_ID}`).length, 1, 'два модуля и одно событие: одно окно');
  const box = t.doc.getElementById(ENTRY_ID);
  assert.deepEqual([...box.querySelectorAll('h4')].map(node => node.textContent), ['Включена', 'Отключены']);
  assert.match(box.textContent, /только в энциклопедии/);
  assert.equal(box.querySelector('[data-avatar]'), null);
  box.querySelector('[data-open]').click();
  assert.equal(t.opened(), 1);
  await t.go('');
  await t.go('chat-2');
  assert.equal(t.doc.querySelectorAll(`#${ENTRY_ID}`).length, 0, 'тот же чат через пустой: второй раз окно не спрашивает');
  stops.forEach(stop => stop());
});

test('в чате без мира окна нет; в мире без включённой персоны — предупреждение', async () => {
  const none = setup(null);
  const stop = startPersonaEntry(none.doc, { context: none.context, bridge: none.bridge, quietMs: -1 });
  await none.go('chat-3');
  assert.equal(none.doc.getElementById(ENTRY_ID), null);
  stop();
  const off = setup({ worldName: 'Бонтен', personas: [{ name: 'Мику', on: false, image: '' }] });
  const stopOff = startPersonaEntry(off.doc, { context: off.context, bridge: off.bridge, quietMs: -1 });
  await off.go('chat-4');
  assert.match(off.doc.getElementById(ENTRY_ID).textContent, /Ни одна персона мира не включена/);
  stopOff();
});
