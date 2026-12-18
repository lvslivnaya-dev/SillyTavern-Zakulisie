import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG, CATALOG_CATEGORIES, catalogParts, catalogTemplate, searchCatalog, sizeText } from '../src/core/furniture-catalog.js';
import { boundsOf, cleanItems, cleanTemplates, furnitureWords, lookWords, placeTemplate, resizeParts, shapeWords, turnParts } from '../src/core/furniture.js';

const room = { x: 0, y: 0, w: 8, h: 7 };
const put = (name, items = []) => placeTemplate(items, catalogTemplate(CATALOG.find(entry => entry.name === name)), `i${items.length}`, room);

test('the catalogue has about a hundred and fifty pieces, in known categories, each with a name and a size', () => {
  assert.ok(CATALOG.length >= 150, `only ${CATALOG.length}`);
  const known = new Set(CATALOG_CATEGORIES.map(([key]) => key));
  const ids = new Set();
  for (const entry of CATALOG) {
    assert.ok(known.has(entry.cat), entry.name);
    assert.ok(!ids.has(entry.id), `twice: ${entry.id}`);
    ids.add(entry.id);
    assert.ok(entry.name && entry.w >= 0.1 && entry.h >= 0.1, entry.name);
    const parts = catalogParts(entry);
    assert.ok(parts.length >= 1, entry.name);
    const box = boundsOf(parts);
    assert.ok(Math.abs(box.w - entry.w) < 0.01 && Math.abs(box.h - entry.h) < 0.01, `${entry.name}: ${box.w}×${box.h}`);
  }
  assert.ok(CATALOG.filter(entry => entry.cat !== 'blank').every(entry => Object.keys(entry.look ?? {}).length >= 3), 'a piece without its description');
  assert.ok(CATALOG.filter(entry => entry.cat === 'blank').every(entry => !entry.look), 'a blank has no description');
});

test('forms keep their look on the plan and in the words for the model: L, U, half-round, oval, round', () => {
  const words = name => { const item = put(name); return shapeWords(room, item.parts, 'bottom'); };
  assert.match(words('Угловой диван'), /буквой «Г»/);
  assert.match(words('Диван П-образный'), /буквой «П»/);
  assert.match(words('Диван полукруглый'), /полукруглая, выпуклой стороной/);
  assert.match(words('Обеденный стол овальный'), /овальная/);
  assert.match(words('Обеденный стол круглый'), /круглая/);
  assert.match(words('Кровать двуспальная'), /прямоугольная/);
  // turned, the bulge goes with it
  const turned = turnParts(put('Диван полукруглый').parts, room);
  assert.notEqual(shapeWords(room, turned, 'bottom'), words('Диван полукруглый'));
  assert.match(shapeWords(room, turned, 'bottom'), /полукруглая/);
});

test('a piece from the catalogue lands on a free place, carries its description, and tells it to the model', () => {
  const first = put('Диван двухместный');
  const second = put('Диван двухместный', [first]);
  assert.notDeepEqual(first.parts, second.parts);
  const [item] = cleanItems([{ ...first, note: 'тут лежат ключи' }], room);
  assert.match(item.look.material, /ткань/);
  assert.equal(item.note, 'тут лежат ключи');
  const text = furnitureWords({ ...room, items: [item] }, 'bottom');
  assert.match(text, /материал — ткань/);
  assert.match(text, /основа — деревянные ножки/);
  assert.match(text, /вес — тяжёлый/);
  assert.match(text, /тут лежат ключи/);
  assert.ok(text.indexOf('материал') < text.indexOf('тут лежат ключи'), 'her note comes after the description');
  assert.equal(lookWords({ gloss: 'яркий блеск', junk: 'x' }), 'блеск — яркий блеск');
  assert.equal(lookWords({}), '');
});

test('a template keeps the description; a rug from the catalogue is a rug; the size of a piece changes with its form kept', () => {
  const [kept] = cleanTemplates([put('Комод')]);
  assert.ok(kept.look.material);
  assert.equal(put('Ковёр круглый').rug, true);
  const sofa = put('Угловой диван');
  const bigger = resizeParts(sofa.parts, 3.3, 2.1, room);
  const box = boundsOf(bigger);
  assert.ok(Math.abs(box.w - 3.3) < 0.06 && Math.abs(box.h - 2.1) < 0.06, `${box.w}×${box.h}`);
  assert.match(shapeWords(room, bigger, 'bottom'), /буквой «Г»/);
  // sizes go by five centimetres, and never beyond the room
  assert.equal(boundsOf(resizeParts(put('Стул').parts, 0.42, 0.47, room)).w, 0.4);
  assert.equal(boundsOf(resizeParts(put('Стул').parts, 50, 50, room)).w, room.w);
});

test('search finds by a word of the name, of the category or of the material; the category narrows it', () => {
  assert.ok(searchCatalog('диван').every(entry => /диван/i.test(entry.name)));
  assert.ok(searchCatalog('диван').length >= 6);
  assert.ok(searchCatalog('ванная').every(entry => entry.cat === 'bath'));
  assert.ok(searchCatalog('стекло').length >= 3);
  assert.equal(searchCatalog('zzzz').length, 0);
  assert.ok(searchCatalog('', 'rugs').length >= 8);
  assert.equal(searchCatalog('диван', 'bed').every(entry => entry.cat === 'bed'), true);
  assert.equal(sizeText(CATALOG.find(entry => entry.name === 'Кровать двуспальная')), '160×200 см');
});
