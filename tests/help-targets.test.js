/** Справочник: каждая ссылка внутри ведёт в существующее место, каждая встроенная картинка лежит в assets/help, тексты влезают в редактор. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { helpCategories } from '../src/ui/pages/help-content.js';
import { SETTINGS_PAGES, TOP_BAR_BUTTONS } from '../src/ui/pages/help-links.js';
import { MOVED_SECTIONS, NAV_TABS, WINDOWS } from '../src/ui/layout.js';
import { HELP_LIMITS } from '../src/core/help-edits.js';
import { ENTRY_GROUPS } from '../src/core/worlds.js';
import { GROUP_LABELS, TYPE_LABELS } from '../src/ui/pages/encyclopedia.js';

const categories = helpCategories({ typeLabels: TYPE_LABELS, groupLabels: GROUP_LABELS, entryGroups: ENTRY_GROUPS });
const cards = categories.flatMap(category => category.sections.flatMap(section => section.cards));

test('every link of the help leads somewhere', () => {
  const known = {
    card: new Set(cards.map(card => card.id)),
    tab: new Set(NAV_TABS.map(([id]) => id)),
    window: new Set([...WINDOWS.map(item => item.id), ...TOP_BAR_BUTTONS.map(item => item.id)]),
    hub: SETTINGS_PAGES,
    settings: new Set(Object.keys(MOVED_SECTIONS)),
  };
  const dead = [];
  for (const card of cards) {
    for (const [, kind, id] of JSON.stringify(card.parts).matchAll(/\(go:([a-z]+):([^)]*)\)/g)) if (!known[kind]?.has(id)) dead.push(`${card.id}: go:${kind}:${id}`);
  }
  assert.deepEqual(dead, []);
});

test('every built-in picture is there, and a card with pictures can still be edited', () => {
  const missing = [];
  let seen = 0;
  for (const card of cards) {
    assert.ok(card.parts.length <= HELP_LIMITS.parts, `${card.id}: too many parts`);
    assert.ok(card.title.length <= HELP_LIMITS.title, card.id);
    assert.ok(card.summary.length <= HELP_LIMITS.summary, card.id);
    for (const [label = '', body = '', images = []] of card.parts) {
      assert.ok(label.length <= HELP_LIMITS.label, `${card.id}: «${label}»`);
      assert.ok(body.length <= HELP_LIMITS.text, `${card.id}: «${label}» is too long`);
      for (const path of [].concat(images)) {
        const name = /assets\/help\/([\w-]+\.webp)$/.exec(path)?.[1];
        if (!name) continue;
        seen += 1;
        if (!existsSync(new URL(`../assets/help/${name}`, import.meta.url))) missing.push(`${card.id}: ${name}`);
      }
    }
  }
  assert.ok(seen > 10);
  assert.deepEqual(missing, []);
});
