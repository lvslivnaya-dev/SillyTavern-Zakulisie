/** Инструменты энциклопедии (Карта, Связи, Путь), каждый в своём окне, в jsdom: первый мир, запись, карточка, разделы с правилами, тумблер чата, перенос старых локаций. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>', { pretendToBeVisual: true });
const { window } = dom;
globalThis.window = window;
globalThis.document = window.document;
globalThis.getComputedStyle = window.getComputedStyle.bind(window);
for (const name of Object.getOwnPropertyNames(window)) {
  if (/^[A-Z]/.test(name) && typeof window[name] === 'function') { try { globalThis[name] = window[name]; } catch { /* read-only */ } }
}
globalThis.requestAnimationFrame = callback => setTimeout(callback, 0);
window.requestAnimationFrame = globalThis.requestAnimationFrame;

const { createRelationshipStudio } = await import('../src/ui/studio.js');
const { createDefaultState, emptyLibrary, addLocation, addFolder } = await import('../src/core/index.js');
const { createWorldsStore } = await import('../src/integration/worlds-store.js');
const { createEncyclopedia } = await import('../src/integration/encyclopedia.js');

const sample = () => ({ ...createDefaultState(), pairs: [], tavernPersonas: [], lorebooks: { available: [], selected: [], cardWorlds: [], status: '' }, settings: {}, promptPreview: '', analysisTokens: {} });
const flush = () => new Promise(resolve => setTimeout(resolve, 5));
const byText = (root, text, selector = 'button') => [...root.querySelectorAll(selector)].find(node => node.textContent.trim() === text);
const byLabel = (root, start, selector = 'button') => [...root.querySelectorAll(selector)].find(node => (node.getAttribute('aria-label') ?? '').startsWith(start));

function fakeFetch(files) {
  return async (url, options = {}) => {
    if (url === '/api/files/upload') { const { name, data } = JSON.parse(options.body); files.set(name, Buffer.from(data, 'base64').toString('utf8')); return { ok: true, status: 200 }; }
    const name = String(url).replace('/user/files/', '');
    return files.has(name) ? { ok: true, status: 200, text: async () => files.get(name) } : { ok: false, status: 404 };
  };
}

function harness({ tab = 'emap', library = emptyLibrary(), files = new Map(), callbacks = {}, travelContext, lastReply, sceneContext, findFacts } = {}) {
  const ctx = { chatMetadata: {}, saveMetadata: async () => {}, getRequestHeaders: () => ({}) };
  const settings = { worldsMigrated: '' };
  let studio;
  const encyclopedia = createEncyclopedia({
    store: createWorldsStore({ context: ctx, fetchImpl: fakeFetch(files), setTimer: fn => { fn(); return 1; } }),
    context: () => ctx, onChange: () => studio?.update(), library: { get: () => library }, settings: () => settings, saveSettings() {}, travelContext, lastReply, sceneContext, findFacts,
  });
  studio = createRelationshipStudio({ store: { getSnapshot: () => ({ ...sample(), locationLibrary: library }) }, open: true, layout: { mode: 'window', tab }, encyclopedia, callbacks, imageSize: async () => ({ width: 4000, height: 3000 }) });
  return { studio, root: studio.element.shadowRoot, encyclopedia, files, ctx };
}

/** A place chosen in a field that finds by the letters: the letters are typed, the row is pressed. */
async function findIn(root, label, name) {
  const field = [...root.querySelectorAll('input')].find(node => node.getAttribute('aria-label') === label);
  field.dispatchEvent(new window.Event('focus'));
  field.value = name;
  field.dispatchEvent(new window.Event('input', { bubbles: true }));
  [...root.querySelectorAll('.ke-find-item')].find(node => node.querySelector('.ke-find-name')?.textContent === name).dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  await flush();
}

function type(node, value, event = 'change') { node.value = value; node.dispatchEvent(new window.Event(event, { bubbles: true })); }

/** A world made through the data (the tools work with a world that exists; it is made in the gallery of worlds). */
async function toolWorld(encyclopedia, name = 'Тарантрис') {
  await flush(); await flush();
  const { addWorld } = await import('../src/core/worlds.js');
  const made = encyclopedia.apply(data => addWorld(data, { name, kind: 'original' }));
  await encyclopedia.switchWorld(made.world.id, true);
  await flush();
}


test('the map: a picture, a scale, pins on cards, a road from the distance between two pins', async () => {
  let encyclopediaRef;
  const callbacks = {
    onEncyclopediaMapAdd: async ({ worldId, name, width, height }) => {
      const { addMap } = await import('../src/core/worlds-maps.js');
      const made = encyclopediaRef.apply(data => addMap(data, { worldId, name, image: 'user/images/map.png', width, height }));
      return { mapId: made.map.id };
    },
  };
  const { studio, root, encyclopedia } = harness({ tab: 'emap', callbacks });
  encyclopediaRef = encyclopedia;
  try {
    await toolWorld(encyclopedia);
    const { addEntry } = await import('../src/core/worlds.js');
    const worldId = encyclopedia.data.worlds[0].id;
    encyclopedia.apply(data => addEntry(data, { worldId, type: 'city', name: 'Аспенвич' }));
    encyclopedia.apply(data => addEntry(data, { worldId, type: 'city', name: 'Морталия' }));
    await flush();
    assert.match(root.querySelector('.ke-mapview').textContent, /Добавьте карту/);
    // a picture from Wonderdraft
    const input = root.querySelector('.ke-mapview input[type=file]');
    const file = new window.File(['png'], 'Тарантрис.png', { type: 'image/png' });
    file.text = async () => '';
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    const reader = window.FileReader.prototype.readAsDataURL;
    window.FileReader.prototype.readAsDataURL = function () { setTimeout(() => { Object.defineProperty(this, 'result', { value: 'data:image/png;base64,AAAA' }); this.onload(); }, 0); };
    try { input.dispatchEvent(new window.Event('change', { bubbles: true })); await flush(); await flush(); await flush(); } finally { window.FileReader.prototype.readAsDataURL = reader; }
    assert.equal(encyclopedia.data.maps.length, 1);
    const map = () => encyclopedia.data.maps[0];
    assert.deepEqual([map().width, map().height], [4000, 3000]);
    assert.ok(root.querySelector('svg.ke-mapsvg'), 'the picture is drawn');
    byLabel(root, 'Масштаб и расстояния').click();
    await flush();
    assert.match(root.querySelector('.ke-mapview').textContent, /Масштаб не задан/);
    // the scale: the width of the whole map
    const width = [...root.querySelectorAll('input')].find(node => node.getAttribute('aria-label') === 'Ширина всей карты, км');
    width.value = '2000';
    byText(root, 'Применить').click();
    await flush();
    assert.equal(map().kmPerPx, 0.5);
    assert.match(root.querySelector('.ke-mapview').textContent, /Вся карта — 2000 км в ширину/);
    // pins: choose a card, click on the map (the svg has no size in jsdom: 800 x 500 is assumed, the picture is centred)
    const click = (x, y) => {
      const svgNode = root.querySelector('svg.ke-mapsvg');
      for (const type of ['pointerdown', 'pointerup']) svgNode.dispatchEvent(new window.MouseEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true }));
    };
    const menuAt = (x, y) => root.querySelector('svg.ke-mapsvg').dispatchEvent(new window.MouseEvent('contextmenu', { clientX: x, clientY: y, bubbles: true, cancelable: true }));
    const put = async (name, x, y) => {
      menuAt(x, y);
      byText(root, '📍 Поставить карточку…').click();
      [...root.querySelectorAll('.ke-ctx-list .ke-ctx-item')].find(node => node.textContent.startsWith(name)).click();
      await flush();
    };
    await put('Аспенвич', 66.7 + 100 / 6, 100 / 6); // about (100, 100) of the picture
    await put('Морталия', 66.7 + 400 / 6, 300 / 6); // about (400, 300)
    assert.equal(map().pins.length, 2);
    const [a, b] = map().pins;
    assert.ok(Math.abs(a.x - 100) < 5 && Math.abs(a.y - 100) < 5, `pin A at ${a.x}, ${a.y}`);
    assert.ok(Math.abs(b.x - 400) < 5 && Math.abs(b.y - 300) < 5);
    // the search over the map finds what stands on it and rings it
    const find = root.querySelector('.ke-mapfind');
    type(find, 'морт', 'input');
    const hits = () => [...root.querySelectorAll('.ke-mapfound .ke-ctx-item')];
    assert.equal(hits().length, 1);
    assert.match(hits()[0].textContent, /Морталия/);
    hits()[0].click();
    assert.ok(root.querySelector('circle.ke-mfound'), 'the found place is ringed');
    type(find, '', 'input');
    assert.equal(root.querySelector('circle.ke-mfound'), null);
    for (let i = 0; i < 12; i += 1) root.querySelector('svg.ke-mapsvg').dispatchEvent(new window.WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true })); // the whole picture again
    assert.equal(byLabel(root, 'Карточки'), undefined);
    // the bubble over a pin: off at first (a pin is a dot), on by the button; it shows the card's name and first line of the essence
    const hover = () => {
      const pinNode = root.querySelector('.ke-mpin');
      pinNode.dispatchEvent(new window.MouseEvent('pointermove', { clientX: 120, clientY: 90, bubbles: true }));
    };
    assert.equal(map().pinBubble, undefined);
    hover();
    assert.equal(root.querySelector('.ke-pinbubble').hidden, true, 'no bubble while it is off');
    byLabel(root, 'Облачка').click();
    await flush();
    assert.equal(map().pinBubble, true, 'the choice is kept with the map');
    hover();
    const bubbleNode = root.querySelector('.ke-pinbubble');
    assert.equal(bubbleNode.hidden, false);
    assert.match(bubbleNode.textContent, /Аспенвич|Морталия|Ульва|Тирей/);
    root.querySelector('svg.ke-mapsvg').dispatchEvent(new window.MouseEvent('pointerleave', { bubbles: false }));
    assert.equal(root.querySelector('.ke-pinbubble').hidden, true, 'it goes away with the mouse');
    byLabel(root, 'Облачка').click();
    await flush();
    assert.equal(map().pinBubble, undefined);
    // the scale again, by two places: a press on each, then how far apart they are
    if (!root.querySelector('.ke-mapdrawer')) byLabel(root, 'Масштаб и расстояния').click();
    await flush();
    byText(root, 'Задать заново').click();
    await flush();
    assert.match(root.querySelector('.ke-modebar').textContent, /Шаг 1 из 3/);
    click(66.7 + a.x / 6, a.y / 6);
    await flush();
    assert.match(root.querySelector('.ke-modebar').textContent, /Шаг 2 из 3/);
    click(66.7 + b.x / 6, b.y / 6);
    await flush();
    const far = root.querySelector('.ke-scaleform input');
    far.value = '3';
    root.querySelector('.ke-scaleform select').value = 'days';
    byText(root, 'Готово').click();
    await flush();
    const apart = Math.hypot(b.x - a.x, b.y - a.y);
    assert.ok(Math.abs(map().kmPerPx * apart - 96) < 1, 'three days on foot are 96 km');
    // the distances between the pins are counted by themselves; a long road between two cards is written from «Ещё»
    await findIn(root, 'От какой карточки', 'Аспенвич');
    assert.match(root.querySelector('.ke-distrow').textContent, /Морталия.*96 км|Тирей|Ульва/);
    byLabel(root, 'Ещё').click();
    await flush();
    await findIn(root, 'Дорога от', 'Аспенвич');
    await findIn(root, 'Дорога до', 'Морталия');
    const straight = apart * map().kmPerPx;
    assert.match(root.querySelector('.ke-mapview').textContent, /По прямой между булавками: \d/);
    byText(root, 'Записать по прямой').click();
    await flush();
    assert.equal(encyclopedia.data.edges.length, 1);
    assert.ok(Math.abs(encyclopedia.data.edges[0].km - straight) < 0.1);
    assert.equal(encyclopedia.data.edges[0].source, 'map');
  } finally { studio.destroy(); }
});

test('the trip tracker: a trip is planned from roads and a way of moving, set out in the chat, told to the model, ended; own ways of moving with rules', async () => {
  const clock = { day: 2, time: '07:00', part: 'morning', season: 'Зима', weather: 'snow', seasons: ['Зима', 'Лето'] };
  const { studio, root, encyclopedia, ctx } = harness({ tab: 'emap', travelContext: () => clock });
  try {
    await toolWorld(encyclopedia);
    const { addEntry, addEdge } = await import('../src/core/worlds.js');
    const worldId = encyclopedia.data.worlds[0].id;
    const ids = {};
    for (const name of ['Аспенвич', 'Брод', 'Морталия']) ids[name] = encyclopedia.apply(data => addEntry(data, { worldId, type: 'city', name })).entry.id;
    encyclopedia.apply(data => addEdge(data, { fromId: ids['Аспенвич'], toId: ids['Брод'], kind: 'road', km: 32, hazards: ['Волки у брода'] }));
    encyclopedia.apply(data => addEdge(data, { fromId: ids['Брод'], toId: ids['Морталия'], kind: 'road', km: 32 }));
    await flush();
    const field = label => [...root.querySelectorAll('input')].find(node => node.getAttribute('aria-label') === label);
    const { addMap } = await import('../src/core/worlds-maps.js');
    encyclopedia.apply(data => addMap(data, { worldId, name: 'Мир', image: 'user/images/m.png', width: 800, height: 600 }));
    await flush();
    byLabel(root, 'Ещё').click();
    await flush();
    const fold = name => { const node = [...root.querySelectorAll('.ke-mapfold')].find(item => item.querySelector('summary').textContent.includes(name)); node.open = true; node.dispatchEvent(new window.Event('toggle')); };
    fold('дороги');
    fold('Способы');
    await flush();
    // set out: the way the drawer does it
    const { normalizeTrip } = await import('../src/core/worlds-travel.js');
    await encyclopedia.startTrip(normalizeTrip({ worldId, fromId: ids['Аспенвич'], toId: ids['Морталия'], modeId: 'foot', start: { season: 'Зима', weather: 'snow' } }));
    await flush();
    assert.match(encyclopedia.plan().block, /Journey in progress[\s\S]*Аспенвич → Брод → Морталия/);
    assert.match(encyclopedia.plan().block, /in Аспенвич/, 'the party starts in the first place');
    await encyclopedia.setTripAt({ leg: 1, fraction: 0.5 });
    assert.match(encyclopedia.tripInfo().now, /между «Брод» и «Морталия», примерно 50%/);
    await encyclopedia.endTrip();
    await flush();
    assert.equal(ctx.chatMetadata.zakulisie_trip, undefined);
    assert.ok(!/Journey in progress/.test(encyclopedia.plan().block));
    // a road by hand
    const km = field('Километры');
    type(km, '40');
    await flush();
    assert.equal(encyclopedia.data.edges[0].km, 40);
    // own way of moving: a sign, a speed, a rule by the season
    byText(root, '＋ Свой способ движения').click();
    await flush();
    const mine = () => encyclopedia.data.worlds[0].modes.at(-1);
    assert.equal(encyclopedia.data.worlds[0].modes.length, 6, 'the starting five were taken along');
    const last = () => [...root.querySelectorAll('.ke-mode')].at(-1);
    const inMode = label => last().querySelector(`input[aria-label="${label}"]`);
    type(inMode('Значок-эмодзи'), '🦌');
    await flush();
    type(inMode('Название'), 'Олень');
    await flush();
    type(inMode('Скорость'), '12');
    await flush();
    assert.deepEqual([mine().icon, mine().name, mine().speed], ['🦌', 'Олень', 12]);
    byText(last(), '＋ Правило').click();
    await flush();
    type(inMode('Сезоны'), 'Зима');
    await flush();
    byText(last(), 'ночь').click();
    await flush();
    type(inMode('Множитель'), '0,5');
    await flush();
    assert.deepEqual(mine().rules[0].when, { parts: ['night'], seasons: ['Зима'] });
    assert.equal(mine().rules[0].factor, 0.5);
    assert.match(last().textContent, /ночь, Зима — ×0,5/);
  } finally { studio.destroy(); }
});

test('the graph of ties: a tie is written on the card, the graph shows it around a chosen card, a click selects, the card opens from the side', async () => {
  const { studio, root, encyclopedia } = harness({ tab: 'egraph' });
  try {
    await toolWorld(encyclopedia);
    const { addEntry } = await import('../src/core/worlds.js');
    const worldId = encyclopedia.data.worlds[0].id;
    for (const [type, name] of [['city', 'Аспенвич'], ['fauna', 'Акула'], ['organization', 'Орден']]) encyclopedia.apply(data => addEntry(data, { worldId, type, name }));
    await flush();
    // empty: says how to add ties
    assert.match(root.querySelector('.ke-graph').textContent, /Связей пока нет/);
    // a tie (written here through the data; the card's own form is tried below)
    const city = encyclopedia.data.entries.find(entry => entry.name === 'Аспенвич');
    const { addLink } = await import('../src/core/worlds.js');
    encyclopedia.apply(data => addLink(data, city.id, encyclopedia.data.entries.find(entry => entry.name === 'Акула').id, 'почитает'));
    await flush();
    assert.equal(root.querySelector('svg.ke-graphsvg'), null, 'nothing is drawn until a card is chosen');
    assert.ok(root.querySelector('.ke-graphsidebar'), 'the controls and the list of records stand in a column at the side');
    const rowOf = name => [...root.querySelectorAll('.ke-glistrow')].find(node => node.textContent.includes(name));
    assert.match(rowOf('Аспенвич').textContent, /Аспенвич\s*1/, 'the list shows how many ties a record has');
    const filter = root.querySelector('input[aria-label="Найти запись в списке"]');
    filter.value = 'акул';
    filter.dispatchEvent(new window.Event('input', { bubbles: true }));
    assert.equal(root.querySelectorAll('.ke-glistrow').length, 1, 'the field narrows the list');
    filter.value = '';
    filter.dispatchEvent(new window.Event('input', { bubbles: true }));
    byText(root, 'Показать связи всего мира').click();
    await flush();
    assert.ok(root.querySelector('svg.ke-graphsvg'), 'the picture is drawn');
    assert.equal(root.querySelectorAll('.ke-gnode').length, 2, 'only cards with ties');
    assert.ok(root.querySelector('.ke-gedge.link'));
    assert.match(root.querySelector('.ke-glabel').textContent, /почитает/);
    // choose a card: the side shows its ties
    const click = node => { for (const type of ['pointerdown', 'pointerup']) node.dispatchEvent(new window.MouseEvent(type, { bubbles: true, button: 0 })); };
    click(root.querySelector('.ke-gnode[data-id="' + city.id + '"]'));
    await flush();
    assert.match(root.querySelector('.ke-graphside').textContent, /Аспенвич[\s\S]*почитает[\s\S]*Акула/);
    // around a card
    const center = [...root.querySelectorAll('input')].find(node => node.getAttribute('aria-label') === 'Запись, вокруг которой рисовать');
    type(center, 'Акула');
    await flush();
    assert.equal(root.querySelectorAll('.ke-gnode.center').length, 1);
    // the card opens from the side
    byText(root, 'Открыть карточку').click();
    await flush();
    assert.equal(studio.scopeId(), 'encyclopedia', 'the encyclopedia opens on that card');
    byLabel(root, 'Связи этой записи').click();
    await flush();
    assert.ok([...root.querySelectorAll('input')].some(node => node.getAttribute('aria-label') === 'Связать с записью'), 'the card has the block «Связи»');
    // tie it to another card with a word
    const target = [...root.querySelectorAll('input')].find(node => node.getAttribute('aria-label') === 'Связать с записью');
    const word = [...root.querySelectorAll('input')].find(node => node.getAttribute('aria-label') === 'Слово связи');
    target.value = 'Орден'; word.value = 'служит';
    byText(root, '＋ Связать').click();
    await flush();
    assert.equal(encyclopedia.data.links.length, 2);
    assert.equal(encyclopedia.data.links.at(-1).rel, 'служит');
    target.value = 'Нет такой';
    byText(root, '＋ Связать').click();
    await flush();
    assert.equal(encyclopedia.data.links.length, 2, 'a name that is no card ties nothing');
  } finally { studio.destroy(); }
});

test('the guess about a trip: «Принять» sets out and later ends it, «Нет» is remembered in the chat, nothing happens without an answer', async () => {
  let reply = { index: 6, text: 'Мы выехали из Аспенвича верхом в Серую гавань.' };
  const clock = { day: 3, time: '07:00', part: 'morning', season: '', weather: '', seasons: [] };
  const { studio, root, encyclopedia, ctx } = harness({ travelContext: () => clock, lastReply: () => reply, sceneContext: () => ({ messages: [], place: 'Аспенвич', narratorIds: [] }) });
  try {
    await toolWorld(encyclopedia);
    const { addEntry, addEdge } = await import('../src/core/worlds.js');
    const worldId = encyclopedia.data.worlds[0].id;
    const ids = {};
    for (const name of ['Аспенвич', 'Брод', 'Серая гавань']) ids[name] = encyclopedia.apply(data => addEntry(data, { worldId, type: 'city', name })).entry.id;
    encyclopedia.apply(data => addEdge(data, { fromId: ids['Аспенвич'], toId: ids['Брод'], kind: 'road', km: 32 }));
    encyclopedia.apply(data => addEdge(data, { fromId: ids['Брод'], toId: ids['Серая гавань'], kind: 'road', km: 32 }));
    // a guess, nothing started
    const hint = encyclopedia.journeyHint();
    assert.equal(hint.kind, 'start');
    assert.equal(ctx.chatMetadata.zakulisie_trip, undefined, 'a guess starts nothing');
    // «Нет»: remembered, not asked again
    await encyclopedia.dismissJourney(hint);
    assert.deepEqual(ctx.chatMetadata.zakulisie_journey_dismissed, [hint.key]);
    assert.equal(encyclopedia.journeyHint(), null);
    // the next post, «Принять»
    reply = { index: 8, text: 'Утром мы снова отправились в Серую гавань верхом.' };
    const second = encyclopedia.journeyHint();
    assert.equal(second.kind, 'start');
    await encyclopedia.acceptJourney(second);
    assert.equal(ctx.chatMetadata.zakulisie_trip.toId, ids['Серая гавань']);
    assert.equal(ctx.chatMetadata.zakulisie_trip.modeId, 'horse');
    assert.deepEqual(ctx.chatMetadata.zakulisie_trip.at ?? { leg: 0, fraction: 0 }, { leg: 0, fraction: 0 }, 'the party starts in the first place');
    assert.match(encyclopedia.plan().block, /Journey in progress/);
    // a trip is on: no second start; a stop reached offers to move the mark; «arrived» offers the end
    reply = { index: 10, text: 'Они ехали весь день.' };
    assert.equal(encyclopedia.journeyHint(), null);
    reply = { index: 11, text: 'Они добрались в Брод.' };
    const move = encyclopedia.journeyHint();
    assert.equal(move?.kind, 'move');
    await encyclopedia.acceptJourney(move);
    assert.deepEqual(ctx.chatMetadata.zakulisie_trip.at, { leg: 1, fraction: 0 }, 'the mark moved to Брод');
    reply = { index: 12, text: 'К вечеру они добрались до Серой гавани.' };
    const end = encyclopedia.journeyHint();
    assert.equal(end.kind, 'end');
    await encyclopedia.acceptJourney(end);
    assert.equal(ctx.chatMetadata.zakulisie_trip, undefined);
    assert.ok(!/Journey in progress/.test(encyclopedia.plan().block));
  } finally { studio.destroy(); }
});

test('a map that does not upload says why beside the button, and a big map (over 25 MB) is accepted', async () => {
  const callbacks = { onEncyclopediaMapAdd: async () => { throw new Error('Картинка не сохранилась (HTTP 500).'); } };
  const { studio, root, encyclopedia } = harness({ tab: 'emap', callbacks });
  try {
    await toolWorld(encyclopedia);
    const input = root.querySelector('.ke-mapview input[type=file]');
    const file = new window.File(['png'], 'big.png', { type: 'image/png' });
    Object.defineProperty(file, 'size', { value: 60_000_000, configurable: true });
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    const reader = window.FileReader.prototype.readAsDataURL;
    window.FileReader.prototype.readAsDataURL = function () { setTimeout(() => { Object.defineProperty(this, 'result', { value: 'data:image/png;base64,AAAA' }); this.onload(); }, 0); };
    try { input.dispatchEvent(new window.Event('change', { bubbles: true })); await flush(); await flush(); await flush(); } finally { window.FileReader.prototype.readAsDataURL = reader; }
    const note = root.querySelector('.ke-mapview .ke-mapnote');
    assert.match(note.textContent, /Картинка не сохранилась \(HTTP 500\)/);
    assert.ok(note.classList.contains('danger'));
    // over the limit: told in numbers
    Object.defineProperty(file, 'size', { value: 200_000_000 });
    input.dispatchEvent(new window.Event('change', { bubbles: true }));
    await flush(); await flush();
    assert.match(root.querySelector('.ke-mapview .ke-mapnote').textContent, /больше 120 МБ \(эта 200 МБ\)/);
  } finally { studio.destroy(); }
});

test('the map: a point is marked first and the card chosen after; a road is drawn along its bends between two pins and kept with its line; full screen', async () => {
  let encyclopediaRef;
  const callbacks = {
    onEncyclopediaMapAdd: async ({ worldId, name, width, height }) => {
      const { addMap } = await import('../src/core/worlds-maps.js');
      return { mapId: encyclopediaRef.apply(data => addMap(data, { worldId, name, image: 'user/images/map.png', width, height })).map.id };
    },
  };
  const { studio, root, encyclopedia } = harness({ tab: 'emap', callbacks });
  encyclopediaRef = encyclopedia;
  try {
    await toolWorld(encyclopedia);
    const { addEntry } = await import('../src/core/worlds.js');
    const { updateMap } = await import('../src/core/worlds-maps.js');
    const worldId = encyclopedia.data.worlds[0].id;
    for (const name of ['Аспенвич', 'Морталия']) encyclopedia.apply(data => addEntry(data, { worldId, type: 'city', name }));
    await flush();
    const input = root.querySelector('.ke-mapview input[type=file]');
    const file = new window.File(['png'], 'Мир.png', { type: 'image/png' });
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    const reader = window.FileReader.prototype.readAsDataURL;
    window.FileReader.prototype.readAsDataURL = function () { setTimeout(() => { Object.defineProperty(this, 'result', { value: 'data:image/png;base64,AAAA' }); this.onload(); }, 0); };
    try { input.dispatchEvent(new window.Event('change', { bubbles: true })); await flush(); await flush(); await flush(); } finally { window.FileReader.prototype.readAsDataURL = reader; }
    const map = () => encyclopedia.data.maps[0];
    encyclopedia.apply(data => updateMap(data, map().id, { kmPerPx: 0.5 }));
    await flush();
    const click = (x, y, target) => {
      const node = target ?? root.querySelector('svg.ke-mapsvg');
      for (const type of ['pointerdown', 'pointerup']) node.dispatchEvent(new window.MouseEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true }));
    };
    const at = (x, y) => [66.7 + x / 6, y / 6]; // the picture is 4000 x 3000 in an 800 x 500 box
    // the right button on the map: a card is put where it was pressed
    const rightClick = (x, y, target) => (target ?? root.querySelector('svg.ke-mapsvg')).dispatchEvent(new window.MouseEvent('contextmenu', { clientX: x, clientY: y, bubbles: true, cancelable: true }));
    const pickFromMenu = async name => { [...root.querySelectorAll('.ke-ctx-list .ke-ctx-item')].find(node => node.textContent.startsWith(name)).click(); await flush(); };
    rightClick(...at(100, 100));
    byText(root, '📍 Поставить карточку…').click();
    await pickFromMenu('Аспенвич');
    assert.equal(map().pins.length, 1, 'the pin stands where the button was pressed');
    assert.ok(Math.abs(map().pins[0].x - 100) < 5 && Math.abs(map().pins[0].y - 100) < 5);
    // a new card made on the spot
    rightClick(...at(2800, 400));
    byText(root, '🆕 Новая карточка…').click();
    const name = root.querySelector('.ke-ctx input[aria-label="Название новой карточки"]');
    name.value = 'Заречье';
    byText(root, 'Создать и поставить').click();
    await flush();
    assert.equal(map().pins.length, 2);
    assert.ok(encyclopedia.data.entries.some(entry => entry.name === 'Заречье'), 'the card is made too');
    rightClick(...at(1600, 1200));
    byText(root, '📍 Поставить карточку…').click();
    await pickFromMenu('');
    assert.equal(map().pins.length, 3);
    // a street is drawn: the kind from the menu, points, a double click ends it
    rightClick(...at(300, 2000));
    root.querySelector('.ke-ctx-row.squares button[aria-label="Улица"]').click();
    await flush();
    assert.ok(root.querySelector('.ke-modebar').textContent.includes('Улица'));
    click(...at(300, 2000));
    click(...at(900, 2000));
    click(...at(1500, 2400));
    root.querySelector('svg.ke-mapsvg').dispatchEvent(new window.MouseEvent('dblclick', { bubbles: true }));
    await flush();
    assert.equal(map().streets.length, 1);
    assert.equal(map().streets[0].kind, 'street');
    assert.equal(map().streets[0].points.length, 3);
    // the card of the new street opens by itself: its name and description
    const card = () => root.querySelector('.ke-streetcard');
    card().querySelector('input').value = 'Медная';
    card().querySelector('textarea').value = 'Лавки жестянщиков.';
    byText(card(), 'Сохранить').click();
    await flush();
    assert.deepEqual([map().streets[0].name, map().streets[0].about], ['Медная', 'Лавки жестянщиков.']);
    assert.equal(card(), null);
    // a double press on the street brings the card back
    root.querySelector('.ke-streethit').dispatchEvent(new window.MouseEvent('dblclick', { bubbles: true }));
    await flush();
    assert.equal(card().querySelector('textarea').value, 'Лавки жестянщиков.');
    byText(card(), 'Закрыть').click();
    await flush();
    // the right button on the street changes its kind and its name
    rightClick(...at(600, 2000), root.querySelector('.ke-streethit'));
    byText(root, '🛣').click();
    await flush();
    assert.equal(map().streets[0].kind, 'main');
    // a road along a bend: the right button on a pin starts the measure from it
    const pinNode = id => root.querySelector(`.ke-mpin[data-entry="${id}"]`);
    const [a, b] = map().pins.filter(pin => encyclopedia.data.entries.find(entry => entry.id === pin.entryId).name !== 'Заречье');
    rightClick(...at(a.x, a.y), pinNode(a.entryId));
    assert.equal(byText(root, '📏 Измерить отсюда'), undefined);
    byLabel(root, 'Ещё').click();
    await flush();
    byText(root, 'Провести по карте').click();
    await flush();
    click(...at(a.x, a.y), pinNode(a.entryId));
    await flush();
    click(...at(100, 1200));
    await flush();
    click(...at(b.x, b.y), pinNode(b.entryId));
    await flush();
    byText(root, '✓ Готово').click();
    await flush();
    const straight = Math.hypot(b.x - a.x, b.y - a.y) * 0.5;
    assert.match(root.querySelector('.ke-mapview').textContent, /Путь: точек 3/);
    byText(root, 'Записать дорогу по линии').click();
    await flush();
    const road = encyclopedia.data.edges[0];
    assert.equal(road.path.mapId, map().id, 'the line is kept with the road');
    assert.equal(road.path.points.length, 3);
    assert.ok(road.km > straight, 'the road along the bend is longer than the straight line');
    assert.ok(root.querySelector('polyline.ke-mroad'), 'the road is drawn on the map');
    // a press on the road opens its card over the map
    const line = () => root.querySelector('polyline.ke-mroad');
    for (const type of ['pointerdown', 'pointerup']) line().dispatchEvent(new window.MouseEvent(type, { clientX: 100, clientY: 100, button: 0, bubbles: true }));
    await flush();
    const hazards = root.querySelector('.ke-roadcard input[aria-label="Опасности"]');
    hazards.value = 'волки';
    hazards.dispatchEvent(new window.Event('change', { bubbles: true }));
    await flush();
    assert.deepEqual(encyclopedia.data.edges[0].hazards, ['волки']);
    byText(root.querySelector('.ke-roadcard'), 'Закрыть').click();
    await flush();
    assert.equal(root.querySelector('.ke-roadcard'), null);
    // full screen
    byText(root, '⛶').click();
    await flush();
    assert.ok(root.querySelector('.ke-mapview.ke-full'));
    assert.ok(root.querySelector('.ke-mapview.ke-full > .ke-mapstage > .ke-mapdrawer'), 'the called window lies over the map');
    assert.ok(root.querySelector('.ke-mapview.ke-full > .ke-mapstage > .ke-mapbox'));
    byText(root.querySelector('.ke-mapbar'), '✕').click();
    await flush();
    assert.equal(root.querySelector('.ke-mapview.ke-full'), null);
  } finally { studio.destroy(); }
});

test('the sign of a way of moving can be a picture from the computer; the model is told only the name', async () => {
  const stored = [];
  const dropped = [];
  const callbacks = { onEncyclopediaModeIcon: async ({ imageDataUrl }) => { stored.push(imageDataUrl); return 'user/images/kulisy-library/wmode1.png'; }, onEncyclopediaDropImage: async ({ path }) => { dropped.push(path); } };
  const { studio, root, encyclopedia } = harness({ tab: 'emap', callbacks });
  try {
    await toolWorld(encyclopedia);
    const { addMap } = await import('../src/core/worlds-maps.js');
    encyclopedia.apply(data => addMap(data, { worldId: data.worlds[0].id, name: 'Мир', image: 'user/images/m.png', width: 800, height: 600 }));
    await flush();
    byLabel(root, 'Ещё').click();
    await flush();
    const part = [...root.querySelectorAll('.ke-mapfold')].find(item => item.textContent.includes('Способы'));
    part.open = true;
    part.dispatchEvent(new window.Event('toggle'));
    root.querySelector('.ke-mode').open = true;
    root.querySelector('.ke-mode').dispatchEvent(new window.Event('toggle'));
    await flush();
    const file = new window.File(['png'], 'icon.png', { type: 'image/png' });
    const input = root.querySelector('.ke-mode input[aria-label="Картинка значка"]');
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    const reader = window.FileReader.prototype.readAsDataURL;
    window.FileReader.prototype.readAsDataURL = function () { setTimeout(() => { Object.defineProperty(this, 'result', { value: 'data:image/png;base64,AAAA' }); this.onload(); }, 0); };
    try { input.dispatchEvent(new window.Event('change', { bubbles: true })); await flush(); await flush(); await flush(); } finally { window.FileReader.prototype.readAsDataURL = reader; }
    assert.equal(stored.length, 1);
    const world = encyclopedia.data.worlds[0];
    assert.equal(world.modes[0].icon, 'user/images/kulisy-library/wmode1.png');
    assert.ok(root.querySelector('.ke-mode summary img.ke-modeicon'), 'the picture is shown in place of the sign');
    const { modeGlyph, isPictureIcon } = await import('../src/core/worlds-travel.js');
    assert.equal(isPictureIcon(world.modes[0].icon), true);
    assert.equal(modeGlyph(world.modes[0]), '', 'a picture has no text for the model');
    // back to an emoji: the picture is dropped from the server
    byText(root, 'Убрать').click();
    await flush(); await flush();
    assert.equal(encyclopedia.data.worlds[0].modes[0].icon, '🧭');
    assert.deepEqual(dropped, ['user/images/kulisy-library/wmode1.png']);
  } finally { studio.destroy(); }
});

test('the map: a road says its words in a tip of our own, pins have signs by their kind, and the signs can be changed', async () => {
  const { studio, root, encyclopedia } = harness({ tab: 'emap' });
  try {
    await toolWorld(encyclopedia);
    const { addEntry } = await import('../src/core/worlds.js');
    const { addMap, setPin, writeRoadKm } = await import('../src/core/worlds-maps.js');
    const worldId = encyclopedia.data.worlds[0].id;
    const capital = encyclopedia.apply(data => addEntry(data, { worldId, type: 'city', name: 'Астерион', tags: ['столица'] })).entry;
    const village = encyclopedia.apply(data => addEntry(data, { worldId, type: 'village', name: 'Луговое' })).entry;
    const map = encyclopedia.apply(data => addMap(data, { worldId, name: 'Мир', image: 'user/images/map.png', width: 800, height: 600 })).map;
    encyclopedia.apply(data => setPin(data, map.id, capital.id, 100, 100));
    encyclopedia.apply(data => setPin(data, map.id, village.id, 300, 100));
    encyclopedia.apply(data => writeRoadKm(data, capital.id, village.id, 40, { mapId: map.id, points: [{ x: 100, y: 100 }, { x: 300, y: 100 }] }));
    await flush();
    const sign = name => [...root.querySelectorAll('.ke-mpin')].find(node => node.textContent === name).querySelector('.ke-mpin-dot');
    assert.equal(sign('Астерион').getAttribute('data-mark'), 'star');
    assert.equal(sign('Луговое').getAttribute('data-color'), 'green');
    const road = root.querySelector('polyline.ke-mroad');
    assert.equal(road.querySelector('title'), null, 'no tip of the browser: the pointer lies on it');
    road.dispatchEvent(new window.MouseEvent('pointermove', { bubbles: true, clientX: 200, clientY: 200 }));
    assert.match(root.querySelector('.ke-roadtip:not([hidden])').textContent, /Астерион — Луговое, 40/);
    byLabel(root, 'Значки и цвета').click();
    await flush();
    type(root.querySelector('.ke-looks select[aria-label^="Цвет: Деревн"]'), 'blue');
    await flush();
    assert.equal(sign('Луговое').getAttribute('data-color'), 'blue');
    assert.equal(encyclopedia.data.maps[0].looks.village.color, 'blue');
    const link = root.querySelector('.ke-looks input[aria-label^="Ссылка на картинку значка: Деревн"]');
    type(link, 'https://example.org/house.png');
    await flush();
    assert.equal(encyclopedia.data.maps[0].looks.village.image, 'https://example.org/house.png');
    assert.equal(sign('Луговое').getAttribute('href'), 'https://example.org/house.png');
    byLabel(root, 'Подписи').click();
    await flush();
    root.querySelector('input[aria-label="Подписи: Столица"]').click();
    await flush();
    assert.deepEqual(encyclopedia.data.maps[0].hiddenLabels, ['capital']);
    assert.equal(root.querySelectorAll('.ke-mpin-text[display="none"]').length, 1);
    root.querySelector('input[aria-label="Подписи: Показывать подписи"]').click();
    await flush();
    assert.equal(root.querySelector('.ke-mpin-text').getAttribute('display'), 'none');
    assert.equal(encyclopedia.data.maps[0].hideNames, true);
  } finally { studio.destroy(); }
});

test('«На карте» of a card goes to the map and rings the place; the card does not stay over it', async () => {
  const { studio, root, encyclopedia } = harness({ tab: 'encyclopedia' });
  try {
    await toolWorld(encyclopedia);
    const { addEntry } = await import('../src/core/worlds.js');
    const { addMap, setPin } = await import('../src/core/worlds-maps.js');
    const worldId = encyclopedia.data.worlds[0].id;
    const town = encyclopedia.apply(data => addEntry(data, { worldId, type: 'city', name: 'Аспенвич' })).entry;
    const lost = encyclopedia.apply(data => addEntry(data, { worldId, type: 'city', name: 'Морталия' })).entry;
    const map = encyclopedia.apply(data => addMap(data, { worldId, name: 'Мир', image: 'user/images/map.png', width: 4000, height: 3000 })).map;
    encyclopedia.apply(data => setPin(data, map.id, town.id, 1000, 700));
    const go = async id => { encyclopedia.requestFocus(id); await flush(); byText(root, 'На карте').click(); await flush(); };
    await go(town.id);
    assert.ok(root.querySelector('svg.ke-mapsvg'), 'the map is shown');
    assert.equal(root.querySelector('.ke-peek-box'), null, 'no card over the map');
    assert.ok(root.querySelector('circle.ke-mfound'), 'the place is ringed');
    assert.equal(root.querySelector('circle.ke-mfound').getAttribute('cx'), '1000');
    await go(lost.id);
    assert.ok(root.querySelector('svg.ke-mapsvg'));
    assert.equal(root.querySelector('.ke-peek-box'), null);
  } finally { studio.destroy?.(); }
});

test('«Построить карту города»: an invented town appears with its new places and names, and can be drawn anew', async () => {
  let encyclopediaRef;
  const { redrawCity } = await import('../src/integration/city-build.js');
  const { generateCity } = await import('../src/core/city-gen.js');
  const draw = async () => 'data:image/jpeg;base64,AAAA';
  let asked = null;
  const callbacks = {
    onCityBuild: async spec => {
      asked = spec;
      const places = [{ id: 'new-0', name: 'Аптека Мори', essence: 'Аптека.', sections: [{ title: 'Планировка', text: 'Зал.' }] }];
      const town = generateCity({ seed: 3, style: spec.style, roads: ['улица Один'], places });
      return { imageDataUrl: await draw(), width: town.width, height: town.height, kmPerPx: town.metres / 1000, labels: town.labels, build: { source: 'gen', seed: 3, style: spec.style, water: '', roads: ['улица Один'], districts: [] }, spots: town.spots, places };
    },
    onCityRedraw: async ({ build, places }) => redrawCity(build, places, { draw }),
    onEncyclopediaMapAdd: async ({ worldId, name, width, height }) => {
      const { addMap } = await import('../src/core/worlds-maps.js');
      return { mapId: encyclopediaRef.apply(data => addMap(data, { worldId, name, image: 'user/images/map.jpg', width, height })).map.id };
    },
    onEncyclopediaMapReplace: async () => {},
  };
  const { studio, root, encyclopedia } = harness({ tab: 'emap', callbacks });
  encyclopediaRef = encyclopedia;
  try {
    await toolWorld(encyclopedia);
    byText(root, 'Построить').click();
    for (let i = 0; i < 8; i += 1) await flush();
    assert.equal(asked.source, 'gen');
    const map = () => encyclopedia.data.maps[0];
    assert.equal(map().pins.length, 1);
    assert.ok(encyclopedia.data.entries.some(entry => entry.name === 'Аптека Мори'));
    assert.equal(root.querySelector('.ke-citynames')?.getElementsByTagName('textPath')[0]?.textContent, 'улица Один');
    byText(root, '🎲 Другая планировка').click();
    for (let i = 0; i < 8; i += 1) await flush();
    assert.equal(map().build.seed, 4);
    assert.equal(map().pins.length, 1);
  } finally { studio.destroy?.(); }
});
