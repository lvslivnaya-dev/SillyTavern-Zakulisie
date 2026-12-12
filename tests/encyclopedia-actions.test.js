import test from 'node:test';
import assert from 'node:assert/strict';
import { addEntry, addWorld, emptyWorlds, updateEntry } from '../src/core/worlds.js';
import { createEncyclopedia } from '../src/integration/encyclopedia.js';
import { createEncyclopediaCallbacks } from '../src/integration/encyclopedia-actions.js';

function server() {
  const files = new Map();
  return { files, fetchImpl: async (url, options = {}) => {
    if (url === '/api/files/upload') { const { name, data } = JSON.parse(options.body); files.set(name, Buffer.from(data, 'base64').toString('utf8')); return { ok: true, status: 200 }; }
    const name = String(url).replace('/user/files/', '');
    return files.has(name) ? { ok: true, status: 200, text: async () => files.get(name) } : { ok: false, status: 404 };
  } };
}

async function setup({ library = { locations: [] }, extra = {} } = {}) {
  const { createWorldsStore } = await import('../src/integration/worlds-store.js');
  const srv = server();
  const metadata = {};
  const ctx = { chatMetadata: metadata, saveMetadata: async () => {}, getRequestHeaders: () => ({}) };
  const store = createWorldsStore({ context: ctx, fetchImpl: srv.fetchImpl });
  const settings = { worldsMigrated: '' };
  const enc = createEncyclopedia({ store, context: () => ctx, library: { get: () => library }, settings: () => settings, saveSettings() {} });
  await enc.load();
  const w = enc.apply(data => addWorld(data, { name: 'Тарантрис', kind: 'original' }));
  const e = enc.apply(data => addEntry(data, { worldId: w.world.id, name: 'Мизарис', type: 'city' }));
  const uploaded = []; const removed = [];
  const callbacks = createEncyclopediaCallbacks({ encyclopedia: enc, library: { get: () => library }, upload: async (url, name) => { const p = `user/images/${name}.png`; uploaded.push(p); return p; }, removeImage: async p => { removed.push(p); }, ...extra });
  return { enc, callbacks, entry: e.entry, uploaded, removed, ctx, srv, w };
}

test('a picture is stored, put on the card, and the replaced one is deleted from the server', async () => {
  const { enc, callbacks, entry, uploaded, removed } = await setup();
  await callbacks.onEncyclopediaSetImage({ entryId: entry.id, imageDataUrl: 'data:x' });
  assert.equal(enc.data.entries[0].image, uploaded[0]);
  await callbacks.onEncyclopediaSetImage({ entryId: entry.id, imageDataUrl: 'data:y' });
  assert.deepEqual(removed, [uploaded[0]]);
  await callbacks.onEncyclopediaRemoveImage({ entryId: entry.id });
  assert.equal(enc.data.entries[0].image, undefined);
  assert.deepEqual(removed, [uploaded[0], uploaded[1]]);
});

test('a picture the old library still uses is never deleted from the server', async () => {
  const shared = 'user/images/shared.png';
  const { enc, callbacks, entry, removed } = await setup({ library: { locations: [{ id: 'p1', image: shared }] } });
  enc.apply(data => ({ ...data, entries: data.entries.map(item => ({ ...item, image: shared })) }));
  await callbacks.onEncyclopediaRemoveImage({ entryId: entry.id });
  assert.deepEqual(removed, []);
});

test('a card of another encyclopedia entry sharing the path keeps the file too', async () => {
  const { enc, callbacks, entry, removed, w } = await setup();
  const shared = 'user/images/s.png';
  const second = enc.apply(data => addEntry(data, { worldId: w.world.id, name: 'Кортен', type: 'city', image: shared }));
  enc.apply(data => ({ ...data, entries: data.entries.map(item => (item.id === entry.id ? { ...item, image: shared } : item)) }));
  await callbacks.onEncyclopediaRemoveImage({ entryId: entry.id });
  assert.deepEqual(removed, []);
  assert.ok(second);
});

test('the per-chat choice is kept in the chat metadata and follows the defaults', async () => {
  const { enc, entry, ctx, w } = await setup();
  assert.equal(enc.selection().worlds[w.world.id], undefined);
  await enc.switchEntry(entry.id, false);
  assert.deepEqual(ctx.chatMetadata.zakulisie_worlds.entries, { [entry.id]: false });
  await enc.switchEntry(entry.id, true);
  assert.deepEqual(ctx.chatMetadata.zakulisie_worlds.entries, {});
  await enc.switchWorld(w.world.id, false);
  assert.equal(enc.selection().worlds[w.world.id], false);
});

test('changes are saved to the file after a pause, and not before the data is loaded', async () => {
  const { enc, srv } = await setup();
  await enc.flush();
  assert.equal(JSON.parse(srv.files.get('zakulisie-worlds.json')).entries.length, 1);
  const fresh = createEncyclopedia({ store: { load: async () => ({ status: 'empty', data: emptyWorlds() }), saveSoon() {}, allowOverwrite() {}, flush: async () => {} }, context: () => ({}), library: { get: () => ({}) }, settings: () => ({}), saveSettings() {} });
  assert.throws(() => fresh.apply(data => data), /ещё не загрузилась/);
});

test('translation: every section with text goes to English, the card is marked, a failure leaves it untouched', async () => {
  const sent = [];
  const english = { 'Портовый город.': 'A port town.', 'Давно.': 'Long ago.' };
  const { enc, callbacks, entry } = await setup({ extra: { translateSections: async parts => { sent.push(parts); return parts.map(part => ({ id: part.id, text: english[part.text] })); } } });
  enc.apply(data => updateEntry(data, entry.id, { essence: 'Портовый город.', sections: [{ kind: 'essence', text: 'Портовый город.' }, { title: 'История', text: 'Давно.' }, { title: 'Пусто', text: '' }] }));
  const result = await callbacks.onEncyclopediaTranslate({ entryId: entry.id });
  assert.equal(result.translated, 2);
  assert.deepEqual(sent.flat().map(part => part.title), ['Базовая информация', 'История'], 'empty sections are not sent');
  const now = enc.data.entries[0];
  assert.equal(now.lang, 'en');
  assert.deepEqual(now.sections.map(section => section.text), ['A port town.', 'Long ago.', '']);
  await assert.rejects(callbacks.onEncyclopediaTranslate({ entryId: entry.id }), /уже на английском/);
});

test('a failed translation changes nothing; a card edited during the translation is not overwritten', async () => {
  const failing = await setup({ extra: { translateSections: async () => { throw new Error('Модель молчит'); } } });
  failing.enc.apply(data => updateEntry(data, failing.entry.id, { essence: 'Текст.' }));
  await assert.rejects(failing.callbacks.onEncyclopediaTranslate({ entryId: failing.entry.id }), /Модель молчит/);
  assert.equal(failing.enc.data.entries[0].lang, undefined);
  assert.equal(failing.enc.data.entries[0].sections[0].text, 'Текст.');

  let release;
  const slow = await setup({ extra: { translateSections: parts => new Promise(resolve => { release = () => resolve(parts.map(part => ({ id: part.id, text: 'EN' }))); }) } });
  slow.enc.apply(data => updateEntry(data, slow.entry.id, { essence: 'Старый текст.' }));
  const running = slow.callbacks.onEncyclopediaTranslate({ entryId: slow.entry.id });
  slow.enc.apply(data => updateEntry(data, slow.entry.id, { essence: 'Новый текст, набранный за это время.' }));
  release();
  await assert.rejects(running, /изменилась во время перевода/);
  assert.equal(slow.enc.data.entries[0].sections[0].text, 'Новый текст, набранный за это время.');
});

test('declension forms are asked of the model only for empty words and are returned, not saved', async () => {
  const asked = [];
  const { callbacks, enc, entry } = await setup({ extra: { fillNames: async entries => { asked.push(entries); return { patches: [{ id: 'draft', words: [{ word: 'Мизарис', same: false, gen: 'Мизариса', dat: 'Мизарису', acc: 'Мизарис', ins: 'Мизарисом', pre: 'Мизарисе' }] }], error: '' }; } } });
  const forms = await callbacks.onEncyclopediaNamesFill({ name: 'Мизарис', aliases: [], words: [] });
  assert.equal(forms[0].gen, 'Мизариса');
  assert.equal(asked[0][0].words.length, 1);
  assert.equal(enc.data.entries[0].words, undefined, 'nothing is saved by the callback');
  const none = await callbacks.onEncyclopediaNamesFill({ name: 'Мизарис', aliases: [], words: [{ word: 'Мизарис', same: true }] });
  assert.deepEqual(none, [], 'nothing to ask: the model is not bothered');
  assert.equal(asked.length, 1);
  assert.ok(entry);
});

test('describe by picture: the description goes into its own section, the essence only if empty, the name only if still a placeholder', async () => {
  const asked = [];
  const { enc, callbacks, entry } = await setup({ extra: {
    imageForModel: async path => `data:${path}`,
    ask: async (dataUrl, prompt) => { asked.push(prompt); return '{"name":"Акулий риф","description":"Тёплое мелководье. Много рыбы."}'; },
  } });
  await assert.rejects(callbacks.onEncyclopediaDescribe({ entryId: entry.id }), /Сначала поставьте картинку/);
  enc.apply(data => updateEntry(data, entry.id, { image: 'user/images/a.png', name: 'Новая запись', type: 'fauna' }));
  const first = await callbacks.onEncyclopediaDescribe({ entryId: entry.id, kindLabel: 'fauna' });
  assert.equal(first.named, true);
  assert.match(asked[0], /CREATURE/, 'a creature is described as a creature');
  let now = enc.data.entries[0];
  assert.equal(now.name, 'Акулий риф');
  assert.equal(now.sections[0].text, 'Тёплое мелководье.', 'an empty essence gets the first sentence');
  assert.equal(now.sections[1].title, 'Описание по картинке');
  assert.equal(now.sections[1].when, 'named');
  // a second run replaces only its own section and touches neither the name nor the essence the user wrote
  enc.apply(data => updateEntry(data, entry.id, { essence: 'Моя суть.', name: 'Моё имя' }));
  await callbacks.onEncyclopediaDescribe({ entryId: entry.id });
  now = enc.data.entries[0];
  assert.equal(now.name, 'Моё имя');
  assert.equal(now.sections[0].text, 'Моя суть.');
  assert.equal(now.sections.filter(section => section.title === 'Описание по картинке').length, 1);
});

test('a map picture is stored whole, the map is made, a replaced or removed picture goes from the server unless something still uses it', async () => {
  const stored = [];
  const { enc, callbacks, w, removed } = await setup({ extra: { uploadFull: async (dataUrl, name) => { const p = `user/images/${name}.png`; stored.push(p); return p; } } });
  const made = await callbacks.onEncyclopediaMapAdd({ worldId: w.world.id, name: 'Основная', imageDataUrl: 'data:image/png;base64,AAAA', width: 4000, height: 3000 });
  const map = enc.data.maps[0];
  assert.equal(map.id, made.mapId);
  assert.equal(map.image, stored[0]);
  assert.deepEqual([map.width, map.height, map.source], [4000, 3000, 'wonderdraft']);
  await callbacks.onEncyclopediaMapReplace({ mapId: map.id, imageDataUrl: 'data:image/png;base64,BBBB', width: 5000, height: 3500 });
  assert.equal(enc.data.maps[0].image, stored[1]);
  assert.equal(enc.data.maps[0].width, 5000);
  assert.deepEqual(removed, [stored[0]], 'the old picture is deleted');
  await callbacks.onEncyclopediaMapRemove({ mapId: map.id });
  assert.equal(enc.data.maps.length, 0);
  assert.deepEqual(removed, [stored[0], stored[1]]);
  await assert.rejects(callbacks.onEncyclopediaMapAdd({ worldId: 'nope', imageDataUrl: 'x', width: 1, height: 1 }), /выберите мир/);
  assert.equal(removed.length, 3, 'a picture of a map that could not be made is not left on the server');
});

test('translation takes the cards inside along; one section alone; Russian added later is translated again', async () => {
  const sent = [];
  const { enc, callbacks, entry, w } = await setup({ extra: { translateSections: async parts => { sent.push(parts.map(part => part.text)); return parts.map(part => ({ id: part.id, text: `EN ${part.id}` })); } } });
  enc.apply(data => updateEntry(data, entry.id, { sections: [{ kind: 'essence', text: 'Город.' }, { title: 'История', text: 'Давно.' }] }));
  const inside = enc.apply(data => addEntry(data, { worldId: w.world.id, name: 'Порт', type: 'district', parentId: entry.id })).entry;
  enc.apply(data => updateEntry(data, inside.id, { essence: 'Причалы.' }));
  const now = id => enc.data.entries.find(item => item.id === id);
  const history = now(entry.id).sections[1].id;

  assert.deepEqual(await callbacks.onEncyclopediaTranslate({ entryId: entry.id, sectionId: history }), { translated: 1, cards: 1 });
  assert.deepEqual(sent, [['Давно.']]);
  assert.equal(now(entry.id).lang, undefined, 'Russian is left in the card');
  assert.equal(now(inside.id).sections[0].text, 'Причалы.');
  await assert.rejects(callbacks.onEncyclopediaTranslate({ entryId: entry.id, sectionId: history }), /раздел уже на английском/);

  assert.deepEqual(await callbacks.onEncyclopediaTranslate({ entryId: entry.id }), { translated: 2, cards: 2 });
  assert.deepEqual([now(entry.id).lang, now(inside.id).lang], ['en', 'en']);

  enc.apply(data => updateEntry(data, inside.id, { essence: 'Новые причалы.' }));
  assert.deepEqual(await callbacks.onEncyclopediaTranslate({ entryId: entry.id }), { translated: 1, cards: 1 });
});

test('a section that fails is named, the other sections and cards are translated', async () => {
  const { enc, callbacks, entry, w } = await setup({ extra: { translateSections: async parts => { if (parts[0].text === 'Давно.') throw new Error('Модель молчит'); return parts.map(part => ({ id: part.id, text: 'EN' })); } } });
  enc.apply(data => updateEntry(data, entry.id, { sections: [{ kind: 'essence', text: 'Город.' }, { title: 'История', text: 'Давно.' }, { title: 'Нравы', text: 'Тихие.' }] }));
  const inside = enc.apply(data => addEntry(data, { worldId: w.world.id, name: 'Порт', type: 'district', parentId: entry.id })).entry;
  enc.apply(data => updateEntry(data, inside.id, { essence: 'Причалы.' }));
  const result = await callbacks.onEncyclopediaTranslate({ entryId: entry.id });
  assert.equal(result.translated, 3);
  assert.equal(result.cards, 2);
  assert.deepEqual(result.failed.map(item => [item.entryId, item.title, item.reason]), [[entry.id, 'История', 'Модель молчит']]);
  const now = id => enc.data.entries.find(item => item.id === id);
  assert.deepEqual(now(entry.id).sections.map(section => section.text), ['EN', 'Давно.', 'EN']);
  assert.equal(now(entry.id).lang, undefined);
  assert.equal(now(inside.id).lang, 'en');
});

test('the ticked cards alone are translated; a dead model and «stop» end the run', async () => {
  let calls = 0;
  let dead = false;
  const { enc, callbacks, entry, w } = await setup({ extra: { translateParallel: () => 4, translateSections: async parts => { calls++; if (dead) throw new Error('Нет связи'); return parts.map(part => ({ id: part.id, text: 'EN' })); } } });
  enc.apply(data => updateEntry(data, entry.id, { essence: 'Город.' }));
  const ids = [];
  for (let index = 0; index < 20; index += 1) {
    const added = enc.apply(data => addEntry(data, { worldId: w.world.id, name: `Порт ${index}`, type: 'district' })).entry;
    enc.apply(data => updateEntry(data, added.id, { essence: 'Причалы.' }));
    ids.push(added.id);
  }
  assert.deepEqual(await callbacks.onEncyclopediaTranslate({ entryIds: ids.slice(0, 2) }), { translated: 2, cards: 2 });
  assert.equal(enc.data.entries.find(item => item.id === entry.id).sections[0].text, 'Город.');
  assert.deepEqual(await callbacks.onEncyclopediaTranslate({ entryIds: ids, shouldStop: () => true }), { translated: 0, cards: 0, stopped: true });
  dead = true;
  calls = 0;
  await assert.rejects(callbacks.onEncyclopediaTranslate({ entryIds: ids }), /Нет связи/);
  assert.ok(calls < 14, `stopped early, asked ${calls} times`);
});

test('pictures of namesakes: the card of the world of the chat, never of another world', async () => {
  const { pickPortraits } = await import('../src/core/world-cards.js');
  const library = { characters: [
    { id: 'old', name: 'Ран', image: 'archive.jpg' },
    { id: 'other', name: 'Ран', worldId: 'w2', image: 'other.jpg' },
    { id: 'mine', name: 'Ран', worldId: 'w1', image: 'mine.jpg' },
    { id: 'far', name: 'Санзу', worldId: 'w2', image: 'far.jpg' },
  ] };
  const entities = [{ id: 'e1', name: 'Ран' }, { id: 'e2', name: 'Санзу' }];
  assert.deepEqual(pickPortraits(entities, library, new Map(), 'w1'), { e1: 'mine.jpg' });
  assert.deepEqual(pickPortraits(entities, library, new Map([['e1', library.characters[0]]]), 'w1'), { e1: 'mine.jpg' }, 'an Archive card tied earlier does not beat the card of the world');
  assert.deepEqual(pickPortraits(entities, library, new Map(), 'w2'), { e1: 'other.jpg', e2: 'far.jpg' });
  assert.equal(pickPortraits(entities, library, new Map([['e1', library.characters[1]]]), '').e1, 'other.jpg');
});

test('the Russian original stays under the section after translation, and only «Сиеста, проверь» reads both texts', async () => {
  const asked = [];
  const { enc, callbacks, entry } = await setup({ extra: {
    translateSections: async parts => parts.map(part => ({ id: part.id, text: 'A port town.' })),
    checkTranslation: async payload => { asked.push(payload); return 'Расхождений нет.'; },
  } });
  enc.apply(data => updateEntry(data, entry.id, { essence: 'Портовый город.' }));
  await assert.rejects(callbacks.onEncyclopediaCheck({ entryId: entry.id, sectionId: enc.data.entries[0].sections[0].id }), /Нет русского текста/, 'до перевода сверять нечего');
  await callbacks.onEncyclopediaTranslate({ entryId: entry.id });
  const section = enc.data.entries[0].sections[0];
  assert.equal(section.text, 'A port town.');
  assert.equal(section.ru, 'Портовый город.', 'русский оригинал сохранён');
  // повторный перевод не затирает уже сохранённый оригинал
  enc.apply(data => updateEntry(data, entry.id, { sections: enc.data.entries[0].sections.map(item => ({ ...item, text: 'Порт.' })) }));
  await callbacks.onEncyclopediaTranslate({ entryId: entry.id });
  assert.equal(enc.data.entries[0].sections[0].ru, 'Портовый город.');
  const answer = await callbacks.onEncyclopediaCheck({ entryId: entry.id, sectionId: section.id });
  assert.equal(answer, 'Расхождений нет.');
  assert.deepEqual(asked[0], { name: 'Мизарис', title: 'Базовая информация', ru: 'Портовый город.', en: 'A port town.' });
});

test('the Russian original of a section is kept clean and an empty one is not stored at all', async () => {
  const { makeEntrySection } = await import('../src/core/worlds.js');
  const section = makeEntrySection({ title: 'Быт', text: 'Live in the forest.', ru: 'Живут в лесу.' });
  assert.equal(section.ru, 'Живут в лесу.');
  assert.equal(section.text, 'Live in the forest.');
  assert.equal(makeEntrySection({ text: 'x' }).ru, undefined, 'пустого оригинала нет вовсе');
  assert.equal(makeEntrySection({ text: 'x', ru: '   ' }).ru, undefined);
});
