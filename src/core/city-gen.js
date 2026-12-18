/**
 * An invented town drawn from a seed: blocks of an irregular shape, main roads that lead to the centre, a river or the sea, a wall for a
 * medieval town, fields around a village. The answer is a picture (SVG as a string), the names to be written over it and the spots of the
 * places: each takes a block of its own and is drawn by what it is. Pure: no DOM, the same seed gives the same town.
 *
 * generateCity({ seed, style, water, roads, districts, places: [{ id, name, zone?, dir?, water? }] })
 *   → { svg, width, height, metres (in a pixel), labels: [{ t, k: 'street' | 'district', p: [[x, y]] }], spots: [{ id, x, y }] }
 */
export const CITY_STYLES = Object.freeze({ modern: 'Современный', medieval: 'Средневековый', village: 'Деревня' });
export const CITY_WATER = Object.freeze({ '': 'Без большой воды', river: 'Река', sea: 'Море и река' });

const STYLES = {
  modern: {
    W: 2400, H: 1800, R: 760, cells: 46, spread: 2.6, house: 2300, land: '#a8b886', base: '#e6ddc6', lot: '#cfc5ac', metres: 2,
    roofs: [['#c8694a', '#a94f36'], ['#8ea7bb', '#718ba0'], ['#d8c7a6', '#bfae8c'], ['#9a9ea3', '#7f848a'], ['#b59ab8', '#967b99'], ['#7fa39a', '#63877e']],
  },
  medieval: {
    W: 2400, H: 1800, R: 640, cells: 52, spread: 2.1, house: 1500, land: '#98ad6b', base: '#d9c9a4', lot: '#c2b08a', metres: 0.9,
    roofs: [['#c0603f', '#9d4a2f'], ['#b5533c', '#913c2a'], ['#cf8452', '#ab663a'], ['#7a6f8f', '#5f5573'], ['#a9835a', '#8a6943']],
  },
  village: {
    W: 2000, H: 1500, R: 430, cells: 62, spread: 1.4, house: 1800, land: '#9cb473', base: '#a9c07c', lot: '#adc281', metres: 0.8,
    roofs: [['#b88a4a', '#977038'], ['#c9a45c', '#a98643'], ['#a96a48', '#8a5235'], ['#8d7a5c', '#726147']],
  },
};
/** pixels of the picture in a unit of the drawing */
const SHARP = 2;
const FALLBACK_ROADS = ['Большая дорога', 'Старая улица', 'Садовая улица', 'Каменный переулок', 'Речная улица', 'Рыночная улица', 'Тихий переулок', 'Дальняя улица', 'Мостовая улица'];

const norm = value => String(value ?? '').toLocaleLowerCase('ru').replace(/ё/g, 'е');
/** What a place looks like from above, by the words of its name. */
export function lookOfPlace(name) {
  const text = norm(name);
  const found = [
    [/парк|сад($|[^а-я])|сквер|роща|выгон|кладбищ/, 'park'], [/рынок|базар|ярмарк|рынк|площадь/, 'market'], [/замок|крепост|цитадел|дворец/, 'castle'],
    [/церк|собор|храм|часовн|монастыр|святилищ/, 'church'], [/вокзал|станци/, 'station'], [/док[иа]?($|[^а-я])|склад|порт($|[^а-я])|пристан|причал/, 'docks'],
    [/бар($|[^а-я])|таверн|трактир|кафе|ресторан|раменн|кабак|паб($|[^а-я])|клуб/, 'bar'], [/больниц|госпитал|клиник|аптек|лечебниц|лазарет/, 'hospital'],
    [/мельниц/, 'mill'], [/башн|небоскреб|пентхаус|офис/, 'tower'], [/школ|академи|управлен|казарм|мэри|ратуш|библиотек|музей|торгов|тц|магазин|лавк|кузниц|гильди/, 'hall'],
  ].find(([pattern]) => pattern.test(text));
  return found ? found[1] : 'house';
}
// where each look likes to be: share of the radius and whether it wants the water
const LIKES = { castle: [0.72, false], church: [0.3, false], market: [0.05, false], park: [0.55, false], station: [0.5, false], tower: [0.15, false], hall: [0.45, false], hospital: [0.6, false], bar: [0.38, false], docks: [0.65, true], mill: [0.45, true], house: [0.55, false] };
const DIR = { e: 0, se: 45, s: 90, sw: 135, w: 180, nw: 225, n: 270, ne: 315 };

const rnd = start => { let seed = start; return () => (seed = (seed * 16807) % 2147483647) / 2147483647; };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const mid = p => p.reduce(([a, b], [x, y]) => [a + x / p.length, b + y / p.length], [0, 0]);
const area = p => Math.abs(p.reduce((s, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]; return s + x * b - a * y; }, 0)) / 2;
const n1 = value => Math.round(value * 10) / 10;
const line = p => `M${p.map(([x, y]) => `${n1(x)} ${n1(y)}`).join('L')}`;
const shape = p => `${line(p)}Z`;
const near = (pt, way) => {
  let best = 1e9;
  for (let i = 1; i < (way?.length ?? 0); i += 1) {
    const [ax, ay] = way[i - 1];
    const [bx, by] = way[i];
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(0, Math.min(1, ((pt[0] - ax) * dx + (pt[1] - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(pt[0] - ax - dx * t, pt[1] - ay - dy * t));
  }
  return best;
};
const inside = (pt, p) => {
  let yes = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i, i += 1) {
    if ((p[i][1] > pt[1]) !== (p[j][1] > pt[1]) && pt[0] < ((p[j][0] - p[i][0]) * (pt[1] - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) yes = !yes;
  }
  return yes;
};
/** Cut a polygon by the line n·p = c, keeping n·p <= c; every edge remembers its label. */
function cut(poly, [nx, ny], c, label) {
  const out = [];
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const da = nx * a.p[0] + ny * a.p[1] - c;
    const db = nx * b.p[0] + ny * b.p[1] - c;
    if (da <= 0) out.push(a);
    if ((da <= 0) !== (db <= 0)) out.push({ p: mix(a.p, b.p, da / (da - db)), l: da <= 0 ? label : a.l });
  }
  return out;
}
/** A wandering line between two points. */
function wander(a, b, rough, rand, depth = 5) {
  if (!depth) return [a, b];
  const m = mix(a, b, 0.5);
  const k = (rand() - 0.5) * rough;
  const c = [m[0] - (b[1] - a[1]) * k, m[1] + (b[0] - a[0]) * k];
  return [...wander(a, c, rough, rand, depth - 1).slice(0, -1), ...wander(c, b, rough, rand, depth - 1)];
}
const smooth = (p, n = 2) => (n ? smooth([p[0], ...p.slice(1).flatMap((b, i) => [mix(p[i], b, 0.2), mix(p[i], b, 0.8)]), p.at(-1)], n - 1) : p);
const shrink = (p, k) => { const c = mid(p); return p.map(q => mix(c, q, k)); };

function layoutOf(style, water, seed) {
  const K = STYLES[style];
  const rand = rnd((Math.abs(seed) % 100000) * 977 + 13);
  const { W, H, R } = K;
  const centre = [W / 2 + (rand() - 0.5) * 150, H / 2 - 80 + (rand() - 0.5) * 100];
  const waves = [2, 3, 5].map(n => [n, rand() * 6.3, 0.05 + rand() * 0.11]);
  const stretch = 1.05 + rand() * 0.3;
  const radius = a => R * (1 + waves.reduce((s, [n, ph, k]) => s + Math.sin(a * n + ph) * k, 0));
  const inCity = ([x, y]) => { const dx = (x - centre[0]) / stretch; const dy = y - centre[1]; return Math.hypot(dx, dy) < radius(Math.atan2(dy, dx)); };

  let sea = null;
  let river = null;
  let riverWidth = 0;
  if (water === 'sea') {
    const y = centre[1] + R * 0.55;
    const coast = wander([-500, y + (rand() - 0.5) * 300], [W + 500, y + (rand() - 0.5) * 300], 0.32, rand, 6);
    sea = [...coast, [W + 500, H + 900], [-500, H + 900]];
    river = wander([centre[0] + (rand() - 0.5) * 900, -400], [centre[0] + (rand() - 0.5) * 500, H + 100], 0.35, rand);
    riverWidth = style === 'village' ? 50 : 66;
  } else if (water === 'river') {
    const side = rand() < 0.5 ? -1 : 1;
    const x = centre[0] + side * R * (style === 'village' ? 0.1 : 0.42);
    river = wander([x + side * 450, -400], [x - side * 250, H + 400], 0.42, rand);
    riverWidth = style === 'village' ? 54 : 80;
  }
  if (river) river = smooth(river, 1);
  const wet = (pt, pad = 0) => Boolean(sea && inside(pt, sea)) || near(pt, river) < riverWidth / 2 + pad;

  // blocks: Voronoi cells, small in the middle and large outside
  const seeds = [];
  for (let i = 0; i < 9000 && seeds.length < 560; i += 1) {
    const p = [-200 + rand() * (W + 400), -200 + rand() * (H + 400)];
    const d = dist(p, centre) / R;
    const gap = K.cells * (1 + Math.min(1.5, d) * (K.spread - 1) * 0.6) * (d > 1.25 ? 1.8 : 1) * 1.5;
    if (seeds.every(q => dist(p, q) > gap)) seeds.push(p);
  }
  const cells = seeds.map((s, i) => {
    let poly = [[-300, -300], [W + 300, -300], [W + 300, H + 300], [-300, H + 300]].map(p => ({ p, l: -1 }));
    const others = seeds.map((o, j) => [j, o]).filter(([j]) => j !== i).sort((a, b) => dist(s, a[1]) - dist(s, b[1]));
    for (const [j, o] of others) {
      if (dist(s, o) / 2 > Math.max(...poly.map(v => dist(v.p, s)))) break;
      const n = [o[0] - s[0], o[1] - s[1]];
      poly = cut(poly, n, (n[0] * (o[0] + s[0]) + n[1] * (o[1] + s[1])) / 2, j);
    }
    const pts = poly.map(v => v.p);
    const c = mid(pts);
    return { i, poly, pts, c, town: inCity(c) && !(sea && inside(c, sea)) };
  });

  // street graph along the borders of the blocks; main roads are shortest ways in it
  const nodes = new Map();
  const key = p => `${Math.round(p[0])},${Math.round(p[1])}`;
  const node = p => { const k = key(p); if (!nodes.has(k)) nodes.set(k, { k, p, next: new Map() }); return nodes.get(k); };
  for (const cell of cells) {
    cell.poly.forEach((v, n) => {
      const a = node(v.p);
      const b = node(cell.poly[(n + 1) % cell.poly.length].p);
      if (a === b || v.l < 0 || (sea && (inside(a.p, sea) || inside(b.p, sea)))) return;
      const length = dist(a.p, b.p);
      a.next.set(b, length);
      b.next.set(a, length);
    });
  }
  const all = [...nodes.values()].filter(item => item.next.size);
  const closest = p => all.reduce((a, b) => (dist(a.p, p) < dist(b.p, p) ? a : b));
  const used = new Map(); // edge → width
  const edge = (a, b) => (a.k < b.k ? `${a.k}|${b.k}` : `${b.k}|${a.k}`);
  const way = (from, to) => {
    const best = new Map([[from, 0]]);
    const back = new Map();
    const open = new Set([from]);
    while (open.size) {
      let u = null;
      for (const item of open) if (!u || best.get(item) < best.get(u)) u = item;
      if (u === to) break;
      open.delete(u);
      for (const [v, length] of u.next) {
        // water is dear to cross, and a street already laid is cheap to follow
        const cost = best.get(u) + length * (near(mix(u.p, v.p, 0.5), river) < riverWidth ? 3 : 1) * (used.has(edge(u, v)) ? 0.7 : 1);
        if (cost < (best.get(v) ?? Infinity)) { best.set(v, cost); back.set(v, u); open.add(v); }
      }
    }
    const path = [to];
    while (back.has(path[0])) path.unshift(back.get(path[0]));
    return path;
  };
  const roads = [];
  const lay = (from, to, width) => {
    const path = way(from, to);
    // only the part that is new gets a name of its own
    let run = [];
    let longest = [];
    for (let k = 1; k < path.length; k += 1) {
      if (used.has(edge(path[k - 1], path[k]))) { run = []; continue; }
      if (!run.length) run = [path[k - 1].p];
      run.push(path[k].p);
      if (run.length > longest.length) longest = run;
    }
    for (let k = 1; k < path.length; k += 1) if (!used.has(edge(path[k - 1], path[k]))) used.set(edge(path[k - 1], path[k]), width);
    if (longest.length > 1) roads.push({ pts: smooth(path.map(item => item.p)), label: smooth(longest), width });
  };
  const heart = closest(centre);
  const turn = rand() * 6.3;
  const exits = style === 'village' ? 3 : 5;
  for (let g = 0; g < exits; g += 1) {
    const a = turn + (g * 6.283) / exits + (rand() - 0.5) * 0.5;
    lay(closest([centre[0] + Math.cos(a) * R * 2.2, centre[1] + Math.sin(a) * R * 1.8]), heart, style === 'village' ? 24 : 30);
  }
  for (let s = 0; s < (style === 'village' ? 1 : 4); s += 1) {
    const a = turn + s * 1.6 + 0.8;
    const b = a + 1.8 + rand();
    lay(closest([centre[0] + Math.cos(a) * R * 0.8, centre[1] + Math.sin(a) * R * 0.7]), closest([centre[0] + Math.cos(b) * R * 0.8, centre[1] + Math.sin(b) * R * 0.7]), 20);
  }

  // every block steps back from its borders: more from a main road, less from a lane
  const lane = style === 'modern' ? 8 : 5;
  for (const cell of cells) {
    let poly = cell.poly;
    cell.poly.forEach((v, n) => {
      const a = v.p;
      const b = cell.poly[(n + 1) % cell.poly.length].p;
      let nx = b[1] - a[1];
      let ny = a[0] - b[0];
      const length = Math.hypot(nx, ny);
      if (length < 0.5) return;
      nx /= length;
      ny /= length;
      if ((cell.c[0] - a[0]) * nx + (cell.c[1] - a[1]) * ny > 0) { nx = -nx; ny = -ny; }
      const wide = used.get(edge(node(a), node(b)));
      poly = cut(poly, [nx, ny], nx * a[0] + ny * a[1] - (wide ? wide / 2 + 4 : lane), v.l);
    });
    cell.block = poly.map(v => v.p);
    cell.road = cell.poly.some((v, n) => used.has(edge(node(v.p), node(cell.poly[(n + 1) % cell.poly.length].p))));
  }
  return { K, rand, centre, cells, roads, sea, river, riverWidth, wet, used, node, edge };
}

/** Split a block into houses. */
function parcels(block, size, rand, out = []) {
  if (block.length < 3) return out;
  if (area(block) < size * (0.6 + rand() * 0.9)) { out.push(block); return out; }
  let at = 0;
  let long = 0;
  block.forEach((p, i) => { const l = dist(p, block[(i + 1) % block.length]); if (l > long) { long = l; at = i; } });
  const a = block[at];
  const b = block[(at + 1) % block.length];
  const p = mix(a, b, 0.38 + rand() * 0.24);
  const n = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  const c = n[0] * p[0] + n[1] * p[1];
  const tagged = block.map(q => ({ p: q, l: 0 }));
  parcels(cut(tagged, n, c - 1, 0).map(v => v.p), size, rand, out);
  parcels(cut(tagged, [-n[0], -n[1]], -c - 1, 0).map(v => v.p), size, rand, out);
  return out;
}

const attrs = map => Object.entries(map).map(([key, value]) => `${key}="${value}"`).join(' ');
function pen() {
  const out = [];
  const path = (d, map) => out.push(`<path d="${d}" ${attrs(map)}/>`);
  const circle = (cx, cy, r, map) => out.push(`<circle cx="${n1(cx)}" cy="${n1(cy)}" r="${n1(r)}" ${attrs(map)}/>`);
  const tree = (x, y, r, rand) => {
    const [dark, light] = [['#4f7a35', '#6f9c47'], ['#3f6b3c', '#5b8c50'], ['#6d8a34', '#93ad48']][Math.floor(rand() * 3)];
    circle(x + r * 0.3, y + r * 0.4, r, { fill: '#1d2a1555' });
    circle(x, y, r, { fill: dark });
    circle(x - r * 0.2, y - r * 0.2, r * 0.55, { fill: light });
  };
  /** A house: shadow, roof, and one slope of it darker. */
  const house = (pts, [light, dark], tall) => {
    if (pts.length < 3) return;
    path(shape(pts.map(([x, y]) => [x + tall, y + tall])), { fill: '#1d1a1a45' });
    path(shape(pts), { fill: light, stroke: '#3b2b22aa', 'stroke-width': 1.2 });
    let long = 0;
    let a = pts[0];
    let b = pts[1];
    pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; const l = dist(p, q); if (l > long) { long = l; a = p; b = q; } });
    let nx = a[1] - b[1];
    let ny = b[0] - a[0];
    const length = Math.hypot(nx, ny) || 1;
    nx /= length;
    ny /= length;
    const c = mid(pts);
    const half = cut(pts.map(p => ({ p, l: 0 })), [nx, ny], nx * c[0] + ny * c[1], 0).map(v => v.p);
    if (half.length > 2) path(shape(half), { fill: dark });
  };
  return { out, path, circle, tree, house };
}

/** The special places: each takes a whole block and is drawn its own way. */
function special(look, ink, block, [x, y], style, rand) {
  const { path, circle, tree, house } = ink;
  const ground = (fill, extra = {}) => path(shape(block), { fill, ...extra });
  const rect = (dx, dy, w, h) => [[x + dx, y + dy], [x + dx + w, y + dy], [x + dx + w, y + dy + h], [x + dx, y + dy + h]];
  if (look === 'park') {
    ground('#8fb060', { stroke: '#5d7b3c', 'stroke-width': 3 });
    circle(x + 8, y - 6, 20, { fill: '#6fb0c4', stroke: '#d9cca4', 'stroke-width': 4 });
    for (const p of parcels(block, 420, rand)) { const m = mid(p); if (dist(m, [x, y]) > 32) tree(...m, 9 + rand() * 8, rand); }
  } else if (look === 'market') {
    ground('#e8dab6', { stroke: '#a8926a', 'stroke-width': 3 });
    for (const p of parcels(shrink(block, 0.82), 520, rand)) if (rand() < 0.75) path(shape(shrink(p, 0.6)), { fill: ['#c94f43', '#3f6f9a', '#d4a13c', '#4f8a46', '#f0ead8'][Math.floor(rand() * 5)], stroke: '#4a382a' });
    circle(x, y, 12, { fill: '#6fb0c4', stroke: '#8b8577', 'stroke-width': 6 });
  } else if (look === 'castle') {
    ground('#b3a88f', { stroke: '#6f6450', 'stroke-width': 10 });
    house(shrink(block, 0.52), ['#6b7391', '#4f5672'], 30);
    for (const p of shrink(block, 0.92)) { circle(p[0], p[1], 16, { fill: '#8a8272', stroke: '#4a4338', 'stroke-width': 3 }); circle(p[0] - 2, p[1] - 3, 9, { fill: '#5d6580' }); }
  } else if (look === 'church') {
    ground('#c9bc9a');
    house(rect(-42, -13, 84, 28), ['#8b8f99', '#6c707b'], 16);
    house(rect(-10, -36, 26, 72), ['#8b8f99', '#6c707b'], 16);
    house(rect(-58, -15, 24, 30), ['#4f5672', '#3d4360'], 34);
  } else if (look === 'station') {
    ground('#bcb4a0');
    for (let i = -2; i <= 2; i += 1) path(`M${n1(x - 60)} ${n1(y + i * 11 + 14)}h120`, { stroke: '#57535c', 'stroke-width': 3 });
    house(rect(-50, -40, 100, 32), ['#c7ccd4', '#9ca3ae'], 16);
  } else if (look === 'tower') {
    ground('#c9c3b4');
    house(shrink(block, 0.52), style === 'village' ? ['#a96a48', '#8a5235'] : ['#596074', '#40465a'], style === 'modern' ? 62 : 16);
  } else if (look === 'hospital') {
    ground('#d3cbb5');
    house(shrink(block, 0.68), ['#eef2ec', '#cfdad0'], 20);
    path(`M${n1(x - 6)} ${n1(y - 18)}h12v12h12v12h-12v12h-12v-12h-12v-12h12Z`, { fill: '#2f9d55' });
  } else if (look === 'bar') {
    ground('#cfc2a6');
    house(shrink(block, 0.62), ['#7a4a92', '#5a2f72'], 18);
    for (const p of shrink(block, 0.8)) circle(p[0], p[1], 5, { fill: '#ffb03a', stroke: '#7a2016', 'stroke-width': 2 });
  } else if (look === 'docks') {
    ground('#b8b0a0');
    for (const p of parcels(shrink(block, 0.9), 900, rand)) house(shrink(p, 0.8), rand() < 0.5 ? ['#8a8f95', '#6c7278'] : ['#a6785a', '#86593f'], 8);
  } else if (look === 'mill') {
    house(shrink(block, 0.45), ['#c9a45c', '#a98643'], 16);
    circle(x + 34, y, 22, { fill: 'none', stroke: '#5b4330', 'stroke-width': 7 });
    for (let i = 0; i < 4; i += 1) path(`M${n1(x + 34 - 22 * Math.cos(i * 0.79))} ${n1(y - 22 * Math.sin(i * 0.79))}l${n1(44 * Math.cos(i * 0.79))} ${n1(44 * Math.sin(i * 0.79))}`, { stroke: '#5b4330', 'stroke-width': 3 });
  } else if (look === 'hall') {
    ground('#cfc7b6');
    house(shrink(block, 0.72), ['#e9dfcc', '#cbbfa6'], 20);
  } else {
    ground('#d9cfb4', { stroke: '#8a7a50', 'stroke-width': 2 });
    house(shrink(block, 0.62), ['#c8694a', '#a94f36'], 16);
  }
}

/** Each place gets a block: by what its name says it is and where its card puts it, apart from the others. */
function choose(town, places) {
  const { K, centre, cells, wet, sea, river } = town;
  const streets = cells.filter(c => c.town && c.block.length > 2);
  const free = streets.filter(c => !wet(c.c, 50) && c.block.every(p => !wet(p, 8)));
  const taken = new Map();
  const spots = [];
  const byWater = c => Math.min(1, near(c.c, river) / 200, sea ? Math.abs(c.c[1] - centre[1] - K.R * 0.55) / 200 : 9);
  for (const place of places) {
    const look = lookOfPlace(place.name);
    let [share, water] = LIKES[look];
    if (place.zone === 'center') share = 0.12;
    else if (place.zone === 'edge') share = 0.95;
    if (place.water) water = true;
    const angle = DIR[place.dir] === undefined ? null : (DIR[place.dir] * Math.PI) / 180;
    const score = c => {
      const turn = angle === null ? 0 : Math.abs(((Math.atan2(c.c[1] - centre[1], c.c[0] - centre[0]) - angle + 9.425) % 6.283) - 3.1416);
      return Math.abs(dist(c.c, centre) / K.R - share) * 2 + turn * 0.9 + (water && (river || sea) ? byWater(c) * 3 : 0)
        + (spots.some(s => dist(s.c, c.c) < K.R * 0.3) ? 3 : 0) - (area(c.block) > 6000 ? 0.4 : 0);
    };
    const open = [free.filter(c => !taken.has(c) && area(c.block) > 3500), streets.filter(c => !taken.has(c))].find(list => list.length) ?? [];
    let best = null;
    let low = Infinity;
    for (const cell of open) { const value = score(cell); if (value < low) { low = value; best = cell; } }
    if (!best) break;
    taken.set(best, look);
    spots.push({ id: place.id, c: mid(best.block), cell: best });
  }
  return { taken, spots };
}

export function generateCity({ seed = 1, style = 'modern', water = '', roads: roadNames = [], districts = [], places = [] } = {}) {
  const look = Object.hasOwn(STYLES, style) ? style : 'modern';
  const wetness = Object.hasOwn(CITY_WATER, water) ? water : '';
  const town = layoutOf(look, wetness, Math.round(Number(seed)) || 1);
  const { K, rand, centre, cells, roads, sea, river, riverWidth, wet, used, node, edge } = town;
  const { W, H, R } = K;
  const ink = pen();
  const { path, circle, tree, house } = ink;
  const townCells = cells.filter(c => c.town && c.block.length > 2);
  const { taken, spots } = choose(town, places);
  path(`M0 0H${W}V${H}H0Z`, { fill: K.land });

  // fields and groves around
  const FIELDS = ['#c9b866', '#d9c97f', '#a7b95e', '#bfa45c', '#8fab58'];
  for (const c of cells) {
    if (c.town || c.block.length < 3 || (sea && inside(c.c, sea))) continue;
    const d = dist(c.c, centre) / R;
    const pick = rand();
    if (look === 'modern' && d < 1.5) {
      for (const p of parcels(shrink(c.block, 0.9), 2600, rand)) {
        if (rand() < 0.45 && !wet(mid(p), 14)) house(shrink(p, 0.6), K.roofs[Math.floor(rand() * K.roofs.length)], 5);
        else if (rand() < 0.5) tree(...mid(p), 14, rand);
      }
    } else if (pick < 0.55 && d < 1.8) {
      path(shape(c.block), { fill: FIELDS[Math.floor(rand() * FIELDS.length)], stroke: '#7d8a46', 'stroke-width': 3 });
      const a = rand() * 3.14;
      const n = [Math.cos(a), Math.sin(a)];
      const mc = n[0] * c.c[0] + n[1] * c.c[1];
      for (let s = -90; s <= 90; s += 13) {
        const seg = cut(cut(c.block.map(p => ({ p, l: 0 })), n, mc + s + 2, 0), [-n[0], -n[1]], -(mc + s - 2), 0).map(v => v.p);
        if (seg.length > 2) path(shape(seg), { fill: '#00000014' });
      }
    } else {
      for (let i = 0; i < 22; i += 1) { const p = mix(c.c, c.block[Math.floor(rand() * c.block.length)], rand()); if (!wet(p, 14)) tree(...p, 12 + rand() * 12, rand); }
    }
  }
  // the town itself: paving under it, then blocks
  if (look !== 'village') for (const c of townCells) path(shape(c.pts), { fill: K.base, stroke: K.base, 'stroke-width': 3 });
  for (const c of townCells) {
    if (taken.has(c)) { special(taken.get(c), ink, c.block, mid(c.block), look, rand); continue; }
    if (look === 'village') {
      if (!c.road && rand() < 0.5) {
        for (let i = 0; i < 9; i += 1) { const p = mix(c.c, c.block[Math.floor(rand() * c.block.length)], rand()); if (!wet(p, 14)) tree(...p, 9 + rand() * 9, rand); }
        continue;
      }
      path(shape(shrink(c.block, 0.94)), { fill: rand() < 0.5 ? '#b7c985' : '#a9bd72', stroke: '#8a7a50', 'stroke-width': 2, 'stroke-dasharray': '7 4' });
      for (const p of parcels(c.block, K.house, rand)) {
        const m = mid(p);
        if (wet(m, 30)) continue;
        if (rand() < 0.42) house(shrink(p, 0.55), K.roofs[Math.floor(rand() * K.roofs.length)], 8);
        else if (rand() < 0.5) tree(...m, 10 + rand() * 7, rand);
      }
      continue;
    }
    path(shape(c.block), { fill: K.lot });
    const d = dist(c.c, centre) / R;
    if (rand() < (look === 'modern' ? 0.05 : 0.03)) { special('park', ink, c.block, mid(c.block), look, rand); continue; }
    for (const p of parcels(c.block, K.house * (look === 'modern' && d < 0.3 ? 2 : 1), rand)) {
      const m = mid(p);
      if (wet(m, 22) || area(p) < 120) continue;
      if (p.every(q => near(q, [...c.block, c.block[0]]) > 6)) { tree(...m, 9 + rand() * 6, rand); continue; }
      house(shrink(p, 0.9), K.roofs[Math.floor(rand() * K.roofs.length)], look === 'modern' && d < 0.3 ? 14 + rand() * 26 : 5 + rand() * 5);
    }
  }
  // water over the blocks
  if (river) {
    path(line(river), { fill: 'none', stroke: '#d5c496', 'stroke-width': riverWidth + 22, 'stroke-linejoin': 'round' });
    path(line(river), { fill: 'none', stroke: '#5f9fb8', 'stroke-width': riverWidth, 'stroke-linejoin': 'round' });
  }
  if (sea) {
    path(shape(sea), { fill: '#4f8ea9', stroke: '#d7c89f', 'stroke-width': 18, 'stroke-linejoin': 'round' });
    const coast = sea.slice(0, -2);
    for (let i = 4; i < coast.length - 4; i += 3) {
      const [x, y] = coast[i];
      if (Math.abs(x - centre[0]) > R || rand() < 0.35) continue;
      path(`M${n1(x)} ${n1(y - 6)}h20v${n1(70 + rand() * 60)}h-20Z`, { fill: '#8d6a46', stroke: '#4d3822', 'stroke-width': 2 });
      if (rand() < 0.5) path(`M${n1(x + 30)} ${n1(y + 45)}q17 -28 34 0v70q-17 13 -34 0Z`, { fill: ['#b5533c', '#e8e1cd', '#d4a13c'][Math.floor(rand() * 3)], stroke: '#27343c', 'stroke-width': 3 });
    }
    for (let i = 0; i < 18; i += 1) { const p = [rand() * W, centre[1] + R * 0.8 + rand() * 500]; if (inside(p, sea)) path(`M${n1(p[0])} ${n1(p[1])}q16 -9 32 0t32 0`, { fill: 'none', stroke: '#b9dbe6', 'stroke-width': 3 }); }
  }
  // main roads over everything, so they cross the river as bridges
  for (const [extra, color] of [[7, '#8b7a5c'], [0, look === 'village' ? '#dcc99c' : '#f3ead3']]) {
    for (const road of roads) path(line(road.pts), { fill: 'none', stroke: color, 'stroke-width': road.width - 4 + extra, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
  }
  // the town wall with its towers and gates
  if (look === 'medieval') {
    const has = new Map(cells.map(c => [c.i, c.town]));
    const towers = new Map();
    for (const c of townCells) {
      c.poly.forEach((v, n) => {
        if (v.l < 0 || has.get(v.l)) return;
        const a = v.p;
        const b = c.poly[(n + 1) % c.poly.length].p;
        if (wet(mix(a, b, 0.5), 4)) return;
        if (!used.has(edge(node(a), node(b)))) {
          path(line([a, b]), { stroke: '#4e4639', 'stroke-width': 17, 'stroke-linecap': 'round', fill: 'none' });
          path(line([a, b]), { stroke: '#b9ae96', 'stroke-width': 10, 'stroke-linecap': 'round', fill: 'none' });
        }
        for (const p of [a, b]) towers.set(`${Math.round(p[0])},${Math.round(p[1])}`, p);
      });
    }
    for (const [x, y] of towers.values()) {
      if (roads.some(road => near([x, y], road.pts) < road.width * 0.7)) continue;
      circle(x, y, 13, { fill: '#9d9380', stroke: '#4e4639', 'stroke-width': 3 });
      circle(x - 2, y - 2, 6, { fill: '#a9523b' });
    }
  }

  const width = W * SHARP;
  const height = H * SHARP;
  const at = ([x, y]) => [Math.round(Math.min(W, Math.max(0, x)) * SHARP), Math.round(Math.min(H, Math.max(0, y)) * SHARP)];
  const onSheet = ([x, y]) => x >= 0 && x <= W && y >= 0 && y <= H;
  const names = roadNames.length ? roadNames : FALLBACK_ROADS;
  const labels = [
    ...districts.slice(0, 6).map((name, i, list) => {
      const a = -2.4 + (i * 6.283) / list.length;
      let point = null;
      for (const r of [0.66, 0.5, 0.85]) { point = [centre[0] + Math.cos(a) * R * r * 1.15, centre[1] + Math.sin(a) * R * r * 0.9]; if (!(sea && inside(point, sea))) break; }
      return { t: String(name), k: 'district', p: [at(point)] };
    }),
    ...roads.slice(0, names.length).map((road, i) => ({ t: String(names[i]), k: 'street', p: road.label.filter(onSheet).map(at) })).filter(item => item.p.length > 1),
  ];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${W} ${H}">${ink.out.join('')}</svg>`;
  return { svg, width, height, metres: K.metres / SHARP, labels, spots: spots.map(spot => { const [x, y] = at(spot.c); return { id: spot.id, x, y }; }) };
}
