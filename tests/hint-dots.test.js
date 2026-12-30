/** Окна верхней панели: у каждой вкладки Студии ровно одно окно, окно показывает только свои вкладки. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body><div id="top-settings-holder"><div id="persona-management-button" class="drawer"></div><div id="rightNavHolder" class="drawer"></div></div></body></html>', { pretendToBeVisual: true });
const { window } = dom;
globalThis.window = window;
globalThis.document = window.document;
globalThis.getComputedStyle = window.getComputedStyle.bind(window);
for (const name of Object.getOwnPropertyNames(window)) {
  if (/^[A-Z]/.test(name) && typeof window[name] === 'function') { try { globalThis[name] = window[name]; } catch { /* read-only */ } }
}
globalThis.requestAnimationFrame = callback => setTimeout(callback, 0);
window.requestAnimationFrame = globalThis.requestAnimationFrame;

const { NAV_TABS, WINDOWS, MOVED_TABS, windowOf } = await import('../src/ui/layout.js');
const { createRelationshipStudio } = await import('../src/ui/studio.js');
const { mountWindowButtons } = await import('../src/integration/shell.js');
const { createDefaultState } = await import('../src/core/index.js');

const sample = () => ({ ...createDefaultState(), pairs: [], tavernPersonas: [], lorebooks: { available: [], selected: [], cardWorlds: [], status: '' }, settings: {}, promptPreview: '', analysisTokens: {} });

test('the «?» of a card never stands in a line of its own', async () => {
  for (const persona of [false, true]) {
    const place = document.createElement('div'); document.body.append(place);
    const sections = ['basic','visual','voice','public','skills','relationships','biography','character','other'].map(kind => ({ id: kind, kind, title: 'Р ' + kind, text: '' }));
    const card = { id: 'c1', folderId: 'f1', name: 'Хиеши', persona, aliases: [], records: [], words: [], sections };
    const snapshot = { ...sample(), locationLibrary: { folders: [{ id: 'f1', name: 'Папка' }], locations: [], items: [], characters: [card] } };
    const studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, container: place, embedCard: true });
    studio.showCard('c1'); await new Promise(resolve => setTimeout(resolve, 30));
    const root = studio.element.shadowRoot;
    const lone = () => [...root.querySelectorAll('.ku-inforow.alone')].map(row => row.nextElementSibling?.textContent.slice(0, 70));
    const count = root.querySelectorAll('.ku-cnav').length;
    const found = [];
    for (let index = 0; index < count; index++) {
      const nav = root.querySelectorAll('.ku-cnav')[index]; nav.click();
      for (const text of lone()) found.push((persona ? 'persona ' : 'card ') + nav.textContent + ': ' + text);
    }
    assert.deepEqual(found, []);
    studio.destroy(); place.remove();
  }
});
