import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLibrary, emptyLibrary } from '../src/core/location-library.js';
import { addEntry, addWorld, emptyWorlds } from '../src/core/worlds.js';
import { mentionedRecords } from '../src/core/mentions.js';

const card = (id, name, folderId, extra = {}) => ({ id, name, folderId, aliases: [], sections: [
  { kind: 'basic', title: 'Основное', text: `${name}: работает в порту.` },
  { kind: 'private', title: 'Скрытый характер', text: `Тайный страх ${name}.` },
  { kind: 'nsfw', title: 'NSFW', text: 'нельзя' },
], ...extra });

function world() {
  const library = normalizeLibrary({ ...emptyLibrary(), folders: [{ id: 'tokyo', name: 'Токио' }, { id: 'gang', name: 'Банда', parentId: 'tokyo' }, { id: 'other', name: 'Другое' }], characters: [
    card('me', 'Такаши Мицуя', 'gang'),
    card('draken', 'Кен Рюгуджи', 'gang', { aliases: ['Дракен'] }),
    card('mikey', 'Манджиро Сано', 'gang', { aliases: ['Майки'] }),
    card('mikey-au', 'Майки', 'other'),
    card('stranger', 'Ран', 'other'),
    card('unnamed', 'Юдзуха', 'tokyo'),
  ] });
  let data = emptyWorlds();
  const made = addWorld(data, { name: 'Токио', kind: 'fandom' });
  data = made.data;
  data = addEntry(data, { worldId: made.world.id, type: 'organization', name: 'Тосва', sections: [{ kind: 'essence', text: 'Банда с Сибуи.' }, { title: 'Тайна главы', text: 'секрет', when: 'secret' }] }).data;
  return { library, data };
}

test('the cards of the people named in the material come to the writer, the nearest folder first', () => {
  const { library, data } = world();
  const found = mentionedRecords({ text: 'Он дружит с Дракеном и Майки, состоит в Тосве. Сам Такаши Мицуя тих.', self: { id: 'me', folderId: 'gang', name: 'Такаши Мицуя' }, library, data });
  assert.deepEqual(found.names, ['Кен Рюгуджи', 'Манджиро Сано', 'Тосва']);
  assert.match(found.block, /Кен Рюгуджи: работает в порту/);
  assert.match(found.block, /Банда с Сибуи/);
  assert.ok(!/Тайный страх|нельзя|секрет|Такаши Мицуя: работает/.test(found.block), 'no hidden, sexual or secret sections, and not the card itself');
});

test('nothing named, nothing sent; a card of a far folder comes when nobody nearer bears the name', () => {
  const { library, data } = world();
  assert.deepEqual(mentionedRecords({ text: 'Тихий вечер.', self: { id: 'me', folderId: 'gang' }, library, data }), { block: '', names: [] });
  assert.deepEqual(mentionedRecords({ text: 'Его сестра Юдзуха.', self: { id: 'me', folderId: 'gang' }, library, data }).names, ['Юдзуха']);
});

test('the race set on the card goes with every request, with the race it is a branch of, without secrets', async () => {
  const { mentionedRecords } = await import('../src/core/mentions.js');
  const { buildGenerationPrompt } = await import('../src/integration/card-generate.js');
  const section = (title, text, extra = {}) => ({ id: title, title, text, kind: 'text', when: 'near', ...extra });
  const entry = (id, name, sections, extra = {}) => ({ id, worldId: 'w', type: 'race', name, aliases: [], sections, ...extra });
  const data = { worlds: [{ id: 'w', name: 'Йорлуг' }], links: [], members: [], edges: [], maps: [], entries: [
    entry('p', 'Виргиды', [section('Внешний вид', 'Звериные уши.')]),
    entry('r', 'Даргласы', [section('Отличия', 'Пятнистые хвосты.'), section('Тайна рода', 'Никому.', { when: 'secret' })], { parentId: 'p' }),
  ] };
  const out = mentionedRecords({ text: '', self: { id: 'c', name: 'Эрлин', raceId: 'r' }, library: { folders: [], characters: [] }, data });
  assert.deepEqual(out.names, ['Даргласы', 'Виргиды']);
  assert.match(out.race, /Пятнистые хвосты[\s\S]*Звериные уши/);
  assert.doesNotMatch(out.race, /Никому/);
  const named = mentionedRecords({ text: 'Даргласы и Виргиды', self: { id: 'c', name: 'Эрлин', raceId: 'r' }, library: { folders: [], characters: [] }, data });
  assert.equal(named.block, '', 'told once, as the race');
  assert.equal(mentionedRecords({ text: 'x', self: { id: 'c', raceId: '' }, library: { folders: [], characters: [] }, data }).race, undefined);
  const prompt = buildGenerationPrompt({ card: { name: 'Эрлин' }, section: { kind: 'visual', title: 'Visual', text: '' }, origin: { mode: 'original' }, race: out.race })[1].content;
  assert.match(prompt, /RACE OF THE CHARACTER[\s\S]*Пятнистые хвосты/);
});
