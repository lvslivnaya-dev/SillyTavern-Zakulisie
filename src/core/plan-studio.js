/**
 * What the planning studio does to a plan, apart from the screen: one staircase shown on both floors, a corridor that grows by itself
 * between rooms built opposite each other, a room added beside another one. Pure: a plan in, a plan out.
 */
import { cleanPlan } from './house-plan.js';

const MIN_GAP = 1.5; // narrower than this is no corridor
const MAX_GAP = 3;
const half = value => Math.round(value * 2) / 2;
const overlap = (a1, a2, b1, b2) => Math.min(a2, b2) - Math.max(a1, b1);
const touches = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const GEOMETRY = ['x', 'y', 'w', 'h', 'turn', 'under'];

/** The floors one can walk on, from the bottom: the yard (level 0) is not one of them. */
const indoor = plan => plan.floors.filter(floor => floor.level !== 0).sort((a, b) => a.level - b.level);

/**
 * One staircase on two floors. A stairs room with a `link` and no `top` is the original; its partner (`top: true`) stands on the floor
 * above in the same place and turned the same way. Stairs of old plans have no link and are left alone, unless the floor above holds
 * stairs standing on top of them: those are tied together.
 */
export function shareStairs(plan) {
  const floors = indoor(plan);
  let next = plan;
  const change = (id, changes) => { next = { ...next, floors: next.floors.map(floor => ({ ...floor, rooms: floor.rooms.map(room => (room.id === id ? { ...room, ...changes } : room)) })) }; };
  const stairsOf = level => (next.floors.find(floor => floor.level === level)?.rooms ?? []).filter(room => room.kind === 'stairs');
  for (let index = 0; index < floors.length - 1; index += 1) {
    const [low, high] = [floors[index].level, floors[index + 1].level];
    // an old pair standing one over the other
    for (const lower of stairsOf(low).filter(room => !room.link)) {
      const upper = stairsOf(high).find(room => !room.link && overlap(lower.x, lower.x + lower.w, room.x, room.x + room.w) * overlap(lower.y, lower.y + lower.h, room.y, room.y + room.h) >= Math.min(lower.w * lower.h, room.w * room.h) / 2);
      if (upper) { change(lower.id, { link: lower.id }); change(upper.id, { link: lower.id, top: true }); }
    }
    for (const original of stairsOf(low).filter(room => room.link && !room.top)) {
      const partner = stairsOf(high).find(room => room.link === original.link && room.top);
      const box = Object.fromEntries(GEOMETRY.map(key => [key, original[key]]).filter(([, value]) => value !== undefined));
      if (partner) change(partner.id, { ...Object.fromEntries(GEOMETRY.map(key => [key, undefined])), ...box });
      else {
        const target = next.floors.find(floor => floor.level === high);
        const id = `${original.id}@up`;
        next = { ...next, floors: next.floors.map(floor => (floor === target ? { ...floor, rooms: [...floor.rooms, { id, name: original.name, kind: 'stairs', ...box, link: original.link, top: true }] } : floor)) };
      }
    }
  }
  return cleanPlan(next) ?? plan;
}

/** A staircase moved, turned or stretched on one floor moves on the other too. */
export function changeStairs(plan, roomId, changes) {
  const room = plan.floors.flatMap(floor => floor.rooms).find(item => item.id === roomId);
  const moves = Object.fromEntries(GEOMETRY.filter(key => key in changes).map(key => [key, changes[key]]));
  return shareStairs({ ...plan, floors: plan.floors.map(floor => ({ ...floor, rooms: floor.rooms.map(item => (item.id === roomId || (room?.link && item.link === room.link && item.kind === 'stairs') ? { ...item, ...moves } : item)) })) });
}

/** A room removed; the stairs take their other half with them. */
export function removeRoom(plan, roomId) {
  const room = plan.floors.flatMap(floor => floor.rooms).find(item => item.id === roomId);
  const gone = item => item.id === roomId || (room?.kind === 'stairs' && room.link && item.kind === 'stairs' && item.link === room.link);
  return { ...plan, floors: plan.floors.map(floor => ({ ...floor, rooms: floor.rooms.filter(item => !gone(item)) })) };
}

/** The rooms of the floor below, to be seen under the one being built (the yard is not under anything). */
export function floorBelow(plan, level) {
  return indoor(plan).filter(floor => floor.level < level).at(-1) ?? null;
}

/**
 * Two rooms built opposite each other with a strip of 1.5–3 m between them (their sides facing over at least a metre and a half):
 * a corridor fills the strip, as long as the two rooms together, or the corridor already there grows. Returns { floor, made }.
 */
export function autoCorridors(floor, roomId) {
  const room = floor.rooms.find(item => item.id === roomId);
  if (!room || room.kind !== 'room') return { floor, made: 0 };
  let rooms = floor.rooms;
  let made = 0;
  for (const other of floor.rooms.filter(item => item.kind === 'room' && item.id !== room.id)) {
    const across = [
      { gap: other.x - (room.x + room.w), along: [room.y, room.y + room.h, other.y, other.y + other.h], upright: true, at: room.x + room.w },
      { gap: room.x - (other.x + other.w), along: [room.y, room.y + room.h, other.y, other.y + other.h], upright: true, at: other.x + other.w },
      { gap: other.y - (room.y + room.h), along: [room.x, room.x + room.w, other.x, other.x + other.w], upright: false, at: room.y + room.h },
      { gap: room.y - (other.y + other.h), along: [room.x, room.x + room.w, other.x, other.x + other.w], upright: false, at: other.y + other.h },
    ].find(side => side.gap >= MIN_GAP - 1e-9 && side.gap <= MAX_GAP + 1e-9 && overlap(...side.along) >= MIN_GAP - 1e-9);
    if (!across) continue;
    const from = Math.min(across.along[0], across.along[2]);
    const to = Math.max(across.along[1], across.along[3]);
    // the strip as long as both rooms, else only where they face each other; a room in the way takes the strip down to the overlap
    const strips = [[from, to], [Math.max(across.along[0], across.along[2]), Math.min(across.along[1], across.along[3])]];
    const strip = ([a, b]) => (across.upright ? { x: across.at, y: a, w: across.gap, h: b - a } : { x: a, y: across.at, w: b - a, h: across.gap });
    const blockers = box => rooms.filter(item => item.kind !== 'corridor' && item.id !== room.id && item.id !== other.id && touches(box, item));
    const pick = strips.map(strip).find(box => !blockers(box).length);
    if (!pick) continue;
    // an existing corridor along the same strip grows; any other corridor in the way means: leave it
    const meeting = rooms.filter(item => item.kind === 'corridor' && touches(pick, item));
    const same = meeting.find(item => (across.upright ? item.x === pick.x && item.w === pick.w : item.y === pick.y && item.h === pick.h));
    if (meeting.length && !same) continue;
    if (same) {
      const grown = across.upright ? { y: Math.min(same.y, pick.y), h: Math.max(same.y + same.h, pick.y + pick.h) - Math.min(same.y, pick.y) } : { x: Math.min(same.x, pick.x), w: Math.max(same.x + same.w, pick.x + pick.w) - Math.min(same.x, pick.x) };
      if (Object.entries(grown).every(([key, value]) => same[key] === value)) continue;
      rooms = rooms.map(item => (item === same ? { ...item, ...grown } : item));
    } else {
      rooms = [...rooms, { id: `corridor-${Date.now().toString(36)}-${rooms.length}`, name: 'Коридор', kind: 'corridor', ...pick }];
    }
    made += 1;
  }
  return made ? { floor: { ...floor, rooms }, made } : { floor, made: 0 };
}

/**
 * A new room beside a picked one: `side` is the side of the picked room (left, right, top, bottom); with `corridor` a strip of 2 m
 * is left between them for the corridor. It is shifted along the side until it stands on free ground.
 */
export function roomBeside(floor, base, side, { w = 4, h = 3.5, corridor = true } = {}) {
  const gap = corridor ? 2 : 0;
  const box = k => {
    const shift = k * 0.5 * (k % 2 ? 1 : -1);
    const [x, y] = side === 'right' ? [base.x + base.w + gap, base.y + shift] : side === 'left' ? [base.x - gap - w, base.y + shift] : side === 'bottom' ? [base.x + shift, base.y + base.h + gap] : [base.x + shift, base.y - gap - h];
    return { x: half(x), y: half(y), w, h };
  };
  for (let k = 0; k < 40; k += 1) {
    const spot = box(k);
    if (spot.x >= 0 && spot.y >= 0 && !floor.rooms.some(item => item.kind !== 'corridor' && touches(spot, item))) return spot;
  }
  return null;
}
