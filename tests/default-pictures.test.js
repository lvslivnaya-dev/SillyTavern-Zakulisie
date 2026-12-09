import test from 'node:test';
import assert from 'node:assert/strict';
import { ENTRY_TYPES } from '../src/core/worlds.js';
import { DEFAULT_PICTURE_TYPES } from '../src/ui/default-pictures.js';

test('every subcategory has a default picture of its own', () => {
  assert.deepEqual([...ENTRY_TYPES, 'character', 'persona'].filter(type => !DEFAULT_PICTURE_TYPES.includes(type)), []);
});
