import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { addEntry, addWorld, emptyWorlds } from '../src/core/worlds.js';
import { emptySelection, setPlaceMark } from '../src/core/worlds-chat.js';
import { planEncyclopedia } from '../src/core/worlds-prompt.js';

/** A chat in which every world was switched on by hand (worlds without a narrator card are off by themselves). */
const everyWorld = () => ({ worlds: new Proxy({}, { get: () => true }), entries: {} });

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
const { registerPlacesPane } = await import('../src/integration/overlay-places.js');

function build() {
  let data = emptyWorlds();
  const made = addWorld(data, { name: 'Токио', kind: 'original' });
  data = made.data;
  const add = spec => { const result = addEntry(data, { worldId: made.world.id, ...spec }); data = result.data; return result.entry; };
  const room = (name, parentId) => add({ type: 'object', name, parentId, essence: `Суть: ${name}`, sections: [{ kind: 'essence' }, { title: 'Описание', text: 'Подробности.', when: 'scene' }] });
  const house = add({ type: 'room', name: 'Общий дом', essence: 'Суть дома', sections: [{ kind: 'essence' }, { title: 'Описание', text: 'Про дом.', when: 'mention' }] });
  const living = room('Гостиная (Общий дом)', house.id);
  const kitchen = room('Кухня (Общий дом)', house.id);
  const other = add({ type: 'room', name: 'Дом Хайтани', essence: 'Чужой дом', sections: [{ kind: 'essence' }, { title: 'Описание', text: 'Особняк.', when: 'mention' }] });
  return { data, house, living, kitchen, other };
}
const sent = plan => plan.items.filter(item => item.status === 'sent').map(item => `${item.entry.name}:${item.section.kind === 'essence' ? 'Суть' : item.section.title}`).sort();
const posts = ['Из гостиной пошли на кухню, вспоминали Дом Хайтани и Общий дом.'];

test('one mark of each kind; a place is either «here» or «going»', () => {
  const here = setPlaceMark(null, 'a', 'here', true);
  assert.deepEqual(setPlaceMark(here, 'b', 'here', true), { here: 'b', going: '' });
  const both = setPlaceMark(here, 'b', 'going', true);
  assert.deepEqual(both, { here: 'a', going: 'b' });
  assert.deepEqual(setPlaceMark(both, 'b', 'here', true), { here: 'b', going: '' }, 'arrived');
  assert.deepEqual(setPlaceMark(here, 'a', 'here', false), { here: '', going: '' });
});

test('marked places go and no others: the whole record where we are, the basics of its house and of the goal', () => {
  const { data, living, other } = build();
  const scene = mark => ({ messages: posts, place: '', narratorIds: [], mark });
  assert.ok(sent(planEncyclopedia(data, everyWorld(), scene({ here: '', going: '' }))).includes('Дом Хайтани:Описание'), 'nothing marked: by the words, as before');
  assert.deepEqual(sent(planEncyclopedia(data, everyWorld(), scene({ here: living.id, going: '' }))), ['Гостиная (Общий дом):Описание', 'Гостиная (Общий дом):Суть', 'Общий дом:Суть']);
  assert.deepEqual(sent(planEncyclopedia(data, everyWorld(), scene({ here: living.id, going: other.id }))), ['Гостиная (Общий дом):Описание', 'Гостиная (Общий дом):Суть', 'Дом Хайтани:Суть', 'Общий дом:Суть']);
});

test('the pane: houses first, inside them the rooms, a tap marks', async () => {
  const { data, house, living } = build();
  const panes = new Map();
  const calls = [];
  let mark = { here: '', going: '' };
  let container = document.createElement('div');
  registerPlacesPane({
    panes, rerender: () => panes.get('places').render(container),
    encyclopedia: { status: 'ready', data, selection: everyWorld, placeMark: () => mark },
    onMark: async (id, mode, on) => { calls.push([id, mode, on]); mark = setPlaceMark(mark, id, mode, on); },
  });
  panes.get('places').render(container);
  const names = () => [...container.querySelectorAll('.ku-pl-name')].map(item => item.textContent);
  assert.deepEqual(names(), ['Общий дом', 'Дом Хайтани']);
  data.worlds[0].narrators = ['other.png'];
  panes.get('places').render(container);
  assert.deepEqual(names(), [], 'the world of another character is not shown');
  delete data.worlds[0].narrators;
  panes.get('places').render(container);
  container.querySelector(`[data-entry-id="${house.id}"] .ku-pl-open`).click();
  assert.deepEqual(names(), ['Общий дом', 'Гостиная', 'Кухня'], 'the rooms without the name of the house');
  container.querySelector(`[data-entry-id="${living.id}"] .ku-pl-buttons button`).click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(calls, [[living.id, 'here', true]]);
  assert.match(container.querySelector('.ku-pl-told').textContent, /Мы здесь: Гостиная \(Общий дом\)/);
});

test('a forgotten mark follows the story: when the place of the scene names another record, the mark moves there; a place that names nothing of the encyclopedia leaves it', () => {
  const { data, house, living, other } = build();
  const run = (place, here) => planEncyclopedia(data, everyWorld(), { messages: ['Тихо.'], place, narratorIds: [], mark: { here, going: '' } }, { tokens: 20000 });
  const names = plan => [...new Set(plan.items.filter(item => item.status === 'sent').map(item => item.entry.name))].sort();
  const moved = run('Дом Хайтани', living.id);
  assert.deepEqual(names(moved), ['Дом Хайтани'], 'the old mark does not keep the house of the story out');
  assert.deepEqual(moved.markFollowed, { from: 'Гостиная (Общий дом)', to: 'Дом Хайтани' });
  const same = run('Общий дом, гостиная', living.id);
  assert.equal(same.markFollowed, null, 'the scene still names the marked place or what holds it: the mark stays');
  const unknown = run('кафе у вокзала', living.id);
  assert.equal(unknown.markFollowed, null, 'nothing of the encyclopedia is named: the hand mark stays');
  assert.ok(names(unknown).includes('Гостиная (Общий дом)'));
  assert.equal(other.name, 'Дом Хайтани');
  assert.ok(house.id);
});
