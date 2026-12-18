/**
 * What stands in the rooms of a house plan: pieces built of shapes, windows and doors put on the walls, and all of it told to
 * the model in words as seen from the door. Pure: no DOM, no SillyTavern.
 *
 * room.items    = [{ id, name, note?, hidden?, rug? (lies under the furniture), parts: [{ shape, x, y, w, h, turn? }] }]   metres from the upper left corner of the room
 *   shape — rect | circle | tri (a right triangle; turn 0…3 says where its right angle is: lower left, upper left, upper right, lower right)
 *   | poly (drawn by hand): points = [[u, v, style, size]] — u, v are shares of the box; style of the corner 0 sharp, 1 round, 2 cut off; size in metres
 * room.openings = [{ id, kind: 'door' | 'window', side: 'top' | 'bottom' | 'left' | 'right', at, w, note? }]   at — its middle as a share of the wall
 */
export const FURNITURE_TITLE = 'Что где стоит';
export const ITEM_LIMITS = Object.freeze({ perRoom: 30, parts: 20, name: 60, note: 200, look: 80, openings: 12, step: 0.25, size: 0.05, points: 40, corner: [0.1, 3] });
/** What a piece is made of, told to the model: [key, title for the field, title in the words]. */
export const LOOK_FIELDS = Object.freeze([['material', 'Материал', 'материал'], ['base', 'Основа, ножки', 'основа'], ['texture', 'Поверхность', 'поверхность'], ['gloss', 'Блеск', 'блеск'], ['weight', 'Вес', 'вес']]);
export const CORNERS = Object.freeze(['Острый', 'Скруглить', 'Срезать']);
const UNNAMED = Object.freeze(['Новая вещь', 'Вещь']);
export const SHAPES = Object.freeze({ rect: ['▭', 'Прямоугольник'], circle: ['◯', 'Круг или овал'], tri: ['◺', 'Треугольник'] });
export const OPENINGS = Object.freeze({ door: ['🚪', 'Дверь', 1], window: ['⊞', 'Окно', 1.5] });
export const SIDES = Object.freeze(['top', 'bottom', 'left', 'right']);

const { step } = ITEM_LIMITS;
const line = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const snap = value => Math.round(value / step) * step;
const fine = value => Math.round(Math.round(value / ITEM_LIMITS.size) * ITEM_LIMITS.size * 100) / 100;
const between = (value, low, high) => Math.min(high, Math.max(low, value));
const number = (value, fallback) => (Number.isFinite(Number(value)) ? Number(value) : fallback);
const quarter = value => ((Math.round(number(value, 0)) % 4) + 4) % 4;

/** The box around the shapes of a piece. */
export function boundsOf(parts) {
  const x = Math.min(...parts.map(part => part.x));
  const y = Math.min(...parts.map(part => part.y));
  return { x, y, w: Math.max(...parts.map(part => part.x + part.w)) - x, h: Math.max(...parts.map(part => part.y + part.h)) - y };
}

const thousandth = value => Math.round(value * 1000) / 1000;
function cleanPoints(raw) {
  const points = (Array.isArray(raw) ? raw : []).slice(0, ITEM_LIMITS.points).filter(Array.isArray).map(([u, v, style, size]) => {
    const kind = style === 1 || style === 2 ? style : 0;
    const point = [thousandth(between(number(u, 0), 0, 1)), thousandth(between(number(v, 0), 0, 1))];
    return kind ? [...point, kind, thousandth(between(number(size, 0.5), ...ITEM_LIMITS.corner))] : point;
  });
  return points.length >= 3 ? points : null;
}

/** One shape on the grid and inside the room. */
export function fitPart(part, room) {
  const points = part?.shape === 'poly' ? cleanPoints(part.points) : null;
  const shape = points ? 'poly' : Object.hasOwn(SHAPES, part?.shape) ? part.shape : 'rect';
  const w = between(fine(number(part?.w, 1)), 0.1, Math.max(0.1, room.w));
  const h = between(fine(number(part?.h, 1)), 0.1, Math.max(0.1, room.h));
  const turn = shape === 'tri' ? quarter(part?.turn) : 0;
  return { shape, x: between(fine(number(part?.x, 0)), 0, Math.max(0, room.w - w)), y: between(fine(number(part?.y, 0)), 0, Math.max(0, room.h - h)), w, h, ...(turn ? { turn } : {}), ...(points ? { points } : {}) };
}

const turnedPoints = points => points.map(([u, v, ...corner]) => [thousandth(1 - v), u, ...corner]);

/** The corners of a shape that has them, in metres of the room: [[x, y, style, size]]; null for a circle. */
export function cornersOf(part) {
  const { x, y, w, h } = part;
  if (part.shape === 'circle') return null;
  if (part.shape === 'poly') return part.points.map(([u, v, style = 0, size = 0.5]) => [x + u * w, y + v * h, style, size]);
  const box = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const skip = part.shape === 'tri' ? [1, 2, 3, 0][part.turn ?? 0] : -1;
  return box.filter((_, index) => index !== skip).map(([px, py]) => [px, py, 0, 0.5]);
}

/** A drawn shape from its corners in metres; null when they enclose nothing. */
export function polyFrom(corners, room) {
  const list = corners.slice(0, ITEM_LIMITS.points).map(([x, y, style = 0, size = 0.5]) => [between(snap(x), 0, room.w), between(snap(y), 0, room.h), style, size])
    .filter((point, index, all) => { const next = all[(index + 1) % all.length]; return all.length < 2 || point[0] !== next[0] || point[1] !== next[1]; });
  if (list.length < 3) return null;
  const area = list.reduce((sum, [x, y], index) => { const [nx, ny] = list[(index + 1) % list.length]; return sum + x * ny - nx * y; }, 0) / 2;
  const box = boundsOf(list.map(([x, y]) => ({ x, y, w: 0, h: 0 })));
  if (Math.abs(area) < step * step / 2 || box.w < step || box.h < step) return null;
  return fitPart({ shape: 'poly', ...box, points: list.map(([x, y, style, size]) => [(x - box.x) / box.w, (y - box.y) / box.h, style, size]) }, room);
}

/** A corner moved, added after another, taken away, or given a look; a change that would leave nothing keeps the shape. */
export function moveCorner(part, index, x, y, room) {
  return polyFrom(cornersOf(part).map((point, i) => (i === index ? [x, y, point[2], point[3]] : point)), room) ?? part;
}
export function addCorner(part, after, x, y, room) {
  const corners = cornersOf(part);
  return polyFrom([...corners.slice(0, after + 1), [x, y, 0, 0.5], ...corners.slice(after + 1)], room) ?? part;
}
export function removeCorner(part, index, room) {
  return polyFrom(cornersOf(part).filter((_, i) => i !== index), room) ?? part;
}
export function styleCorner(part, index, { style, size }, room) {
  return polyFrom(cornersOf(part).map((point, i) => (i === index ? [point[0], point[1], style ?? point[2], size ?? point[3]] : point)), room) ?? part;
}

/** The edge of a shape with corners as points, the rounded and cut off ones included. */
export function outline(part) {
  const corners = cornersOf(part);
  return corners.flatMap(([x, y, style, size], index) => {
    if (!style) return [[x, y]];
    // how far the corner reaches along an edge: never past its middle
    const toward = ([ox, oy]) => { const length = Math.hypot(ox - x, oy - y) || 1; const far = Math.min(size, length / 2) / length; return [x + (ox - x) * far, y + (oy - y) * far]; };
    const from = toward(corners.at(index - 1));
    const to = toward(corners[(index + 1) % corners.length]);
    if (style === 2) return [from, to];
    return Array.from({ length: 13 }, (_, n) => { const t = n / 12; return [0, 1].map(axis => (1 - t) ** 2 * from[axis] + 2 * (1 - t) * t * [x, y][axis] + t ** 2 * to[axis]); });
  });
}

const inside = (points, x, y) => points.reduce((odd, [ax, ay], index) => {
  const [bx, by] = points[(index + 1) % points.length];
  return ((ay > y) !== (by > y) && x < ax + (y - ay) * (bx - ax) / (by - ay) ? !odd : odd);
}, false);

/** The shapes of a piece moved as one, stopped by the walls. */
export function moveParts(parts, dx, dy, room) {
  const box = boundsOf(parts);
  const x = between(snap(dx), -box.x, Math.max(-box.x, room.w - box.x - box.w));
  const y = between(snap(dy), -box.y, Math.max(-box.y, room.h - box.y - box.h));
  return parts.map(part => ({ ...part, x: part.x + x, y: part.y + y }));
}

/** One shape turned a quarter around its middle. */
export function turnPart(part, room) {
  return fitPart({ ...part, w: part.h, h: part.w, x: part.x + (part.w - part.h) / 2, y: part.y + (part.h - part.w) / 2, turn: (part.turn ?? 0) + 1, ...(part.points ? { points: turnedPoints(part.points) } : {}) }, room);
}

/** The whole piece turned a quarter around its middle. */
export function turnParts(parts, room) {
  const box = boundsOf(parts);
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const turned = parts.map(part => ({ ...part, w: part.h, h: part.w, x: cx - (part.y + part.h - cy), y: cy + (part.x - cx), turn: part.shape === 'tri' ? quarter((part.turn ?? 0) + 1) : 0, ...(part.points ? { points: turnedPoints(part.points) } : {}) }));
  const now = boundsOf(turned);
  const back = { x: between(now.x, 0, Math.max(0, room.w - now.w)) - now.x, y: between(now.y, 0, Math.max(0, room.h - now.h)) - now.y };
  return turned.map(part => fitPart({ ...part, x: part.x + back.x, y: part.y + back.y }, room));
}

/** What a piece is made of: { material, base, texture, gloss, weight }, each a short line; undefined when nothing is said. */
export function cleanLook(raw) {
  const out = {};
  for (const [key] of LOOK_FIELDS) { const value = line(raw?.[key], ITEM_LIMITS.look); if (value) out[key] = value; }
  return Object.keys(out).length ? out : undefined;
}

/** «материал — дерево; основа — четыре ножки; …» */
export function lookWords(look) {
  const clean = cleanLook(look);
  return clean ? LOOK_FIELDS.filter(([key]) => clean[key]).map(([key,, word]) => `${word} — ${clean[key]}`).join('; ') : '';
}

/** A piece made larger or smaller: every shape of it scales with the box, so the form stays. Sizes in metres. */
export function resizeParts(parts, w, h, room) {
  const box = boundsOf(parts);
  const kx = between(fine(number(w, box.w)), 0.1, room.w) / box.w;
  const ky = between(fine(number(h, box.h)), 0.1, room.h) / box.h;
  const scaled = parts.map(part => ({ ...part, x: box.x + (part.x - box.x) * kx, y: box.y + (part.y - box.y) * ky, w: part.w * kx, h: part.h * ky }));
  return moveParts(scaled.map(part => fitPart(part, { w: Infinity, h: Infinity })), 0, 0, room).map(part => fitPart(part, room));
}

export function cleanItems(raw, room) {
  const seen = new Set();
  const out = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    const id = String(item?.id ?? '').slice(0, 80);
    if (!id || seen.has(id) || out.length >= ITEM_LIMITS.perRoom) continue;
    seen.add(id);
    let parts = Array.isArray(item.parts) ? item.parts.slice(0, ITEM_LIMITS.parts) : [];
    // a piece that was a sign at a spot becomes a small square there
    if (!parts.length) parts = [{ shape: 'rect', w: 0.75, h: 0.75, x: number(item.x, 0.5) * room.w - 0.375, y: number(item.y, 0.5) * room.h - 0.375 }];
    // a room made smaller pushes the whole piece, so its shapes stay together
    parts = moveParts(parts.map(part => fitPart(part, { w: Infinity, h: Infinity })), 0, 0, room).map(part => fitPart(part, room));
    const note = line(item.note, ITEM_LIMITS.note);
    const look = cleanLook(item.look);
    out.push({ id, name: line(item.name, ITEM_LIMITS.name) || 'Вещь', ...(note ? { note } : {}), ...(look ? { look } : {}), ...(item.hidden ? { hidden: true } : {}), ...(item.rug ? { rug: true } : {}), parts });
  }
  return out;
}

export const wallLength = (room, side) => (side === 'top' || side === 'bottom' ? room.w : room.h);

/** An opening stretched by one of its ends (end: -1 the upper or left one, 1 the other); the other end stays. → { at, w } */
export function stretchOpening(room, opening, end, by) {
  const length = wallLength(room, opening.side);
  let from = opening.at * length - opening.w / 2;
  let to = from + opening.w;
  if (end < 0) from = between(snap(from + by), 0, Math.max(0, to - 0.5));
  else to = between(snap(to + by), Math.min(length, from + 0.5), length);
  return { at: Math.round((from + to) / 2 / length * 1000) / 1000, w: to - from };
}

export function cleanOpenings(raw, room) {
  const seen = new Set();
  const out = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    const id = String(item?.id ?? '').slice(0, 80);
    if (!id || seen.has(id) || out.length >= ITEM_LIMITS.openings || !Object.hasOwn(OPENINGS, item.kind) || !SIDES.includes(item.side)) continue;
    seen.add(id);
    const length = wallLength(room, item.side);
    const w = between(snap(number(item.w, OPENINGS[item.kind][2])), 0.5, Math.max(0.5, length));
    const half = Math.min(0.5, w / 2 / length);
    const note = line(item.note, ITEM_LIMITS.note);
    out.push({ id, kind: item.kind, side: item.side, at: Math.round(between(number(item.at, 0.5), half, 1 - half) * 1000) / 1000, w, ...(note ? { note } : {}) });
  }
  return out;
}

/** Where an opening is: { x, y (its middle, metres of the plan), upright, w }. */
export function openingSpot(room, opening) {
  const upright = opening.side === 'left' || opening.side === 'right';
  return upright
    ? { x: opening.side === 'left' ? room.x : room.x + room.w, y: room.y + room.h * opening.at, upright, w: opening.w }
    : { x: room.x + room.w * opening.at, y: opening.side === 'top' ? room.y : room.y + room.h, upright, w: opening.w };
}

/** The wall of a room nearest to a point of the plan: { side, at }. */
export function nearestWall(room, x, y) {
  const gaps = { top: Math.abs(y - room.y), bottom: Math.abs(y - room.y - room.h), left: Math.abs(x - room.x), right: Math.abs(x - room.x - room.w) };
  const side = SIDES.reduce((best, item) => (gaps[item] < gaps[best] ? item : best), 'top');
  const at = side === 'top' || side === 'bottom' ? (x - room.x) / room.w : (y - room.y) / room.h;
  return { side, at: between(at, 0, 1) };
}

/** A new rug in the middle of the room. */
export function newRug(id, room) {
  const w = Math.min(2.5, room.w);
  const h = Math.min(1.75, room.h);
  return { id, name: 'Ковёр', rug: true, parts: [fitPart({ shape: 'rect', w, h, x: (room.w - w) / 2, y: (room.h - h) / 2 }, room)] };
}

/** A new piece of one shape at the first free place along the walls. */
export function newItem(items, shape, id, room) {
  const w = Math.min(1, room.w);
  const h = Math.min(shape === 'rect' ? 0.75 : 1, room.h);
  const spots = [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0], [0.5, 1], [0, 0.5], [1, 0.5], [0.5, 0.5]].map(([a, b]) => ({ x: a * (room.w - w), y: b * (room.h - h) }));
  const taken = items.filter(item => !item.rug).map(item => boundsOf(item.parts));
  const free = spots.find(spot => !taken.some(box => spot.x < box.x + box.w && box.x < spot.x + w && spot.y < box.y + box.h && box.y < spot.y + h));
  return { id, name: 'Новая вещь', parts: [fitPart({ shape, w, h, ...(free ?? spots.at(-1)) }, room)] };
}

/** Templates of pieces kept for every house: { id, name, note?, hidden?, rug?, parts } with the shapes counted from the corner of the piece. */
export const TEMPLATE_LIMIT = 200;
const ROOMLESS = { w: Infinity, h: Infinity };

/** A piece as a template: its shapes move to the corner, so it can be put anywhere. */
export function cleanTemplates(raw) {
  const seen = new Set();
  const out = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    const id = String(item?.id ?? '').slice(0, 80);
    const parts = (Array.isArray(item?.parts) ? item.parts.slice(0, ITEM_LIMITS.parts) : []).map(part => fitPart(part, ROOMLESS));
    if (!id || seen.has(id) || !parts.length || out.length >= TEMPLATE_LIMIT) continue;
    seen.add(id);
    const box = boundsOf(parts);
    const note = line(item.note, ITEM_LIMITS.note);
    const look = cleanLook(item.look);
    out.push({ id, name: line(item.name, ITEM_LIMITS.name) || 'Вещь', ...(note ? { note } : {}), ...(look ? { look } : {}), ...(item.hidden ? { hidden: true } : {}), ...(item.rug ? { rug: true } : {}),
      parts: parts.map(part => ({ ...part, x: part.x - box.x, y: part.y - box.y })) });
  }
  return out;
}

/** The size of a template in metres. */
export const templateSize = template => { const { w, h } = boundsOf(template.parts); return { w, h }; };

/** A template put into a room at the first free place along the walls, as a new piece. */
export function placeTemplate(items, template, id, room) {
  const { w, h } = templateSize(template);
  const fitW = Math.min(w, room.w);
  const fitH = Math.min(h, room.h);
  const spots = [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0], [0.5, 1], [0, 0.5], [1, 0.5], [0.5, 0.5]].map(([a, b]) => ({ x: a * (room.w - fitW), y: b * (room.h - fitH) }));
  const taken = items.filter(item => !item.rug).map(item => boundsOf(item.parts));
  const free = template.rug ? spots[8] : spots.find(spot => !taken.some(box => spot.x < box.x + box.w && box.x < spot.x + fitW && spot.y < box.y + box.h && box.y < spot.y + fitH)) ?? spots.at(-1);
  const parts = moveParts(template.parts.map(part => ({ ...part, x: part.x + snap(free.x), y: part.y + snap(free.y) })), 0, 0, room).map(part => fitPart(part, room));
  return { id, name: template.name, ...(template.note ? { note: template.note } : {}), ...(template.look ? { look: template.look } : {}), ...(template.hidden ? { hidden: true } : {}), ...(template.rug ? { rug: true } : {}), parts };
}

/** The next shape of a piece: it stands against the right side of what there is, else below it. */
export function addPart(parts, shape, room) {
  const box = boundsOf(parts);
  const last = parts.at(-1);
  const size = { shape, w: 0.75, h: 0.75 };
  if (box.x + box.w + size.w <= room.w) return fitPart({ ...size, x: box.x + box.w, y: last.y }, room);
  return fitPart({ ...size, x: last.x, y: box.y + box.h + size.h <= room.h ? box.y + box.h : box.y - size.h }, room);
}

/** Whether a point (metres from the corner of the room) is covered by a shape. */
function covers(part, x, y) {
  const u = (x - part.x) / part.w;
  const v = (y - part.y) / part.h;
  if (u < 0 || u > 1 || v < 0 || v > 1) return false;
  if (part.shape === 'circle') return (u - 0.5) ** 2 + (v - 0.5) ** 2 <= 0.25;
  if (part.shape === 'poly') return inside(outline(part), x, y);
  if (part.shape === 'tri') return [v >= u, v <= 1 - u, v <= u, v >= 1 - u][part.turn ?? 0];
  return true;
}

/** Where the name of a shape stands: its middle, or for a bent shape the covered spot nearest to it that has the most around. */
export function labelSpot(part) {
  const spots = [[0.5, 0.5], [0.3, 0.5], [0.7, 0.5], [0.5, 0.3], [0.5, 0.7], [0.2, 0.5], [0.8, 0.5], [0.5, 0.2], [0.5, 0.8], [0.2, 0.8], [0.8, 0.8], [0.2, 0.2], [0.8, 0.2]]
    .map(([u, v]) => [part.x + u * part.w, part.y + v * part.h]);
  const roomy = ([x, y]) => [[0, 0], [-0.15, 0], [0.15, 0], [0, -0.1], [0, 0.1]].every(([u, v]) => covers(part, x + u * part.w, y + v * part.h));
  const [x, y] = part.shape === 'poly' ? spots.find(roomy) ?? spots.find(([a, b]) => covers(part, a, b)) ?? spots[0] : spots[0];
  return { x, y };
}

/** The cells of the floor a set of shapes covers. */
function cellsOf(parts, room) {
  const across = Math.max(1, Math.round(room.w / 0.125));
  const down = Math.max(1, Math.round(room.h / 0.125));
  const out = new Set();
  for (const part of parts) {
    for (let col = Math.floor(part.x / room.w * across); col < Math.min(across, Math.ceil((part.x + part.w) / room.w * across)); col += 1) {
      for (let row = Math.floor(part.y / room.h * down); row < Math.min(down, Math.ceil((part.y + part.h) / room.h * down)); row += 1) {
        if (covers(part, (col + 0.5) * room.w / across, (row + 0.5) * room.h / down)) out.add(col * 1000 + row);
      }
    }
  }
  return out;
}

/** Whether two sets of shapes overlap or stand flush along at least a quarter of a metre (a corner to a corner does not count). */
export function touching(a, b, room) {
  const first = cellsOf(a, room);
  const second = cellsOf(b, room);
  let sides = 0;
  for (const cell of first) {
    if (second.has(cell)) return true;
    sides += [1, -1, 1000, -1000].filter(by => second.has(cell + by)).length;
  }
  return sides >= 2;
}

/** Two pieces made one by hand: the first keeps its name unless it has none yet; both descriptions stay. → the items, or null when there are too many shapes. */
export function joinItems(items, id, otherId) {
  const first = items.find(item => item.id === id);
  const other = items.find(item => item.id === otherId);
  if (!first || !other || first === other || first.parts.length + other.parts.length > ITEM_LIMITS.parts) return null;
  const name = UNNAMED.includes(first.name) ? other.name : first.name;
  const note = [...new Set([first.note, other.note].filter(Boolean))].join('; ').slice(0, ITEM_LIMITS.note);
  const joined = { ...first, name, ...(note ? { note } : {}), parts: [...first.parts, ...other.parts] };
  return items.filter(item => item !== other).map(item => (item === first ? joined : item));
}

/**
 * A piece taken apart: shapes that touch stay together, each such heap becomes a piece; when all of it is one heap, every shape
 * becomes a piece. The first keeps the name and the description, the rest wait for names of their own. → the new pieces.
 */
export function splitItem(item, room) {
  let heaps = [];
  for (const part of item.parts) {
    const near = heaps.filter(heap => touching(heap, [part], room));
    heaps = [...heaps.filter(heap => !near.includes(heap)), [...near.flat(), part]];
  }
  if (heaps.length < 2) heaps = item.parts.map(part => [part]);
  heaps.sort((a, b) => item.parts.indexOf(a.find(part => part === item.parts[0]) ? item.parts[0] : a[0]) - item.parts.indexOf(b.find(part => part === item.parts[0]) ? item.parts[0] : b[0]));
  return heaps.map((parts, index) => (index
    ? { id: `${item.id}-${index}`.slice(-80), name: UNNAMED[0], ...(item.hidden ? { hidden: true } : {}), ...(item.rug ? { rug: true } : {}), parts }
    : { ...item, parts }));
}

/**
 * A piece that has just come flush against another becomes one with it: when one of them has no name of its own yet, or both are
 * called the same (two things with their own names stay two). before: the shapes it had; what touched already stays apart.
 * → { items, id } — id: the piece the changed one is now part of.
 */
export function mergeTouching(items, id, before, room) {
  let list = items;
  let current = id;
  for (;;) {
    const mine = list.find(item => item.id === current);
    const other = mine && list.find(item => item !== mine && Boolean(item.hidden) === Boolean(mine.hidden) && Boolean(item.rug) === Boolean(mine.rug)
      && (UNNAMED.includes(mine.name) || UNNAMED.includes(item.name) || mine.name === item.name)
      && mine.parts.length + item.parts.length <= ITEM_LIMITS.parts
      && touching(mine.parts, item.parts, room) && !(before.length && touching(before, item.parts, room)));
    if (!other) return { items: list, id: current };
    const [kept, gone] = UNNAMED.includes(other.name) && !UNNAMED.includes(mine.name) ? [mine, other] : [other, mine];
    const note = kept.note || gone.note;
    const joined = { ...kept, ...(note ? { note } : {}), parts: [...kept.parts, ...gone.parts] };
    list = list.filter(item => item !== gone).map(item => (item === kept ? joined : item));
    current = kept.id;
  }
}

const third = value => (value < 0.3 ? 0 : value > 0.7 ? 2 : 1);
// [depth from the door][across: left, middle, right]
const FROM_DOOR = [
  ['в углу слева от входа', 'у входа', 'в углу справа от входа'],
  ['у левой стены', 'в центре', 'у правой стены'],
  ['в дальнем левом углу', 'у дальней стены, напротив входа', 'в дальнем правом углу'],
];
// without a door: as on the picture
const ON_PLAN = [
  ['в верхнем левом углу', 'у верхней стены', 'в верхнем правом углу'],
  ['у левой стены', 'в центре', 'у правой стены'],
  ['в нижнем левом углу', 'у нижней стены', 'в нижнем правом углу'],
];

/** The side of the room its door is in: 'top' | 'bottom' | 'left' | 'right'; '' without a door. door: { x, y, upright }. */
export function doorSide(room, door) {
  if (!door) return '';
  if (door.upright) return Math.abs(door.x - room.x) <= 0.5 ? 'left' : 'right';
  return Math.abs(door.y - room.y) <= 0.5 ? 'top' : 'bottom';
}

/** Where a spot (shares of the room) is, in words. `side`: where the door is. */
export function placeOf({ x, y }, side) {
  if (!side) return ON_PLAN[third(y)][third(x)];
  // across: 0 on the left hand of who walks in; depth: 0 at the door
  const [across, depth] = side === 'bottom' ? [x, 1 - y] : side === 'top' ? [1 - x, y] : side === 'left' ? [y, x] : [1 - y, 1 - x];
  return FROM_DOOR[third(depth)][third(across)];
}

// the names of the walls for who has come in by the door of a side
const WALLS = {
  bottom: { bottom: 'стены со входом', top: 'дальней стены', left: 'левой стены', right: 'правой стены' },
  top: { top: 'стены со входом', bottom: 'дальней стены', right: 'левой стены', left: 'правой стены' },
  left: { left: 'стены со входом', right: 'дальней стены', top: 'левой стены', bottom: 'правой стены' },
  right: { right: 'стены со входом', left: 'дальней стены', bottom: 'левой стены', top: 'правой стены' },
  '': { top: 'верхней стены', bottom: 'нижней стены', left: 'левой стены', right: 'правой стены' },
};

const metres = value => String(Math.round(value * 20) / 20).replace('.', ',');
const CELL = 0.125;

/** The empty heaps inside the box of a piece: [{ share, sides (the sides of the box it reaches), boxy (a straight-edged bite) }]. */
function bites(parts) {
  const box = boundsOf(parts);
  const across = Math.max(1, Math.round(box.w / CELL));
  const down = Math.max(1, Math.round(box.h / CELL));
  const empty = new Set();
  for (let col = 0; col < across; col += 1) {
    for (let row = 0; row < down; row += 1) {
      if (!parts.some(part => covers(part, box.x + (col + 0.5) * box.w / across, box.y + (row + 0.5) * box.h / down))) empty.add(row * across + col);
    }
  }
  const out = [];
  const total = across * down;
  const filled = (total - empty.size) / total;
  while (empty.size) {
    const queue = [empty.values().next().value];
    empty.delete(queue[0]);
    for (let at = 0; at < queue.length; at += 1) {
      const cell = queue[at];
      const col = cell % across;
      for (const next of [col > 0 ? cell - 1 : -1, col < across - 1 ? cell + 1 : -1, cell - across, cell + across]) {
        if (empty.delete(next)) queue.push(next);
      }
    }
    const cols = queue.map(cell => cell % across);
    const rows = queue.map(cell => Math.floor(cell / across));
    const [left, right, top, bottom] = [Math.min(...cols), Math.max(...cols), Math.min(...rows), Math.max(...rows)];
    out.push({
      share: queue.length / total,
      sides: [...(top === 0 ? ['top'] : []), ...(bottom === down - 1 ? ['bottom'] : []), ...(left === 0 ? ['left'] : []), ...(right === across - 1 ? ['right'] : [])],
      boxy: queue.length / ((right - left + 1) * (bottom - top + 1)) >= 0.7,
    });
  }
  return { filled, holes: out.filter(item => item.share >= 0.07) };
}

/** Whether a drawn shape has a corner sharper than sixty degrees. */
const pointed = part => {
  const corners = part.shape === 'poly' ? cornersOf(part) : [];
  return corners.some(([x, y, style], index) => {
    if (style) return false;
    const [ax, ay] = corners.at(index - 1);
    const [bx, by] = corners[(index + 1) % corners.length];
    const cos = ((ax - x) * (bx - x) + (ay - y) * (by - y)) / (Math.hypot(ax - x, ay - y) * Math.hypot(bx - x, by - y) || 1);
    return cos > 0.5;
  });
};

/** The side a half-round piece bulges to (a box with two neighbouring corners rounded as far as they go), else null. */
function arcSide(part) {
  if (part.shape !== 'poly' || part.points.length !== 4) return null;
  const round = part.points.map((point, index) => (point[2] === 1 ? index : -1)).filter(index => index >= 0);
  if (round.length !== 2 || (round[1] - round[0] + 4) % 4 > 1 && (round[0] - round[1] + 4) % 4 > 1) return null;
  const [a, b] = round.map(index => part.points[index]);
  const gap = Math.hypot((a[0] - b[0]) * part.w, (a[1] - b[1]) * part.h);
  if (a[3] < gap * 0.45 || b[3] < gap * 0.45) return null;
  const [u, v] = [(a[0] + b[0]) / 2 - 0.5, (a[1] + b[1]) / 2 - 0.5];
  return Math.abs(u) > Math.abs(v) ? (u < 0 ? 'left' : 'right') : (v < 0 ? 'top' : 'bottom');
}

/** The look of a piece in words, as seen from the door: «буквой «Г», вырез в дальнем правом углу», «круглая форма»… */
export function shapeWords(room, parts, side) {
  const box = boundsOf(parts);
  const long = Math.max(box.w, box.h) / Math.min(box.w, box.h);
  const [only] = parts;
  const heaps = parts.reduce((list, part) => {
    const near = list.filter(heap => touching(heap, [part], room));
    return [...list.filter(heap => !near.includes(heap)), [...near.flat(), part]];
  }, []).length;
  const edges = [
    ...(parts.some(part => part.points?.some(point => point[2] === 1)) ? ['углы скруглены'] : []),
    ...(parts.some(part => part.points?.some(point => point[2] === 2)) ? ['углы срезаны'] : []),
    ...(parts.length > 1 && parts.some(part => part.shape === 'circle') ? ['края местами округлые'] : []),
    ...(parts.some(pointed) ? ['есть острый угол'] : []),
  ];
  const toward = wall => `в сторону ${WALLS[side][wall]}`;
  const corner = sides => placeOf({ x: sides.includes('left') ? 0 : 1, y: sides.includes('top') ? 0 : 1 }, side);
  const bulge = parts.length === 1 ? arcSide(only) : null;
  let form;
  if (bulge) form = `полукруглая, выпуклой стороной ${toward(bulge)}`;
  else if (parts.length === 1 && only.shape === 'circle') form = long < 1.2 ? 'круглая' : 'овальная';
  else if (parts.length === 1 && cornersOf(only).length === 3) form = 'треугольная';
  else if (heaps > 1) form = `из отдельных частей (${heaps})`;
  else {
    const { filled, holes } = bites(parts);
    const corners = holes.filter(hole => hole.sides.length === 2);
    const notches = holes.filter(hole => hole.sides.length === 1);
    if (!holes.length || filled >= 0.92) form = long >= 3 ? 'длинная узкая прямая' : long < 1.2 ? 'квадратная' : 'прямоугольная';
    else if (holes.length === 1 && !holes[0].sides.length) form = 'рамкой или кольцом, середина пустая';
    else if (notches.length === 1) form = `буквой «П», проём смотрит ${toward(notches[0].sides[0])}`;
    else if (holes.length === 1 && corners.length === 1) form = corners[0].boxy ? `буквой «Г», вырез ${corner(corners[0].sides)}` : `со скошенной стороной, скос ${corner(corners[0].sides)}`;
    else if (holes.length === 2 && corners.length === 2) {
      const shared = corners[0].sides.find(wall => corners[1].sides.includes(wall));
      form = !shared ? 'уступами, зигзагом' : corners.every(hole => hole.boxy) ? `буквой «Т», узкая часть смотрит ${toward(shared)}` : `сужается ${toward(shared)}`;
    } else if (holes.length === 4 && corners.length === 4) form = corners.every(hole => hole.boxy) ? 'крестом' : 'скруглённая или ромбом';
    else if (holes.length === 1 && holes[0].sides.length === 3) form = `сужается ${toward(holes[0].sides.find(wall => !holes[0].sides.includes({ top: 'bottom', bottom: 'top', left: 'right', right: 'left' }[wall])))}`;
    else form = 'неправильной формы';
  }
  return [`форма: ${form}`, ...edges].join(', ');
}

/** Where a piece stands and how much room it takes: along which walls, how big, what share of the floor. */
export function pieceWords(room, parts, side) {
  const across = Math.max(1, Math.round(room.w / CELL));
  const down = Math.max(1, Math.round(room.h / CELL));
  const filled = (col, row) => parts.some(part => covers(part, (col + 0.5) * room.w / across, (row + 0.5) * room.h / down));
  let cells = 0;
  for (let col = 0; col < across; col += 1) for (let row = 0; row < down; row += 1) if (filled(col, row)) cells += 1;
  const along = {
    top: [across, col => filled(col, 0)], bottom: [across, col => filled(col, down - 1)],
    left: [down, row => filled(0, row)], right: [down, row => filled(across - 1, row)],
  };
  const walls = SIDES.map(wall => {
    const [count, at] = along[wall];
    let hit = 0;
    for (let i = 0; i < count; i += 1) if (at(i)) hit += 1;
    return { wall, share: hit / count, length: hit * wallLength(room, wall) / count };
  }).filter(item => item.share >= 0.4 || item.length >= 1.5);
  const box = boundsOf(parts);
  const floor = cells / (across * down);
  const size = `занимает ${metres(box.w)}×${metres(box.h)} м`;
  const amount = floor >= 0.75 ? 'почти весь пол' : floor >= 0.42 ? 'около половины пола' : floor >= 0.28 ? 'около трети пола' : floor >= 0.18 ? 'около четверти пола' : '';
  const place = walls.length
    ? walls.map(item => `вдоль ${WALLS[side][item.wall]}${item.share >= 0.8 ? ' (во всю длину)' : ''}`).join(' и ')
    : placeOf({ x: (box.x + box.w / 2) / room.w, y: (box.y + box.h / 2) / room.h }, side);
  return `${place}; ${size}${amount ? `, ${amount}` : ''}`;
}

/** Whether a piece stands within half a metre of a window of its room. */
function byWindow(room, parts, windows) {
  return windows.some(window => {
    const spot = openingSpot({ ...room, x: 0, y: 0 }, window);
    const box = boundsOf(parts);
    const reach = { x: spot.upright ? 0 : spot.w / 2, y: spot.upright ? spot.w / 2 : 0 };
    const dx = Math.max(0, box.x - (spot.x + reach.x), spot.x - reach.x - box.x - box.w);
    const dy = Math.max(0, box.y - (spot.y + reach.y), spot.y - reach.y - box.y - box.h);
    return Math.hypot(dx, dy) <= 0.5;
  });
}

/** What stands near a piece, as seen from the door: «ближе ко входу, примерно в 2 м: лестница». others: [{ name, box, reach }]. */
function nearWords(box, others, side) {
  const gap = (from, size, other, otherSize) => (other > from + size ? other - from - size : other + otherSize < from ? other + otherSize - from : 0);
  // [to the right, away from the door] of who has come in
  const turned = (x, y) => ({ bottom: [x, -y], top: [-x, y], left: [y, x], right: [-y, -x] })[side];
  return others.map(other => {
    const gx = gap(box.x, box.w, other.box.x, other.box.w);
    const gy = gap(box.y, box.h, other.box.y, other.box.h);
    return { ...other, gx, gy, far: Math.hypot(gx, gy) };
  }).filter(other => other.far <= other.reach).sort((a, b) => a.far - b.far).slice(0, 3).map(other => {
    const distance = other.far < 0.4 ? 'вплотную' : `примерно в ${String(Math.round(other.far * 2) / 2).replace('.', ',')} м`;
    let where = '';
    if (side) {
      const centres = [other.box.x + other.box.w / 2 - box.x - box.w / 2, other.box.y + other.box.h / 2 - box.y - box.h / 2];
      const [across, depth] = turned(...(other.gx || other.gy ? [other.gx, other.gy] : centres));
      const words = [
        ...(Math.abs(depth) * 2 >= Math.abs(across) && depth ? [depth > 0 ? 'дальше от входа' : 'ближе ко входу'] : []),
        ...(Math.abs(across) * 2 >= Math.abs(depth) && across ? [across > 0 ? 'правее' : 'левее'] : []),
      ];
      where = words.length ? `${words.join(' и ')}, ` : '';
    }
    return `${where}${distance}: ${other.name}`;
  }).join('; ');
}

/** What the walls of a room are called for who has come in by the door of a side, in the order they are told. */
export function wallNames(side) {
  return side
    ? [[side, 'стена со входом'], ...['дальней', 'левой', 'правой'].map(word => [SIDES.find(item => WALLS[side][item] === `${word} стены`), `${word.replace(/ей$/, 'яя').replace(/ой$/, 'ая')} стена`])]
    : [['top', 'верхняя стена'], ['bottom', 'нижняя стена'], ['left', 'левая стена'], ['right', 'правая стена']];
}

/** Whether a good part of one piece (or of the other) lies over the other: a table on a rug, a hatch under it. */
function liesOn(parts, under, room) {
  const mine = cellsOf(parts, room);
  const base = cellsOf(under, room);
  const shared = [...mine].filter(cell => base.has(cell)).length;
  return shared > 0 && shared >= Math.min(mine.size, base.size) * 0.15;
}

const tail = note => (note ? ` — ${note.replace(/[.;]+$/, '')}` : '');

/**
 * The windows, the doors put by hand and the pieces of one room in words; '' when there is nothing. `hidden: false` leaves the hidden ones out.
 * What the plan knows around the room: walls { [side]: what is on or behind it }, behind(opening) — where a door leads,
 * landmarks [{ name, box (metres from the corner of the room) }] — stairs and the like.
 */
export function furnitureWords(room, side, { hidden = true, walls = null, behind = null, landmarks = [], within = [] } = {}) {
  const items = cleanItems(room?.items, room);
  const openings = cleanOpenings(room?.openings, room);
  const windows = openings.filter(item => item.kind === 'window');
  const rugs = items.filter(item => item.rug && !item.hidden);
  const quoted = list => list.map(item => `«${item.name}»`).join(' и ');
  const told = item => {
    // a rug says what stands on it; a piece says which rug it stands on (a hidden one: lies under)
    const rug = item.rug ? [] : rugs.filter(other => liesOn(item.parts, other.parts, room));
    const on = item.rug ? items.filter(other => !other.rug && !other.hidden && liesOn(other.parts, item.parts, room)) : [];
    const around = item.rug ? [] : [
      ...items.filter(other => other !== item && !other.hidden && !other.rug).map(other => ({ name: `«${other.name}»`, box: boundsOf(other.parts), reach: 1.5 })),
      ...landmarks.map(other => ({ ...other, reach: 3 })),
    ];
    const layer = [
      ...(item.rug ? [', это ковёр на полу'] : []),
      ...(rug.length ? [item.hidden ? `, под ковром ${quoted(rug)}` : `, стоит на ковре ${quoted(rug)}`] : []),
      ...(on.length ? [`, на нём стоят ${quoted(on)}`] : []),
    ].join('');
    const near = nearWords(boundsOf(item.parts), around, side);
    const made = lookWords(item.look);
    return `- ${item.name}: ${shapeWords(room, item.parts, side)}; ${pieceWords(room, item.parts, side)}${made ? `; ${made}` : ''}${!item.rug && byWindow(room, item.parts, windows) ? ', у окна' : ''}${layer}${tail(item.note)}.${near ? ` Рядом: ${near}.` : ''}`;
  };
  const opening = item => `- ${OPENINGS[item.kind][1]}${item.kind === 'door' && behind?.(item) ? ` в ${behind(item)}` : ''}: на ${WALLS[side][item.side].replace('стены', 'стене')}, ${item.w >= wallLength(room, item.side) * 0.8 ? 'во всю стену' : `шириной ${metres(item.w)} м`}${tail(item.note)}.`;
  const seen = items.filter(item => !item.hidden);
  const secret = hidden ? items.filter(item => item.hidden) : [];
  if (!openings.length && !seen.length && !secret.length) return '';
  const legend = walls ? [side ? 'Стены комнаты, если стоять у входа:' : 'Стены комнаты:', ...wallNames(side).map(([wall, name]) => `- ${name}: ${walls[wall]}.`)] : [];
  return [
    ...legend,
    ...(within.length ? [`Внутри этой комнаты есть свои помещения: ${within.join('; ')}.`] : []),
    ...(openings.length ? ['Окна и двери:', ...openings.map(opening)] : []),
    ...(seen.length ? [side ? 'Если смотреть от входа:' : 'По плану:', ...seen.map(told)] : []),
    ...(secret.length ? ['Спрятано (не на виду: находят, только если ищут именно там; само не обнаруживается):', ...secret.map(told)] : []),
  ].join('\n');
}
