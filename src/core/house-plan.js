/**
 * The plan of a house with floors: laid out from the records of its rooms (or made up at random), edited by hand, and told to the
 * model in words (which room is first from the entrance, which is the farthest, what stands beside what). Pure: no DOM, no SillyTavern.
 *
 * stairs: link — one staircase seen on two floors (the lower one holds the original, the upper has top: true); see core/plan-studio.js
 * plan = { seed, floors: [{ id, level, rooms: [{ id, name, entryId?, kind, x, y, w, h, items?, openings?, ownDoors?, turn?, under? }] }] }   (metres; y grows downwards)
 *   level — 1, 2, …; -1 the cellar; 0 the yard.   kind — room | corridor | stairs | balcony
 *   items, openings — the furniture, windows and doors (core/furniture.js); ownDoors — its doors are put by hand; stairs: turn — quarter turns 0…3 (where they go up), under — one walks under them
 */
import { inShort } from './town-plan.js';
import { cleanItems, cleanOpenings, doorSide, furnitureWords, nearestWall, openingSpot, placeOf } from './furniture.js';

export const PLAN_TITLE = 'Планировка (из плана)';
export const PLAN_LIMITS = Object.freeze({ floors: 8, rooms: 80, side: [1, 40], span: 200 });
export const ROOM_KINDS = Object.freeze(['room', 'corridor', 'stairs', 'balcony']);
const CORRIDOR = 2;
const STAIRS = 3;

const norm = value => String(value ?? '').toLocaleLowerCase('ru').replace(/ё/g, 'е');
const half = value => Math.round(Number(value) * 2) / 2;
const within = (value, low, high, fallback) => (Number.isFinite(Number(value)) ? Math.min(high, Math.max(low, half(value))) : fallback);

export function levelName(level) {
  return level === 0 ? 'Двор' : level < 0 ? 'Подвал' : `${level} этаж`;
}

const text = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
export const DESIGN_FIELDS = Object.freeze([['smell', 'Запахи'], ['fresh', 'Новизна'], ['cost', 'Дороговизна'], ['light', 'Свет'], ['outside', 'Снаружи'], ['entrance', 'Подъезд и вход в дом']]);
/** The look of the whole house: a palette of several colours by group, the smell, how new and how costly it is, how it looks from outside. */
export function cleanDesign(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const palette = {};
  for (const [group, colours] of Object.entries(raw.palette && typeof raw.palette === 'object' ? raw.palette : {}).slice(0, 8)) {
    const list = (Array.isArray(colours) ? colours : []).map(item => text(item, 40)).filter(Boolean).slice(0, 8);
    if (list.length) palette[text(group, 30)] = list;
  }
  const out = Object.fromEntries(DESIGN_FIELDS.map(([key]) => [key, text(raw[key], 400)]).filter(([, value]) => value));
  if (text(raw.style, 200)) out.style = text(raw.style, 200);
  if (Object.keys(palette).length) out.palette = palette;
  return Object.keys(out).length ? out : null;
}

export const YARD_KINDS = Object.freeze({ terrace: 'терраса', garden: 'сад', lawn: 'газон', fence: 'забор', gate: 'ворота или калитка', driveway: 'подъезд для машин', parking: 'парковка', pool: 'бассейн', porch: 'крыльцо', shed: 'хозпостройка', other: 'другое' });
/** What lies around the house: a terrace, a garden, the fence, the gate. An empty list is a statement too: nothing else is there. */
export function cleanYard(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.items)) return null;
  const items = raw.items.slice(0, 20).map(item => ({ kind: YARD_KINDS[item?.kind] ? item.kind : 'other', name: text(item?.name, 80), note: text(item?.note, 300), ...(text(item?.side, 20) ? { side: text(item.side, 20) } : {}) })).filter(item => item.name || item.kind !== 'other');
  return { items, ...(text(raw.note, 400) ? { note: text(raw.note, 400) } : {}) };
}

/** The look of the house in words for the model. */
export function designWords(design) {
  if (!design) return '';
  const parts = [];
  const palette = Object.entries(design.palette ?? {}).map(([group, list]) => `${group.toLowerCase()}: ${list.join(', ')}`);
  if (palette.length) parts.push(`палитра — ${palette.join('; ')}`);
  if (design.style) parts.push(`стиль: ${design.style}`);
  for (const [key, title] of DESIGN_FIELDS) if (design[key]) parts.push(`${title.toLowerCase()}: ${design[key]}`);
  return parts.length ? `Оформление дома. ${parts.map(part => part[0].toUpperCase() + part.slice(1)).join('. ')}.` : '';
}

/** The ground round the house in words; '' when it is not described. */
export function yardWords(yard) {
  if (!yard) return '';
  const lines = yard.items.map(item => `${item.name || YARD_KINDS[item.kind]}${item.name && item.kind !== 'other' && !norm(item.name).includes(norm(YARD_KINDS[item.kind]).split(' ')[0].slice(0, 5)) ? ` (${YARD_KINDS[item.kind]})` : ''}${item.side ? `, ${item.side}` : ''}${item.note ? ` — ${item.note.replace(/[.;]+$/, '')}` : ''}`);
  const fenced = yard.items.some(item => item.kind === 'fence');
  return `Участок вокруг дома: ${lines.length ? lines.join('; ') : 'ничего, кроме самого дома'}.${yard.note ? ` ${yard.note}` : ''} ${fenced ? '' : 'Забора нет. '}Ничего сверх перечисленного (забор, ворота, терраса, сад, беседка, гараж) вокруг дома нет.`;
}

export function cleanPlan(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.floors)) return null;
  let count = 0;
  const seen = new Set();
  const floors = [];
  for (const floor of raw.floors.slice(0, PLAN_LIMITS.floors)) {
    const level = Math.max(-3, Math.min(20, Math.round(Number(floor?.level)) || 0));
    if (floors.some(item => item.level === level)) continue;
    const rooms = [];
    for (const room of Array.isArray(floor?.rooms) ? floor.rooms : []) {
      const id = String(room?.id ?? '').slice(0, 80);
      if (!id || seen.has(id) || count >= PLAN_LIMITS.rooms) continue;
      seen.add(id);
      count += 1;
      const box = { w: within(room.w, ...PLAN_LIMITS.side, 4), h: within(room.h, ...PLAN_LIMITS.side, 3.5) };
      const items = cleanItems(room.items, box);
      const openings = cleanOpenings(room.openings, box);
      const ownDoors = Boolean(room.ownDoors) || openings.some(item => item.kind === 'door');
      const turn = ((Math.round(Number(room.turn) || 0) % 4) + 4) % 4;
      rooms.push({
        id, name: String(room.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Комната',
        ...(room.entryId ? { entryId: String(room.entryId) } : {}),
        kind: ROOM_KINDS.includes(room.kind) ? room.kind : 'room',
        x: within(room.x, 0, PLAN_LIMITS.span, 0), y: within(room.y, 0, PLAN_LIMITS.span, 0),
        ...box,
        ...(items.length ? { items } : {}),
        ...(openings.length ? { openings } : {}),
        ...(ownDoors ? { ownDoors: true } : {}),
        ...(room.kind === 'stairs' && turn ? { turn } : {}),
        ...(room.kind === 'stairs' && room.under ? { under: true } : {}),
        ...(room.kind === 'stairs' && room.link ? { link: String(room.link).slice(0, 80), ...(room.top ? { top: true } : {}) } : {}),
      });
    }
    // pairs of rooms with the wall between them taken down
    const here = new Set(rooms.map(room => room.id));
    const open = [];
    for (const pair of Array.isArray(floor?.open) ? floor.open : []) {
      const [a, b] = (Array.isArray(pair) ? pair : []).map(String).sort();
      if (a !== b && here.has(a) && here.has(b) && !open.some(item => item[0] === a && item[1] === b)) open.push([a, b]);
    }
    floors.push({ id: String(floor?.id ?? '') || `floor-${level}`, level, rooms, ...(open.length ? { open } : {}) });
  }
  if (!floors.length) return null;
  // the yard last, the cellar first
  floors.sort((a, b) => (a.level === 0 ? 99 : a.level) - (b.level === 0 ? 99 : b.level));
  const design = cleanDesign(raw.design);
  const yard = cleanYard(raw.yard);
  return { seed: Math.max(0, Math.round(Number(raw.seed)) || 0), floors, ...(design ? { design } : {}), ...(yard ? { yard } : {}) };
}

const WORD_LEVELS = [[/перв(ый|ом|ого) этаж|(^|\D)1[ -]?(й |м )?этаж/, 1], [/втор(ой|ом|ого) этаж|(^|\D)2[ -]?(й |м )?этаж/, 2], [/трет(ий|ьем|ьего) этаж|(^|\D)3[ -]?(й |м )?этаж/, 3], [/четверт(ый|ом|ого) этаж|(^|\D)4[ -]?(й |м )?этаж/, 4]];

/** The floor the words of a room speak of; null when they do not say. */
export function levelOf(text) {
  const value = norm(text);
  if (/подвал|подземн|цокол/.test(value)) return -1;
  if (/отдельн(ое|ом) здани|во дворе|задний двор|двор снаружи|снаружи|террас|фасад|въезд|(^|\s)сад($|\s)|(^|\s)двор($|\s)/.test(value)) return 0;
  for (const [pattern, level] of WORD_LEVELS) if (pattern.test(value)) return level;
  return null;
}

const SIZES = Object.freeze({ small: [4, 3], medium: [4, 3.5], large: [5.5, 4.5] });
function sizeOf(name) {
  const value = norm(name);
  if (/ванн|туалет|санузел|постирочн|кладов|гардероб|прихож|душ/.test(value)) return 'small';
  if (/гостин|столов|зал|гараж|бассейн|спортзал|двор|террас|мастерск|бар(\s|$)/.test(value)) return 'large';
  return 'medium';
}
const kindOf = name => { const bare = norm(name).split('(')[0].trim(); return /^лестниц/.test(bare) ? 'stairs' : /^(коридор|холл|(первый|второй|третий) этаж$)/.test(bare) ? 'corridor' : 'room'; };
/** The usual way through a house, for rooms nobody has put in order. */
const rankOf = name => { const value = norm(name); return /прихож|вход|тамбур/.test(value) ? 0 : /гостин/.test(value) ? 1 : /кухн|столов/.test(value) ? 2 : /ванн|туалет|санузел/.test(value) ? 4 : 3; };

function seeded(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/**
 * rooms: [{ id, name, entryId?, text?, level?, order?, side?: 'left' | 'right', size?, near?: [id] }] → a plan. What the hints say (the model read the
 * descriptions) beats the guess by the words; `seed` shuffles what nobody put in order (0: the usual way).
 */
export function buildPlan(rooms, { seed = 0 } = {}) {
  const rng = seeded(seed + 1);
  const list = rooms.slice(0, PLAN_LIMITS.rooms).map((room, index) => {
    const kind = kindOf(room.name);
    // the name speaks louder than the description (which may mention other floors)
    const level = Number.isInteger(room.level) ? room.level : levelOf(room.name) ?? levelOf(String(room.text ?? '').slice(0, 200)) ?? 1;
    const order = Number.isFinite(room.order) ? room.order : rankOf(room.name) * 100 + (seed ? rng() * 99 : index);
    return { ...room, kind, level, order, size: SIZES[room.size] ? room.size : sizeOf(room.name), near: [...(room.near ?? []), ...(room.open ?? [])] };
  });
  const levels = [...new Set(list.map(room => room.level))];
  if (!levels.length) levels.push(1);
  const indoor = levels.filter(level => level !== 0);
  const floors = levels.map(level => {
    const mine = list.filter(room => room.level === level).sort((a, b) => a.order - b.order);
    const out = [];
    const make = (room, box) => out.push({ id: room.id, name: room.name, ...(room.entryId ? { entryId: room.entryId } : {}), kind: room.kind ?? 'room', ...box });
    if (level === 0) {
      let x = 0; let y = 0; let tall = 0;
      for (const room of mine) {
        const [w, h] = SIZES[room.size];
        if (x + w > 16 && x) { x = 0; y += tall + 1; tall = 0; }
        make(room, { x, y, w, h });
        x += w + 1; tall = Math.max(tall, h);
      }
      return { id: `floor-${level}`, level, rooms: out };
    }
    const walls = mine.filter(room => room.kind === 'room');
    const depth = Math.max(3, ...walls.map(room => SIZES[room.size][1]));
    const stairsRoom = mine.find(room => room.kind === 'stairs');
    const stairs = indoor.length > 1 || stairsRoom;
    // two sides of a corridor: «top» is on the left hand of who walks in, «bottom» on the right
    // the stairs open the right side, at the same spot on every floor
    const cursor = { top: 0, bottom: stairs ? STAIRS : 0 };
    const sideOf = new Map();
    for (const room of walls) {
      const [w, h] = SIZES[room.size];
      const friend = room.near.map(id => sideOf.get(id)).find(Boolean);
      // a side the descriptions name is kept; a guessed one gives way when it grows much longer than the other
      const told = room.side === 'left' ? 'top' : room.side === 'right' ? 'bottom' : '';
      let side = told || friend || (cursor.top <= cursor.bottom ? 'top' : 'bottom');
      if (!told && cursor[side] > cursor[side === 'top' ? 'bottom' : 'top'] + 6) side = side === 'top' ? 'bottom' : 'top';
      sideOf.set(room.id, side);
      make(room, { x: cursor[side], y: side === 'top' ? depth - h : depth + CORRIDOR, w, h });
      cursor[side] += w;
    }
    const end = Math.max(cursor.top, cursor.bottom, 4);
    if (stairs) make(stairsRoom ?? { id: `stairs-${level}`, name: 'Лестница', kind: 'stairs' }, { x: 0, y: depth + CORRIDOR, w: STAIRS, h: STAIRS });
    const hall = mine.find(room => room.kind === 'corridor');
    make(hall ?? { id: `corridor-${level}`, name: 'Коридор', kind: 'corridor' }, { x: 0, y: depth, w: end, h: CORRIDOR });
    // more than one record of stairs or corridors: the rest stand after the end of the corridor
    let after = end;
    for (const room of mine.filter(item => item.kind !== 'room' && item !== hall && item !== stairsRoom)) { make(room, { x: after, y: depth, w: 3, h: CORRIDOR }); after += 3; }
    return { id: `floor-${level}`, level, rooms: out };
  });
  // rooms the descriptions join into one space, where the layout put them side by side
  for (const floor of floors) {
    floor.open = floor.rooms.flatMap(a => (list.find(room => room.id === a.id)?.open ?? []).map(id => floor.rooms.find(room => room.id === id)).filter(b => b && sharedWall(a, b)).map(b => [a.id, b.id]));
  }
  return cleanPlan({ seed, floors });
}

const COMMON = [
  ['Прихожая', 'Гостиная', 'Кухня', 'Туалет', 'Кладовая', 'Гостевая комната', 'Столовая'],
  ['Спальня', 'Ванная', 'Вторая спальня', 'Кабинет', 'Детская', 'Гардеробная'],
  ['Мансарда', 'Библиотека', 'Свободная комната'],
];

/** A made-up house of 1–3 floors (with a cellar now and then). */
export function randomRooms({ floors = 2, seed = 1 } = {}) {
  const rng = seeded(seed + 7);
  const out = [];
  const total = Math.max(1, Math.min(3, Math.round(floors) || 2));
  for (let level = 1; level <= total; level += 1) {
    const pool = total === 1 ? [...COMMON[0].slice(0, 4), 'Спальня', 'Ванная', 'Кабинет'] : COMMON[level - 1];
    const take = Math.max(3, Math.min(pool.length, 3 + Math.floor(rng() * (pool.length - 2))));
    pool.slice(0, take).forEach((name, index) => out.push({ id: `r${seed}-${level}-${index}`, name, level }));
  }
  if (rng() < 0.35) out.push({ id: `r${seed}-cellar`, name: 'Подвал', level: -1 });
  return out;
}

const overlap = (a1, a2, b1, b2) => Math.min(a2, b2) - Math.max(a1, b1);
/** The wall two rooms share: { x, y, upright } (its middle), or null. */
export function sharedWall(a, b) {
  if (Math.abs(a.x + a.w - b.x) <= 0.5 || Math.abs(b.x + b.w - a.x) <= 0.5) {
    if (overlap(a.y, a.y + a.h, b.y, b.y + b.h) >= 1) return { x: Math.abs(a.x + a.w - b.x) <= 0.5 ? b.x : a.x, y: (Math.max(a.y, b.y) + Math.min(a.y + a.h, b.y + b.h)) / 2, upright: true };
  }
  if (Math.abs(a.y + a.h - b.y) <= 0.5 || Math.abs(b.y + b.h - a.y) <= 0.5) {
    if (overlap(a.x, a.x + a.w, b.x, b.x + b.w) >= 1) return { x: (Math.max(a.x, b.x) + Math.min(a.x + a.w, b.x + b.w)) / 2, y: Math.abs(a.y + a.h - b.y) <= 0.5 ? b.y : a.y, upright: false };
  }
  return null;
}

/** Whether there is no wall between two rooms of a floor. */
export function isOpen(floor, a, b) {
  return Boolean(floor.open?.some(([x, y]) => (x === a && y === b) || (x === b && y === a)));
}

/** The floor with the wall between two rooms taken down, or put back. */
export function toggleWall(floor, a, b) {
  const open = isOpen(floor, a, b) ? floor.open.filter(pair => !(pair.includes(a) && pair.includes(b))) : [...(floor.open ?? []), [a, b]];
  return { ...floor, open };
}

/** The walls of one room as lines [x1, y1, x2, y2], without the stretches it shares with a room it is open to. */
export function wallLines(floor, room) {
  if (room.under) return []; // stairs one walks under close nothing off
  const open = floor.rooms.filter(other => other.id !== room.id && isOpen(floor, room.id, other.id));
  const sides = [
    { flat: true, at: room.y, from: room.x, to: room.x + room.w, touches: other => Math.abs(other.y + other.h - room.y) <= 0.5 },
    { flat: true, at: room.y + room.h, from: room.x, to: room.x + room.w, touches: other => Math.abs(other.y - (room.y + room.h)) <= 0.5 },
    { flat: false, at: room.x, from: room.y, to: room.y + room.h, touches: other => Math.abs(other.x + other.w - room.x) <= 0.5 },
    { flat: false, at: room.x + room.w, from: room.y, to: room.y + room.h, touches: other => Math.abs(other.x - (room.x + room.w)) <= 0.5 },
  ];
  return sides.flatMap(side => {
    let parts = [[side.from, side.to]];
    for (const other of open.filter(side.touches)) {
      const cut = side.flat ? [other.x, other.x + other.w] : [other.y, other.y + other.h];
      parts = parts.flatMap(([from, to]) => [[from, Math.min(to, cut[0])], [Math.max(from, cut[1]), to]].filter(([a, b]) => b - a > 0.01));
    }
    return parts.map(([from, to]) => (side.flat ? [from, side.at, to, side.at] : [side.at, from, side.at, to]));
  });
}

/** Stairs turned a quarter: their sides change places around the same middle, the way up turns with them. */
export function turnStairs(room) {
  return { ...room, turn: ((room.turn ?? 0) + 1) % 4, w: room.h, h: room.w, x: Math.max(0, half(room.x + (room.w - room.h) / 2)), y: Math.max(0, half(room.y + (room.h - room.w) / 2)) };
}

/** A door of every room: into the corridor it touches, else into a neighbour; the stairs open into the corridor. */
export function doorsOf(floor) {
  return floor.rooms.flatMap(room => {
    const own = (room.openings ?? []).filter(item => item.kind === 'door').map(item => ({ ...openingSpot(room, item), id: item.id, roomId: room.id }));
    const auto = room.ownDoors ? null : doorOf(floor, room);
    return [...(auto ? [{ ...auto, w: 1, id: `door-auto-${room.id}`, roomId: room.id, auto: true }] : []), ...own];
  });
}

/** The room another room stands wholly inside (a bathroom of a bedroom, a closet): the smallest of those around it, or null. */
export function holderOf(floor, room) {
  if (room.kind !== 'room') return null;
  const size = item => item.w * item.h;
  return floor.rooms.filter(other => other.id !== room.id && (other.kind === 'room' || other.kind === 'corridor') && size(other) > size(room)
    && room.x >= other.x && room.y >= other.y && room.x + room.w <= other.x + other.w && room.y + room.h <= other.y + other.h)
    .sort((a, b) => size(a) - size(b))[0] ?? null;
}

/** The door of a room inside a room: in the middle of the wall that has the most of the big room before it. */
function innerDoor(room, holder) {
  const gaps = [
    ['bottom', holder.y + holder.h - room.y - room.h], ['left', room.x - holder.x],
    ['right', holder.x + holder.w - room.x - room.w], ['top', room.y - holder.y],
  ];
  const [side] = gaps.reduce((best, item) => (item[1] > best[1] ? item : best));
  const { x, y, upright } = openingSpot(room, { side, at: 0.5, w: 1 });
  return { x, y, upright };
}

/** The door a room gets by itself, or null. */
export function doorOf(floor, room) {
  if (room.kind === 'corridor' || room.under) return null;
  const holder = holderOf(floor, room);
  if (holder) return isOpen(floor, room.id, holder.id) ? null : innerDoor(room, holder);
  if (floor.level === 0) return null;
  const halls = floor.rooms.filter(item => item.kind === 'corridor');
  // a room open to the corridor needs no door
  if (halls.some(item => isOpen(floor, room.id, item.id) && sharedWall(room, item))) return null;
  const others = floor.rooms.filter(item => item.id !== room.id && !item.under && item.kind !== 'balcony' && !isOpen(floor, room.id, item.id) && !holderOf(floor, item));
  // a balcony is entered from a room, from the corridor only when no room touches it; one open to a room needs no door
  if (room.kind === 'balcony') {
    if (floor.rooms.some(item => item.id !== room.id && isOpen(floor, room.id, item.id) && sharedWall(room, item))) return null;
    return [...others.filter(item => item.kind === 'room'), ...others].map(item => sharedWall(room, item)).find(Boolean) ?? null;
  }
  const hall = halls.map(item => sharedWall(room, item)).find(Boolean);
  return hall ?? others.map(item => sharedWall(room, item)).find(Boolean) ?? null;
}

/** The windows and doors of a room as its own, the door it got by itself among them: from here on they are moved by hand. */
export function ownOpenings(floor, room) {
  if (room.ownDoors) return room.openings ?? [];
  const door = doorOf(floor, room);
  return [...(door ? [{ id: `door-auto-${room.id}`, kind: 'door', ...nearestWall(room, door.x, door.y), w: 1 }] : []), ...(room.openings ?? [])];
}

const onWallsOf = (room, door) => (door.upright
  ? (Math.abs(door.x - room.x) <= 0.5 || Math.abs(door.x - room.x - room.w) <= 0.5) && door.y > room.y && door.y < room.y + room.h
  : (Math.abs(door.y - room.y) <= 0.5 || Math.abs(door.y - room.y - room.h) <= 0.5) && door.x > room.x && door.x < room.x + room.w);

/** Where one comes into a room: a door on its walls (its own first, then from the corridor), or the side it is open to the corridor by. */
function entranceOf(floor, room) {
  const halls = floor.rooms.filter(item => item.kind === 'corridor' && item.id !== room.id);
  const doors = doorsOf(floor).filter(door => onWallsOf(room, door));
  return doors.find(door => door.roomId === room.id) ?? doors.find(door => halls.some(hall => onWallsOf(hall, door))) ?? doors[0]
    ?? halls.filter(hall => isOpen(floor, room.id, hall.id)).map(hall => sharedWall(room, hall)).find(Boolean) ?? null;
}

/** The rooms that stand against one side of a room. */
function neighboursOn(floor, room, side) {
  const flat = side === 'top' || side === 'bottom';
  return floor.rooms.filter(other => {
    if (other.id === room.id || other.under) return false;
    const gap = side === 'top' ? other.y + other.h - room.y : side === 'bottom' ? other.y - room.y - room.h : side === 'left' ? other.x + other.w - room.x : other.x - room.x - room.w;
    return Math.abs(gap) <= 0.5 && (flat ? overlap(room.x, room.x + room.w, other.x, other.x + other.w) : overlap(room.y, room.y + room.h, other.y, other.y + other.h)) >= 1;
  });
}

/** What one passes to under stairs: the rooms around them, and what lies below on the floor under theirs. */
function underStairs(plan, floor, stairs, name) {
  const touches = (other, spare) => overlap(stairs.x, stairs.x + stairs.w, other.x, other.x + other.w) >= -spare && overlap(stairs.y, stairs.y + stairs.h, other.y, other.y + other.h) >= -spare;
  const around = floor.rooms.filter(other => other.id !== stairs.id && other.kind !== 'stairs' && touches(other, 0));
  const lower = plan.floors.find(item => item.level === (floor.level === 1 ? -1 : floor.level - 1));
  const below = floor.level > 1 || floor.level === 1 ? (lower?.rooms ?? []).filter(other => other.kind !== 'stairs' && touches(other, -0.5)) : [];
  return [
    ...(stairs.under && around.length ? [`под ней проход ${around.length > 1 ? 'между' : 'в'} ${around.map(name).join(' и ')}`] : []),
    ...(below.length ? [`этажом ниже под ней ${below.map(name).join(' и ')}`] : []),
  ].join(', ');
}

/** What the plan knows around one room, for the words about its furniture. */
function surroundings(plan, floor, room, side, house) {
  const name = other => `«${shortRoom(other.name, house)}»`;
  const entrance = entranceOf(floor, room);
  const walls = Object.fromEntries(['top', 'bottom', 'left', 'right'].map(wall => {
    const near = neighboursOn(floor, room, wall);
    const open = near.filter(other => isOpen(floor, room.id, other.id));
    const shut = near.filter(other => !open.includes(other));
    const windows = (room.openings ?? []).filter(item => item.kind === 'window' && item.side === wall);
    const holder = holderOf(floor, room);
    // a wall of an inner room that does not lie on the wall of the big one has the big one behind it
    if (holder && !near.length) {
      const gap = { top: room.y - holder.y, bottom: holder.y + holder.h - room.y - room.h, left: room.x - holder.x, right: holder.x + holder.w - room.x - room.w }[wall];
      if (gap > 0) shut.push(holder);
    }
    const words = [
      ...(entrance && wall === side ? ['здесь вход'] : []),
      ...(open.length ? [`стены нет, дальше ${open.map(name).join(' и ')}`] : []),
      ...(shut.length ? [`за ней ${shut.map(other => (other.kind === 'balcony' && !/балкон|лоджи|террас|веранд/i.test(other.name) ? `балкон ${name(other)}` : name(other))).join(' и ')}`] : []),
      ...(!near.length && !shut.length && !(entrance && wall === side) && (room.openings ?? []).some(item => item.kind === 'door' && item.side === wall) ? ['на ней дверь наружу'] : []),
      ...windows.map(item => `на ней окно${item.note ? ` (${item.note.replace(/[.;]+$/, '')})` : ''}`),
    ];
    return [wall, words.join('; ') || 'глухая, наружная'];
  }));
  const doors = doorsOf(floor);
  /** Where a door of this room leads: the room on its other side. */
  const behind = opening => {
    const spot = openingSpot(room, opening);
    const beyond = neighboursOn(floor, room, opening.side).find(other => onWallsOf(other, spot)) ?? holderOf(floor, room);
    return beyond ? name(beyond) : '';
  };
  const landmarks = floor.rooms.filter(other => other.kind === 'stairs' && other.id !== room.id).map(stairs => {
    const more = underStairs(plan, floor, stairs, name);
    return { name: `лестница${more ? ` (${more})` : ''}`, box: { x: stairs.x - room.x, y: stairs.y - room.y, w: stairs.w, h: stairs.h } };
  });
  const inner = floor.rooms.filter(other => holderOf(floor, other)?.id === room.id);
  const within = inner.map(other => `${name(other)} (${placeIn(other, room, side)})`);
  landmarks.push(...inner.map(other => ({ name: `помещение ${name(other)}`, box: { x: other.x - room.x, y: other.y - room.y, w: other.w, h: other.h } })));
  return { walls, behind, landmarks, doors, within };
}

const placeIn = (room, holder, side) => placeOf({ x: (room.x + room.w / 2 - holder.x) / holder.w, y: (room.y + room.h / 2 - holder.y) / holder.h }, side);

/** A room inside a room in words: where in it, and from where one comes in. */
function innerLine(floor, room, holder, name, about) {
  const doors = doorsOf(floor).filter(door => onWallsOf(room, door));
  const ways = [...new Set(doors.map(door => {
    const wall = doorSide(room, door);
    const beyond = neighboursOn(floor, room, wall).find(other => onWallsOf(other, door)) ?? holder;
    return beyond.id === holder.id ? 'из неё' : `из ${name(beyond)}`;
  }))];
  const way = isOpen(floor, room.id, holder.id) ? 'стены между ними нет' : ways.length ? `вход ${ways.join(' и ')}` : 'двери в него нет';
  const inside = inShort(about[room.entryId]);
  return `- ${name(room)}: помещение внутри ${name(holder)}, ${placeIn(room, holder, doorSide(holder, entranceOf(floor, holder)))}; ${way}.${inside ? ` Там: ${inside}.` : ''}`;
}

/** The furniture of one room of a plan in words; '' when nothing stands there. */
export function roomFurniture(plan, roomId, { house = '', ...options } = {}) {
  const clean = cleanPlan(plan);
  for (const floor of clean?.floors ?? []) {
    const room = floor.rooms.find(item => item.id === roomId);
    if (!room) continue;
    const side = doorSide(room, entranceOf(floor, room));
    return furnitureWords(room, side, { ...options, ...surroundings(clean, floor, room, side, house) });
  }
  return '';
}

/** The furniture of every room that has some, under the names of the rooms. */
export function planFurniture(plan, house = '', options) {
  return (cleanPlan(plan)?.floors ?? []).flatMap(floor => floor.rooms).map(room => {
    const words = roomFurniture(plan, room.id, { ...options, house });
    return words ? `«${shortRoom(room.name, house)}». ${words}` : '';
  }).filter(Boolean).join('\n');
}

/** A plan laid out anew keeps the furniture and the windows of the rooms it had (by their cards, else by their names). */
export function keepFurniture(old, next) {
  const windows = room => (room.openings ?? []).filter(item => item.kind === 'window');
  const rooms = (old?.floors ?? []).flatMap(floor => floor.rooms).filter(room => room.items?.length || room.under || windows(room).length);
  if (!next) return next;
  const extra = { ...(old?.design ? { design: old.design } : {}), ...(old?.yard ? { yard: old.yard } : {}) };
  if (!rooms.length) return { ...next, ...extra };
  const same = (a, b) => (a.entryId || b.entryId ? a.entryId === b.entryId : a.name === b.name);
  return { ...next, ...extra, floors: next.floors.map(floor => ({ ...floor, rooms: floor.rooms.map(room => { const was = rooms.find(item => same(item, room)); return was ? { ...room, ...(was.items ? { items: was.items } : {}), ...(windows(was).length ? { openings: windows(was) } : {}), ...(was.under ? { under: true } : {}) } : room; }) })) };
}

const quote = names => names.map(name => `«${name}»`).join(', ');
/** «Гостиная (первый этаж) (Дом Изаны)» → «Гостиная»: inside the house the house and the floor are already said. */
export const shortRoom = (name, house = '') => String(name).split(` (${house})`).join('').replace(/\s*\((первый|второй|третий|четвертый|подземный)[^)]*\)/gi, '').trim() || String(name);

/**
 * Where to turn after the door of a room that opens onto an east–west corridor: the stairs and the entrance, by the hand.
 * Standing in the door one faces the corridor: from a room on the north side the west is on the right hand, from the south side on the left.
 */
function exitWords(room, northSide, hall, stairs, entrance, name) {
  const centre = box => box.x + box.w / 2;
  const hand = target => { const dx = centre(target) - centre(room); if (Math.abs(dx) < Math.min(room.w, target.w) / 2) return ''; return (dx < 0) === northSide ? 'направо' : 'налево'; };
  const goals = [[stairs && sharedWall(stairs, hall) ? stairs : null, 'лестница'], [entrance, `выход из дома через ${entrance ? name(entrance) : ''}`]];
  const told = goals.map(([target, label]) => (target ? [label, hand(target)] : null)).filter(item => item && item[1]);
  // what is right across is already said by «напротив»
  return told.length ? `выйдя из двери: ${told.map(([label, side]) => `${label} — ${side}`).join(', ')}` : '';
}

const ORDINALS = ['первая', 'вторая', 'третья', 'четвёртая', 'пятая', 'шестая', 'седьмая', 'восьмая', 'девятая', 'десятая'];
const nth = index => ORDINALS[index] ?? `${index + 1}-я`;

/**
 * The plan in words for the model: for every room where its door is, what is behind its walls and across the corridor, and what
 * is in it. `about`: what the cards say, by the id of the record ({ [entryId]: text }).
 */
export function describePlan(plan, house = '', about = {}) {
  const clean = cleanPlan(plan);
  if (!clean) return '';
  const name = room => `«${shortRoom(room.name, house)}»`;
  const all = clean.floors.flatMap(floor => floor.rooms);
  const entrance = all.find(room => /прихож|вход|тамбур/.test(norm(room.name)));
  const lines = [`Этажи и части: ${clean.floors.map(floor => levelName(floor.level).toLowerCase()).join(', ')}.`];
  const indoor = clean.floors.filter(floor => floor.level !== 0);
  const cellar = indoor.some(floor => floor.level < 0);
  if (indoor.length) lines.push(`В доме этажей: ${indoor.length}. ${cellar ? '' : 'Подвала нет. '}Выше последнего этажа ничего нет: ни чердака, ни мансарды, ни выхода на крышу. Вниз и вверх ведут только лестницы, описанные ниже.`);
  if (entrance) lines.push(`Вход в дом: ${name(entrance)}.`);
  const look = designWords(clean.design);
  if (look) lines.push(look);
  const ground = yardWords(clean.yard);
  if (ground) lines.push(ground);
  for (const floor of clean.floors) {
    const stairs = floor.rooms.find(room => room.kind === 'stairs');
    const hall = floor.level !== 0 ? floor.rooms.find(room => room.kind === 'corridor') : null;
    const rooms = floor.rooms.filter(room => room.kind === 'room' && !holderOf(floor, room)).sort((a, b) => a.x - b.x || a.y - b.y);
    const head = [`${levelName(floor.level)}.`];
    if (hall) head.push('Посередине коридор, двери выходят в него.', stairs ? 'Стороны указаны, если идти по коридору от начала, где лестница.' : 'Стороны указаны, если идти по коридору от начала.');
    if (stairs) {
      const others = clean.floors.filter(item => item !== floor && item.level !== 0 && item.rooms.some(room => room.kind === 'stairs'));
      if (others.length) head.push(`Лестница${hall ? (stairs.y >= hall.y + hall.h - 0.5 ? ' в начале коридора справа' : stairs.y + stairs.h <= hall.y + 0.5 ? ' в начале коридора слева' : '') : ''} ведёт: ${others.map(item => levelName(item.level).toLowerCase()).join(', ')}.`);
    }
    for (const passage of floor.rooms.filter(room => room.under)) {
      const more = underStairs(clean, floor, passage, room => `«${shortRoom(room.name, house)}»`);
      head.push(`Лестница никого не перегораживает${more ? `: ${more}` : ', под ней можно пройти'}. Это ровный проход по этому же этажу, а не спуск${cellar ? '' : ' (подвала в доме нет, вниз тут не ведёт ничего)'}.`);
    }
    lines.push(head.join(' '));
    if (hall && about[hall.entryId]) lines.push(`- Коридор: ${inShort(about[hall.entryId])}.`);
    const left = hall ? rooms.filter(room => room.y + room.h <= hall.y + 0.5 && sharedWall(room, hall)) : [];
    const right = hall ? rooms.filter(room => room.y >= hall.y + hall.h - 0.5 && sharedWall(room, hall)) : [];
    const ordered = [...left, ...right, ...rooms.filter(room => !left.includes(room) && !right.includes(room))];
    for (const room of ordered) {
      const place = [];
      const side = left.includes(room) ? left : right.includes(room) ? right : null;
      if (side) {
        // with doors put by hand there may be none from the corridor
        const fromHall = !room.ownDoors || isOpen(floor, room.id, hall.id) || doorsOf(floor).some(door => onWallsOf(room, door) && onWallsOf(hall, door));
        place.push(`${nth(side.indexOf(room))} ${fromHall ? 'дверь' : 'комната'} ${side === left ? 'слева' : 'справа'}${side.length > 1 && side.at(-1) === room ? ' (в дальнем конце)' : ''}${fromHall ? '' : entranceOf(floor, room) ? ', вход не из коридора' : ', без двери'}`);
        const across = [...(side === left ? right : left), ...(stairs && sharedWall(stairs, hall) ? [stairs] : [])]
          .filter(other => other !== room && (other.kind !== 'stairs' || (side === left) === (stairs.y >= hall.y)) && overlap(room.x, room.x + room.w, other.x, other.x + other.w) >= Math.min(room.w, other.w) / 2);
        if (across.length) place.push(`напротив ${across.map(other => (other.kind === 'stairs' ? 'лестница' : name(other))).join(' и ')}`);
      }
      // a room at the end of the corridor (not on its sides): the door is from the corridor's end
      if (hall && !side && sharedWall(room, hall) && (!room.ownDoors || isOpen(floor, room.id, hall.id) || doorsOf(floor).some(door => onWallsOf(room, door) && onWallsOf(hall, door)))) place.push('дверь в самом конце коридора (с торца, прямо по ходу)');
      // the corridor goes on (turns): a door into its other piece
      else if (hall && !side) { const more = floor.rooms.filter(other => other.kind === 'corridor' && other !== hall && sharedWall(room, other) && doorsOf(floor).some(door => onWallsOf(room, door) && onWallsOf(other, door))); if (more.length) place.push('дверь в продолжение коридора (он идёт дальше, поворачивая у конца)'); }
      if (side && hall.w >= hall.h) { const exits = exitWords(room, side === left, hall, stairs, entrance && floor.rooms.includes(entrance) && entrance !== room && sharedWall(entrance, hall) ? entrance : null, name); if (exits) place.push(exits); }
      const beside = rooms.filter(other => other !== room && sharedWall(room, other));
      const walls = beside.filter(other => !isOpen(floor, room.id, other.id));
      const joined = beside.filter(other => isOpen(floor, room.id, other.id));
      if (joined.length) place.push(`одно пространство с ${joined.map(name).join(' и ')}, стены между ними нет`);
      if (walls.length) place.push(`через стену ${walls.map(name).join(' и ')}`);
      else if (!side && !joined.length && floor.level !== 0) place.push('стоит отдельно');
      if (hall && isOpen(floor, room.id, hall.id) && sharedWall(room, hall)) place.push('открыта в коридор, двери нет');
      const inside = inShort(about[room.entryId]);
      lines.push(`- ${name(room)}${place.length ? `: ${place.join(', ')}` : ''}.${inside ? ` Там: ${inside}.` : ''}`);
    }
    for (const room of floor.rooms) {
      const holder = holderOf(floor, room);
      if (holder) lines.push(innerLine(floor, room, holder, name, about));
    }
    for (const balcony of floor.rooms.filter(room => room.kind === 'balcony')) {
      // from where one steps out: through a door on its walls, or where there is no wall at all
      const doors = doorsOf(floor).filter(door => onWallsOf(balcony, door));
      const from = rooms.concat(hall ? [hall] : []).filter(room => sharedWall(room, balcony) && (isOpen(floor, room.id, balcony.id) || doors.some(door => onWallsOf(room, door))));
      const near = rooms.filter(room => sharedWall(room, balcony));
      const way = from.length ? `выход на него из ${from.map(room => (room === hall ? 'коридора' : name(room))).join(' и ')}` : `${near.length ? `примыкает к ${near.map(name).join(' и ')}, ` : ''}двери на него нет`;
      const title = shortRoom(balcony.name, house);
      const inside = inShort(about[balcony.entryId]);
      lines.push(`- ${/балкон|лоджи|террас|веранд/i.test(title) ? name(balcony) : `Балкон ${name(balcony)}`} (открытая площадка снаружи, под небом): ${way}.${inside ? ` Там: ${inside}.` : ''}`);
    }
  }
  // the model fills a gap with a room of its own: it is told outright that the list is the whole house
  return `${lines.join('\n').slice(0, 11700)}\nЭто ВСЕ комнаты дома: других в нём нет. Не придумывай новых комнат, дверей, этажей, крыльев, тамбуров, холлов и коридоров: проходов в доме ровно столько, сколько описано выше; если героям нужна комната, которой тут нет, её в доме нет. Окна, балконы, террасы, заборы, ворота и внутренние стены есть только те, что названы в описании; если про окно, балкон или забор ничего не сказано, его нет.`;
}
