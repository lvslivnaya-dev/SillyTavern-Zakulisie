import test from 'node:test';
import assert from 'node:assert/strict';
import { ENTRY_GROUPS, addEntry, addWorld, emptyWorlds } from '../src/core/worlds.js';
import { planEncyclopedia } from '../src/core/worlds-prompt.js';
import { rankBySense, senseText } from '../src/core/tags.js';

test('expressions are a kind of record of the society tab', () => {
  assert.ok(ENTRY_GROUPS.society.includes('expression'));
});

test('a search by meaning orders by closeness; a card named by the query stands first', () => {
  const pool = [{ name: 'Мшаник', sections: [{ text: 'спит неделями' }] }, { name: 'Река', sections: [{ text: 'вода' }] }, { name: 'Соня', sections: [] }];
  assert.deepEqual(rankBySense(pool, [0.9, 0.1, 0.5], 'кто много спит').map(found => found.item.name), ['Мшаник', 'Соня', 'Река']);
  assert.equal(rankBySense(pool, [0.9, 0.1, 0.5], 'Река')[0].item.name, 'Река');
  assert.match(senseText(pool[0]), /Мшаник[\s\S]*спит/);
});

test('the expressions of a world go to the narrator with every reply, as one list', () => {
  const world = addWorld(emptyWorlds(), { name: 'Мир', kind: 'original' });
  let data = world.data;
  for (const [name, essence] of [['Дрыхнуть, как мшаник', 'о лентяе'], ['Хвост тебе в кашу', 'брань']]) {
    data = addEntry(data, { worldId: world.world.id, type: 'expression', name, essence, sections: [{ kind: 'essence' }, { title: 'Откуда пошло', text: 'Мшаник спит неделями.', when: 'named' }] }).data;
  }
  const plan = planEncyclopedia(data, { worlds: { [world.world.id]: true }, entries: {} }, { messages: ['Привет.'], place: '', narratorIds: [] });
  assert.match(plan.block, /## Живая речь мира\n[^\n]+\n- «Дрыхнуть, как мшаник» — о лентяе\n- «Хвост тебе в кашу» — брань/);
  assert.ok(!plan.block.includes('спит неделями'), 'where it comes from waits until it is named');
});
