import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_TAB, NAV_GROUPS, NAV_TABS, PENDING_TABS, RELATION_TABS,
  normalizeLayout,
} from '../src/ui/layout.js';
import { ICON_NAMES } from '../src/ui/icons.js';
import { DEFAULT_SETTINGS } from '../src/integration/settings.js';

test('menu has its groups in the agreed order', () => {
  assert.deepEqual(NAV_GROUPS.map(group => group.title), ['Сцена', 'Мир', 'Отношения', 'Система']);
});

test('every engine tab survived the move into groups', () => {
  const ids = NAV_TABS.map(([id]) => id);
  for (const id of ['overview', 'headcanons', 'triangles', 'journal', 'settings']) {
    assert.ok(ids.includes(id), `${id} is in the menu`);
  }
  assert.equal(new Set(ids).size, ids.length, 'no tab appears twice');
});

test('every menu icon exists', () => {
  for (const [id, , iconName] of NAV_TABS) assert.ok(ICON_NAMES.includes(iconName), `${id}: icon ${iconName}`);
});

test('pending tabs are only the new scene pages, never an engine page', () => {
  const scene = NAV_GROUPS.find(group => group.id === 'scene').items.map(([id]) => id);
  for (const id of PENDING_TABS) assert.ok(scene.includes(id), `${id} is a scene page`);
  for (const id of RELATION_TABS) assert.ok(!PENDING_TABS.has(id));
});

test('stored layout is sanitised; the side panel of earlier versions is forgotten', () => {
  assert.deepEqual(normalizeLayout(undefined), { tab: DEFAULT_TAB, folded: [] });
  assert.deepEqual(normalizeLayout({ mode: 'dock', tab: 'journal', width: 700, open: true }), { tab: 'journal', folded: [] });
  assert.deepEqual(normalizeLayout({ tab: 'gone' }), { tab: DEFAULT_TAB, folded: [] });
  assert.deepEqual(normalizeLayout('dock'), { tab: DEFAULT_TAB, folded: [] });
});

test('the default settings hold a valid layout', () => {
  assert.deepEqual(normalizeLayout(DEFAULT_SETTINGS.studio), DEFAULT_SETTINGS.studio);
});

test('top bar button does not use the class SillyTavern binds to its own drawers', () => {
  const shell = readFileSync(fileURLToPath(new URL('../src/integration/shell.js', import.meta.url)), 'utf8');
  const mount = shell.slice(shell.indexOf('export function mountTopBarButton'));
  assert.ok(!/className\s*=\s*['"][^'"]*\bdrawer-toggle\b/.test(mount), 'no .drawer-toggle on our button');
  assert.match(mount, /drawer-icon/);
});

test('folded menu groups: only known ids, no repeats', () => {
  assert.deepEqual(normalizeLayout({ folded: ['world', 'world', 'nope', 7] }).folded, ['world']);
  assert.deepEqual(normalizeLayout({ folded: 'world' }).folded, []);
});
