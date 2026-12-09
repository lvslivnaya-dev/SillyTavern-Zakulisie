/** Закреплённые разделы: список, мир открытого чата, кнопки на панели. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { PIN_LIMIT, chatWorldId, normalizePins, togglePin } from '../src/core/encyclopedia-pins.js';
import { addEntry, addWorld, attachCard, emptyWorlds, looseAttached, putInside, takeOut, updateWorld } from '../src/core/worlds.js';
import { emptySelection, setWorldOn } from '../src/core/worlds-chat.js';
import { pinButtons } from '../src/ui/encyclopedia-pins.js';
import { mountWindowButtons } from '../src/integration/shell.js';
import { WINDOWS } from '../src/ui/layout.js';

/** A chat in which every world was switched on by hand (worlds without a narrator card are off by themselves). */
const everyWorld = () => ({ worlds: new Proxy({}, { get: () => true }), entries: {} });

test('pins: rubbish is dropped, a category of one type is pinned as a whole, the bar holds a limited number', () => {
  assert.deepEqual(normalizePins([{ group: 'place', type: 'city' }, { group: 'place', type: 'city' }, { group: 'history', type: 'event' }, { group: 'nothing' }, null]),
    [{ group: 'place', type: 'city' }, { group: 'history', type: 'all' }]);
  assert.deepEqual(togglePin([{ group: 'place', type: 'all' }], { group: 'place', type: 'all' }), { pins: [], pinned: false });
  const full = ['continent', 'country', 'region', 'city', 'village', 'district', 'infrastructure', 'room'].map(type => ({ group: 'place', type }));
  assert.equal(full.length, PIN_LIMIT);
  assert.throws(() => togglePin(full, { group: 'people', type: 'all' }), /помещается/);
});

test('the world of a chat: the one tied to its narrator, else the only one on; no chat means no world', () => {
  let data = addWorld(emptyWorlds(), { name: 'Свой', kind: 'original' }).data;
  const [own] = data.worlds;
  assert.equal(chatWorldId(data, everyWorld(), []), '');
  assert.equal(chatWorldId(data, everyWorld(), ['kira.png']), own.id);
  data = addWorld(data, { name: 'Второй', kind: 'original' }).data;
  const second = data.worlds[1];
  assert.equal(chatWorldId(data, everyWorld(), ['kira.png']), '', 'two worlds and no way to tell');
  assert.equal(chatWorldId(data, everyWorld(), ['kira.png'], second.id), second.id, 'the one looked at last');
  data = updateWorld(data, own.id, { narrators: ['kira.png'] }).data;
  assert.equal(chatWorldId(data, everyWorld(), ['kira.png'], second.id), own.id);
  assert.equal(chatWorldId(data, { worlds: { [own.id]: false, [second.id]: true }, entries: {} }, ['other.png']), second.id);
});

test('inside: a card cannot lie inside itself; taken out it rises one level', () => {
  let data = addWorld(emptyWorlds(), { name: 'Свой' }).data;
  const worldId = data.worlds[0].id;
  const make = (name, extra = {}) => { const made = addEntry(data, { worldId, type: 'city', name, ...extra }); data = made.data; return made.entry; };
  const top = make('Страна');
  const city = make('Город', { parentId: top.id });
  const house = make('Дом', { parentId: city.id });
  assert.throws(() => putInside(data, house.id, top.id), /внутри самой себя/);
  assert.throws(() => putInside(data, city.id, city.id), /внутри самой себя/);
  data = attachCard(data, city.id, data.entries.find(item => item.id === city.id).sections[0].id, house.id).data;
  assert.deepEqual(looseAttached(data, city.id), [], 'what lies inside is not a loose tie');
  data = takeOut(data, city.id, house.id);
  assert.equal(data.entries.find(item => item.id === house.id).parentId, top.id);
  assert.deepEqual(looseAttached(data, city.id), []);
});

test('the pins stand on the bar before «Альбом» and «Справочник» and are replaced as a set', () => {
  const dom = new JSDOM('<div id="top-settings-holder"><div id="persona-management-button"></div></div>');
  const before = globalThis.document;
  globalThis.document = dom.window.document;
  try {
    const bar = mountWindowButtons(WINDOWS, { onOpen() {} });
    const pressed = [];
    const order = () => [...document.querySelectorAll('.ku-winbtn')].map(node => node.dataset.window ?? node.dataset.pin);
    bar.setPins(pinButtons([{ group: 'place', type: 'all' }, { group: 'people', type: 'clan' }]), pin => pressed.push(pin.type));
    assert.deepEqual(order().slice(-5), ['media', 'place:all', 'people:clan', 'album', 'help'], 'альбом стоит вплотную к справочнику');
    const icon = document.querySelector('[data-pin="people:clan"] .drawer-icon');
    assert.equal(icon.title, 'Энциклопедия: Род и семья');
    assert.ok(icon.classList.contains('fa-people-roof'));
    icon.click();
    assert.deepEqual(pressed, ['clan']);
    bar.setPins([], () => {});
    assert.equal(document.querySelectorAll('.ku-pinbtn').length, 0);
    bar.unmount();
    assert.equal(order().length, 0);
  } finally { globalThis.document = before; }
});
