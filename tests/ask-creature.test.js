/** Йормуг's animations: every drawing named is on its sheet, the weights of the melting drawings add up, the sheets are in the folder. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ANIMS, SHEETS, SIT_GESTURES, layersAt, lengthOf } from '../src/core/ask-creature.js';

test('every animation shows drawings that exist, softly melting into each other', () => {
  for (const sheet of [...Object.keys(SHEETS), 'portrait']) assert.ok(existsSync(fileURLToPath(new URL(`../assets/ask/${sheet}.webp`, import.meta.url))), sheet);
  for (const [name, anim] of Object.entries(ANIMS)) {
    for (const [sheet, frame, ms] of anim.keys) assert.ok(frame < SHEETS[sheet][0] * SHEETS[sheet][1] && ms > 0, `${name}: ${sheet} ${frame}`);
    for (let time = 0; time <= lengthOf(name) + 500; time += 37) {
      const { layers, done } = layersAt(name, time);
      assert.ok(Math.abs(layers.reduce((sum, layer) => sum + layer.weight, 0) - 1) < 1e-9, name);
      assert.equal(done, !anim.loop && time >= lengthOf(name), name);
    }
  }
  for (const name of SIT_GESTURES) assert.ok(ANIMS[name] && !ANIMS[name].loop, name);
});

test('a drawing melts into the next only at its end; a played-out animation holds its last drawing', () => {
  assert.deepEqual(layersAt('yawn', 0).layers, [{ sheet: 'yawn', frame: 0, weight: 1 }]);
  assert.equal(layersAt('yawn', 300).layers.length, 2);
  assert.deepEqual(layersAt('yawn', 1e6).layers, [{ sheet: 'yawn', frame: 5, weight: 1 }]);
  assert.equal(layersAt('hover', lengthOf('hover') * 3).layers[0].frame, 0);
});
