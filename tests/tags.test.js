/** Tags on every kind of card, the list of the used ones, the filter and the search of the encyclopedia. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { cleanTags, collectTags, findCards, hasTags } from '../src/core/tags.js';
import { addLibraryCharacter, addLibraryItem, addLocation, emptyLibrary, normalizeLibrary, updateLibraryItem, updateLocation } from '../src/core/location-library.js';
import { addSong, normalizeSongs, updateSong } from '../src/core/song-library.js';
import { addMediaItem, updateMediaItem } from '../src/core/media-library.js';
import { addCard, addLook, emptyWardrobe, normalizeWardrobe, updateLook } from '../src/core/wardrobe.js';
import { configureTags, createTags, listOf, removeTagFrom, tagsAround, tagsOf } from '../src/shared/tag-hub.js';
import { renderTagManager } from '../src/ui/pages/encyclopedia-tags.js';
import { tagFilter, tagRow } from '../src/ui/tag-ui.js';

test('tags are cleaned: no «#», each once whatever the case', () => {
  assert.deepEqual(cleanTags([' #Зима ', 'зима', '', 'школьное  утро']), ['Зима', 'школьное утро']);
  assert.deepEqual(collectTags([{ tags: ['б', 'а'] }, { tags: ['А'] }, {}]), [{ tag: 'а', count: 2 }, { tag: 'б', count: 1 }]);
  assert.ok(hasTags({ tags: ['Ёлка', 'зима'] }, ['елка', 'Зима']));
  assert.ok(!hasTags({ tags: ['зима'] }, ['зима', 'лето']));
});

test('every library keeps the tags through a save and drops an empty list', () => {
  let library = emptyLibrary();
  const place = addLocation(library, { name: 'Кухня', tags: ['дом'] }); library = place.library;
  const thing = addLibraryItem(library, { name: 'Нож' }); library = thing.library;
  const person = addLibraryCharacter(library, { name: 'Ран', tags: ['банда'] }); library = person.library;
  library = updateLibraryItem(library, thing.item.id, { tags: ['оружие'] });
  const again = normalizeLibrary(JSON.parse(JSON.stringify(library)));
  assert.deepEqual([again.locations[0].tags, again.items[0].tags, again.characters[0].tags], [['дом'], ['оружие'], ['банда']]);
  assert.equal(updateLocation(again, place.location.id, { tags: [] }).locations[0].tags, undefined);
  assert.deepEqual(updateLocation(again, place.location.id, { name: 'Кухня 2' }).locations[0].tags, ['дом'], 'another change leaves the tags');

  const song = addSong(normalizeSongs(), { title: 'Ласточка' });
  assert.deepEqual(updateSong(song.library, song.song.id, { tags: ['грусть'] }).songs[0].tags, ['грусть']);
  const media = addMediaItem(null, { url: 'https://youtu.be/abc' });
  const marked = updateMediaItem(media.library, media.item.id, { tags: ['бой'] });
  assert.deepEqual(updateMediaItem(marked, media.item.id, { title: 'x' }).items[0].tags, ['бой']);
  const card = addCard(emptyWardrobe(), { name: 'Худи' });
  const look = addLook(card.wardrobe, { name: 'Дом', cardIds: [card.card.id] });
  assert.deepEqual(normalizeWardrobe(updateLook(look.wardrobe, look.look.id, { tags: ['уют'] })).looks[0].tags, ['уют']);
});

test('the search looks into names, tags and the text of every section', () => {
  const cards = [
    { id: '1', name: 'Порт', aliases: [], sections: [{ title: 'Обзор', text: 'Здесь пахнет мазутом и рыбой.' }] },
    { id: '2', name: 'Рынок', aliases: ['Базар'], tags: ['порт'], sections: [] },
    { id: '3', name: 'Школа', aliases: [], sections: [{ title: 'Быт', text: 'Ничего морского.' }] },
  ];
  assert.deepEqual(findCards(cards, 'порт').map(found => found.item.id), ['1', '2']);
  assert.match(findCards(cards, 'мазутом')[0].snippet, /Обзор: Здесь пахнет мазутом/);
  assert.deepEqual(findCards(cards, 'базар').map(found => found.item.id), ['2']);
  assert.deepEqual(findCards(cards, 'рыбой мазутом').map(found => found.item.id), ['1'], 'every word, in any order');
  assert.deepEqual(findCards(cards, '', ['порт']).map(found => found.item.id), ['2']);
  assert.equal(findCards(cards, 'вулкан').length, 0);
});

test('a card picks from the list of its subcategory; a press on its tag only takes it off the card; the manager creates and deletes', async () => {
  const dom = new JSDOM('<div id="h"></div>');
  globalThis.document = dom.window.document; globalThis.Node = dom.window.Node;
  const data = { a: [
    { id: 'a1', type: 'fauna', tags: ['зима'] }, { id: 'a2', type: 'fauna' }, { id: 'a3', type: 'city', tags: ['порт', 'зима'] },
  ] };
  const store = kind => ({ group: card => card.type, cards: () => data[kind], write: changes => { for (const change of changes) Object.assign(data[kind].find(card => card.id === change.id), { tags: change.tags }); } });
  let kept = {};
  configureTags({ a: store('a') }, { read: () => kept, write: next => { kept = next; } });
  createTags('a', 'fauna', ['ночные']);
  assert.deepEqual(listOf('a', 'fauna'), [{ tag: 'зима', count: 1 }, { tag: 'ночные', count: 0 }]);
  assert.deepEqual(listOf('a', 'city').map(entry => entry.tag), ['зима', 'порт']);

  const row = tagRow('a', 'a2');
  dom.window.document.getElementById('h').append(row);
  const tick = () => new Promise(resolve => setTimeout(resolve, 0));
  const field = () => row.querySelector('input');
  const offer = () => row.querySelector('.ku-tags-offer');
  const offered = () => [...offer().querySelectorAll('button')].map(item => item.textContent);
  const type = text => { field().value = text; field().dispatchEvent(new dom.window.Event('input')); };

  assert.ok(offer().hidden);
  field().dispatchEvent(new dom.window.Event('focus'));
  assert.deepEqual(offered(), ['#зима', '#ночные'], 'only the tags of the subcategory');
  type('ноч');
  assert.deepEqual(offered(), ['#ночные', '＋ создать «ноч»']);
  offer().querySelector('button').click();
  await tick();
  assert.deepEqual(tagsOf('a', 'a2'), ['ночные']);
  type('ЗИМА, вечер');
  field().dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter' }));
  await tick();
  assert.deepEqual(tagsOf('a', 'a2'), ['ночные', 'зима', 'вечер']);

  [...row.querySelectorAll('.ku-tags-row button')].find(item => item.textContent === '#вечер ×').click();
  await tick();
  assert.deepEqual(tagsOf('a', 'a2'), ['ночные', 'зима']);
  assert.deepEqual(tagsAround('a', 'a2').map(entry => entry.tag), ['вечер', 'зима', 'ночные'], 'the list keeps it');

  const said = [];
  const manager = renderTagManager({ scopes: [{ title: 'Живой мир', rows: [['a', 'fauna', 'Фауна'], ['a', 'city', 'Город']] }], state: { armed: '', drafts: new Map() }, back: () => {}, report: text => said.push(text) });
  const rows = () => [...manager.querySelectorAll('.ke-tagrow')];
  const chip = (at, tag) => [...rows()[at].querySelectorAll('button')].find(item => item.textContent.includes(tag));
  chip(0, '#зима').click();
  assert.equal(listOf('a', 'fauna').length, 3, 'the first press only asks');
  assert.equal(chip(0, 'зима').textContent, 'Удалить «зима»? Стоит на 2');
  chip(0, 'зима').click();
  await tick();
  assert.deepEqual([tagsOf('a', 'a1'), tagsOf('a', 'a2'), tagsOf('a', 'a3')], [[], ['ночные'], ['порт', 'зима']], 'another subcategory keeps it');
  assert.match(said.at(-1), /снят с карточек: 2/);
  const create = rows()[1].querySelector('input');
  create.value = 'столица';
  create.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter' }));
  await tick();
  assert.deepEqual(listOf('a', 'city').map(entry => entry.tag), ['зима', 'порт', 'столица']);
  assert.equal(await removeTagFrom('a', 'city', 'нет такого'), 0);

  const picked = new Set();
  let redrawn = 0;
  const bar = tagFilter([{ id: 'f1', tags: ['лето'] }, { id: 'f2', tags: ['вечер'] }], picked, () => { redrawn += 1; });
  const chipsOf = () => [...bar.querySelectorAll('button.pick')];
  assert.ok(chipsOf().every(item => item.hidden), 'folded until asked for');
  bar.querySelector('.ku-tags-fold').click();
  assert.ok(chipsOf().every(item => !item.hidden));
  chipsOf().find(item => item.textContent === '#лето').click();
  assert.deepEqual([...picked], ['лето']);
  assert.equal(redrawn, 1);
  assert.equal(tagFilter([{ id: 'x' }], new Set(['старый']), () => {}), null);
  configureTags({});
});

test('after a tag is picked the list stays open for the next one, also in a freshly drawn row', async () => {
  const { configureTags } = await import('../src/shared/tag-hub.js');
  const cards = [{ id: 'k1', tags: [] }, { id: 'k2', tags: ['первый', 'второй', 'третий'] }];
  let saved = {};
  configureTags({ keep: { cards: () => cards, write: changes => { for (const change of changes) cards.find(card => card.id === change.id).tags = change.tags; } } }, { read: () => saved, write: value => { saved = value; } });
  const wait = () => new Promise(resolve => setTimeout(resolve, 20));
  let row;
  const mount = () => { const next = tagRow('keep', 'k1', { changed: () => mount() }); if (row) row.replaceWith(next); else document.body.append(next); row = next; };
  mount();
  const pick = name => [...row.querySelectorAll('.ku-tags-offer button')].find(item => item.textContent === `#${name}`);
  row.querySelector('input').focus();
  pick('первый').click();
  await wait();
  assert.equal(row.querySelector('.ku-tags-offer').hidden, false);
  assert.equal(document.activeElement, row.querySelector('input'));
  pick('второй').click();
  await wait();
  assert.deepEqual(cards[0].tags, ['первый', 'второй']);
  assert.equal(row.querySelector('.ku-tags-offer').hidden, false);
  row.querySelector('input').blur();
  await wait();
  mount();
  await wait();
  assert.equal(row.querySelector('.ku-tags-offer').hidden, true, 'once the person has left, a redraw does not open it again');
  row.remove();
});

test('the list does not close under a press that takes the cursor away: it closes after it', async () => {
  const { configureTags } = await import('../src/shared/tag-hub.js');
  configureTags({ keep: { cards: () => [{ id: 'k1', tags: [] }], write: () => {} } }, { read: () => ({}), write: () => {} });
  const wait = () => new Promise(resolve => setTimeout(resolve, 20));
  const row = tagRow('keep', 'k1');
  document.body.append(row);
  const field = row.querySelector('input');
  const offer = row.querySelector('.ku-tags-offer');
  const fire = type => document.body.dispatchEvent(new (document.defaultView.Event)(type, { bubbles: true }));
  field.focus();
  fire('pointerdown');
  field.blur();
  assert.equal(offer.hidden, false, 'still there while the button is down');
  fire('pointerup');
  await wait();
  assert.equal(offer.hidden, true);
  field.focus();
  field.blur();
  assert.equal(offer.hidden, true, 'left by the keyboard: closed at once');
  row.remove();
  configureTags({});
});
