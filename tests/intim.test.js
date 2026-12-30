import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { bodyFields, bodyLine, intimBlock, intimText, isMinor, orientationLine } from '../src/core/intim.js';
import { addLibraryCharacter, emptyLibrary, updateLibraryCharacter } from '../src/core/location-library.js';
import { makeSection } from '../src/core/character-cards.js';
import { createIntimWindow } from '../src/integration/intim-window.js';

test('возраст, рост и вес: хранятся на карточке, закрытый возраст уходит без числа', () => {
  const added = addLibraryCharacter(emptyLibrary(), { name: 'Ран', age: '27', height: '183', weight: '70,4' });
  assert.equal(bodyLine(added.character), 'age 27, height 183 cm, weight 70 kg');
  const locked = updateLibraryCharacter(added.library, added.character.id, { ageSecret: true, weight: '' }).characters[0];
  assert.equal(bodyLine(locked), 'age: private (nobody knows it; never state or guess it), height 183 cm');
  assert.deepEqual(bodyFields({ age: '', height: 'нет' }), {});
  assert.ok(isMinor({ age: 15 }) && !isMinor({ age: 18 }) && !isMinor({}));
});

test('сохранение редактора карточки не стирает интимную сторону', () => {
  const added = addLibraryCharacter(emptyLibrary(), { name: 'Ран', sections: [makeSection({ kind: 'basic', text: 'а' }), makeSection({ kind: 'nsfw', text: 'тайное' })] });
  const card = updateLibraryCharacter(added.library, added.character.id, { sections: [makeSection({ kind: 'basic', text: 'б' })], keepIntim: true }).characters[0];
  assert.deepEqual(card.sections.map(section => section.text), ['б', 'тайное']);
  assert.equal(intimText({}, 'x', card), 'тайное');
  assert.equal(intimText({}, 'x', { sections: [makeSection({ kind: 'nsfw', text: 'тайное', off: true })] }), '');
});

test('блок «Интим»: пустой без содержимого, с правилом, когда есть что сказать', () => {
  assert.equal(intimBlock([{ name: 'Ран', text: '' }], []), '');
  const block = intimBlock([{ name: 'Ран', text: 'любит шею' }], ['taste[Ран] likes: руки']);
  assert.match(block, /^\[INTIMATE SIDE\]\n## Ран\nлюбит шею\ntaste\[Ран\]/);
  assert.match(block, /does something/);
  assert.doesNotMatch(block, /intimacy stage and the direction/);
});

test('блок «Интим» в интимной сцене: своё правило главнее, без «не больше одной детали»', () => {
  const block = intimBlock([{ name: 'Ран', text: 'любит шею' }], ['taste[Ран] likes: руки'], { scene: true });
  assert.match(block, /the scene is intimate now: the intimacy stage and the direction of the scene come first/);
  assert.match(block, /HARD|hard «no» is a wall/);
  assert.doesNotMatch(block, /undercurrent|At most one detail/);
  assert.match(block, /^\[INTIMATE SIDE\]\n## Ран\nлюбит шею\ntaste\[Ран\]/);
});

test('окно: галерея, младший закрыт, карточка героя сохраняет текст и фетиш', async () => {
  globalThis.document = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost/' }).window.document;
  const calls = [];
  const view = { heroes: [{ id: 'ran', name: 'Ран', image: '', present: true, hasText: false, count: 0 }, { id: 'kid', name: 'Кид', image: '', minor: true }], groups: [] };
  const card = { ids: ['ran'], key: 'ran', name: 'Ран', onCard: true, sections: [], items: [], sets: [], texts: [] };
  const win = createIntimWindow({ call: async (op, payload) => { calls.push([op, payload]); return op === 'onIntimView' ? (payload.ids.length ? card : view) : undefined; }, notify: () => {} });
  const tick = () => new Promise(resolve => setTimeout(resolve, 0));
  win.open();
  await tick();
  const tiles = [...document.querySelectorAll('.ku-in-tile')];
  assert.equal(tiles.length, 2);
  assert.ok(tiles[1].disabled);
  tiles[0].click();
  await tick();
  const area = document.querySelector('.ku-in textarea');
  area.value = 'новое';
  area.dispatchEvent(new document.defaultView.Event('change'));
  await tick();
  assert.deepEqual(calls.find(item => item[0] === 'onIntimText')[1], { id: 'ran', sectionId: '', text: 'новое' });
  document.querySelector('[data-in-tab="tastes"]').click();
  assert.equal(document.querySelectorAll('.ku-in textarea').length, 1);
  const field = document.querySelector('.ku-in textarea');
  field.value = 'руки';
  field.dispatchEvent(new document.defaultView.Event('input'));
  [...document.querySelectorAll('.ku-in button')].find(item => item.textContent === '＋ Добавить').click();
  await tick();
  assert.deepEqual(calls.find(item => item[0] === 'onTaste')[1], { action: 'add', key: 'ran', text: 'руки', kind: 'like', aware: 'known' });
  document.querySelector('[data-in-tab="orient"]').click();
  [...document.querySelectorAll('.ku-in button')].find(item => item.textContent === 'би с уклоном в парней').click();
  await tick();
  assert.deepEqual(calls.find(item => item[0] === 'onIntimOrientation')[1], { id: 'ran', orientation: { id: 'bi-men' } });
  win.close();
});

test('ориентация: хранится на карточке, своя копируется целиком и переживает правку', () => {
  const added = addLibraryCharacter(emptyLibrary(), { name: 'Ран', orientation: { id: 'gay' } });
  assert.match(orientationLine(added.character.orientation), /^orientation: gay/);
  const own = updateLibraryCharacter(added.library, added.character.id, { orientation: { name: 'демисексуал', text: 'только после близости душ' } });
  const kept = updateLibraryCharacter(own, added.character.id, { age: '27' }).characters[0];
  assert.equal(orientationLine(kept.orientation), 'orientation: демисексуал — только после близости душ');
  assert.equal(updateLibraryCharacter(own, added.character.id, { orientation: {} }).characters[0].orientation, undefined);
});

test('the fetish cards are one grid: the click only lights a card, and a lit one goes off on the second click', async () => {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost/' });
  globalThis.document = dom.window.document;
  const calls = [];
  let items = [];
  const sets = [{ id: 's1', name: 'Запястья', items: [{ text: 'держит за запястья' }] }, { id: 's2', name: 'Шея', items: [{ text: 'шея' }, { text: 'укусы' }] }];
  const win = createIntimWindow({
    call: async (op, payload) => {
      calls.push([op, payload]);
      if (op === 'onIntimView') return payload.ids.length ? { ids: ['ran'], key: 'ran', name: 'Ран', onCard: true, sections: [], items, sets, texts: [], orientations: [] } : { heroes: [{ id: 'ran', name: 'Ран' }], groups: [] };
      if (op === 'onTaste' && payload.action === 'switchSet') items = [{ id: 'x', text: 'держит за запястья', kind: 'like', aware: 'known', enabled: payload.on }];
      return undefined;
    },
    notify: () => {},
  });
  win.open();
  await new Promise(resolve => setTimeout(resolve, 0));
  [...document.querySelectorAll('.ku-in-tile')][0].click();
  await new Promise(resolve => setTimeout(resolve, 0));
  document.querySelector('[data-in-tab="tastes"]').click();
  const cards = () => [...document.querySelectorAll('.ku-tpl-pick')];
  assert.equal(cards().length, 2);
  assert.equal(document.querySelectorAll('.ku-tpl-lit').length, 0);
  cards()[0].click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(calls.find(item => item[0] === 'onTaste' && item[1].action === 'switchSet')[1].on, true);
  assert.equal(cards()[0].querySelector('.ku-tpl-card-title').textContent, 'Запястья', 'the card stays in its place');
  assert.ok(cards()[0].classList.contains('ku-tpl-lit'));
  cards()[0].click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.ok(!cards()[0].classList.contains('ku-tpl-lit'));
});
