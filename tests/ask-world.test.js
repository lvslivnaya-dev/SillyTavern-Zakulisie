/** «Спросить у энциклопедии»: only the worlds of the chat answer, secrets stay home unless asked for, posts are read by number. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { addEntry, addWorld, emptyWorlds, makeEntrySection, updateEntry } from '../src/core/worlds.js';
import { packRecords, askSources, askWorld, namedCards, parsePick, parseWords, postsRange, rankCards, wantedCards } from '../src/core/ask-world.js';
import { stripSecrets } from '../src/integration/backup.js';
import { auxEnabledFor } from '../src/integration/llm.js';

function build() {
  let data = emptyWorlds();
  const worlds = [];
  for (const name of ['Йорлуг', 'Чужой']) {
    const result = addWorld(data, { name, kind: 'original' });
    data = result.data ?? result;
    worlds.push(data.worlds.at(-1));
  }
  const put = (world, name, sections) => {
    const result = addEntry(data, { worldId: world.id, type: 'country', name });
    data = result.data ?? result;
    const entry = data.entries.at(-1);
    const changed = updateEntry(data, entry.id, { sections: sections.map(section => makeEntrySection(section)) });
    data = changed.data ?? changed;
  };
  put(worlds[0], 'Волглоу', [{ kind: 'essence', text: 'Страна холода.' }, { title: 'Тайник', text: 'Под дворцом клад.', when: 'secret' }, { title: 'Черновик', text: 'не отправлять', when: 'never' }]);
  put(worlds[0], 'Камни', [{ title: 'Суть тайны', text: 'Секрет целиком.', when: 'secret' }]);
  put(worlds[1], 'Пустыня', [{ kind: 'essence', text: 'Другой мир.' }]);
  return { data, selection: { worlds: { [worlds[0].id]: true, [worlds[1].id]: false }, entries: {} } };
}

test('only the world switched on in the chat answers; secrets and «never» stay home', () => {
  const { data, selection } = build();
  const sources = askSources(data, selection);
  assert.deepEqual(sources.worlds, ['Йорлуг']);
  assert.deepEqual(sources.cards.map(card => card.name), ['Волглоу']);
  assert.ok(!/клад|не отправлять|Другой мир/.test(JSON.stringify(sources.cards)));
  const told = askSources(data, selection, { secrets: true });
  assert.deepEqual(told.cards.map(card => card.name).sort(), ['Волглоу', 'Камни']);
  assert.match(told.cards.find(card => card.name === 'Волглоу').text, /клад/);
});

test('a chat with a world of its own does not mix in the cards of another world that is on', () => {
  const { data } = build();
  const [first, second] = data.worlds;
  const both = { worlds: { [first.id]: true, [second.id]: true }, entries: {} };
  assert.deepEqual(askSources(data, both).worlds.sort(), ['Йорлуг', 'Чужой']);
  const own = askSources(data, both, { onlyWorld: first.id });
  assert.deepEqual(own.worlds, ['Йорлуг']);
  assert.ok(!own.cards.some(card => card.name === 'Пустыня'));
  // a world that is not on does not come back by being named
  assert.deepEqual(askSources(data, { worlds: { [first.id]: true, [second.id]: false }, entries: {} }, { onlyWorld: second.id }).worlds, ['Йорлуг']);
});

test('two big cards of one pair both get into the room: neither is dropped for the other', () => {
  const card = name => ({ name, aliases: [], kind: 'Персонаж', world: 'М', brief: '', sections: [], text: name + ' ' + 'я'.repeat(8800) });
  const cards = [card('Ран'), card('Риндо')];
  // the old way: the room 9000, one card up to 9000 → the second was dropped whole
  assert.deepEqual(packRecords(cards, [0, 1], [], 9000, 9000).used, ['Ран']);
  assert.deepEqual(packRecords(cards, [0, 1], [], 16000, 7700).used, ['Ран', 'Риндо']);
});

test('posts are read by their numbers, the newest kept when they do not fit', () => {
  const chat = ['а', 'б', 'в', 'г'].map((mes, index) => ({ name: `Н${index}`, mes }));
  assert.equal(postsRange(chat, '', ''), null);
  assert.deepEqual([postsRange(chat, '2', '1').from, postsRange(chat, '2', '1').to], [1, 2]);
  assert.equal(postsRange(chat, '3', '').text, '№ 3, Н3: г');
  const short = postsRange(chat, '0', '3', 20);
  assert.equal(short.to, 3);
  assert.ok(short.skipped > 0);
  assert.throws(() => postsRange(chat, '9', ''), /последний/);
});

test('a small world is read whole in one request; no world, no answer', async () => {
  const { data, selection } = build();
  const asked = [];
  const result = await askWorld({ sources: askSources(data, selection), question: 'Что за Волглоу?', posts: '№ 0, Н: привет', generate: async messages => { asked.push(messages); return 'Холодная страна.'; } });
  assert.equal(asked.length, 1);
  assert.match(asked[0][1].content, /Страна холода[\s\S]*привет/);
  assert.deepEqual(result.used, ['Волглоу']);
  await assert.rejects(askWorld({ sources: { worlds: [], cards: [] }, question: 'Кто?', generate: async () => 'x' }), /не включён/);
});

test('a name asked about is found first, and the numbers of the model are checked', () => {
  const cards = [{ name: 'Кар-хол', aliases: [], kind: 'Страна', brief: '', text: 'пески' }, { name: 'Волглоу', aliases: [], kind: 'Страна', brief: '', text: 'снег' }];
  assert.equal(rankCards(cards, 'Кто правит в Волглоу?')[0], 1);
  assert.deepEqual(parsePick('вот: [2, 2, 9, 1]', 2), [1, 0]);
  assert.deepEqual(parsePick('не знаю', 2), []);
});

/** A world too big to go whole: forty records, one of which hides the answer in a section its name says nothing about. */
function bigSources() {
  const card = (name, parts) => ({ name, aliases: [], kind: 'Страна', world: 'Йорлуг', brief: parts[0][1], sections: parts.map(([title, text]) => ({ title, text, secret: false })), text: parts.map(([title, text]) => `### ${title}\n${text}`).join('\n') });
  const cards = Array.from({ length: 40 }, (_, index) => card(`Земля ${index}`, [['Суть', `Обычная земля ${index}.`], ['Природа', 'камень и ветер. '.repeat(200)]]));
  cards.push(card('Хольд', [['Суть', 'Северный народ.'], ['Свадебные обряды', 'Жених приносит тёплый камень.'], ['Прочее', 'долгий рассказ. '.repeat(200)]]));
  cards.push(card('Тайный брод', [['Суть', 'Переправа через реку.'], ['Хозяин', 'Брод держит старуха Ульва.']]));
  return { worlds: ['Йорлуг'], cards };
}

test('a big world: the model picks records and gives search words, sections of others are found by them', async () => {
  const sources = bigSources();
  const asked = [];
  const result = await askWorld({
    sources, question: 'Как женятся на севере?', who: 'Спрашивающий играет за персонажа «Ян».',
    generate: async messages => { asked.push(messages); return asked.length === 1 ? '{"записи": [1], "слова": ["свадебные", "жених"]}' : 'Жених приносит тёплый камень.'; },
  });
  assert.equal(asked.length, 2);
  assert.match(asked[0][1].content, /Хольд \(Страна\) — Северный народ\. \[Суть, Свадебные обряды/);
  assert.match(asked[1][1].content, /тёплый камень[\s\S]*персонажа «Ян»/);
  assert.ok(result.used.includes('Хольд') && result.used.includes('Земля 0'));
});

test('the model may ask once for records it lacks, and only then answers', async () => {
  const sources = bigSources();
  const asked = [];
  const result = await askWorld({
    sources, question: 'Что с переправой?',
    generate: async messages => { asked.push(messages); return asked.length === 1 ? '[]' : asked.length === 2 ? 'НУЖНО: «Тайный брод»' : 'Брод держит Ульва.'; },
  });
  assert.equal(asked.length, 3);
  assert.match(asked[2][1].content, /старуха Ульва/);
  assert.ok(!asked[2][0].content.includes('НУЖНО'), 'the last request does not offer to ask again');
  assert.equal(result.answer, 'Брод держит Ульва.');
  assert.equal(wantedCards(sources.cards, 'Здесь нужно: подумать.'), null);
});

test('search by meaning opens what words miss; when it fails, the words still work and it is said', async () => {
  const sources = bigSources();
  const similar = async (query, texts) => texts.map(text => (text.includes('Ульва') || text.startsWith('Тайный брод') ? 0.9 : 0.1));
  let prompts = [];
  await askWorld({ sources, question: 'Где перейти воду?', similar, generate: async messages => { prompts.push(messages); return prompts.length === 1 ? '[]' : 'Вот.'; } });
  assert.match(prompts[1][1].content, /старуха Ульва/);
  const broken = await askWorld({ sources, question: 'Хольд?', similar: async () => { throw new Error('нет сети'); }, generate: async () => 'Народ.' });
  assert.match(broken.note, /нет сети/);
  assert.deepEqual(namedCards(sources.cards, 'а что хольд?'), [40]);
  assert.deepEqual(parseWords('{"записи":[1],"слова":["брак"]}'), ['брак']);
});

test('the eye may have a model of its own, or the chat one; keys of own models stay out of the backup', () => {
  const settings = { aux: { mode: 'custom', purposes: { ask: true } }, askModel: { mode: 'off' } };
  assert.equal(auxEnabledFor(settings, 'ask'), true);
  settings.askModel.mode = 'main';
  assert.equal(auxEnabledFor(settings, 'ask'), false);
  settings.askModel = { mode: 'profile', profileId: 'p' };
  settings.aux.mode = 'off';
  assert.equal(auxEnabledFor(settings, 'ask'), true);
  assert.equal(auxEnabledFor(settings, 'analysis'), false);
  assert.doesNotMatch(JSON.stringify(stripSecrets({ translate: { key: 'sk-1' }, askModel: { key: 'sk-2' } })), /sk-/);
});

test('the search by the script alone: records that speak of the words, with the place and a piece of the text; no request to the model', async () => {
  const { searchWorld } = await import('../src/core/ask-world.js');
  const sources = bigSources();
  const found = searchWorld(sources, 'свадебные обряды хольд');
  assert.equal(found.results[0].name, 'Хольд', 'the name counts most');
  const hit = found.results[0].hits[0];
  assert.equal(hit.title, 'Свадебные обряды');
  assert.match(hit.after, /тёплый камень/, 'a section found by its title shows its beginning');
  const word = searchWorld(sources, 'камень', { limit: 50 }).results.find(item => item.name === 'Хольд').hits[0];
  assert.equal(word.hit, 'камень');
  assert.match(word.before, /Жених приносит тёплый $/);
  assert.deepEqual(searchWorld(sources, 'что где как'), { stems: [], total: 0, results: [] }, 'only little words: nothing to look for');
  assert.equal(searchWorld(sources, 'зеленоватый').results.length, 0);
});

test('with the script on, the model is not asked what to open: the search chooses, one request answers', async () => {
  const sources = bigSources();
  const asked = [];
  const result = await askWorld({ sources, question: 'Как женятся у Хольда?', script: true, generate: async messages => { asked.push(messages); return 'Жених приносит тёплый камень.'; } });
  assert.equal(asked.length, 1, 'no request for the choice');
  assert.match(asked[0][1].content, /тёплый камень/);
  assert.ok(result.used.includes('Хольд'));
});

test('with the script on the model gets a handful of what was found, not the whole world, even a small one; with it off a small world goes whole', async () => {
  const card = (name, text) => ({ name, aliases: [], kind: 'Народ', world: 'Йорлуг', brief: text.slice(0, 20), sections: [{ title: 'Суть', text, secret: false }], text: `### Суть\n${text}` });
  const cards = [card('Хольд', 'Северный народ носит тёплый камень.'), ...Array.from({ length: 30 }, (_, i) => card(`Роща ${i}`, `Роща номер ${i}. `.repeat(40)))];
  const sources = { worlds: ['Йорлуг'], cards };
  const sizes = {};
  for (const script of [true, false]) {
    const asked = [];
    const result = await askWorld({ sources, question: 'Что носит Хольд?', script, generate: async messages => { asked.push(messages); return 'Камень.'; } });
    sizes[script] = asked.at(-1)[1].content.length;
    assert.equal(asked.length, 1, 'a small world: one request either way');
    if (script) assert.match(result.note, /Скрипт отобрал записей/);
  }
  assert.ok(sizes.true < sizes.false / 2, `script: ${sizes.true}, whole: ${sizes.false}`);
});
