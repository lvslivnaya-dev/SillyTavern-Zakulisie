/** «Не всё дошло до модели» and the clothes that must not get lost on the way. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { addCard, applyOperations, createDefaultState, createEntity, createOperation, emptyWardrobe, lastingCards } from '../src/core/index.js';
import { lostBetween, mountShortageBanner } from '../src/integration/shortage.js';
import { sceneShortage } from '../src/integration/world-prompt.js';
import { parseWorld } from '../src/integration/world-analysis.js';
import { applyAnalysisResult } from '../src/integration/analysis-operations.js';

const uno = createEntity('Уно');

function setup() {
  let wardrobe = emptyWardrobe();
  const add = (category, name) => { const made = addCard(wardrobe, { category, name, description: 'д'.repeat(500) }); wardrobe = made.wardrobe; return made.card.id; };
  const tattoo = add('tattoos', 'Тату');
  const hoodie = add('top', 'Худи');
  const state = applyOperations(createDefaultState(), [
    createOperation('entity.upsert', uno), createOperation('scene.set', { presentIds: [uno.id] }),
    createOperation('wardrobe.set', { entityId: uno.id, outfit: 'Тату; Худи', cardIds: [tattoo, hoodie] }),
  ]);
  return { wardrobe, state, tattoo, hoodie };
}

test('a change of clothes told in words keeps the tattoo and takes off the hoodie the reply takes off', () => {
  const { wardrobe, state, tattoo, hoodie } = setup();
  assert.deepEqual(lastingCards(wardrobe, state.world.wardrobe[uno.id].cardIds), [tattoo]);
  const world = parseWorld({ outfits: [{ entityId: uno.id, outfit: 'чужая пижама', takenOffCardIds: [hoodie, tattoo] }] });
  const next = applyAnalysisResult(state, { operations: [], world, knowledge: null }, { messageId: '1', messageIndex: 1, transactionId: 'message:1' }, [], { trackWorld: true, wardrobe }).state;
  assert.equal(next.world.wardrobe[uno.id].outfit, 'чужая пижама');
  assert.deepEqual(next.world.wardrobe[uno.id].cardIds, [tattoo]);
});

test('what does not fit is told: cut descriptions, lines left out', () => {
  const { wardrobe, state } = setup();
  assert.deepEqual(sceneShortage(state, { wardrobe, maxCharacters: 6000, looksLimits: { card: 1000, character: 4000 } }), { dropped: 0, looks: [] });
  assert.deepEqual(sceneShortage(state, { wardrobe, maxCharacters: 6000, looksLimits: { card: 300, character: 4000 } }).looks, [{ entityId: uno.id, status: 'cut' }]);
  assert.deepEqual(sceneShortage(state, { wardrobe, maxCharacters: 300 }).looks, [{ entityId: uno.id, status: 'dropped' }]);
  assert.equal(lostBetween('a\nb', 'a\nb'), null);
  assert.deepEqual(lostBetween('head\none', 'head\none\ntwo'), { lines: 1, characters: 4 });
});

test('the strip stands above the chat, is hidden by «×» until something else stops fitting, and goes when all fits', () => {
  const dom = new JSDOM('<!doctype html><body><div id="sheld"><div id="chat"></div></div></body>');
  globalThis.document = dom.window.document;
  const opened = [];
  const banner = mountShortageBanner({ onOpen: note => opened.push(note.section) });
  const note = { id: 'scene', title: 'Сцена', text: 'не влезло <b>2</b>', section: 'scene' };
  const strip = () => dom.window.document.getElementById('ku-shortage');
  banner.update([note]);
  assert.equal(strip().nextElementSibling.id, 'chat');
  assert.equal(strip().querySelector('.ku-short-text b b'), null);
  strip().querySelector('.ku-short-open').click();
  assert.deepEqual(opened, ['scene']);
  strip().querySelector('.ku-short-close').click();
  banner.update([{ ...note, text: 'не влезло 3' }]);
  assert.equal(strip(), null);
  banner.update([note, { id: 'cards', title: 'Карточки', text: 'x', section: 'scene' }]);
  assert.ok(strip());
  banner.update([]);
  assert.equal(strip(), null);
  delete globalThis.document;
});
