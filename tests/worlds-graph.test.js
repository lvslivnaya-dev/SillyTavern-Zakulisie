import test from 'node:test';
import assert from 'node:assert/strict';
import { addEdge, addEntry, addLink, addLinks, addWorld, emptyWorlds, removeLink } from '../src/core/worlds.js';
import { graphOf, layoutGraph, mentionsAround } from '../src/core/worlds-graph.js';
import { importNotes, parseNote, relatedOf } from '../src/integration/worlds-import.js';

function build() {
  let data = emptyWorlds();
  const made = addWorld(data, { name: 'Тарантрис', kind: 'original' });
  data = made.data;
  const add = spec => { const r = addEntry(data, { worldId: made.world.id, ...spec }); data = r.data; return r.entry; };
  const country = add({ type: 'country', name: 'Вольтанес' });
  const city = add({ type: 'city', name: 'Аспенвич', parentId: country.id, sections: [{ kind: 'essence' }, { title: 'История', text: 'Город основал король Вольтанеса вместе с Акулой.', when: 'near' }] });
  const harbor = add({ type: 'city', name: 'Серая гавань', parentId: country.id });
  const shark = add({ type: 'fauna', name: 'Акула' });
  const lonely = add({ type: 'organization', name: 'Орден' });
  data = addLink(data, city.id, shark.id, 'почитает');
  data = addEdge(data, { fromId: city.id, toId: harbor.id, kind: 'road', km: 40 }).data;
  return { data, world: made.world, country, city, harbor, shark, lonely };
}

test('the graph around a card: the parent, links, roads; steps from the center; no tie, no node', () => {
  const { data, world, city, shark, lonely } = build();
  const one = graphOf(data, world.id, { centerId: city.id, depth: 1 });
  assert.deepEqual(one.nodes.map(node => node.name).sort(), ['Акула', 'Аспенвич', 'Вольтанес', 'Серая гавань'].sort());
  assert.deepEqual(one.edges.map(edge => edge.kind).sort(), ['link', 'parent', 'parent', 'road']);
  assert.equal(one.edges.find(edge => edge.kind === 'road').label, '40 км');
  assert.equal(one.edges.find(edge => edge.kind === 'link').label, 'почитает');
  assert.equal(one.nodes.find(node => node.id === city.id).distance, 0);
  assert.ok(!one.nodes.some(node => node.id === lonely.id));
  // from the shark one step reaches only the city; two steps reach the country and the harbor
  assert.deepEqual(graphOf(data, world.id, { centerId: shark.id, depth: 1 }).nodes.map(node => node.name).sort(), ['Акула', 'Аспенвич']);
  assert.equal(graphOf(data, world.id, { centerId: shark.id, depth: 2 }).nodes.length, 4, 'the order has no tie and stays out');
  // kinds can be switched off
  const noRoads = graphOf(data, world.id, { centerId: city.id, kinds: { road: false } });
  assert.ok(!noRoads.edges.some(edge => edge.kind === 'road'));
});

test('the whole world: only cards with ties, the best connected first, cut to the limit and says how many were left out', () => {
  const { data, world } = build();
  const all = graphOf(data, world.id, {});
  assert.equal(all.nodes[0].name, 'Аспенвич', 'three ties: the most connected first');
  assert.equal(all.nodes.length, 4);
  assert.equal(all.hidden, 0);
  const onlyLiving = graphOf(data, world.id, { group: 'living' });
  assert.deepEqual(onlyLiving.nodes.map(node => node.name), ['Акула']);
  // the limit: at least 10 nodes are shown, the rest is counted
  let big = data;
  const world2 = world.id;
  const hub = big.entries.find(entry => entry.name === 'Вольтанес');
  const extra = [];
  for (let i = 0; i < 15; i += 1) { const r = addEntry(big, { worldId: world2, type: 'village', name: `Деревня ${i}`, parentId: hub.id }); big = r.data; extra.push(r.entry); }
  const cut = graphOf(big, world2, { limit: 10 });
  assert.equal(cut.nodes.length, 10);
  assert.ok(cut.hidden > 0);
});

test('mentions: a card named in the text of the center, or naming it, counts only around the chosen card and only when asked', () => {
  const { data, world, city, country, shark } = build();
  const hits = mentionsAround(data, data.entries.find(entry => entry.id === city.id), data.entries);
  assert.deepEqual(hits.map(hit => hit.to).sort(), [country.id, shark.id].sort(), 'the history of the city names the country (a form «Вольтанеса») and the shark («Акулой»)');
  assert.ok(!graphOf(data, world.id, { centerId: city.id }).edges.some(edge => edge.kind === 'mention'));
  assert.ok(graphOf(data, world.id, { centerId: city.id, kinds: { mention: true } }).edges.some(edge => edge.kind === 'mention'));
});

test('the layout is the same every time, stays inside the picture and keeps the center in the middle', () => {
  const { data, world, city } = build();
  const graph = graphOf(data, world.id, { centerId: city.id, depth: 2 });
  const a = layoutGraph(graph.nodes, graph.edges, { width: 1000, height: 700 });
  const b = layoutGraph(graph.nodes, graph.edges, { width: 1000, height: 700 });
  assert.deepEqual([...a], [...b]);
  for (const point of a.values()) assert.ok(point.x >= 0 && point.x <= 1000 && point.y >= 0 && point.y <= 700);
  assert.deepEqual(a.get(city.id), { x: 500, y: 350 });
  assert.equal(new Set([...a.values()].map(p => `${Math.round(p.x)}|${Math.round(p.y)}`)).size, graph.nodes.length, 'no two cards on one spot');
  assert.equal(layoutGraph([], [], {}).size, 0);
});

test('ties by hand: many at once in one copy, the same tie in either direction is not repeated, a tie to itself is refused', () => {
  const { data, city, shark, harbor } = build();
  const result = addLinks(data, [
    { fromId: city.id, toId: shark.id, rel: 'почитает' }, // already there
    { fromId: shark.id, toId: city.id, rel: 'почитает' }, // the same, the other way
    { fromId: harbor.id, toId: shark.id, rel: 'кормит' },
    { fromId: harbor.id, toId: harbor.id, rel: 'x' },
    { fromId: 'ghost', toId: harbor.id, rel: 'x' },
  ]);
  assert.equal(result.added, 1);
  assert.equal(result.data.links.length, 2);
  assert.equal(removeLink(result.data, harbor.id, shark.id, 'кормит').links.length, 1);
});

test('notes: every [[link]] of a field is a tie (the word is the field name), the place it sits in is not, and a second run adds what is missing', () => {
  const note = (name, front) => ({ path: `Гео/${name}.md`, text: `---\nтип: город\n${front}\n---\n## Кратко\nТекст.\n` });
  const fields = relatedOf({ связанные_сущности: ['[[Акула]]', '[[Орден|ордена]]'], опасности: ['[[Акула]]', 'низкая видимость'], континент: '[[Вольтанес]]', тип: 'город' });
  assert.deepEqual(fields, [{ name: 'Акула', rel: '' }, { name: 'Орден', rel: '' }, { name: 'Акула', rel: 'опасности' }]);
  const parsed = parseNote('Гео/Аспенвич.md', note('Аспенвич', 'кратко: "Город"\nсвязанные_сущности:\n  - "[[Серая гавань]]"').text);
  assert.deepEqual(parsed.related, [{ name: 'Серая гавань', rel: '' }]);
  let data = emptyWorlds();
  const made = addWorld(data, { name: 'Т', kind: 'original' });
  data = made.data;
  const files = [
    note('Аспенвич', 'связанные_сущности:\n  - "[[Серая гавань]]"\nопасности:\n  - "[[Призрак]]"'),
    note('Серая гавань', 'связанные_сущности:\n  - "[[Аспенвич]]"'),
  ];
  const first = importNotes(data, files, { worldId: made.world.id });
  assert.equal(first.added, 2);
  assert.equal(first.links, 1, 'both notes name each other: one tie; a name that is no card gives none');
  assert.equal(first.data.links[0].rel, '');
  const again = importNotes(first.data, files, { worldId: made.world.id });
  assert.equal(again.added, 0);
  assert.equal(again.links, 0, 'nothing is added twice');
  // cards imported earlier without ties get them on the next run
  const bare = importNotes(data, files.map(file => ({ ...file, text: file.text.replace(/связанные_сущности:[\s\S]*?\n---/, '\n---') })), { worldId: made.world.id });
  assert.equal(bare.links, 0);
  assert.equal(importNotes(bare.data, files, { worldId: made.world.id }).links, 1);
});

test('cards as rectangles: with sizes given, no two rectangles overlap, the center stays, and the result is the same every time', () => {
  const nodes = Array.from({ length: 30 }, (_, index) => ({ id: `n${index}`, distance: index === 0 ? 0 : 1, degree: 1 }));
  const edges = nodes.slice(1).map((node, index) => ({ id: `e${index}`, from: 'n0', to: node.id, kind: 'link' }));
  const sizes = new Map(nodes.map((node, index) => [node.id, { w: 120 + (index % 5) * 30, h: 38 }]));
  const a = layoutGraph(nodes, edges, { width: 900, height: 600, sizes });
  const b = layoutGraph(nodes, edges, { width: 900, height: 600, sizes });
  assert.deepEqual([...a], [...b]);
  assert.deepEqual(a.get('n0'), { x: 450, y: 300 }, 'the center did not move');
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      const p = a.get(nodes[i].id); const q = a.get(nodes[j].id); const s = sizes.get(nodes[i].id); const r = sizes.get(nodes[j].id);
      const apartX = Math.abs(p.x - q.x) >= (s.w + r.w) / 2;
      const apartY = Math.abs(p.y - q.y) >= (s.h + r.h) / 2;
      assert.ok(apartX || apartY, `${nodes[i].id} and ${nodes[j].id} overlap`);
    }
  }
});
