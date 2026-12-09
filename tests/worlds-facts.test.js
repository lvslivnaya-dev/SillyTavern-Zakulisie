import test from 'node:test';
import assert from 'node:assert/strict';
import { addEntry, addWorld, emptyWorlds } from '../src/core/worlds.js';
import { emptySelection } from '../src/core/worlds-chat.js';
import { FACTS_TITLE, addFact, parseFacts, placesForFacts } from '../src/core/worlds-facts.js';
import { findPlaceFacts } from '../src/integration/place-facts.js';

/** A chat in which every world was switched on by hand (worlds without a narrator card are off by themselves). */
const everyWorld = () => ({ worlds: new Proxy({}, { get: () => true }), entries: {} });

function build() {
  let data = emptyWorlds();
  const made = addWorld(data, { name: 'Город', kind: 'original' });
  data = made.data;
  const add = spec => { const r = addEntry(data, { worldId: made.world.id, ...spec }); data = r.data; return r.entry; };
  const flat = add({ type: 'room', name: 'Квартира Мины' });
  const bath = add({ type: 'room', name: 'Ванная', parentId: flat.id });
  const kitchen = add({ type: 'room', name: 'Кухня', parentId: flat.id });
  const far = add({ type: 'city', name: 'Серая гавань' });
  const wolf = add({ type: 'fauna', name: 'Волк' });
  return { data, flat, bath, kitchen, far, wolf };
}

test('the places to ask about: the scene, the named ones, what holds them and what stands in them; no animals, no far places', () => {
  const { data, flat, bath, kitchen, far, wolf } = build();
  const list = placesForFacts(data, everyWorld(), { messages: ['Мина зашла в ванную и включила воду.'], place: 'Квартира Мины', narratorIds: [] });
  const names = list.map(item => item.name);
  assert.deepEqual(names.slice(0, 2), ['Квартира Мины', 'Ванная'], 'the scene first, then the named');
  assert.ok(names.includes('Кухня'), 'a room of the flat');
  assert.ok(!names.includes('Серая гавань') && !names.includes('Волк'));
  void flat; void bath; void kitchen; void far; void wolf;
  assert.deepEqual(placesForFacts(data, everyWorld(), { messages: ['Привет.'], place: '' }), []);
  // what the card already says goes along, so the model does not repeat it
  const withFact = addFact(data, data.entries.find(entry => entry.name === 'Ванная').id, 'Ванная в конце коридора').data;
  assert.match(placesForFacts(withFact, everyWorld(), { messages: [], place: 'Ванная' }).find(item => item.name === 'Ванная').known, /в конце коридора/);
});

test('a fact is written as a line of the section «Установлено в истории» (rule: the scene), once; the other sections stay', () => {
  const { data, bath } = build();
  const first = addFact(data, bath.id, 'Ванная в самом конце коридора, дверь слева.');
  assert.equal(first.added, true);
  const section = () => first.data.entries.find(entry => entry.id === bath.id).sections.find(item => item.title === FACTS_TITLE);
  assert.equal(section().when, 'scene');
  assert.equal(section().text, '- Ванная в самом конце коридора, дверь слева.');
  const again = addFact(first.data, bath.id, 'ванная в самом конце коридора, дверь слева.');
  assert.equal(again.added, false, 'the same fact is not written twice');
  const second = addFact(first.data, bath.id, 'Над ванной маленькое окно.');
  assert.equal(second.data.entries.find(entry => entry.id === bath.id).sections.find(item => item.title === FACTS_TITLE).text.split('\n').length, 2);
  assert.equal(second.data.entries.find(entry => entry.id === bath.id).sections[0].kind, 'essence');
  assert.throws(() => addFact(data, 'ghost', 'x'), /не найдена/);
});

test('the answer of the model: only ids of the list, short sentences, no repeats; a bad answer is an error, not a silent nothing', async () => {
  const ids = ['a', 'b'];
  const parsed = parseFacts({ facts: [{ id: 'a', fact: 'Ванная в конце коридора.' }, { id: 'a', fact: 'ванная в конце коридора.' }, { id: 'zzz', fact: 'Чужое место.' }, { id: 'b', fact: 'ок' }, { id: 'b', fact: '  Окно\nвыходит во двор.  ' }, null] }, ids);
  assert.deepEqual(parsed, [{ entryId: 'a', fact: 'Ванная в конце коридора.' }, { entryId: 'b', fact: 'Окно выходит во двор.' }]);
  const places = [{ id: 'bath', name: 'Ванная', known: '' }, { id: 'hall', name: 'Коридор', known: '' }];
  let prompt = null;
  const context = { generateRaw: async options => { prompt = options.prompt; return '```json\n{"facts":[{"id":"bath","fact":"Ванная в конце коридора, дверь слева."},{"id":"nope","fact":"Лишнее."}]}\n```'; } };
  const found = await findPlaceFacts(context, { messages: ['Она пошла по коридору до самого конца и открыла дверь ванной.'], places });
  assert.deepEqual(found, [{ entryId: 'bath', fact: 'Ванная в конце коридора, дверь слева.' }]);
  assert.match(prompt[1].content, /"id":"bath"/);
  assert.match(prompt[1].content, /до самого конца/);
  assert.deepEqual(await findPlaceFacts(context, { messages: [], places }), [], 'no posts: no request');
  await assert.rejects(() => findPlaceFacts({ generateRaw: async () => 'не json' }, { messages: ['x'], places }));
});
