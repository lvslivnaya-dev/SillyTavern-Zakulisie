/**
 * «Планировка из карты»: the text of how the rooms of a flat or a house stand, made from the pins of a plan (a screenshot from Dungeondraft, the Sims,
 * any picture) with a scale. The model gets facts instead of guesses: «the bathroom is 12 m north of the entrance and is the farthest room».
 * Pure: no DOM, no SillyTavern.
 *
 * A room is a point (a pin) or, for a long one (a corridor), a segment (two ends: x, y and x2, y2). For a long room the text also says where it goes and what
 * stands at each of its ends and on which side («Ванная: у дальнего конца коридора, справа, если идти от входа»).
 *
 * The text goes into one section of the place card («Планировка (из карты)», rule «когда это место сцены»); a new run replaces only that section,
 * every other section of the card is left as it is.
 */
import { makeEntrySection, updateEntry } from './worlds.js';

export const LAYOUT_TITLE = 'Планировка (из карты)';
/** What the top of the picture points at. */
export const TOP_DIRECTIONS = Object.freeze({ north: 'север', east: 'восток', south: 'юг', west: 'запад' });
const TOP_ANGLE = Object.freeze({ north: 0, east: 90, south: 180, west: 270 });
/** 8 winds, clockwise from the north: the noun and «к …» (towards). */
const WINDS = Object.freeze([
  ['север', 'к северу'], ['северо-восток', 'к северо-востоку'], ['восток', 'к востоку'], ['юго-восток', 'к юго-востоку'],
  ['юг', 'к югу'], ['юго-запад', 'к юго-западу'], ['запад', 'к западу'], ['северо-запад', 'к северо-западу'],
]);
/** A name that says «this is the way in» (the guess for where to count from). */
const ENTRANCE = /вход|прихож|холл|тамбур|лестниц|подъезд/i;
const ENTRANCE_FALLBACK = /коридор/i;
/** Closer than this (metres) two rooms are «next to each other, in one place». */
const SAME_PLACE_M = 0.6;

/** The pinned cards inside `containerId` (any depth) on the map: [{ entry, x, y, x2?, y2? }] (x2, y2: the other end of a long room). */
export function roomsOnMap(data, mapId, containerId) {
  const map = data.maps.find(item => item.id === mapId);
  if (!map) return [];
  const byId = new Map(data.entries.map(entry => [entry.id, entry]));
  const inside = id => {
    const seen = new Set();
    for (let cursor = byId.get(id)?.parentId; cursor && !seen.has(cursor); cursor = byId.get(cursor)?.parentId) {
      if (cursor === containerId) return true;
      seen.add(cursor);
    }
    return false;
  };
  return map.pins.filter(pin => byId.has(pin.entryId) && inside(pin.entryId))
    .map(pin => ({ entry: byId.get(pin.entryId), x: pin.x, y: pin.y, ...(Number.isFinite(pin.x2) && Number.isFinite(pin.y2) ? { x2: pin.x2, y2: pin.y2 } : {}) }));
}

/** Lands and settlements: what lies inside them is not a plan of rooms. */
const GEOGRAPHY = Object.freeze(['continent', 'country', 'region', 'city', 'village']);

/** Containers worth offering: cards (not lands and settlements) that have at least two pinned cards inside on this map. */
export function containersOnMap(data, mapId) {
  const map = data.maps.find(item => item.id === mapId);
  if (!map) return [];
  const byId = new Map(data.entries.map(entry => [entry.id, entry]));
  const counts = new Map();
  for (const pin of map.pins) {
    const seen = new Set();
    for (let cursor = byId.get(pin.entryId)?.parentId; cursor && !seen.has(cursor); cursor = byId.get(cursor)?.parentId) {
      seen.add(cursor);
      counts.set(cursor, (counts.get(cursor) ?? 0) + 1);
    }
  }
  return [...counts].filter(([, count]) => count >= 2).map(([id]) => byId.get(id)).filter(entry => entry && !GEOGRAPHY.includes(entry.type)).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
}

/** Which way (compass) one point lies from another, given what the top of the picture points at. y grows downwards. */
export function windFrom(a, b, top = 'north') {
  const bearing = (Math.atan2(b.x - a.x, -(b.y - a.y)) * 180) / Math.PI; // clockwise from the top
  const compass = (((bearing + (TOP_ANGLE[top] ?? 0)) % 360) + 360) % 360;
  return WINDS[Math.round(compass / 45) % 8];
}

/** «3 м» / «12 м» / «3,5 м». */
export function formatMeters(meters) {
  const value = meters < 10 ? Math.round(meters * 2) / 2 : Math.round(meters);
  return `${String(value).replace('.', ',')} м`;
}

/* ---------------------------------------------------------------- geometry of rooms */

const isLong = room => room.x2 !== undefined;
const centerOf = room => (isLong(room) ? { x: (room.x + room.x2) / 2, y: (room.y + room.y2) / 2 } : { x: room.x, y: room.y });
const ends = room => (isLong(room) ? [{ x: room.x, y: room.y }, { x: room.x2, y: room.y2 }] : [{ x: room.x, y: room.y }]);

/** The point of the segment a–b nearest to p, with its place t along it (0 at a, 1 at b). */
function nearestOnSegment(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length2 = dx * dx + dy * dy;
  const t = length2 ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length2)) : 0;
  return { x: a.x + dx * t, y: a.y + dy * t, t };
}

const cross2 = (a, b, c, d) => (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x);
function segmentsCross(a, b, c, d) {
  const d1 = cross2(c, d, c, a);
  const d2 = cross2(c, d, c, b);
  const d3 = cross2(a, b, a, c);
  const d4 = cross2(a, b, a, d);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

/** The shortest distance between two rooms in pixels (a point or a segment each). */
function gap(a, b) {
  const ea = ends(a);
  const eb = ends(b);
  if (ea.length === 2 && eb.length === 2 && segmentsCross(ea[0], ea[1], eb[0], eb[1])) return 0;
  let best = Infinity;
  const consider = (p, room) => {
    const e = ends(room);
    const q = e.length === 2 ? nearestOnSegment(p, e[0], e[1]) : e[0];
    best = Math.min(best, Math.hypot(p.x - q.x, p.y - q.y));
  };
  for (const p of ea) consider(p, b);
  for (const p of eb) consider(p, a);
  return best;
}

/* ---------------------------------------------------------------- the text */

/**
 * The layout as text. options: fromId (the room to count from: the entrance), top ('north'|'east'|'south'|'west': what the top of the picture points at).
 * → { ok, reason, text, rooms: [{ id, name, meters?, wind?, farthest?, long?, nearest: [{ name, meters }] }], entry }
 */
export function layoutFromMap(data, mapId, containerId, { fromId = '', top = 'north' } = {}) {
  const map = data.maps.find(item => item.id === mapId);
  const container = data.entries.find(entry => entry.id === containerId);
  if (!map || !container) return { ok: false, reason: 'Выберите карту и запись, у которой считать планировку.' };
  const rooms = roomsOnMap(data, mapId, containerId);
  if (rooms.length < 2) return { ok: false, reason: `Внутри «${container.name}» на этой карте булавок меньше двух: поставьте булавки на комнаты (записи внутри «${container.name}»).` };
  const scale = map.kmPerPx > 0 ? map.kmPerPx * 1000 : 0; // metres per pixel
  const meters = px => (scale ? px * scale : null);
  const entrance = rooms.find(room => room.entry.id === fromId) ?? rooms.find(room => ENTRANCE.test(room.entry.name)) ?? rooms.find(room => ENTRANCE_FALLBACK.test(room.entry.name)) ?? null;
  const others = entrance ? rooms.filter(room => room !== entrance) : rooms;

  const rows = rooms.map(room => {
    const near = rooms.filter(other => other !== room)
      .map(other => ({ name: other.entry.name, px: gap(room, other) })).sort((a, b) => a.px - b.px).slice(0, 3);
    const row = { room, id: room.entry.id, name: room.entry.name, nearest: near.map(item => ({ name: item.name, meters: meters(item.px) })) };
    if (entrance && room !== entrance) {
      row.px = gap(entrance, room);
      row.meters = meters(row.px);
      row.wind = windFrom(centerOf(entrance), centerOf(room), top);
    }
    return row;
  });
  const farthest = entrance && others.length >= 2 ? rows.filter(row => row.px != null).sort((a, b) => b.px - a.px)[0] : null;
  const closest = entrance && others.length >= 2 ? rows.filter(row => row.px != null).sort((a, b) => a.px - b.px)[0] : null;
  if (farthest) farthest.farthest = true;
  if (closest && closest !== farthest) closest.closest = true;
  const ordered = entrance ? [...rows.filter(row => row.room === entrance), ...rows.filter(row => row.room !== entrance).sort((a, b) => a.px - b.px)] : rows.sort((a, b) => a.name.localeCompare(b.name, 'ru'));

  // long rooms: which end is the near one (to the entrance), where it goes, what stands at each end
  const longs = rooms.filter(isLong).map(room => {
    const [a, b] = ends(room);
    const from = entrance ? centerOf(entrance) : a;
    const near = Math.hypot(a.x - from.x, a.y - from.y) <= Math.hypot(b.x - from.x, b.y - from.y) ? [a, b] : [b, a];
    return { room, near: near[0], far: near[1], lengthPx: Math.hypot(b.x - a.x, b.y - a.y) };
  });
  const endNames = entrance ? { near: 'ближнего к входу конца', far: 'дальнего конца' } : { near: 'начала', far: 'конца' };
  const reach = long => long.lengthPx * 0.5;

  const lines = [`Планировка «${container.name}» по плану (${TOP_DIRECTIONS[top] ?? 'север'} — вверху плана${scale ? '; расстояния по прямой' : '; масштаб не задан, расстояний нет'}).`];
  if (entrance) lines.push(`Вход: ${entrance.entry.name}.`);
  for (const row of ordered) {
    const bits = [];
    if (entrance && row.room === entrance) bits.push('вход, отсюда считаются остальные');
    else if (entrance) { // with no entrance there is nothing to count from: only the neighbours are said
      if (row.meters != null && row.meters < SAME_PLACE_M) bits.push(`совсем рядом со входом (${entrance.entry.name})`);
      else bits.push(`${row.meters != null ? `${formatMeters(row.meters)} ` : ''}${row.wind[1]} от входа`);
      if (row.farthest) bits.push('самая дальняя от входа');
      if (row.closest) bits.push('самая близкая ко входу');
    }
    const long = longs.find(item => item.room === row.room);
    if (long) {
      const goes = windFrom(long.near, long.far, top)[0];
      const size = meters(long.lengthPx);
      bits.push(`вытянутая${size != null ? `, длиной ${formatMeters(size)}` : ''}, идёт на ${goes}${entrance ? ' от входа' : ''}`);
      for (const [which, point] of [['near', long.near], ['far', long.far]]) {
        const neighbours = rooms.filter(other => other !== row.room)
          .map(other => ({ other, px: gap({ x: point.x, y: point.y }, other) })).filter(item => item.px <= reach(long)).sort((a, b) => a.px - b.px).slice(0, 2);
        if (neighbours.length) bits.push(`у ${endNames[which]}: ${neighbours.map(({ other, px }) => (meters(px) != null ? `${other.entry.name} (${formatMeters(meters(px))})` : other.entry.name)).join(', ')}`);
      }
    } else if (row.room !== entrance) {
      // standing by a long room: at which end and on which side (walking from the near end to the far one)
      const here = centerOf(row.room);
      const best = longs.filter(item => item.room !== row.room)
        .map(item => ({ item, at: nearestOnSegment(here, item.near, item.far) }))
        .map(found => ({ ...found, px: Math.hypot(here.x - found.at.x, here.y - found.at.y) }))
        .filter(found => found.px <= reach(found.item)).sort((a, b) => a.px - b.px)[0];
      if (best) {
        const d = { x: best.item.far.x - best.item.near.x, y: best.item.far.y - best.item.near.y };
        const across = d.x * (here.y - best.at.y) - d.y * (here.x - best.at.x); // > 0: to the right when walking from the near end to the far one
        const side = Math.abs(across) / (best.item.lengthPx || 1) < 0.1 ? '' : across > 0 ? 'справа' : 'слева'; // right on the line of the corridor: no side
        const place = best.at.t <= 0.25 ? `у ${endNames.near} «${best.item.room.entry.name}»` : best.at.t >= 0.75 ? `у ${endNames.far} «${best.item.room.entry.name}»` : `посередине «${best.item.room.entry.name}»`;
        bits.push(side ? `${place}, ${side}${entrance ? ' (если идти от входа)' : ' (если идти от начала к концу)'}` : place);
      }
    }
    const next = row.nearest.map(item => (item.meters != null ? `${item.name} (${formatMeters(item.meters)})` : item.name));
    if (next.length) bits.push(`рядом: ${next.join(', ')}`);
    lines.push(`- ${row.name}: ${bits.join('; ')}.`);
  }
  return {
    ok: true, text: lines.join('\n'), entry: entrance?.entry ?? null,
    rooms: ordered.map(row => ({ id: row.id, name: row.name, meters: row.meters, wind: row.wind?.[0], farthest: Boolean(row.farthest), long: isLong(row.room), nearest: row.nearest })),
  };
}

/** Write the text into the card's section «Планировка (из карты)» (made when missing, replaced when there): the other sections stay. */
export function setLayoutSection(data, containerId, text) {
  const entry = data.entries.find(item => item.id === containerId);
  if (!entry) throw new RangeError('Запись не найдена');
  const has = entry.sections.some(section => section.title === LAYOUT_TITLE);
  const sections = has
    ? entry.sections.map(section => (section.title === LAYOUT_TITLE ? { ...section, text } : section))
    : [...entry.sections, makeEntrySection({ kind: 'text', title: LAYOUT_TITLE, text, when: 'scene' })];
  return updateEntry(data, containerId, { sections }).data;
}
