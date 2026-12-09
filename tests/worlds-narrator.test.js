/** Один нарратор — один мир: мир включается сам в чате своего нарратора; АУ мира. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { addEntry, addWorld, bindNarrator, emptyWorlds, normalizeWorlds, updateWorld } from '../src/core/worlds.js';
import { emptySelection, setWorldOn, worldIsOn } from '../src/core/worlds-chat.js';
import { planEncyclopedia } from '../src/core/worlds-prompt.js';

test('a narrator belongs to one world: taking him leaves the other world to nobody', () => {
  let data = addWorld(emptyWorlds(), { name: 'Первый' }).data;
  data = addWorld(data, { name: 'Второй' }).data;
  const [first, second] = data.worlds;
  data = bindNarrator(data, first.id, 'kira.png').data;
  data = bindNarrator(data, second.id, 'kira.png').data;
  assert.deepEqual(data.worlds.map(world => world.narrators), [[], ['kira.png']]);
  assert.equal(bindNarrator(data, second.id, 'all').world.narrators, 'all');
});

test('a tied world takes part by itself in its narrator\'s chat and nowhere else', () => {
  let data = addWorld(emptyWorlds(), { name: 'Фандом', kind: 'fandom' }).data;
  const worldId = data.worlds[0].id;
  data = addEntry(data, { worldId, type: 'city', name: 'Сибуя', essence: 'Район Токио.' }).data;
  assert.equal(worldIsOn(emptySelection(), data.worlds[0]), false, 'an untied fandom waits for its switch');
  data = bindNarrator(data, worldId, 'kira.png').data;
  const sent = narratorIds => planEncyclopedia(data, setWorldOn(emptySelection(), worldId, false), { messages: ['Идём в Сибуя.'], narratorIds }).block;
  assert.match(sent(['kira.png']), /Район Токио/);
  assert.doesNotMatch(sent(['other.png']), /Район Токио/);
});

test('the AU of a world is kept through loading; an empty one is dropped', () => {
  let data = addWorld(emptyWorlds(), { name: 'Свой' }).data;
  const id = data.worlds[0].id;
  data = updateWorld(data, id, { au: { world: 'магии нет' } }).data;
  assert.equal(normalizeWorlds(data).worlds[0].au.world, 'магии нет');
  assert.equal(updateWorld(data, id, { au: {} }).world.au, undefined);
});
