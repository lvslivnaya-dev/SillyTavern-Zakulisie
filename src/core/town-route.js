/**
 * The way between two places of one map: along its streets (the named ones, the roads of a drawn town, the roads drawn between
 * places), what the streets are called and which places the walkers go past. Pure: no DOM, no SillyTavern.
 */
import { townLayout } from './town-plan.js';

/** metres a minute */
export const PACE = Object.freeze({ walk: 67, drive: 500 });
const STEP = 8; // points of the picture between two points of a street
const JOIN = 10; // streets closer than this meet
const PASS = 42; // a place this close to the way is gone past

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** The lines one can go along: [{ points, name, drive }], the named first. */
export function mapLines(data, map) {
  const lines = (map.streets ?? []).filter(street => street.kind !== 'quarter').map(street => ({ points: street.points, name: street.name, drive: street.kind !== 'foot' }));
  for (const edge of data?.edges ?? []) if (edge.path?.mapId === map.id && edge.kind !== 'sea') lines.push({ points: edge.path.points, name: '', drive: edge.kind !== 'foot' });
  if (map.town) {
    const layout = townLayout(map.town);
    const circle = c => Array.from({ length: 25 }, (unused, i) => ({ x: c.x + Math.cos((i / 24) * 6.2832) * c.r, y: c.y + Math.sin((i / 24) * 6.2832) * c.r }));
    for (const points of [...layout.roads.map(road => road.line), ...layout.rings, ...layout.lanes, ...layout.circles.map(circle)]) lines.push({ points, name: '', drive: true });
  }
  return lines.filter(line => line.points?.length > 1);
}

function network(lines) {
  const nodes = [];
  const links = [];
  const cells = new Map();
  const node = p => {
    const cx = Math.floor(p.x / JOIN);
    const cy = Math.floor(p.y / JOIN);
    for (let x = cx - 1; x <= cx + 1; x += 1) for (let y = cy - 1; y <= cy + 1; y += 1) for (const id of cells.get(`${x},${y}`) ?? []) if (dist(nodes[id], p) < JOIN * 0.8) return id;
    const id = nodes.push({ x: p.x, y: p.y }) - 1;
    links.push(new Map());
    (cells.get(`${cx},${cy}`) ?? cells.set(`${cx},${cy}`, []).get(`${cx},${cy}`)).push(id);
    return id;
  };
  const link = (a, b, name) => {
    if (a === b) return;
    for (const [from, to] of [[a, b], [b, a]]) {
      const old = links[from].get(to);
      // a named street wins over an unnamed line on the same spot
      if (!old || (!old.name && name)) links[from].set(to, { length: dist(nodes[a], nodes[b]), name });
    }
  };
  for (const line of lines) {
    let last = null;
    for (let i = 1; i < line.points.length; i += 1) {
      const a = line.points[i - 1];
      const b = line.points[i];
      const steps = Math.max(1, Math.ceil(dist(a, b) / STEP));
      for (let k = i === 1 ? 0 : 1; k <= steps; k += 1) {
        const id = node({ x: a.x + ((b.x - a.x) * k) / steps, y: a.y + ((b.y - a.y) * k) / steps });
        if (last !== null) link(last, id, line.name);
        last = id;
      }
    }
  }
  return { nodes, links };
}

/** The shortest way from a point to a point: along the lines, with short cuts from the places to the nearest streets. */
function shortest(lines, from, to) {
  const { nodes, links } = network(lines);
  const ends = [from, to].map(p => {
    const near = nodes.map((q, id) => ({ id, d: dist(p, q) })).sort((a, b) => a.d - b.d).slice(0, 5);
    const id = nodes.push({ x: p.x, y: p.y }) - 1;
    links.push(new Map());
    // across the yards: possible, but a street is better
    for (const item of near) for (const [a, b] of [[id, item.id], [item.id, id]]) links[a].set(b, { length: item.d, cost: item.d * 1.6, name: '' });
    return id;
  });
  const [start, goal] = ends;
  const straight = dist(from, to);
  // straight across: next door it is the way; farther off only when no street leads there
  links[start].set(goal, { length: straight, cost: straight * (straight < 60 ? 1.2 : 5), name: '' });
  const cost = new Array(nodes.length).fill(Infinity);
  const via = new Array(nodes.length).fill(-1);
  const done = new Array(nodes.length).fill(false);
  cost[start] = 0;
  for (;;) {
    let at = -1;
    for (let i = 0; i < nodes.length; i += 1) if (!done[i] && cost[i] < Infinity && (at < 0 || cost[i] < cost[at])) at = i;
    if (at < 0 || at === goal) break;
    done[at] = true;
    for (const [next, edge] of links[at]) {
      const total = cost[at] + (edge.cost ?? edge.length);
      if (total < cost[next]) { cost[next] = total; via[next] = at; }
    }
  }
  const path = [goal];
  while (path[0] !== start && via[path[0]] >= 0) path.unshift(via[path[0]]);
  const parts = path.slice(1).map((id, i) => links[path[i]].get(id));
  return { points: path.map(id => nodes[id]), parts };
}

/** Where along a way a point is gone past: { gap, along, side }. */
function passing(points, p) {
  let best = { gap: Infinity, along: 0, side: '' };
  let run = 0;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    const length = dist(a, b);
    const t = length ? Math.min(1, Math.max(0, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (length * length))) : 0;
    const gap = Math.hypot(p.x - a.x - (b.x - a.x) * t, p.y - a.y - (b.y - a.y) * t);
    // the heading is taken over a longer stretch, so that a bend of two points does not turn the sides over
    const back = points[Math.max(0, i - 3)];
    const ahead = points[Math.min(points.length - 1, i + 2)];
    if (gap < best.gap) best = { gap, along: run + length * t, side: (ahead.x - back.x) * (p.y - a.y) - (ahead.y - back.y) * (p.x - a.x) > 0 ? 'справа' : 'слева' };
    run += length;
  }
  return best;
}

/**
 * The way on a map between the pins of two records. names: { [entryId]: name } of the places that may be spoken of.
 * → { ok, fromId, toId, points, metres (null: the map has no distances), minutes, mode, streets: [name], passes: [{ entryId, name, side, metres, minutes }] }
 */
export function routeOnMap(data, map, fromId, toId, { mode = 'walk', names = null } = {}) {
  const from = map?.pins.find(pin => pin.entryId === fromId);
  const to = map?.pins.find(pin => pin.entryId === toId);
  if (!from || !to || from === to) return { ok: false, reason: 'Выберите два разных места с булавками на этой карте.' };
  const lines = mapLines(data, map).filter(line => mode !== 'drive' || line.drive);
  const { points, parts } = shortest(lines, from, to);
  const length = parts.reduce((sum, part) => sum + part.length, 0);
  const scale = map.kmPerPx > 0 ? map.kmPerPx * 1000 : 0;
  const metresOf = px => (scale ? Math.round((px * scale) / 10) * 10 : null);
  const minutesOf = px => (scale ? Math.max(1, Math.round((px * scale) / PACE[mode])) : null);
  // the streets in their order; a few steps of one are a crossing, not a way along it
  const runs = [];
  for (const part of parts) {
    if (!part.name) continue;
    if (runs.at(-1)?.name === part.name) runs.at(-1).length += part.length; else runs.push({ name: part.name, length: part.length });
  }
  const streets = runs.filter(run => run.length >= 25).map(run => run.name).filter((name, i, all) => name !== all[i - 1]);
  const known = names ?? Object.fromEntries((data?.entries ?? []).map(entry => [entry.id, entry.name]));
  const passes = map.pins.filter(pin => pin !== from && pin !== to && known[pin.entryId])
    .map(pin => ({ pin, ...passing(points, pin) }))
    .filter(item => item.gap <= PASS && dist(item.pin, from) > 18 && dist(item.pin, to) > 18)
    .sort((a, b) => a.along - b.along)
    .map(item => ({ entryId: item.pin.entryId, name: known[item.pin.entryId], side: item.side, along: item.along, metres: metresOf(item.along), minutes: minutesOf(item.along) }));
  return { ok: true, fromId, toId, mode, points, length, metres: metresOf(length), minutes: minutesOf(length), streets, passes };
}

const far = metres => (metres < 1000 ? `${metres} м` : `${String(Math.round(metres / 100) / 10).replace('.', ',')} км`);
const quoted = name => `«${name}»`;

const WIND_NAMES = ['север', 'северо-восток', 'восток', 'юго-восток', 'юг', 'юго-запад', 'запад', 'северо-запад'];
/** The side of the world a step from a to b goes to; the picture is north up, y grows downwards. */
export const windOf = (a, b) => WIND_NAMES[Math.round((((Math.atan2(b.x - a.x, -(b.y - a.y)) * 180) / Math.PI) % 360 + 360) % 360 / 45) % 8];

/** The way as a few stretches by the sides of the world: [{ wind, length }]; short bends are taken into the stretch they lie in. */
export function courseOf(points) {
  if (!Array.isArray(points) || points.length < 2) return [];
  const steps = [];
  for (let i = 1; i < points.length; i += 1) {
    const length = dist(points[i - 1], points[i]);
    if (length > 0.5) steps.push({ wind: windOf(points[i - 1], points[i]), length });
  }
  const total = steps.reduce((sum, step) => sum + step.length, 0);
  const merge = list => list.reduce((out, step) => { if (out.at(-1)?.wind === step.wind) out.at(-1).length += step.length; else out.push({ ...step }); return out; }, []);
  let stretches = merge(steps);
  // a stretch under a tenth of the way is only a bend: it goes into the longer neighbour
  while (stretches.length > 1) {
    const small = stretches.findIndex(item => item.length < total * 0.1);
    if (small < 0) break;
    const neighbour = small === 0 ? 1 : small === stretches.length - 1 ? small - 1 : (stretches[small - 1].length >= stretches[small + 1].length ? small - 1 : small + 1);
    stretches[neighbour].length += stretches[small].length;
    stretches = merge(stretches.filter((item, i) => i !== small));
  }
  return stretches;
}

/** The way in words, for the person and the model. */
export function routeWords(route, fromName, toName, modeName = '') {
  if (!route?.ok) return '';
  const head = `${modeName ? `Путь (${modeName.toLowerCase()})` : route.mode === 'drive' ? 'Дорога на машине' : 'Путь пешком'} от ${quoted(fromName)} до ${quoted(toName)}${route.metres !== null ? `: около ${far(route.metres)}, ${route.minutes} мин` : ''}.`;
  const streets = route.streets.length ? ` По улицам: ${route.streets.map(quoted).join(', затем ')}.` : '';
  const passes = route.passes.length
    ? ` По дороге мимо, по порядку: ${route.passes.map(item => `${quoted(item.name)} (${item.side}${item.metres !== null ? `, через ${far(item.metres)}` : ''})`).join('; ')}.`
    : ' Мимо других отмеченных мест этот путь не проходит.';
  const course = courseOf(route.points);
  const sides = course.length ? ` Куда идти: ${course.map((item, i) => `${i ? 'затем ' : ''}на ${item.wind}`).join(', ')}.` : '';
  return `${head}${streets}${passes}${sides}`;
}

/* ---------------------------------------------------------------- a trip along a map */

/** The point of a way at `along` from its start, and the number of the point before it. */
export function pointOn(points, along) {
  let run = 0;
  for (let i = 1; i < points.length; i += 1) {
    const length = dist(points[i - 1], points[i]);
    if (run + length >= along && length) {
      const t = Math.max(0, along - run) / length;
      return { x: points[i - 1].x + (points[i].x - points[i - 1].x) * t, y: points[i - 1].y + (points[i].y - points[i - 1].y) * t, index: i - 1 };
    }
    run += length;
  }
  return { ...points.at(-1), index: points.length - 1 };
}
const piece = (points, from, to) => {
  const a = pointOn(points, from);
  const b = pointOn(points, to);
  return [{ x: a.x, y: a.y }, ...points.slice(a.index + 1, b.index + 1), { x: b.x, y: b.y }];
};

/** How a way of moving takes the streets of a map: 'walk' (every street), 'drive' (not the footways), '' (it cannot go there). */
export const mapPace = mode => (mode?.kinds?.includes('foot') ? 'walk' : mode?.kinds?.some(kind => kind === 'road' || kind === 'drive') ? 'drive' : '');

/**
 * The way of a trip on its map as stretches from stop to stop, where the stops are the ends and every place gone past.
 * trip: { mapId, fromId, viaId?, toId }, mode: the way of moving. → { ok, legs, km, streets } or { ok: false, reason }
 */
export function mapTripRoute(data, trip, mode, names = null) {
  const map = (data.maps ?? []).find(item => item.id === trip.mapId);
  if (!map) return { ok: false, reason: 'Карта этого пути удалена.' };
  const pace = mapPace(mode);
  if (!pace) return { ok: false, reason: 'По улицам карты так не добраться: выберите другой способ.' };
  if (!(map.kmPerPx > 0)) return { ok: false, reason: 'На этой карте не заданы расстояния (правая кнопка на карте: «Задать масштаб по двум точкам», или вкладка «Расстояния»).' };
  const stops = [trip.fromId, trip.viaId, trip.toId].filter(Boolean);
  const used = new Set(stops);
  const legs = [];
  const streets = [];
  for (let part = 1; part < stops.length; part += 1) {
    const found = routeOnMap(data, map, stops[part - 1], stops[part], { mode: pace, names });
    if (!found.ok) return { ok: false, reason: found.reason };
    const nodes = [{ id: stops[part - 1], along: 0 }];
    for (const item of found.passes) if (!used.has(item.entryId)) { used.add(item.entryId); nodes.push({ id: item.entryId, along: item.along, side: item.side }); }
    nodes.push({ id: stops[part], along: found.length });
    for (let i = 1; i < nodes.length; i += 1) {
      legs.push({ edgeId: `map:${legs.length}`, fromId: nodes[i - 1].id, toId: nodes[i].id, km: Math.max(0.001, (nodes[i].along - nodes[i - 1].along) * map.kmPerPx), kind: 'road', mult: 1, hazards: [], side: nodes[i].side ?? '', points: piece(found.points, nodes[i - 1].along, nodes[i].along) });
    }
    for (const name of found.streets) if (streets.at(-1) !== name) streets.push(name);
  }
  return { ok: true, legs, km: legs.reduce((sum, leg) => sum + leg.km, 0), streets };
}

/** What is around the party at a point of a stretch: { point, street, near: [{ entryId, name, side }] }. */
export function surroundings(data, tripMapId, leg, fraction, names) {
  const map = data.maps.find(item => item.id === tripMapId);
  const length = leg.points.slice(1).reduce((sum, p, i) => sum + dist(leg.points[i], p), 0);
  const point = pointOn(leg.points, length * fraction);
  const street = (map.streets ?? []).filter(item => item.kind !== 'quarter').map(item => ({ item, gap: passing(item.points, point).gap })).sort((a, b) => a.gap - b.gap)[0];
  const back = leg.points[Math.max(0, point.index - 2)];
  const ahead = leg.points[Math.min(leg.points.length - 1, point.index + 3)];
  const near = map.pins.filter(pin => names[pin.entryId] && dist(pin, point) <= PASS + 12)
    .sort((a, b) => dist(a, point) - dist(b, point)).slice(0, 4)
    .map(pin => ({ entryId: pin.entryId, name: names[pin.entryId], side: dist(pin, point) < 14 ? '' : (ahead.x - back.x) * (pin.y - point.y) - (ahead.y - back.y) * (pin.x - point.x) > 0 ? 'справа' : 'слева' }));
  return { point: { x: point.x, y: point.y }, street: street && street.gap < 22 ? street.item.name : '', near };
}
