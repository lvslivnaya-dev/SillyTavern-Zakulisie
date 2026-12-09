import test from 'node:test';
import assert from 'node:assert/strict';
import { ENTRY_TYPES } from '../src/core/worlds.js';
import { SECTION_TEMPLATES } from '../src/core/worlds-templates.js';
import { SECTION_HINTS, PLACE_TYPES, KIN_TYPES } from '../src/core/worlds-hints.js';
import { ENTRY_GROUPS } from '../src/core/worlds.js';

test('every type of card has a template and a hint for each of its sections, and no hint for a section the card does not have', () => {
  for (const type of ENTRY_TYPES) {
    const titles = SECTION_TEMPLATES[type];
    assert.ok(titles?.length, `${type}: a template`);
    assert.deepEqual(Object.keys(SECTION_HINTS[type] ?? {}), titles, `${type}: hints are the template sections, in order`);
    for (const title of titles) assert.ok(SECTION_HINTS[type][title].length > 10, `${type} / ${title}: a hint`);
  }
});

test('the types that sit in a place and the types that have variants', () => {
  assert.deepEqual([...PLACE_TYPES], ENTRY_GROUPS.place);
  assert.deepEqual([...KIN_TYPES], ['flora', 'fauna', 'creature']);
});

test('every type of card has a note key that the import reads back to the same type', async () => {
  const { TYPE_INFO } = await import('../src/core/worlds-hints.js');
  const { NOTE_TYPES } = await import('../src/integration/worlds-import.js');
  assert.deepEqual(Object.keys(TYPE_INFO).sort(), [...ENTRY_TYPES].sort());
  for (const [type, info] of Object.entries(TYPE_INFO)) {
    assert.equal(NOTE_TYPES[info.key], type, `${type}: «${info.key}»`);
    assert.ok(info.file && info.about);
  }
});
