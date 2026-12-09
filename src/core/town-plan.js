/**
 * A drawn map of a settlement (a village, a district, a city) with the sea and a lake: the picture grows from a seed, places are
 * put on it by the words of their cards, and the whole is told to the model in words (which side each place is on, how far from
 * the others, what is by the water). It is a map of «Карта» like any other: map.town = { seed, size, sea, lake }, its pins are
 * the places. Pure: no DOM, no SillyTavern.
 *
 * Here the same as a «plan»: { kind: 'town', seed, size, sea: '' | 'north' | 'east' | 'south' | 'west', lake, spots: [{ id, name, entryId?, x, y }] }
 *   x, y — points of the picture (1000 × 700), y grows downwards, the north is up. The streets and houses are not stored: the same
 *   seed, size and water always give the same picture (townLayout).
 */
import { cleanStyle, resolveStyle, styleWords } from './town-style.js';
import { formatMeters, windFrom } from './worlds-layout.js';

export const TOWN = Object.freeze({ w: 1000, h: 700 });
export const TOWN_SIZES = Object.freeze({ village: 'Деревня', district: 'Район', city: 'Город' });
export const SEA_SIDES = Object.freeze({ '': 'Без моря', north: 'Море на севере', east: 'Море на востоке', south: 'Море на юге', west: 'Море на западе' });
/** metres in a point of the picture */
export const METRES = Object.freeze({ village: 0.8, district: 1.5, city: 3.5 });
const RADIUS = Object.freeze({ village: 330, district: 300, city: 320 });
const SPOTS_MAX = 60;
const CENTRE = Object.freeze({ x: TOWN.w / 2, y: TOWN.h / 2 });

const norm = value => String(value ?? '').toLocaleLowerCase('ru').replace(/ё/g, 'е');
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function cleanTown(raw) {
  if (!raw || typeof raw !== 'object' || raw.kind !== 'town') return null;
  const seen = new Set();
  const spots = [];
  for (const spot of Array.isArray(raw.spots) ? raw.spots : []) {
    const id = String(spot?.id ?? '').slice(0, 80);
    if (!id || seen.has(id) || spots.length >= SPOTS_MAX) continue;
    seen.add(id);
    spots.push({
      id, name: String(spot.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Место',
      ...(spot.entryId ? { entryId: String(spot.entryId) } : {}),
      x: clamp(Math.round(Number(spot.x)) || 0, 0, TOWN.w), y: clamp(Math.round(Number(spot.y)) || 0, 0, TOWN.h),
    });
  }
  return {
    kind: 'town', seed: Math.max(0, Math.round(Number(raw.seed)) || 0), size: Object.hasOwn(TOWN_SIZES, raw.size) ? raw.size : 'district',
    sea: raw.sea && Object.hasOwn(SEA_SIDES, raw.sea) ? raw.sea : '', lake: Boolean(raw.lake),
    ...(Object.keys(cleanStyle(raw.style)).length ? { style: cleanStyle(raw.style) } : {}),
    ...(String(raw.wish ?? '').trim() ? { wish: String(raw.wish).replace(/\s+/g, ' ').trim().slice(0, 600) } : {}), spots,
  };
}

/** What of a plan is kept on the map (everything but the places: they are its pins). */
export const townOf = plan => { const { kind: _kind, spots: _spots, ...town } = cleanTown({ ...plan, kind: 'town', spots: [] }); return town; };

/** The plan of a drawn map: its picture and the pins as places. entries: the records the pins point at. */
export function townPlanOf(map, entries) {
  const byId = new Map(entries.map(entry => [entry.id, entry]));
  const plan = cleanTown({ kind: 'town', ...map.town, spots: map.pins.filter(pin => byId.has(pin.entryId)).map(pin => ({ id: `spot-${pin.entryId}`, entryId: pin.entryId, name: byId.get(pin.entryId).name, x: pin.x, y: pin.y })) });
  return { ...plan, ...(map.kmPerPx > 0 ? { metres: map.kmPerPx * 1000 } : {}), ...(map.streets?.length ? { streets: map.streets } : {}) };
}

/* ---------------------------------------------------------------- geometry */

function seeded(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function inside(point, polygon) {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const a = polygon[i];
    const b = polygon[j];
    if ((a.y > point.y) !== (b.y > point.y) && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

function toSegment(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = dx || dy ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy), 0, 1) : 0;
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
}
const toLine = (p, line) => Math.min(...line.slice(1).map((b, index) => toSegment(p, line[index], b)));

/** The part of a convex polygon where nx·x + ny·y ≤ c. */
function clip(polygon, nx, ny, c) {
  const out = [];
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    const da = nx * a.x + ny * a.y - c;
    const db = nx * b.x + ny * b.y - c;
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) out.push({ x: a.x + ((b.x - a.x) * da) / (da - db), y: a.y + ((b.y - a.y) * da) / (da - db) });
  }
  return out;
}

const centroid = polygon => ({ x: polygon.reduce((sum, p) => sum + p.x, 0) / polygon.length, y: polygon.reduce((sum, p) => sum + p.y, 0) / polygon.length });
const area = polygon => Math.abs(polygon.reduce((sum, a, i) => { const b = polygon[(i + 1) % polygon.length]; return sum + a.x * b.y - b.x * a.y; }, 0)) / 2;

/** A convex polygon with every edge moved inwards by `by`. */
function shrink(polygon, by) {
  const middle = centroid(polygon);
  let out = polygon;
  for (let i = 0; i < polygon.length && out.length > 2; i += 1) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    const length = dist(a, b);
    if (length < 0.01) continue;
    let nx = (b.y - a.y) / length;
    let ny = (a.x - b.x) / length;
    if (nx * (middle.x - a.x) + ny * (middle.y - a.y) > 0) { nx = -nx; ny = -ny; } // the normal looks outwards
    out = clip(out, nx, ny, nx * a.x + ny * a.y - by);
  }
  return out;
}

/** A block cut again and again across its longest side, with alleys between the parts. */
function cut(polygon, limit, rng, out, depth = 0) {
  if (polygon.length < 3) return;
  const size = area(polygon);
  if (size < limit * (0.7 + rng() * 0.8) || depth > 8) { if (size > limit * 0.18) out.push(polygon); return; }
  let longest = 0;
  let from = polygon[0];
  let to = polygon[1];
  polygon.forEach((a, i) => { const b = polygon[(i + 1) % polygon.length]; if (dist(a, b) > longest) { longest = dist(a, b); from = a; to = b; } });
  const nx = (to.x - from.x) / longest;
  const ny = (to.y - from.y) / longest;
  const at = 0.38 + rng() * 0.24;
  const c = nx * (from.x + (to.x - from.x) * at) + ny * (from.y + (to.y - from.y) * at);
  const gap = depth < 2 ? 1.6 : 0.5;
  cut(clip(polygon, nx, ny, c - gap), limit, rng, out, depth + 1);
  cut(clip(polygon, -nx, -ny, -c - gap), limit, rng, out, depth + 1);
}

/* ---------------------------------------------------------------- the picture */

const SIDE_ANGLE = Object.freeze({ east: 0, south: 90, west: 180, north: 270 }); // degrees on the screen (y downwards)
const ROAD_FROM = Object.freeze({ east: 'с востока', south: 'с юга', west: 'с запада', north: 'с севера' });

function seaShape(side, rng) {
  const upright = side === 'east' || side === 'west';
  const along = upright ? TOWN.h : TOWN.w;
  const across = upright ? TOWN.w : TOWN.h;
  const depth = across * (0.14 + rng() * 0.16);
  // a bay cuts into the land, a cape pushes into the sea
  const bay = (rng() - 0.4) * across * 0.2;
  const middle = 0.25 + rng() * 0.5;
  const wave = 10 + rng() * 34;
  const phase = rng() * 6;
  const coast = [];
  for (let i = 0; i <= 32; i += 1) {
    const t = (i / 32) * along;
    const bulge = bay * Math.exp(-(((i / 32 - middle) / 0.22) ** 2));
    const d = clamp(depth + bulge + Math.sin(i / 3.4 + phase) * wave + Math.sin(i / 1.4 + phase * 2) * wave * 0.3 + (rng() - 0.5) * 12, 40, across * 0.42);
    const far = side === 'east' || side === 'south' ? across - d : d;
    coast.push(upright ? { x: far, y: t } : { x: t, y: far });
  }
  const edge = side === 'east' || side === 'south' ? across : 0;
  const corners = upright ? [{ x: edge, y: TOWN.h }, { x: edge, y: 0 }] : [{ x: TOWN.w, y: edge }, { x: 0, y: edge }];
  return { coast, polygon: [...coast, ...corners] };
}

function lakeShape(sea, centre, radius, rng) {
  // anywhere but towards the sea
  const away = sea ? SIDE_ANGLE[sea] + 180 + (rng() - 0.5) * 160 : rng() * 360;
  const angle = (away * Math.PI) / 180;
  const reach = 0.35 + rng() * 0.55;
  const middle = { x: clamp(centre.x + Math.cos(angle) * radius * reach * 1.25, 130, TOWN.w - 130), y: clamp(centre.y + Math.sin(angle) * radius * reach * 0.85, 100, TOWN.h - 100) };
  const size = 42 + rng() * 62;
  const phase = rng() * 6;
  const turn = rng() * 3.14;
  const long = 1 + rng() * 0.8;
  const polygon = Array.from({ length: 28 }, (unused, i) => {
    const a = (i / 28) * Math.PI * 2;
    const r = size * (1 + Math.sin(a * 2 + phase) * 0.2 + Math.sin(a * 3 + phase * 3) * 0.12);
    const x = Math.cos(a) * r * long;
    const y = (Math.sin(a) * r) / Math.sqrt(long);
    return { x: middle.x + x * Math.cos(turn) - y * Math.sin(turn), y: middle.y + x * Math.sin(turn) + y * Math.cos(turn) };
  });
  return { centre: middle, polygon };
}

/** A river from one edge to another (to the sea when there is one), past the middle of the town. */
function riverShape(sea, centre, rng) {
  const edge = side => (side === 'north' ? { x: 100 + rng() * 800, y: -20 } : side === 'south' ? { x: 100 + rng() * 800, y: TOWN.h + 20 } : side === 'west' ? { x: -20, y: 80 + rng() * 540 } : { x: TOWN.w + 20, y: 80 + rng() * 540 });
  const other = { north: 'south', south: 'north', east: 'west', west: 'east' };
  const to = sea || (rng() < 0.5 ? 'east' : 'south');
  const a = edge(other[to]);
  const b = edge(to);
  const side = (rng() < 0.5 ? -1 : 1) * (50 + rng() * 110);
  const phase = rng() * 6;
  const waves = 5 + rng() * 6;
  const length = dist(a, b);
  const nx = -(b.y - a.y) / length;
  const ny = (b.x - a.x) / length;
  const bend = { x: centre.x + nx * side - (a.x + b.x) / 2, y: centre.y + ny * side - (a.y + b.y) / 2 };
  const line = Array.from({ length: 25 }, (unused, i) => {
    const t = i / 24;
    const pull = Math.sin(t * Math.PI);
    const meander = Math.sin(t * waves + phase) * 22;
    return { x: a.x + (b.x - a.x) * t + bend.x * pull + nx * meander, y: a.y + (b.y - a.y) * t + bend.y * pull + ny * meander };
  });
  return { line, width: 20 + rng() * 22 };
}

function roadLine(centre, degrees, rng, straight) {
  const angle = (degrees * Math.PI) / 180;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const reach = Math.min(Math.abs(dx) > 0.01 ? ((dx > 0 ? TOWN.w - centre.x : centre.x) + 10) / Math.abs(dx) : Infinity, Math.abs(dy) > 0.01 ? ((dy > 0 ? TOWN.h - centre.y : centre.y) + 10) / Math.abs(dy) : Infinity);
  const bend = straight ? 0 : (rng() - 0.5) * 170;
  const phase = rng() * 6;
  return Array.from({ length: 13 }, (unused, i) => {
    const t = i / 12;
    const side = straight ? 0 : Math.sin(t * Math.PI) * bend + Math.sin(t * 9 + phase) * 11 * t;
    return { x: centre.x + dx * reach * t - dy * side, y: centre.y + dy * reach * t + dx * side };
  });
}

const box = (x, y, w, h, angle) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => ({
  x: x + (sx * w * Math.cos(angle) - sy * h * Math.sin(angle)) / 2,
  y: y + (sx * w * Math.sin(angle) + sy * h * Math.cos(angle)) / 2,
}));
const oval = (centre, rx, ry, count = 36, wobble = () => 1) => Array.from({ length: count }, (unused, i) => { const a = (i / count) * Math.PI * 2; return { x: centre.x + Math.cos(a) * rx * wobble(a), y: centre.y + Math.sin(a) * ry * wobble(a) }; });

const cache = new Map();

/**
 * → { centre, radius, width, style, buildings: [polygon], towers: [polygon], roads: [{ side, name, line }], lanes: [line], rings: [line],
 *     circles: [{ x, y, r }], sea, lake, river: { line, width } | null, wall: [point] | null, piers, parks, square, fields, trees }
 */
export function townLayout({ seed = 0, size = 'district', sea = '', lake = false, style: asked = {} } = {}) {
  const key = `${seed}|${size}|${sea}|${lake}|${JSON.stringify(asked)}`;
  if (cache.has(key)) return cache.get(key);
  const rng = seeded(seed * 7 + 11);
  const style = resolveStyle(asked, size, seeded(seed * 13 + 5));
  const village = size === 'village';
  const radius = RADIUS[size] * { sparse: 1.08, normal: 1, dense: 0.96 }[style.density];
  // the town is not always in the very middle, and steps back from the sea
  const away = { east: [-70, 0], west: [70, 0], north: [0, 55], south: [0, -55], '': [0, 0] }[sea];
  const centre = { x: CENTRE.x + (rng() - 0.5) * 140 + away[0], y: CENTRE.y + (rng() - 0.5) * 90 + away[1] };

  const water = { sea: sea ? seaShape(sea, seeded(seed * 3 + 23)) : null, lake: null, river: style.river ? riverShape(sea, centre, seeded(seed * 5 + 29)) : null };
  const wet = (p, margin = 0) => [water.sea, water.lake].some(item => item && (inside(p, item.polygon)
    || (margin > 0 && toLine(p, item.coast ?? [...item.polygon, item.polygon[0]]) < margin)))
    || Boolean(water.river && toLine(p, water.river.line) < water.river.width / 2 + margin * 0.6);

  // the shape of the town: turned, stretched, ragged
  const turn = rng() * Math.PI;
  const [sx, sy] = style.shape === 'long' ? [1.75, 0.62] : style.shape === 'round' ? [1.12, 0.96] : [1.35, 0.9];
  const phase = rng() * 6;
  const ragged = style.shape === 'ragged' ? 1 : 0.25;
  const lineTurn = style.pattern === 'line' ? null : turn;
  let axis = lineTurn;

  // the main roads come from the sides without the sea
  const width = (village ? 11 : size === 'district' ? 14 : 11) * { narrow: 0.7, normal: 1, wide: 1.75 }[style.streets];
  const free = Object.values(SIDE_ANGLE).filter(angle => !sea || angle !== SIDE_ANGLE[sea]);
  const wanted = style.pattern === 'line' ? Math.min(style.roads, 3) : style.roads;
  const start = free[Math.floor(rng() * free.length)];
  const angles = [start];
  if (style.pattern === 'line') angles.push(start + 180);
  for (let tries = 0; angles.length < wanted && tries < 200; tries += 1) {
    const angle = rng() * 360;
    const near = other => Math.abs(((angle - other + 540) % 360) - 180) < 300 / Math.max(3, wanted);
    if (!angles.some(near) && !(sea && Math.abs(((angle - SIDE_ANGLE[sea] + 540) % 360) - 180) < 55)) angles.push(angle);
  }
  const sideOf = degrees => ['east', 'south', 'west', 'north'][Math.round((((degrees % 360) + 360) % 360) / 90) % 4];
  const roads = angles.map(degrees => ({ side: sideOf(degrees), name: `дорога ${ROAD_FROM[sideOf(degrees)]}`, line: roadLine(centre, degrees, rng, style.straight) }));
  if (style.pattern === 'line') axis = (start * Math.PI) / 180;
  if (lake) {
    // of several places the one farthest from the roads
    const draw = seeded(seed * 11 + 31);
    const clear = shape => Math.min(...roads.map(road => toLine(shape.centre, road.line))) - Math.max(...shape.polygon.map(p => dist(p, shape.centre)));
    for (let i = 0; i < 14 && !(water.lake && clear(water.lake) > 8); i += 1) {
      const shape = lakeShape(sea, centre, radius, draw);
      if (!water.lake || clear(shape) > clear(water.lake)) water.lake = shape;
    }
  }
  const shapeTurn = axis ?? turn;
  const townShape = p => {
    const x = (p.x - centre.x) * Math.cos(shapeTurn) + (p.y - centre.y) * Math.sin(shapeTurn);
    const y = -(p.x - centre.x) * Math.sin(shapeTurn) + (p.y - centre.y) * Math.cos(shapeTurn);
    const a = Math.atan2(y, x);
    return Math.hypot(x / sx, y / sy) / (1 + ragged * (Math.sin(a * 3 + phase) * 0.2 + Math.sin(a * 5 + phase * 2) * 0.12));
  };

  const out = { centre, radius, width, style, buildings: [], towers: [], roads, lanes: [], rings: [], circles: [], sea: water.sea, lake: water.lake, river: water.river, wall: null, piers: [], parks: [], square: [], fields: [], trees: [] };

  if (style.rings && !village) {
    for (const reach of style.rings === 2 ? [0.4, 0.75] : [0.5 + rng() * 0.25]) {
      const wobble = a => 1 + Math.sin(a * 3 + phase) * (style.straight ? 0 : 0.07);
      const ring = oval(centre, radius * reach * 1.2, radius * reach * 0.88, 40, wobble);
      out.rings.push([...ring, ring[0]]);
    }
  }
  if (style.roundabouts) {
    out.circles.push({ x: centre.x, y: centre.y, r: 30 + width });
    // and where the first ring crosses the main roads
    for (const road of roads) {
      if (!out.rings.length) break;
      const hit = road.line.flatMap((b, i) => (i ? Array.from({ length: 8 }, (unused, k) => ({ x: road.line[i - 1].x + (b.x - road.line[i - 1].x) * (k / 8), y: road.line[i - 1].y + (b.y - road.line[i - 1].y) * (k / 8) })) : [])).find(p => toLine(p, out.rings[0]) < 6);
      if (hit && !wet(hit, 20)) out.circles.push({ x: hit.x, y: hit.y, r: 10 + width * 0.8 });
    }
  }
  if (style.wall) {
    // the town inside the wall: where the shape ends, found along every ray
    out.wall = Array.from({ length: 26 }, (unused, i) => {
      const a = (i / 26) * Math.PI * 2;
      const unit = { x: centre.x + Math.cos(a), y: centre.y + Math.sin(a) };
      const r = (radius * (village ? 0.72 : 1.02)) / townShape(unit);
      return { x: clamp(centre.x + Math.cos(a) * r, 12, TOWN.w - 12), y: clamp(centre.y + Math.sin(a) * r, 12, TOWN.h - 12) };
    });
  }
  // the wall stops at the water
  if (out.wall) out.walls = out.wall.map((p, i) => [p, out.wall[(i + 1) % out.wall.length]]).filter(([a, b]) => [0, 0.25, 0.5, 0.75, 1].every(t => !wet({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })));
  const nearWall = (p, gap) => Boolean(out.wall && toLine(p, [...out.wall, out.wall[0]]) < gap);
  const nearStreet = (p, extra = 0) => roads.some(road => toLine(p, road.line) < width / 2 + extra)
    || out.rings.some(ring => toLine(p, ring) < width * 0.4 + extra)
    || (!village && out.lanes.some(lane => toLine(p, lane) < width * 0.3 + extra))
    || (!village && out.lanes.some(lane => toLine(p, lane) < width * 0.3 + extra))
    || (!village && out.lanes.some(lane => toLine(p, lane) < width * 0.3 + extra))
    || out.circles.some(circle => dist(p, circle) < circle.r + width * 0.45 + extra);
  const houseScale = { small: 0.68, medium: 1, large: 1.65 }[style.houses];
  const skip = { sparse: 0.33, normal: 0.08, dense: 0 }[style.density];
  const squareHere = () => {
    if (out.circles.length || wet(centre, 40)) return [];
    const r = (village ? 30 : 26) + rng() * 22;
    return rng() < 0.5 ? oval(centre, r * 1.2, r * 0.9, 12, () => 0.9 + rng() * 0.2) : box(centre.x, centre.y, r * 2.1, r * 1.5, shapeTurn);
  };

  if (village) {
    out.square = squareHere();
    const lane = (from, angle, length, curl = 0.07) => {
      const line = Array.from({ length: 5 }, (unused, i) => ({ x: from.x + Math.cos(angle + i * curl) * (length * i) / 4, y: from.y + Math.sin(angle + i * curl) * (length * i) / 4 }));
      const stop = line.findIndex(p => wet(p, 12));
      if (stop < 0 || stop > 1) out.lanes.push(stop < 0 ? line : line.slice(0, stop));
    };
    const curl = style.straight ? 0 : 0.09;
    if (style.pattern === 'radial') {
      // round a green: one or two lanes in a circle
      for (const reach of rng() < 0.5 ? [0.3] : [0.24, 0.52]) { const ring = oval(centre, radius * reach * 1.25, radius * reach * 0.9, 24, a => 1 + Math.sin(a * 2 + phase) * 0.1); out.lanes.push([...ring, ring[0]]); }
    } else if (style.pattern === 'grid') {
      const main = roads[0];
      const base = Math.atan2(main.line[3].y - main.line[0].y, main.line[3].x - main.line[0].x);
      for (let k = -2; k <= 2; k += 1) {
        const from = { x: centre.x + Math.cos(base) * k * 75, y: centre.y + Math.sin(base) * k * 75 };
        for (const side of [1, -1]) lane(from, base + side * 1.5708, 110 + rng() * 60, 0);
      }
    } else if (style.pattern === 'quarters') {
      for (let hamlet = 0; hamlet < 3; hamlet += 1) {
        const road = roads[hamlet % roads.length];
        const from = road.line[3 + Math.floor(rng() * 4)];
        for (let i = 0; i < 3; i += 1) lane(from, rng() * 6.283, 55 + rng() * 55, curl * 2);
      }
    } else if (style.pattern === 'organic') {
      for (const road of roads) {
        for (const at of [2, 4, 7]) {
          if (rng() < 0.25) continue;
          const from = road.line[at];
          const next = road.line[at + 1];
          lane(from, Math.atan2(next.y - from.y, next.x - from.x) + (rng() < 0.5 ? 1 : -1) * (1.1 + rng() * 0.8), 80 + rng() * 120, curl);
        }
      }
    }
    const taken = [];
    const streets = [...roads.map(road => road.line), ...out.lanes];
    const step = 25 * { sparse: 1.45, normal: 1.05, dense: 0.82 }[style.density] * Math.max(0.85, houseScale);
    const offset = width / 2 + 8 + 9 * houseScale;
    const rows = style.pattern === 'line' || style.density === 'dense' ? [offset, offset + 24 * houseScale + 6] : [offset];
    const fits = p => !wet(p, 14) && !(out.square.length && inside(p, out.square)) && !out.circles.some(circle => dist(p, circle) < circle.r + 16) && !nearWall(p, 14) && townShape(p) < radius * 1.02 && taken.every(other => dist(other, p) > step * 0.9) && streets.every(line => toLine(p, line) > offset - 5);
    for (const line of streets) {
      for (let i = 1; i < line.length; i += 1) {
        const a = line[i - 1];
        const b = line[i];
        const length = dist(a, b);
        const angle = Math.atan2(b.y - a.y, b.x - a.x);
        for (let along = rng() * step * 0.6; along < length; along += step + rng() * 10) {
          for (const side of [-1, 1]) {
            for (const row of rows) {
              const off = row + rng() * (style.straight ? 2 : 12);
              const p = { x: a.x + Math.cos(angle) * along - Math.sin(angle) * off * side, y: a.y + Math.sin(angle) * along + Math.cos(angle) * off * side };
              if (rng() < skip + 0.08 || !fits(p)) continue;
              taken.push(p);
              out.buildings.push(box(p.x, p.y, (16 + rng() * 11) * houseScale, (10 + rng() * 7) * houseScale, angle + (rng() - 0.5) * (style.straight ? 0.03 : 0.35)));
            }
          }
        }
      }
    }
    const fieldsWanted = { few: 18, normal: 11, many: 5 }[style.greenery];
    for (let i = 0; i < 1100 && out.fields.length < fieldsWanted; i += 1) {
      const p = { x: 40 + rng() * (TOWN.w - 80), y: 40 + rng() * (TOWN.h - 80) };
      const w = 60 + rng() * 90;
      const h = 36 + rng() * 52;
      const angle = style.straight ? shapeTurn : rng() * 3.14;
      const polygon = box(p.x, p.y, w, h, angle);
      const points = [p, ...polygon];
      if (townShape(p) < radius * 0.66 || points.some(q => wet(q, 10) || nearStreet(q, 6) || nearWall(q, 10)) || taken.some(other => dist(other, p) < Math.max(w, h) * 0.7) || out.fields.some(field => dist(field.middle, p) < 108)) continue;
      const rows_ = Array.from({ length: Math.floor(h / 9) }, (unused, r) => { const y = -h / 2 + (r + 1) * 9 - 4; return [-w / 2 + 4, w / 2 - 4].map(x => ({ x: p.x + x * Math.cos(angle) - y * Math.sin(angle), y: p.y + x * Math.sin(angle) + y * Math.cos(angle) })); });
      out.fields.push({ polygon, rows: rows_, middle: p });
    }
  } else {
    const space = (size === 'district' ? 80 : 56) * { small: 0.82, medium: 1, large: 1.28 }[style.houses] * { narrow: 0.95, normal: 1, wide: 1.1 }[style.streets];
    const seeds = [];
    const reach = Math.hypot(TOWN.w, TOWN.h);
    const rotate = (x, y, angle) => ({ x: centre.x + x * Math.cos(angle) - y * Math.sin(angle), y: centre.y + x * Math.sin(angle) + y * Math.cos(angle) });
    const onCanvas = p => p.x > -space * 1.5 && p.x < TOWN.w + space * 1.5 && p.y > -space * 1.5 && p.y < TOWN.h + space * 1.5;
    if (style.pattern === 'grid' || style.pattern === 'line') {
      const angle = style.pattern === 'line' ? shapeTurn : (style.straight ? (rng() - 0.5) * 0.16 : turn);
      const wide = space * (1 + rng() * 0.5);
      const tall = space * (0.7 + rng() * 0.25);
      const jitter = style.straight ? 1 : 7;
      for (let row = -Math.ceil(reach / tall); row <= reach / tall; row += 1) {
        for (let col = -Math.ceil(reach / wide); col <= reach / wide; col += 1) {
          const p = rotate(col * wide + (rng() - 0.5) * jitter, row * tall + (rng() - 0.5) * jitter, angle);
          if (onCanvas(p)) seeds.push(p);
        }
      }
    } else if (style.pattern === 'radial') {
      const spokes = 6 + Math.floor(rng() * 5);
      seeds.push({ ...centre });
      for (let ring = 1; ring * space * 0.92 < reach * 0.7; ring += 1) {
        const r = ring * space * 0.92;
        const count = spokes * Math.max(1, Math.round((Math.PI * 2 * r) / (space * 1.05) / spokes));
        for (let i = 0; i < count; i += 1) {
          const p = rotate(Math.cos(((i + 0.5) / count) * 6.2832) * r * 1.12, Math.sin(((i + 0.5) / count) * 6.2832) * r * 0.9, turn);
          if (onCanvas(p)) seeds.push(p);
        }
      }
    } else {
      // organic and quarters: points thrown at random, not too close
      for (let i = 0; i < 6000 && seeds.length < 420; i += 1) {
        const p = { x: -space + rng() * (TOWN.w + space * 2), y: -space + rng() * (TOWN.h + space * 2) };
        if (seeds.every(other => dist(other, p) > space * 0.74)) seeds.push(p);
      }
    }
    // separate quarters: a few circles instead of one town
    const hubs = [];
    if (style.pattern === 'quarters') {
      hubs.push({ ...centre, r: radius * 0.52 });
      for (let i = 0; i < 400 && hubs.length < 4; i += 1) {
        const p = { x: 130 + rng() * (TOWN.w - 260), y: 100 + rng() * (TOWN.h - 200), r: radius * (0.3 + rng() * 0.2) };
        if (!wet(p, 40) && hubs.every(other => dist(other, p) > other.r + p.r + 18)) hubs.push(p);
      }
      for (const hub of hubs.slice(1)) out.lanes.push([centre, { x: (centre.x + hub.x) / 2 + (rng() - 0.5) * 60, y: (centre.y + hub.y) / 2 + (rng() - 0.5) * 60 }, { x: hub.x, y: hub.y }]);
    }
    const within = (p, loose) => (hubs.length ? hubs.some(hub => dist(hub, p) < hub.r * loose) : townShape(p) < radius * loose);
    const frame = [{ x: 0, y: 0 }, { x: TOWN.w, y: 0 }, { x: TOWN.w, y: TOWN.h }, { x: 0, y: TOWN.h }];
    const middle = seeds.reduce((best, p) => (dist(p, centre) < dist(best, centre) ? p : best));
    const gap = { narrow: 0.55, normal: 1, wide: 2.1 }[style.streets] * (size === 'district' ? 5.5 : 3.4);
    const leaf = (size === 'district' ? 620 : 250) * houseScale ** 1.7;
    const green = { few: 0.015, normal: 0.07, many: 0.22 }[style.greenery];
    for (const home of seeds) {
      if (!within(home, 0.92 + rng() * 0.16)) continue;
      let cell = frame;
      for (const other of seeds) {
        if (other === home || cell.length < 3) continue;
        if (dist(other, home) > space * 4) continue;
        cell = clip(cell, other.x - home.x, other.y - home.y, (other.x * other.x + other.y * other.y - home.x * home.x - home.y * home.y) / 2);
      }
      const block = shrink(cell, gap);
      if (block.length < 3 || area(block) > space * space * 5) continue;
      if (home === middle && !out.circles.length && rng() < 0.8) { if (!wet(centroid(block))) out.square = block; continue; }
      if (rng() < green) {
        if (!block.some(p => wet(p, 6) || nearStreet(p) || nearWall(p, 6))) {
          out.parks.push(block);
          const mid = centroid(block);
          const spots = [];
          for (let i = 0; i < 80 && spots.length < 18; i += 1) {
            const p = { x: mid.x + (rng() - 0.5) * space, y: mid.y + (rng() - 0.5) * space * 0.9 };
            if (inside(p, shrink(block, 5)) && spots.every(q => dist(p, q) > 9)) spots.push(p);
          }
          out.trees.push(...spots.map(p => ({ ...p, r: 4 + rng() * 2.5 })));
          continue;
        }
      }
      const tall = style.highrise && dist(home, centre) < radius * 0.42;
      const houses = [];
      cut(block, tall ? leaf * 3.2 : leaf, rng, houses);
      for (const house of houses) {
        if (rng() < skip) continue;
        const polygon = shrink(house, (size === 'district' ? 2.2 : 0.8) * (style.density === 'sparse' ? 2 : 1) + (tall ? 1.5 : 0));
        if (polygon.length < 3 || area(polygon) < 18) continue;
        const points = [centroid(polygon), ...polygon];
        if (points.some(p => wet(p, 9) || nearStreet(p, 1) || nearWall(p, 6))) continue;
        (tall && rng() < 0.75 ? out.towers : out.buildings).push(polygon);
      }
    }
  }

  // piers where the town meets the sea
  if (water.sea) {
    const near = water.sea.coast.map(p => ({ p })).filter(item => townShape(item.p) < radius * 1.3).sort(() => rng() - 0.5).slice(0, 1 + Math.floor(rng() * 6));
    const to = { east: [1, 0], west: [-1, 0], north: [0, -1], south: [0, 1] }[sea];
    out.piers = near.map(({ p }) => { const length = 22 + rng() * 42; return [{ x: p.x - to[0] * 6, y: p.y - to[1] * 6 }, { x: p.x + to[0] * length, y: p.y + to[1] * length }]; });
  }
  // woods around
  const woods = { few: 70, normal: 220, many: 430 }[style.greenery];
  for (let i = 0; i < 520 && out.trees.length < woods; i += 1) {
    const p = { x: rng() * TOWN.w, y: rng() * TOWN.h };
    if (townShape(p) < radius * 1.06) continue;
    for (let k = 0; k < 6; k += 1) {
      const q = { x: p.x + (rng() - 0.5) * 55, y: p.y + (rng() - 0.5) * 45 };
      if (q.x > 8 && q.x < TOWN.w - 8 && q.y > 8 && q.y < TOWN.h - 8 && !(q.x < 75 && q.y < 50) && !wet(q, 8) && !nearStreet(q, 8) && !nearWall(q, 9) && !out.fields.some(field => inside(q, field.polygon)) && !out.buildings.some(house => dist(centroid(house), q) < 18) && townShape(q) > radius * 1.02) out.trees.push({ ...q, r: 4 + rng() * 4 });
    }
  }
  if (cache.size > 12) cache.clear();
  cache.set(key, out);
  return out;
}

/* ---------------------------------------------------------------- the places on the map */

/** The sides of the world as angles of the screen. */
export const DIRECTIONS = Object.freeze({ e: 0, se: 45, s: 90, sw: 135, w: 180, nw: 225, n: 270, ne: 315 });

/** What the words of a card say about where the place is: { zone?, dir?, water? }. */
export function hintsOf(name, text = '') {
  const read = value => {
    const out = {};
    if (/(^|[^а-я])(мор(е|я|ю|ем)|морск|побережь|порт($|[^а-я])|пляж|причал|гаван)/.test(value)) out.water = 'sea';
    else if (/озер/.test(value)) out.water = 'lake';
    else if (/(^|[^а-я])(река|реки|реке|рекой|реку)($|[^а-я])|набережн|у моста/.test(value)) out.water = 'river';
    if (/окраин|за городом|на краю|пригород|на отшибе/.test(value)) out.zone = 'edge';
    else if (/в центре|центральн|на (главной )?площад|в сердце/.test(value)) out.zone = 'center';
    const side = value.match(/(?:на |в )(северо-востоке|северо-западе|юго-востоке|юго-западе|севере|юге|востоке|западе)|(северо-восточн|северо-западн|юго-восточн|юго-западн)/);
    const word = side?.[1] ?? side?.[2] ?? '';
    const dir = [['северо-вост', 'ne'], ['северо-зап', 'nw'], ['юго-вост', 'se'], ['юго-зап', 'sw'], ['север', 'n'], ['юг', 's'], ['юж', 's'], ['вост', 'e'], ['запад', 'w']].find(([start]) => word.startsWith(start))?.[1];
    if (dir) out.dir = dir;
    return out;
  };
  // the name speaks louder than the description
  return { ...read(norm(String(text).slice(0, 400))), ...read(norm(name)) };
}

const waterLine = shape => shape && (shape.line ?? shape.coast ?? [...shape.polygon, shape.polygon[0]]);

/**
 * places: [{ id, name, entryId?, text?, zone?: 'center' | 'middle' | 'edge', dir?, water?: 'sea' | 'lake', near?: [id] }] → the plan with
 * them put on houses of its picture. What is already on the map stays where it is.
 */
export function placeSpots(plan, places) {
  const clean = cleanTown(plan);
  const layout = townLayout(clean);
  const rng = seeded(clean.seed + clean.spots.length + 41);
  const houses = [...layout.buildings, ...layout.towers].map(centroid).filter(p => p.x > 40 && p.x < TOWN.w - 40 && p.y > 30 && p.y < TOWN.h - 30);
  const spots = [...clean.spots];
  const list = places.filter(place => !spots.some(spot => spot.id === place.id || (place.entryId && spot.entryId === place.entryId)))
    .map(place => ({ ...hintsOf(place.name, place.text), ...place }));
  // those the words say the most about choose first
  const weight = place => (place.water ? 4 : 0) + (place.dir ? 2 : 0) + (place.zone ? 1 : 0);
  for (const place of [...list].sort((a, b) => weight(b) - weight(a))) {
    const water = waterLine({ lake: layout.lake ?? layout.river, river: layout.river ?? layout.lake, sea: layout.sea ?? layout.lake ?? layout.river }[place.water]);
    const angle = place.dir ? (DIRECTIONS[place.dir] * Math.PI) / 180 : rng() * 6.283;
    const reach = place.zone === 'center' ? 0.12 : place.zone === 'edge' ? 0.92 : 0.25 + rng() * 0.5;
    const goal = { x: layout.centre.x + Math.cos(angle) * layout.radius * reach * 1.2, y: layout.centre.y + Math.sin(angle) * layout.radius * reach * 0.9 };
    const friends = (place.near ?? []).map(id => spots.find(spot => spot.id === id)).filter(Boolean);
    const cost = p => (water ? toLine(p, water) * 3 + (place.dir || place.zone ? dist(p, goal) * 0.4 : 0) : friends.length && !place.dir && !place.zone ? 0 : dist(p, goal))
      + friends.reduce((sum, friend) => sum + Math.abs(dist(p, friend) - 75) * 1.5, 0)
      + spots.reduce((sum, spot) => sum + Math.max(0, 80 - Math.hypot((p.x - spot.x) * 0.5, (p.y - spot.y) * 1.3)) * 12, 0);
    let best = goal;
    let low = Infinity;
    for (const p of houses) { const value = cost(p); if (value < low) { low = value; best = p; } }
    spots.push({ id: place.id, name: place.name, ...(place.entryId ? { entryId: place.entryId } : {}), x: best.x, y: best.y });
  }
  return cleanTown({ ...clean, spots });
}

/** The same places on another picture: each goes to the nearest free house of the new one. */
export function redrawTown(plan, changes) {
  const next = cleanTown({ ...plan, ...changes });
  const drawn = townLayout(next);
  const houses = [...drawn.buildings, ...drawn.towers].map(centroid);
  const used = new Set();
  const spots = next.spots.map(spot => {
    let best = null;
    for (const p of houses) if (!used.has(p) && (!best || dist(p, spot) < dist(best, spot))) best = p;
    if (!best) return spot;
    for (const p of houses) if (dist(p, best) < 45) used.add(p);
    return { ...spot, x: best.x, y: best.y };
  });
  return cleanTown({ ...next, spots });
}

/* ---------------------------------------------------------------- the words */

/** The first words of a card: whole sentences up to about 170 characters. */
export function inShort(text) {
  const rows = String(text ?? '').trim().split(/\n+/);
  if (rows.length > 1 && rows[0].length < 80 && !/[.!?…]\s*$/.test(rows[0])) rows.shift();
  const clean = rows.join(' ').replace(/\s+/g, ' ').trim();
  if (clean.length <= 170) return clean.replace(/[.!?…]+$/, '');
  let out = '';
  for (const sentence of clean.split(/(?<=[.!?…])\s+/)) { if (`${out} ${sentence}`.length > 170) break; out = `${out} ${sentence}`.trim(); }
  return (out || `${clean.slice(0, 167).replace(/\s+\S*$/, '')}…`).replace(/[.!?]+$/, '');
}

const nameOf = (spot, town) => `«${spot.name.split(` (${town})`).join('').trim() || spot.name}»`;

/** The map in words for the model. `about`: what the cards say, by the id of the record. */
export function describeTown(plan, town = '', about = {}) {
  const clean = cleanTown(plan);
  if (!clean) return '';
  const layout = townLayout(clean);
  const scale = plan.metres > 0 ? plan.metres : METRES[clean.size];
  const far = px => {
    const metres = Math.max(10, Math.round((px * scale) / 10) * 10);
    return `${metres < 1000 ? `${metres} м` : formatMeters(metres / 1000).replace(' м', ' км')}, пешком около ${Math.max(1, Math.round(metres / 80))} мин`;
  };
  const kind = TOWN_SIZES[clean.size];
  const lines = [`${!town ? kind : town.startsWith(kind) ? town : `${kind} «${town}»`}. Расстояния ниже по прямой.`];
  const water = [];
  if (layout.sea) water.push(`море на ${{ north: 'севере', east: 'востоке', south: 'юге', west: 'западе' }[clean.sea]}`);
  const centre = layout.centre;
  if (layout.lake) water.push(`озеро ${dist(layout.lake.centre, centre) < 60 ? 'в центре' : `на ${windFrom(centre, layout.lake.centre)[0]}е`}`);
  if (layout.river) water.push('река через поселение');
  if (water.length) lines.push(`Вода: ${water.join(', ')}.`);
  const looks = styleWords({ ...layout.style, river: false });
  if (looks) lines.push(`Каков он: ${looks}.`);
  if (clean.wish) lines.push(`Задумка: ${clean.wish.replace(/[.!?…]+$/, '')}.`);
  lines.push(`Главные дороги ведут в центр: ${layout.roads.map(road => road.name.replace('дорога ', '')).join(', ')}.`);
  const streets = plan.streets ?? [];
  if (streets.length) lines.push(`Улицы: ${streets.map(street => `«${street.name}» (${street.kind === 'foot' ? 'пешеходная' : 'проезжая'})`).join(', ')}.`);
  for (const spot of [...clean.spots].sort((a, b) => dist(a, centre) - dist(b, centre))) {
    const away = Math.hypot((spot.x - centre.x) / 1.2, (spot.y - centre.y) / 0.9) / layout.radius;
    const bits = [away < 0.25 ? 'в центре' : `на ${windFrom(centre, spot)[0]}е${away > 0.72 ? ', на окраине' : ''}`];
    if (layout.sea && toLine(spot, layout.sea.coast) < 75) bits.push('у моря');
    if (layout.lake && toLine(spot, waterLine(layout.lake)) < 65) bits.push('у озера');
    if (layout.river && toLine(spot, layout.river.line) < layout.river.width / 2 + 45) bits.push('у реки');
    const road = layout.roads.map(item => ({ item, d: toLine(spot, item.line) })).sort((a, b) => a.d - b.d)[0];
    if (road && road.d < 35 && away >= 0.25) bits.push(`у дороги ${road.item.name.replace('дорога ', '')}`);
    const street = streets.map(item => ({ item, d: toLine(spot, item.points) })).sort((a, b) => a.d - b.d)[0];
    if (street && street.d < 30) bits.push(`на улице «${street.item.name}»`);
    const near = clean.spots.filter(other => other !== spot).sort((a, b) => dist(spot, a) - dist(spot, b)).slice(0, 3)
      .map(other => `${nameOf(other, town)} ${windFrom(spot, other)[1]} (${far(dist(spot, other))})`);
    const said = inShort(about[spot.entryId]);
    lines.push(`- ${nameOf(spot, town)}: ${bits.join(', ')}.${near.length ? ` Ближайшее: ${near.join('; ')}.` : ''}${said ? ` Там: ${said}.` : ''}`);
  }
  return lines.join('\n').slice(0, 12000);
}
