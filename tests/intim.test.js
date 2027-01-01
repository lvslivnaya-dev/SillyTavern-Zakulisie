import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { bodyFields, bodyLine, cleanIntim, fieldLines, leadLine, applyChoice, chatPicks, INTIM_FIELDS, intimBlock, intimText, isMinor, orientationLine } from '../src/core/intim.js';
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
  assert.doesNotMatch(block, /Do not rush/);
});

test('блок «Интим» в интимной сцене: своё правило главнее, без «не больше одной детали»', () => {
  const block = intimBlock([{ name: 'Ран', text: 'любит шею' }], ['taste[Ран] likes: руки'], { scene: true });
  assert.match(block, /the scene is intimate now: the direction of the scene comes first/);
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
  const area = document.querySelector('.ku-in textarea[aria-label="Интимная сторона"]');
  area.value = 'новое';
  area.dispatchEvent(new document.defaultView.Event('change'));
  await tick();
  assert.deepEqual(calls.find(item => item[0] === 'onIntimText')[1], { id: 'ran', sectionId: '', text: 'новое' });
  const field = document.querySelector('.ku-in textarea[aria-label="Новый фетиш или предпочтение"]');
  field.value = 'руки';
  field.dispatchEvent(new document.defaultView.Event('input'));
  [...document.querySelectorAll('.ku-in button')].find(item => item.textContent === '＋ Добавить').click();
  await tick();
  assert.deepEqual(calls.find(item => item[0] === 'onTaste')[1], { action: 'add', key: 'ran', text: 'руки', kind: 'like', aware: 'known', way: '' });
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

test('поля страницы: вне постели всегда, остальное только в сцене; пустое и незнакомое отброшено', () => {
  const fields = cleanIntim({ desire: { on: ['low', 'high'] }, turnon: { on: ['touch', 'voice', 'nope'], own: ' шея ' }, pace: { on: ['slow'] }, limits: { own: 'без боли' }, talk: { on: [], own: '  ' }, junk: { own: 'x' } });
  assert.deepEqual(Object.keys(fields), ['desire', 'turnon', 'pace', 'limits']);
  assert.deepEqual(fields.desire.on, ['high']);
  const calm = fieldLines(fields);
  assert.equal(calm, 'sex drive: often in the mood\nwhat arouses: touch, voice and words — шея');
  assert.equal(fieldLines(fields, { scene: true }), `${calm}\npace: slow\nhard limits: без боли`);
  assert.equal(cleanIntim({}), undefined);
  const added = addLibraryCharacter(emptyLibrary(), { name: 'Ран', intim: fields });
  const kept = updateLibraryCharacter(added.library, added.character.id, { age: '27' }).characters[0];
  assert.deepEqual(kept.intim, fields, 'another edit of the card keeps the page');
  assert.equal(updateLibraryCharacter(added.library, added.character.id, { intim: {} }).characters[0].intim, undefined);
});

test('кто ведёт: сами решат — молчим; персона и выбранный герой названы', () => {
  const state = { entities: { ran: { name: 'Ран' } }, ui: {} };
  assert.equal(leadLine(state), '');
  assert.match(leadLine({ ...state, ui: { intimLead: 'ran' } }), /Ран takes the initiative/);
  assert.match(leadLine({ ...state, ui: { intimLead: 'user' } }), /\{\{user\}\}'s character leads/);
  assert.equal(leadLine({ ...state, ui: { intimLead: 'gone' } }), '');
});

test('страница героя: поля и фетиши на одной странице, кнопка поля сохраняется, сверху «кто ведёт»', async () => {
  globalThis.document = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost/' }).window.document;
  const calls = [];
  const view = { heroes: [{ id: 'ran', name: 'Ран' }], groups: [], lead: '', leads: [{ id: 'ran', name: 'Ран' }] };
  const card = { ids: ['ran'], key: 'ran', name: 'Ран', onCard: true, sections: [], items: [], sets: [], texts: [], fields: {}, lead: '', leads: view.leads };
  const win = createIntimWindow({ call: async (op, payload) => { calls.push([op, payload]); return op === 'onIntimView' ? structuredClone(payload.ids.length ? card : view) : undefined; }, notify: () => {} });
  const tick = () => new Promise(resolve => setTimeout(resolve, 0));
  win.open();
  await tick();
  document.querySelector('.ku-in-tile').click();
  await tick();
  assert.equal(document.querySelectorAll('[data-in-field]').length, 18);
  const press = text => [...document.querySelectorAll('[data-in-field="turnon"] button')].find(item => item.textContent === text);
  press('прикосновения').click();
  await tick();
  press('запах').click();
  await tick();
  assert.deepEqual(calls.filter(item => item[0] === 'onIntimChoice').at(-1)[1], { id: 'ran', field: 'turnon', action: 'toggle', kind: 'option', value: 'scent' });
  Object.assign(card, { fields: { turnon: { on: ['scent'], own: '', extra: ['смех'] } }, variants: [{ id: 'v', field: 'turnon', name: 'смех' }], chatOwn: { turnon: ['шея'] }, picks: { turnon: ['шея'] } });
  const input = () => document.querySelector('[data-in-field="turnon"] textarea');
  input().value = 'уши';
  input().dispatchEvent(new document.defaultView.Event('input'));
  input().dispatchEvent(new document.defaultView.KeyboardEvent('keydown', { key: 'Enter' }));
  await tick();
  assert.deepEqual(calls.filter(item => item[0] === 'onIntimChoice').at(-1)[1], { id: 'ran', field: 'turnon', action: 'add', kind: 'chat', value: 'уши' });
  for (const word of ['запах', 'смех', 'шея']) assert.equal(press(word).getAttribute('aria-pressed'), 'true', word);
  assert.equal(document.querySelectorAll('[data-in-field="turnon"] .ku-in-drop').length, 1, 'only the chat one can be taken off here');
  [...document.querySelectorAll('.ku-in button')].find(item => item.textContent === 'я').click();
  await tick();
  assert.deepEqual(calls.find(item => item[0] === 'onIntimLead')[1], { lead: 'user' });
  win.close();
});

test('своё из чата: видно только в своём чате, уходит модели; у поля с одним ответом вытесняет готовый', () => {
  const field = id => INTIM_FIELDS.find(item => item.id === id);
  const added = applyChoice(field('turnon'), { value: { on: ['touch'] } }, { action: 'add', text: '  шея ' });
  assert.deepEqual([added.value.on, added.picks, added.list], [['touch'], ['шея'], ['шея']]);
  assert.deepEqual(applyChoice(field('turnon'), {}, { action: 'add', text: 'Запах' }).value.on, ['scent'], 'a ready one is not doubled');
  const single = applyChoice(field('desire'), { value: { on: ['high'] } }, { action: 'add', text: 'только ночью' });
  assert.deepEqual([single.value.on, single.picks], [[], ['только ночью']]);
  const back = applyChoice(field('desire'), single, { kind: 'option', text: 'low' });
  assert.deepEqual([back.value.on, back.picks, back.list], [['low'], [], ['только ночью']]);
  const state = { ui: { intimOwn: { turnon: ['шея'] }, intimPicks: { ran: { turnon: ['шея', 'чужое'] } } } };
  assert.deepEqual(chatPicks(state, 'ran'), { turnon: ['шея'] });
  assert.deepEqual(chatPicks({ ui: {} }, 'ran'), {}, 'another chat knows nothing of it');
  assert.equal(fieldLines({}, { picks: chatPicks(state, 'ran') }), 'what arouses: шея');
  assert.deepEqual(applyChoice(field('turnon'), added, { action: 'drop', kind: 'chat', text: 'шея' }).list, []);
});

test('a taste can say who does it to whom', async () => {
  const { addTaste, changeTasteSet, tasteLines } = await import('../src/core/tastes.js');
  let state = { entities: { a: { name: 'Ран' } }, ui: {} };
  state.ui.tastes = addTaste(state, 'a', { text: 'кусаться', way: 'gives' }).tastes;
  const line = () => tasteLines(state, new Set(['a']), { maxCharacters: 9000 }).join('\n');
  assert.match(line(), /кусаться \[only when Ран does it to the partner\]/);
  state.ui.tastes = changeTasteSet(state, 'a', { items: [{ text: 'кусаться' }] }, { way: 'takes' });
  assert.match(line(), /\[only when the partner does it to Ран\]/);
  state.ui.tastes = changeTasteSet(state, 'a', { items: [{ text: 'кусаться' }] }, { way: '' });
  assert.doesNotMatch(line(), /\[only when/);
});

test('a fetish carries how strong it is', async () => {
  const { addTaste, changeTasteSet, choiceOf, tasteLines } = await import('../src/core/tastes.js');
  let state = { entities: { a: { name: 'Ран' } }, ui: {} };
  state.ui.tastes = addTaste(state, 'a', { text: 'длинные волосы', kind: 'crazy' }).tastes;
  const item = () => state.ui.tastes.a.items[0];
  const line = () => tasteLines(state, new Set(['a']), { maxCharacters: 9000 }).join('\n');
  assert.equal(item().kind, 'like');
  assert.match(line(), /likes: длинные волосы \[crazy about it/);
  state.ui.tastes = changeTasteSet(state, 'a', { items: [{ text: 'длинные волосы' }] }, { kind: 'disgust' });
  assert.match(line(), /dislikes: длинные волосы \[it disgusts them\]/);
  state.ui.tastes = changeTasteSet(state, 'a', { items: [{ text: 'длинные волосы' }] }, { kind: 'like' });
  assert.equal(choiceOf(item()), 'like');
  assert.equal('feel' in item(), false);
});

test('a ready fetish can be rewritten', async () => {
  const { editTaste } = await import('../src/core/tastes.js');
  const sets = [{ id: 's', name: 'волосы', items: [{ text: 'волосы' }] }];
  const state = { ui: { tastes: { a: { items: [{ id: '1', text: 'волосы', kind: 'like' }, { id: '2', text: 'своё', kind: 'like' }] } } } };
  const ready = editTaste(sets, state, { id: 's', text: 'длинные волосы' });
  assert.equal(ready.sets[0].name, 'длинные волосы');
  assert.equal(ready.tastes.a.items[0].text, 'длинные волосы');
  const own = editTaste(sets, state, { key: 'a', old: 'своё', text: 'другое' });
  assert.equal(own.tastes.a.items[1].text, 'другое');
  assert.equal(own.sets[0].items[0].text, 'волосы');
  assert.throws(() => editTaste(sets, state, { id: 's', text: '  ' }));
});

test('alone with themselves is told in any scene, with its own rule', () => {
  const text = fieldLines(cleanIntim({ soloOften: { on: ['daily'] }, soloWhen: { on: ['night', 'bored'] } }), { scene: false });
  assert.match(text, /self-pleasure, how often: nearly every day/);
  assert.match(text, /before sleep, out of boredom/);
  assert.match(intimBlock([{ name: 'Ран', text }]), /only when that character is alone/);
  assert.doesNotMatch(intimBlock([{ name: 'Ран', text: 'sex drive: often' }]), /self-pleasure/);
});

test('jealousy reaches the model in an ordinary scene, with its rule', () => {
  const text = fieldLines(cleanIntim({ jealousy: { on: ['own'] }, jealousyShow: { on: ['sting', 'mark'], own: 'ломает чужой телефон' } }), { scene: false });
  assert.match(text, /jealousy, how strong: possessive/);
  assert.match(text, /jealousy, how it shows: .*sarcasm.*ломает чужой телефон/);
  assert.match(intimBlock([{ name: 'Ран', text }]), /«jealousy» entries/);
  assert.doesNotMatch(intimBlock([{ name: 'Ран', text: 'sex drive: low' }]), /«jealousy» entries/);
});
