/**
 * A real place drawn from OpenStreetMap: what to ask the Overpass API and how its answer becomes a picture (SVG as a string), the street
 * names to be written over it and the spots where places can stand. Data © OpenStreetMap contributors (ODbL). Pure: no DOM, no network.
 */
import { lookOfPlace } from './city-gen.js';

export const OSM_SIZES = Object.freeze({ district: 'Район с домами (около 3 × 2,5 км)', city: 'Город: главные улицы (около 12 × 9 км)' });
/** half of the width and of the height of the square, metres */
const HALF = { district: [1600, 1200], city: [6000, 4500] };
const SHARP = 2;
const PICTURE_W = 4800;
const ROOFS = ['#d98d6a', '#c9a27e', '#8ea7bb', '#9db8ad', '#d8c7a6', '#b59ab8'];
const WIDTHS = [26, 22, 18, 14, 8, 4, 2];
const FILLS = ['#f6c26b', '#f8d488', '#fbe6a8', '#ffffff', '#ffffff', '#ffffff', '#c9b48e'];
const CLASS = { motorway: 0, trunk: 0, primary: 1, secondary: 2, tertiary: 3, unclassified: 4, residential: 4, living_street: 4, pedestrian: 4, service: 5, footway: 6 };

const KY = 110950;
const kx = lat => 111320 * Math.cos((lat * Math.PI) / 180);

/** The square around a point: { lat, lon, half: [w, h], text: 'south,west,north,east' }. */
export function boxAround(lat, lon, size) {
  const half = HALF[size] ?? HALF.district;
  const dLat = half[1] / KY;
  const dLon = half[0] / kx(lat);
  return { lat, lon, half, size: HALF[size] ? size : 'district', text: [lat - dLat, lon - dLon, lat + dLat, lon + dLon].map(n => n.toFixed(5)).join(',') };
}

export function overpassQuery(box) {
  const at = `(${box.text})`;
  const parts = box.size === 'district'
    ? [`way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|pedestrian|living_street|service|footway)$"]${at}`, `way["building"]${at}`,
      `way["leisure"~"^(park|garden)$"]${at}`, `way["natural"~"^(water|coastline)$"]${at}`, `relation["natural"="water"]${at}`, `way["railway"="rail"]${at}`]
    : [`way["highway"~"^(motorway|trunk|primary|secondary|tertiary)$"]${at}`, `way["natural"~"^(water|coastline)$"]${at}`, `relation["natural"="water"]${at}`, `way["leisure"="park"]${at}`];
  return `[out:json][timeout:90];(${parts.join(';')};);out geom;`;
}

const n0 = value => Math.round(value);
const path = (pts, close) => `M${pts.map(p => `${n0(p[0])} ${n0(p[1])}`).join('L')}${close ? 'Z' : ''}`;
const area = pts => Math.abs(pts.reduce((s, [x, y], i) => { const [a, b] = pts[(i + 1) % pts.length]; return s + x * b - a * y; }, 0)) / 2;
const centre = pts => pts.reduce(([a, b], [x, y]) => [a + x / pts.length, b + y / pts.length], [0, 0]);
const length = pts => pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
function simplify(pts, tolerance) {
  if (pts.length < 3) return pts;
  const [ax, ay] = pts[0];
  const [bx, by] = pts.at(-1);
  const L = Math.hypot(bx - ax, by - ay) || 1;
  let far = 0;
  let at = 0;
  for (let i = 1; i < pts.length - 1; i += 1) {
    const d = ax === bx && ay === by ? Math.hypot(pts[i][0] - ax, pts[i][1] - ay) : Math.abs((by - ay) * pts[i][0] - (bx - ax) * pts[i][1] + bx * ay - by * ax) / L;
    if (d > far) { far = d; at = i; }
  }
  return far > tolerance ? [...simplify(pts.slice(0, at + 1), tolerance).slice(0, -1), ...simplify(pts.slice(at), tolerance)] : [pts[0], pts.at(-1)];
}
/** Join pieces that share an end into long chains. */
function stitch(lines) {
  const left = lines.map(l => [...l]);
  const out = [];
  const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.5;
  while (left.length) {
    let chain = left.pop();
    for (let grown = true; grown;) {
      grown = false;
      for (let i = 0; i < left.length; i += 1) {
        const l = left[i];
        if (same(chain.at(-1), l[0])) chain = [...chain, ...l.slice(1)];
        else if (same(chain.at(-1), l.at(-1))) chain = [...chain, ...[...l].reverse().slice(1)];
        else if (same(chain[0], l.at(-1))) chain = [...l, ...chain.slice(1)];
        else if (same(chain[0], l[0])) chain = [...[...l].reverse(), ...chain.slice(1)];
        else continue;
        left.splice(i, 1);
        grown = true;
        break;
      }
    }
    out.push(chain);
  }
  return out;
}

/**
 * The coastline keeps the water on its right and the land on its left. The sheet is cut by the coast into pieces; a piece is sea when
 * more of the coast around it calls it water than land (a canal narrower than a step must not flood the town next to it).
 */
function seaOf(coast, W, H, cell) {
  const cols = Math.ceil(W / cell);
  const rows = Math.ceil(H / cell);
  const grid = new Int32Array(cols * rows); // 0 — free, -1 — the coast, 1… — the number of the piece
  const index = (x, y) => { const i = Math.floor(x / cell); const j = Math.floor(y / cell); return i >= 0 && j >= 0 && i < cols && j < rows ? j * cols + i : -1; };
  const sides = [];
  for (const line of coast) {
    for (let k = 1; k < line.length; k += 1) {
      const [ax, ay] = line[k - 1];
      const [bx, by] = line[k];
      const L = Math.hypot(bx - ax, by - ay);
      for (let s = 0; s <= L; s += cell / 4) { const i = index(ax + ((bx - ax) * s) / (L || 1), ay + ((by - ay) * s) / (L || 1)); if (i >= 0) grid[i] = -1; }
      if (L <= 1) continue;
      const nx = (-(by - ay) / L) * cell * 1.6;
      const ny = ((bx - ax) / L) * cell * 1.6;
      // one vote for every step of the coast, so that a long straight shore weighs as much as a winding one
      for (let s = Math.min(L, cell) / 2; s < L; s += cell) {
        const x = ax + ((bx - ax) * s) / L;
        const y = ay + ((by - ay) * s) / L;
        sides.push([index(x + nx, y + ny), 1], [index(x - nx, y - ny), -1]);
      }
    }
  }
  let pieces = 0;
  for (let from = 0; from < grid.length; from += 1) {
    if (grid[from]) continue;
    pieces += 1;
    grid[from] = pieces;
    const stack = [from];
    while (stack.length) {
      const i = stack.pop();
      const x = i % cols;
      for (const n of [i - cols, i + cols, x ? i - 1 : -1, x < cols - 1 ? i + 1 : -1]) if (n >= 0 && n < grid.length && !grid[n]) { grid[n] = pieces; stack.push(n); }
    }
  }
  const votes = new Array(pieces + 1).fill(0);
  for (const [i, vote] of sides) if (i >= 0 && grid[i] > 0) votes[grid[i]] += vote;
  const wet = i => grid[i] > 0 && votes[grid[i]] > 0;
  let d = '';
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < cols; i += 1) {
      if (!wet(j * cols + i)) continue;
      let k = i;
      while (k < cols && wet(j * cols + k)) k += 1;
      d += `M${i * cell} ${j * cell}h${(k - i) * cell}v${cell + 1}h${-(k - i) * cell}Z`;
      i = k;
    }
  }
  return d;
}

/**
 * elements: what Overpass sent (`out geom`) → { svg, width, height, metres (in a pixel), streets: [{ name, ru, c, p: [[x, y]] }],
 *   spots: [{ x, y, area, park? }] } — points and lines in pixels of the picture.
 */
export function drawOsm(elements, box) {
  const [halfW, halfH] = box.half;
  const W = halfW * 2;
  const H = halfH * 2;
  const scale = PICTURE_W / W; // pixels in a metre
  const project = ({ lat, lon }) => [(lon - box.lon) * kx(box.lat) + halfW, (box.lat - lat) * KY + halfH];
  const tolerance = box.size === 'city' ? 8 : 1.5;
  const roads = [[], [], [], [], [], [], []];
  const named = new Map();
  const buildings = [];
  const parks = [];
  const water = [];
  const rail = [];
  const coast = [];
  for (const item of Array.isArray(elements) ? elements : []) {
    const tags = item?.tags ?? {};
    if (item?.type === 'relation') {
      const outer = (item.members ?? []).filter(member => member.role === 'outer' && member.geometry).map(member => member.geometry.map(project));
      for (const ring of stitch(outer)) water.push(path(simplify(ring, tolerance), true));
      continue;
    }
    if (!item?.geometry?.length) continue;
    const pts = item.geometry.map(project);
    if (tags.building) buildings.push(pts.slice(0, -1));
    else if (tags.highway && CLASS[tags.highway] !== undefined) {
      if (tags.tunnel === 'yes') continue;
      const c = CLASS[tags.highway];
      roads[c].push(path(simplify(pts, tolerance)));
      const name = tags.name || tags['name:en'] || '';
      if (name && c < (box.size === 'city' ? 4 : 6)) {
        const known = named.get(name) ?? { name, ru: tags['name:ru'] ?? '', c, lines: [] };
        known.ru ||= tags['name:ru'] ?? '';
        known.c = Math.min(c, known.c);
        known.lines.push(pts);
        named.set(name, known);
      }
    } else if (tags.leisure) parks.push(simplify(pts, tolerance));
    else if (tags.natural === 'water') water.push(path(simplify(pts, tolerance), true));
    else if (tags.natural === 'coastline') coast.push(pts);
    else if (tags.railway && tags.tunnel !== 'yes') rail.push(path(simplify(pts, tolerance)));
  }

  const shapes = [`<path d="M0 0H${W}V${H}H0Z" fill="#e9e1cc"/>`];
  const add = (d, more) => { if (d) shapes.push(`<path d="${d}" ${more}/>`); };
  if (coast.length) add(seaOf(coast, W, H, box.size === 'city' ? 20 : 6), 'fill="#7fb4cc"');
  add(parks.map(pts => path(pts, true)).join(''), 'fill="#b5d190"');
  add(water.join(''), 'fill="#7fb4cc"');
  const houses = [[], [], [], [], [], []];
  buildings.forEach((pts, n) => houses[(n * 7 + Math.round(area(pts))) % 6].push(path(pts, true)));
  houses.forEach((list, i) => {
    add(list.join(''), 'fill="#2b2018" fill-opacity="0.25" transform="translate(4 4)"');
    add(list.join(''), `fill="${ROOFS[i]}" stroke="#5b4632" stroke-opacity="0.5" stroke-width="0.8"`);
  });
  const thick = box.size === 'city' ? 3 : 1;
  const road = (i, color, extra) => add(roads[i].join(''), `fill="none" stroke="${color}" stroke-width="${WIDTHS[i] * thick + extra}" stroke-linecap="round" stroke-linejoin="round"`);
  for (let i = 6; i >= 0; i -= 1) road(i, '#a8977a', i > 4 ? 0 : 3 * thick);
  for (let i = 6; i >= 0; i -= 1) road(i, FILLS[i], 0);
  add(rail.join(''), `fill="none" stroke="#6d6a72" stroke-width="${5 * thick}"`);
  add(rail.join(''), `fill="none" stroke="#ffffff" stroke-width="${2 * thick}" stroke-dasharray="${10 * thick} ${10 * thick}"`);
  const credit = W / 70;
  shapes.push(`<text x="${n0(W - credit * 0.4)}" y="${n0(H - credit * 0.4)}" text-anchor="end" font-family="sans-serif" font-size="${n0(credit)}" fill="#4c3b25">© участники OpenStreetMap</text>`);

  const width = PICTURE_W;
  const height = Math.round(H * scale);
  const onSheet = ([x, y]) => x >= 0 && x <= W && y >= 0 && y <= H;
  const toPixels = ([x, y]) => [Math.round(x * scale), Math.round(y * scale)];
  const streets = [...named.values()].map(({ name, ru, c, lines }) => {
    const longest = stitch(lines).sort((a, b) => length(b) - length(a))[0];
    return { name, ru, c, p: simplify(longest.filter(onSheet), 4 * SHARP).map(toPixels), size: length(longest) };
  }).filter(item => item.p.length > 1).sort((a, b) => a.c - b.c || b.size - a.size).slice(0, 110).map(({ size: _size, ...item }) => item);
  const spot = (pts, park) => { const c = centre(pts); if (!onSheet(c)) return null; const [x, y] = toPixels(c); return { x, y, area: area(pts), ...(park ? { park: true } : {}) }; };
  let spots = [...buildings.filter(pts => area(pts) > 80).map(pts => spot(pts)), ...parks.filter(pts => area(pts) > 1500).map(pts => spot(pts, true))].filter(Boolean);
  // a city map has no houses: places stand by the named streets
  if (!buildings.length) spots = [...spots, ...streets.flatMap(street => street.p.map(([x, y]) => ({ x: x + 20, y: y + 20, area: 200 })))];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${W} ${H}">${shapes.join('')}</svg>`;
  return { svg, width, height, metres: 1 / scale, streets, spots, empty: !roads.some(list => list.length) };
}

const DIR = { e: 0, se: 45, s: 90, sw: 135, w: 180, nw: 225, n: 270, ne: 315 };
/** A point of the world → pixels of the picture of that square, or null when it lies outside it. */
export function pixelsOf(box, { lat, lon }, { width, height }) {
  const x = Math.round((((lon - box.lon) * kx(box.lat) + box.half[0]) / (box.half[0] * 2)) * width);
  const y = Math.round((((box.lat - lat) * KY + box.half[1]) / (box.half[1] * 2)) * height);
  return x > 0 && y > 0 && x < width && y < height ? { x, y } : null;
}

/** places: [{ id, name, zone?, dir?, at?: { x, y } }] put on the spots of the picture, apart from each other → [{ id, x, y }] */
export function placeOnMap(spots, places, { width, height }) {
  const middle = [width / 2, height / 2];
  const reach = Math.min(width, height) / 2;
  const out = [];
  for (const place of places) {
    const park = lookOfPlace(place.name) === 'park';
    const share = place.zone === 'center' ? 0.1 : place.zone === 'edge' ? 0.85 : 0.2 + ((out.length * 0.17) % 0.5);
    const angle = ((DIR[place.dir] ?? (out.length * 137) % 360) * Math.PI) / 180;
    // a card that names its district goes there
    const goal = place.at ? [place.at.x, place.at.y] : [middle[0] + Math.cos(angle) * reach * share * 1.25, middle[1] + Math.sin(angle) * reach * share];
    let best = null;
    let low = Infinity;
    for (const spot of spots) {
      const crowd = out.some(other => Math.hypot(other.x - spot.x, other.y - spot.y) < reach * 0.14) ? reach : 0;
      const value = Math.hypot(spot.x - goal[0], spot.y - goal[1]) + crowd + (Boolean(spot.park) === park ? 0 : reach * 0.4);
      if (value < low) { low = value; best = spot; }
    }
    out.push({ id: place.id, x: best?.x ?? Math.round(goal[0]), y: best?.y ?? Math.round(goal[1]) });
  }
  return out;
}
