import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { tidyOldShelves } from '../src/integration/image-move.js';
import { createHandlers } from '../server-plugin/kulisy-images/index.mjs';

function tempDir(prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const P = 'api/plugins/kulisy-images/wardrobe/';
const card = (id, image) => ({ id, gender: 'female', category: 'dresses', image: P + image });

test('old shelves: pictures move to «пол/раздел», cards follow, a cut run is finished', async () => {
  let wardrobe = { cards: [card('a', 'Персона/Женское/Платья/a.jpg'), card('b', 'Персонажи/Женское/Платья/b.jpg'), card('c', 'Женское/Платья/c.jpg'), card('d', 'Персона/Женское/Платья/gone.jpg')] };
  const moved = [];
  const result = await tidyOldShelves({
    getWardrobe: () => wardrobe,
    setWardrobe: next => { wardrobe = next; },
    // «b» was moved by a run that never saved its new path
    list: async () => ['Персона/Женское/Платья/a.jpg', 'Женское/Платья/b.jpg', 'Женское/Платья/c.jpg'].map(file => ({ public: P + file })),
    move: async (from, dir) => { moved.push(from); return P + dir + '/' + from.split('/').at(-1); },
  });
  assert.deepEqual(result, { moved: 2, failed: 1 });
  assert.deepEqual(moved, [P + 'Персона/Женское/Платья/a.jpg']);
  assert.deepEqual(wardrobe.cards.map(item => item.image.slice(P.length)), ['Женское/Платья/a.jpg', 'Женское/Платья/b.jpg', 'Женское/Платья/c.jpg', 'Персона/Женское/Платья/gone.jpg']);
});

test('plugin: tidy removes only the empty old folders', async () => {
  const user = tempDir('kulisy-user-');
  const pictures = tempDir('kulisy-pics-');
  const root = path.join(pictures, 'Гардероб');
  for (const dir of ['Персона/Женское/Верх', 'Персонажи/Мужское/Обувь', 'Женское/Верх']) fs.mkdirSync(path.join(root, dir), { recursive: true });
  fs.writeFileSync(path.join(root, 'Персонажи/Мужское/Обувь/keep.jpg'), 'x');
  fs.writeFileSync(path.join(user, 'kulisy-images.json'), JSON.stringify({ folder: pictures }));
  const res = { statusCode: 200, status(code) { this.statusCode = code; return this; }, send(body) { this.body = body; return this; } };
  await createHandlers({ platform: 'linux' }).treeTidy({ user: { directories: { root: user } }, body: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.ok(!fs.existsSync(path.join(root, 'Персона')));
  assert.ok(fs.existsSync(path.join(root, 'Персонажи/Мужское/Обувь/keep.jpg')));
  assert.ok(fs.existsSync(path.join(root, 'Женское/Верх')));
});
