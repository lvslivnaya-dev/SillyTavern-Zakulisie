import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.Node = dom.window.Node;
const { createWorldPeoplePane } = await import('../src/ui/pages/encyclopedia-people.js');

test('a tile of a character and of a persona carries its switch; the Archive has none', () => {
  const world = { id: 'w', name: 'Мир' };
  const characters = [{ id: 'a', name: 'Ран', worldId: 'w' }, { id: 'b', name: 'Риндо', worldId: 'w' }, { id: 'p', name: 'Судзу', worldId: 'w', persona: true, active: true }, { id: 'z', name: 'Старый' }];
  const asked = [];
  const data = { worlds: [world], entries: [] };
  const pane = createWorldPeoplePane({ ctx: { snapshot: { locationLibrary: { characters, folders: [] }, linkedCharacterIds: ['a'], tavernAvatars: [] }, render() {} }, enc: () => ({ data }), attempt: run => run(), setStatus() {}, invoke: (name, payload) => { asked.push([name, payload]); }, openArchive() {} });
  const switches = kind => { pane.open('w', kind); return [...pane.render(data, world).querySelectorAll('.ke-pwrap > .ke-sw')]; };
  const mine = switches('characters');
  assert.deepEqual(mine.map(item => item.getAttribute('aria-checked')), ['true', 'false']);
  mine[1].click();
  const [persona] = switches('personas');
  assert.equal(persona.getAttribute('aria-checked'), 'true');
  persona.click();
  assert.deepEqual(asked, [['onLibraryLink', { libraryIds: ['b'], on: true, kind: 'characters' }], ['onWorldPersonaActive', { worldId: 'w', cardId: '' }]]);
  pane.open('', 'characters');
  assert.equal(pane.render(data, { id: '', archive: true }).querySelectorAll('.ke-sw').length, 0);
});

test('ticked personas of a world are removed for good from there; characters go through the Archive', () => {
  const world = { id: 'w', name: 'Мир' };
  const characters = [{ id: 'a', name: 'Ран', worldId: 'w' }, { id: 'p', name: 'Судзу', worldId: 'w', persona: true }];
  const data = { worlds: [world], entries: [] };
  const pane = createWorldPeoplePane({ ctx: { snapshot: { locationLibrary: { characters, folders: [] }, linkedCharacterIds: [], tavernAvatars: [] }, render() {} }, enc: () => ({ data }), attempt: run => run(), setStatus() {}, invoke: () => true, run() {} });
  const buttons = kind => {
    pane.open('w', kind);
    pane.render(data, world).querySelector('button[aria-label^="Выбрать несколько"]')?.click();
    return [...pane.render(data, world).querySelectorAll('.ke-pickbar button')].map(node => node.textContent);
  };
  assert.ok(buttons('personas').includes('Удалить отмеченные'));
  assert.equal(buttons('characters').includes('Удалить отмеченные'), false);
});
