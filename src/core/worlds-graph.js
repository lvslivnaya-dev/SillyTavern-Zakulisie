/**
 * The graph of ties between cards. Pure: no DOM, no SillyTavern.
 *
 * What ties two cards: «входит в» (the parent), a link written by hand or taken from the notes (`links`, with a word for the tie), a road with a distance
 * (`edges`) and, only around one chosen card, «упоминается» (the name of one card stands in the text of the other). The graph is cut around a chosen
 * card (so many steps away) or, with no card chosen, shows the best connected cards of the world (so many at most: a drawing of hundreds is not readable).
 */
import { ENTRY_GROUPS } from './worlds.js';
import { nameMatchers } from './worlds-prompt.js';

export const EDGE_KIND_LABELS = Object.freeze({ parent: 'входит в', link: 'связь', road: 'дорога', kin: 'родственный вид', mention: 'упоминается' });
export const DEFAULT_KINDS = Object.freeze({ parent: true, link: true, road: true, kin: true, mention: false });
export const GRAPH_LIMITS = Object.freeze({ nodes: [10, 200], depth: [1, 4] });

/** Words for a tie to start from (any word may be written). */
export const REL_SUGGESTIONS = Object.freeze([
  'правит', 'подчиняется', 'союзник', 'враг', 'торгует с', 'граничит с', 'живёт в', 'обитает в', 'почитает', 'создал', 'принадлежит',
  'часть', 'опасность', 'ресурс', 'рядом с', 'связанное', 'связанные поселения',
]);

export const groupOfType = type => Object.entries(ENTRY_GROUPS).find(([, types]) => types.includes(type))?.[0] ?? 'place';

const norm = value => String(value ?? '').toLocaleLowerCase('ru').replace(/ё/g, 'е');
const textOf = entry => [entry.name, ...entry.sections.map(section => section.text)].join('\n');
const clamp = (value, [min, max], fallback) => { const n = Math.round(Number(value)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback; };

/** Which cards name `center`, and which cards `center` names (by name, nicknames and written case forms). */
export function mentionsAround(data, center, pool) {
  const mine = nameMatchers(center);
  const myText = norm(textOf(center));
  const out = [];
  for (const other of pool) {
    if (other.id === center.id) continue;
    const theirs = nameMatchers(other);
    if (theirs.some(re => re.test(myText))) out.push({ from: center.id, to: other.id });
    else if (mine.some(re => re.test(norm(textOf(other))))) out.push({ from: other.id, to: center.id });
  }
  return out;
}

/**
 * → { nodes: [{ id, name, type, group, degree, distance }], edges: [{ id, from, to, kind, label }], hidden, total, center }
 * options: centerId ('' = the world), depth (steps from the center), kinds ({ parent, link, road, mention }), group (only this group of types, when no center), limit (nodes at most).
 */
export function graphOf(data, worldId, { centerId = '', depth = 1, kinds = DEFAULT_KINDS, group = '', limit = 60 } = {}) {
  const on = { ...DEFAULT_KINDS, ...kinds };
  const max = clamp(limit, GRAPH_LIMITS.nodes, 60);
  const steps = clamp(depth, GRAPH_LIMITS.depth, 1);
  const pool = data.entries.filter(entry => entry.worldId === worldId);
  const byId = new Map(pool.map(entry => [entry.id, entry]));
  const center = byId.get(centerId) ?? null;

  const all = [];
  const seen = new Set();
  const add = (from, to, kind, label = '') => {
    if (!byId.has(from) || !byId.has(to) || from === to || !on[kind]) return;
    const key = `${[from, to].sort().join('|')}|${kind}|${label}`;
    if (seen.has(key)) return;
    seen.add(key);
    all.push({ id: key, from, to, kind, label });
  };
  for (const entry of pool) if (entry.parentId) add(entry.id, entry.parentId, 'parent');
  for (const entry of pool) if (entry.kinOf) add(entry.id, entry.kinOf, 'kin');
  for (const link of data.links ?? []) add(link.fromId, link.toId, 'link', link.rel);
  for (const road of data.edges ?? []) if (road.worldId === worldId) add(road.fromId, road.toId, 'road', road.km != null ? `${Math.round(road.km * 10) / 10} км` : '');
  if (center && on.mention) for (const hit of mentionsAround(data, center, pool)) add(hit.from, hit.to, 'mention');

  const neighbours = new Map();
  for (const edge of all) {
    (neighbours.get(edge.from) ?? neighbours.set(edge.from, []).get(edge.from)).push(edge.to);
    (neighbours.get(edge.to) ?? neighbours.set(edge.to, []).get(edge.to)).push(edge.from);
  }
  const degree = id => neighbours.get(id)?.length ?? 0;

  const distance = new Map();
  let eligible;
  if (center) {
    distance.set(center.id, 0);
    let frontier = [center.id];
    for (let step = 1; step <= steps; step += 1) {
      const next = [];
      for (const id of frontier) for (const other of neighbours.get(id) ?? []) if (!distance.has(other)) { distance.set(other, step); next.push(other); }
      frontier = next;
    }
    eligible = [...distance.keys()];
    eligible.sort((a, b) => distance.get(a) - distance.get(b) || degree(b) - degree(a) || byId.get(a).name.localeCompare(byId.get(b).name, 'ru'));
  } else {
    eligible = pool.filter(entry => degree(entry.id) > 0 && (!group || groupOfType(entry.type) === group)).map(entry => entry.id);
    eligible.sort((a, b) => degree(b) - degree(a) || byId.get(a).name.localeCompare(byId.get(b).name, 'ru'));
  }
  const shown = eligible.slice(0, max);
  const inside = new Set(shown);
  const edges = all.filter(edge => inside.has(edge.from) && inside.has(edge.to));
  const shownDegree = new Map();
  for (const edge of edges) for (const id of [edge.from, edge.to]) shownDegree.set(id, (shownDegree.get(id) ?? 0) + 1);
  return {
    nodes: shown.map(id => { const entry = byId.get(id); return { id, name: entry.name, type: entry.type, group: groupOfType(entry.type), degree: shownDegree.get(id) ?? 0, distance: distance.get(id) ?? 0 }; }),
    edges, hidden: Math.max(0, eligible.length - shown.length), total: eligible.length, center: center?.id ?? '',
  };
}

/**
 * Places for the nodes (Fruchterman–Reingold: all push apart, ties pull together), the same every time.
 * → Map id → { x, y } inside width × height. The center (distance 0) stays in the middle.
 */
export function layoutGraph(nodes, edges, { width = 1000, height = 700, iterations = 260, sizes = null } = {}) {
  const place = new Map();
  const count = nodes.length;
  if (!count) return place;
  const cx = width / 2;
  const cy = height / 2;
  const hasCenter = nodes.some(node => node.distance === 0) && nodes.some(node => node.distance > 0);
  const rings = new Map();
  for (const node of nodes) (rings.get(node.distance) ?? rings.set(node.distance, []).get(node.distance)).push(node);
  const ringKeys = [...rings.keys()].sort((a, b) => a - b);
  for (const [at, key] of ringKeys.entries()) {
    const ring = rings.get(key);
    const radius = hasCenter ? (key === 0 ? 0 : Math.min(width, height) * 0.14 * key + 40) : Math.min(width, height) * 0.4 * (ringKeys.length === 1 ? 1 : (at + 1) / ringKeys.length);
    ring.forEach((node, index) => {
      const angle = (2 * Math.PI * index) / ring.length + at * 0.7;
      place.set(node.id, { x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) });
    });
  }
  if (count === 1) { place.set(nodes[0].id, { x: cx, y: cy }); return place; }
  const area = width * height;
  const k = Math.sqrt(area / count) * 0.8;
  const margin = 50;
  const pinned = hasCenter ? nodes.find(node => node.distance === 0)?.id : null;
  const pairs = edges.filter(edge => place.has(edge.from) && place.has(edge.to));
  let temperature = Math.min(width, height) / 8;
  const cool = temperature / (iterations + 1);
  for (let step = 0; step < iterations; step += 1) {
    const shift = new Map(nodes.map(node => [node.id, { x: 0, y: 0 }]));
    for (let i = 0; i < count; i += 1) {
      const a = place.get(nodes[i].id);
      for (let j = i + 1; j < count; j += 1) {
        const b = place.get(nodes[j].id);
        let dx = a.x - b.x;
        let dy = a.y - b.y;
        let dist = Math.hypot(dx, dy);
        if (dist < 0.01) { dx = (i - j) * 0.01; dy = 0.01; dist = Math.hypot(dx, dy); }
        const push = (k * k) / dist;
        const sa = shift.get(nodes[i].id);
        const sb = shift.get(nodes[j].id);
        sa.x += (dx / dist) * push; sa.y += (dy / dist) * push;
        sb.x -= (dx / dist) * push; sb.y -= (dy / dist) * push;
      }
    }
    for (const edge of pairs) {
      const a = place.get(edge.from);
      const b = place.get(edge.to);
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const dist = Math.max(0.01, Math.hypot(dx, dy));
      const pull = (dist * dist) / k;
      const sa = shift.get(edge.from);
      const sb = shift.get(edge.to);
      sa.x -= (dx / dist) * pull; sa.y -= (dy / dist) * pull;
      sb.x += (dx / dist) * pull; sb.y += (dy / dist) * pull;
    }
    for (const node of nodes) {
      if (node.id === pinned) continue;
      const p = place.get(node.id);
      const s = shift.get(node.id);
      // a light pull to the middle keeps loose parts from flying away
      s.x += (cx - p.x) * 0.02;
      s.y += (cy - p.y) * 0.02;
      const length = Math.max(0.01, Math.hypot(s.x, s.y));
      const move = Math.min(length, temperature);
      p.x = Math.min(width - margin, Math.max(margin, p.x + (s.x / length) * move));
      p.y = Math.min(height - margin, Math.max(margin, p.y + (s.y / length) * move));
    }
    temperature -= cool;
  }
  if (sizes) separateBoxes(place, sizes, pinned);
  return place;
}

/**
 * Cards are rectangles (`sizes`: id → { w, h }): whatever still overlaps is pushed apart, along the axis where it overlaps least, until nothing does.
 * The result may leave the width × height of the layout: the picture is fitted to it afterwards. Deterministic; the pinned card (the center) stays.
 */
function separateBoxes(place, sizes, pinned = null, { padding = 16, rounds = 500 } = {}) {
  const ids = [...place.keys()];
  const sizeOf = id => sizes.get(id) ?? { w: 0, h: 0 };
  for (let round = 0; round < rounds; round += 1) {
    let moved = false;
    for (let i = 0; i < ids.length; i += 1) {
      for (let j = i + 1; j < ids.length; j += 1) {
        const a = place.get(ids[i]);
        const b = place.get(ids[j]);
        const sa = sizeOf(ids[i]);
        const sb = sizeOf(ids[j]);
        const overlapX = (sa.w + sb.w) / 2 + padding - Math.abs(a.x - b.x);
        const overlapY = (sa.h + sb.h) / 2 + padding - Math.abs(a.y - b.y);
        if (overlapX <= 0 || overlapY <= 0) continue;
        moved = true;
        const shareA = ids[i] === pinned ? 0 : ids[j] === pinned ? 1 : 0.5;
        const shareB = 1 - shareA;
        if (overlapX < overlapY) {
          const dir = a.x === b.x ? (i % 2 ? 1 : -1) : Math.sign(a.x - b.x);
          a.x += dir * overlapX * shareA; b.x -= dir * overlapX * shareB;
        } else {
          const dir = a.y === b.y ? (i % 2 ? 1 : -1) : Math.sign(a.y - b.y);
          a.y += dir * overlapY * shareA; b.y -= dir * overlapY * shareB;
        }
      }
    }
    if (!moved) break;
  }
}
