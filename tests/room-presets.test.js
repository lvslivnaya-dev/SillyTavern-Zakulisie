import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG } from '../src/core/furniture-catalog.js';
import { ROOM_PRESETS, presetItems } from '../src/core/room-presets.js';
import { boundsOf, furnitureWords } from '../src/core/furniture.js';

test('every preset is a furnished room: known pieces, inside the room, none standing on another (rugs lie under)', () => {
  assert.ok(ROOM_PRESETS.length >= 10);
  for (const preset of ROOM_PRESETS) {
    const room = { w: preset.w, h: preset.h };
    for (const [name] of preset.items) assert.ok(CATALOG.some(entry => entry.name === name), `${preset.name}: no «${name}» in the catalogue`);
    const items = presetItems(preset, room, 'p');
    assert.equal(items.length, preset.items.length, preset.name);
    const boxes = items.filter(item => !item.rug).map(item => ({ name: item.name, ...boundsOf(item.parts) }));
    for (const box of boxes) assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.w <= room.w + 0.001 && box.y + box.h <= room.h + 0.001, `${preset.name}: «${box.name}» outside`);
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach(b => assert.ok(a.x + a.w <= b.x + 0.001 || b.x + b.w <= a.x + 0.001 || a.y + a.h <= b.y + 0.001 || b.y + b.h <= a.y + 0.001, `${preset.name}: «${a.name}» and «${b.name}» overlap`)));
    assert.ok(items.every(item => item.rug || item.look), `${preset.name}: a piece without description`);
  }
});

test('a preset goes to the model as a list of pieces with what they are made of', () => {
  const preset = ROOM_PRESETS.find(item => item.id === 'bedroom');
  const room = { x: 0, y: 0, w: preset.w, h: preset.h, items: presetItems(preset, preset, 'p') };
  const text = furnitureWords(room, 'bottom');
  assert.match(text, /Кровать двуспальная/);
  assert.match(text, /материал — /);
});
