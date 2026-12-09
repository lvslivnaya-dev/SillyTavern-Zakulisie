/**
 * Trip tracker of the encyclopedia: ways of moving (on foot, on horseback, a ship, and the user's own), how fast each goes in which
 * conditions, the shortest road between two places, and how long a trip takes. Pure: no DOM, no SillyTavern.
 *
 * A way of moving belongs to a world (`world.modes`; a world that has none of its own uses the starting set):
 *   { id, name, icon, speed (km per hour on the move), hours (the usual day's stretch in hours: only a guide, used for a road given in days), from (kept, unused),
 *     kinds: ['road'|'drive'|'foot'|'sea'|'pass'] (what it can go along), rules: [{ id, note, when: { parts, seasons, weather, kinds, tags }, factor }] }
 * A rule changes the speed while ALL of its conditions hold (an empty condition holds always): the factor multiplies the speed
 * (0.5 – half as fast, 2 – twice as fast, 0 – cannot move). Rules that hold together multiply.
 *   parts    – morning | day | evening | night (the part of the day the party is moving in)
 *   seasons  – names of the seasons of the story's calendar (free text)
 *   weather  – kinds of the weather (core/weather.js)
 *   kinds    – the kind of the road: road | drive (a roadway) | foot (a footway) | sea | pass
 *   tags     – the user's own conditions («в обозе», «ночной марш»): the trip carries them, all of the rule's tags must be there
 *
 * The roads are the world's `edges` (km, kind, a hand-set number of days per way of moving, a speed multiplier per way of moving).
 */
import { uniqueId } from './ids.js';
import { WEATHER_KIND_IDS } from './weather.js';
import { mapTripRoute, surroundings } from './town-route.js';

export const TRAVEL_PARTS = Object.freeze(['morning', 'day', 'evening', 'night']);
export const PART_LABELS = Object.freeze({ morning: 'утро', day: 'день', evening: 'вечер', night: 'ночь' });
export const ROAD_KINDS = Object.freeze(['road', 'drive', 'foot', 'sea', 'pass']);
export const ROAD_LABELS = Object.freeze({ road: 'дорога', drive: 'проезжая часть', foot: 'пеший ход', sea: 'море', pass: 'перевал' });
/** A sign of a way of moving is a symbol or emoji, or a picture the user uploaded (its stored path). */
export const isPictureIcon = icon => /\.(png|jpe?g|webp|gif)$/i.test(String(icon ?? ''));
/** The sign as text (for the model and for plain lines): a picture has no text, so it is left out. */
export const modeGlyph = mode => (isPictureIcon(mode?.icon) ? '' : String(mode?.icon ?? ''));

export const TRAVEL_LIMITS = Object.freeze({ modes: 20, rules: 24, name: 40, icon: 200, note: 80, item: 40, items: 12, speed: [0.05, 2000], factor: [0, 20], horizonDays: 400 });
const MINUTES_PER_DAY = 1440;

const cleanText = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const clone = value => JSON.parse(JSON.stringify(value));
function number(value, [min, max]) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : undefined;
}
function list(raw, allowed, max = TRAVEL_LIMITS.items) {
  const out = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    const value = allowed ? (allowed.includes(item) ? item : null) : cleanText(item, TRAVEL_LIMITS.item);
    if (value && !out.includes(value)) out.push(value);
    if (out.length >= max) break;
  }
  return out;
}

/** The starting set. Every number is a plain default: change them in the encyclopedia to fit the world. */
export const DEFAULT_MODES = Object.freeze([
  { id: 'foot', name: 'Пешком', icon: '🚶', speed: 4, hours: 8, from: 7, kinds: ['road', 'drive', 'foot', 'pass'], rules: [
    { id: 'foot-rain', note: 'Дождь', when: { weather: ['rain'] }, factor: 0.8 },
    { id: 'foot-snow', note: 'Снег', when: { weather: ['snow'] }, factor: 0.6 },
    { id: 'foot-storm', note: 'Гроза', when: { weather: ['storm'] }, factor: 0.5 },
  ] },
  { id: 'horse', name: 'Верхом', icon: '🐎', speed: 7, hours: 8, from: 7, kinds: ['road', 'drive', 'pass'], rules: [
    { id: 'horse-snow', note: 'Снег', when: { weather: ['snow'] }, factor: 0.6 },
    { id: 'horse-storm', note: 'Гроза', when: { weather: ['storm'] }, factor: 0.5 },
    { id: 'horse-night', note: 'Ночью в темноте', when: { parts: ['night'] }, factor: 0.5 },
  ] },
  { id: 'cart', name: 'Повозка', icon: '🛒', speed: 4, hours: 8, from: 7, kinds: ['road', 'drive'], rules: [
    { id: 'cart-rain', note: 'Грязь после дождя', when: { weather: ['rain'] }, factor: 0.6 },
    { id: 'cart-snow', note: 'Снег', when: { weather: ['snow'] }, factor: 0.5 },
  ] },
  { id: 'car', name: 'Машина', icon: '🚗', speed: 30, hours: 8, from: 7, kinds: ['road', 'drive'], rules: [
    { id: 'car-snow', note: 'Снег', when: { weather: ['snow'] }, factor: 0.6 },
  ] },
  { id: 'ship', name: 'Корабль', icon: '⛵', speed: 8, hours: 24, from: 0, kinds: ['sea'], rules: [
    { id: 'ship-storm', note: 'Шторм', when: { weather: ['storm'] }, factor: 0.4 },
    { id: 'ship-fog', note: 'Туман', when: { weather: ['fog'] }, factor: 0.7 },
  ] },
]);

/* ---------------------------------------------------------------- ways of moving */

export function cleanRule(raw) {
  const when = raw?.when && typeof raw.when === 'object' ? raw.when : {};
  const factor = number(raw?.factor, TRAVEL_LIMITS.factor);
  if (factor === undefined) return null;
  return {
    id: cleanText(raw?.id, 40) || uniqueId('rule'),
    note: cleanText(raw?.note, TRAVEL_LIMITS.note),
    when: {
      ...(list(when.parts, TRAVEL_PARTS).length ? { parts: list(when.parts, TRAVEL_PARTS) } : {}),
      ...(list(when.seasons).length ? { seasons: list(when.seasons) } : {}),
      ...(list(when.weather, WEATHER_KIND_IDS).length ? { weather: list(when.weather, WEATHER_KIND_IDS) } : {}),
      ...(list(when.kinds, ROAD_KINDS).length ? { kinds: list(when.kinds, ROAD_KINDS) } : {}),
      ...(list(when.tags).length ? { tags: list(when.tags) } : {}),
    },
    factor,
  };
}

/** A tidy way of moving, or null when it has no name or no speed. */
export function cleanMode(raw) {
  const name = cleanText(raw?.name, TRAVEL_LIMITS.name);
  const speed = number(raw?.speed, TRAVEL_LIMITS.speed);
  if (!name || speed === undefined) return null;
  const hours = Math.round((number(raw?.hours, [1, 24]) ?? 8) * 10) / 10;
  const kinds = list(raw?.kinds, ROAD_KINDS);
  const seen = new Set();
  const rules = [];
  for (const item of Array.isArray(raw?.rules) ? raw.rules : []) {
    const rule = cleanRule(item);
    if (!rule || seen.has(rule.id) || rules.length >= TRAVEL_LIMITS.rules) continue;
    seen.add(rule.id);
    rules.push(rule);
  }
  return {
    id: cleanText(raw?.id, 40) || uniqueId('mode'),
    name,
    icon: cleanText(raw?.icon, TRAVEL_LIMITS.icon) || '🧭',
    speed,
    hours,
    from: Math.round(number(raw?.from, [0, 23]) ?? 7),
    kinds: kinds.length ? kinds : ['road'],
    rules,
  };
}

export function cleanModes(raw) {
  const out = [];
  const ids = new Set();
  for (const item of Array.isArray(raw) ? raw : []) {
    const mode = cleanMode(item);
    if (!mode || ids.has(mode.id) || out.length >= TRAVEL_LIMITS.modes) continue;
    ids.add(mode.id);
    out.push(mode);
  }
  return out;
}

/* ---------------------------------------------------------------- beasts and companions as a way of moving */

/** The kinds of card that can carry a rider: a species (plants cannot) and a companion with a name. */
export const RIDE_TYPES = Object.freeze(['fauna', 'creature', 'companion']);
const RIDE_KINDS = Object.freeze(['road', 'drive', 'foot', 'pass']);

/**
 * entry.ride: { tame? (how a species is tamed; absent — not said), speed? (km/h at a walk), run? (km/h running), kinds, used? (a species widely used as transport), speciesId? (a companion's species) }; null when there is nothing to keep.
 * A speed alone does not make a beast transport: a species must be marked `used`, a companion carries only its owners.
 */
export const TAME_LABELS = Object.freeze({ none: 'не приручить', hard: 'трудно приручить', easy: 'легко приручить' });

export function cleanRide(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const speed = raw.speed === '' || raw.speed == null ? undefined : number(raw.speed, TRAVEL_LIMITS.speed);
  const run = raw.run === '' || raw.run == null ? undefined : number(raw.run, TRAVEL_LIMITS.speed);
  const tame = Object.hasOwn(TAME_LABELS, raw.tame) ? raw.tame : '';
  const speciesId = cleanText(raw.speciesId, 80);
  const kinds = list(raw.kinds, ROAD_KINDS);
  if (speed === undefined && run === undefined && !tame && !raw.used && !speciesId) return null;
  return { ...(tame ? { tame } : {}), ...(speed === undefined ? {} : { speed }), ...(run === undefined ? {} : { run }), kinds: kinds.length ? kinds : [...RIDE_KINDS], ...(raw.used ? { used: true } : {}), ...(speciesId ? { speciesId } : {}) };
}

const riderKey = value => cleanText(value, 120).toLocaleLowerCase('ru').replace(/ё/g, 'е');

/**
 * The beasts of a world one can set out on. A species: only when marked as transport. A companion: only for its owners.
 * riders: who is here (names and ids of their cards); null — no matter who (to read a trip already begun).
 */
export function rideModes(data, worldId, riders = null) {
  const here = riders && new Set(riders.map(riderKey));
  const out = [];
  for (const entry of data?.entries ?? []) {
    if (entry.worldId !== worldId || entry.archived || !RIDE_TYPES.includes(entry.type) || !entry.ride?.speed) continue;
    const companion = entry.type === 'companion';
    if (!companion && !entry.ride.used) continue;
    if (companion && here && !(data.members ?? []).some(member => member.clanId === entry.id && here.has(riderKey(member.cardId || member.name)))) continue;
    out.push({ id: `ride:${entry.id}`, name: entry.name, icon: '🐾', speed: entry.ride.speed, hours: 8, from: 7, kinds: [...(entry.ride.kinds ?? RIDE_KINDS)], rules: [], ride: companion ? 'companion' : 'species', entryId: entry.id });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
}

/** The ways of moving of a world: its own, or the starting set while it has none of its own. */
export function modesOf(world) {
  return Array.isArray(world?.modes) ? world.modes : clone(DEFAULT_MODES);
}

function changeWorld(data, worldId, change) {
  const next = clone(data);
  const world = next.worlds.find(item => item.id === worldId);
  if (!world) throw new RangeError('Мир не найден');
  const modes = modesOf(world);
  const result = change(modes);
  world.modes = cleanModes(result.modes);
  return { data: next, ...result.extra };
}

export function addMode(data, worldId, fields = {}) {
  return changeWorld(data, worldId, modes => {
    if (modes.length >= TRAVEL_LIMITS.modes) throw new RangeError('Слишком много способов движения');
    const mode = cleanMode({ name: 'Новый способ', speed: 5, hours: 8, from: 7, icon: '🧭', kinds: ['road'], ...fields, id: uniqueId('mode') });
    if (!mode) throw new TypeError('У способа движения должны быть название и скорость');
    return { modes: [...modes, mode], extra: { mode } };
  });
}

export function updateMode(data, worldId, modeId, changes = {}) {
  return changeWorld(data, worldId, modes => {
    const at = modes.findIndex(item => item.id === modeId);
    if (at < 0) throw new RangeError('Способ движения не найден');
    const mode = cleanMode({ ...modes[at], ...changes, id: modeId });
    if (!mode) throw new TypeError('У способа движения должны быть название и скорость');
    const next = [...modes];
    next[at] = mode;
    return { modes: next, extra: { mode } };
  });
}

export function removeMode(data, worldId, modeId) {
  return changeWorld(data, worldId, modes => ({ modes: modes.filter(item => item.id !== modeId), extra: {} }));
}

/** Back to the starting set. */
export function resetModes(data, worldId) {
  const next = clone(data);
  const world = next.worlds.find(item => item.id === worldId);
  if (!world) throw new RangeError('Мир не найден');
  delete world.modes;
  return next;
}

/** A rule as a sentence: «ночью, в снег — ×0,5». */
export function describeRule(rule) {
  const when = rule.when ?? {};
  const bits = [];
  if (when.parts?.length) bits.push(when.parts.map(part => PART_LABELS[part]).join(' или '));
  if (when.seasons?.length) bits.push(when.seasons.join(' или '));
  if (when.weather?.length) bits.push(when.weather.join(' или '));
  if (when.kinds?.length) bits.push(when.kinds.map(kind => ROAD_LABELS[kind]).join(' или '));
  if (when.tags?.length) bits.push(when.tags.join(' + '));
  const factor = rule.factor === 0 ? 'не двигаются' : `×${String(Math.round(rule.factor * 100) / 100).replace('.', ',')}`;
  return `${bits.length ? bits.join(', ') : 'всегда'} — ${factor}`;
}

/* ---------------------------------------------------------------- speed */

/** Does the rule hold in these conditions { part, season, weather, kind, tags[] }? */
export function ruleHolds(rule, conditions = {}) {
  const when = rule.when ?? {};
  if (when.parts?.length && !when.parts.includes(conditions.part)) return false;
  if (when.seasons?.length && !when.seasons.some(season => cleanText(season, 40).toLocaleLowerCase('ru') === cleanText(conditions.season, 40).toLocaleLowerCase('ru'))) return false;
  if (when.weather?.length && !when.weather.includes(conditions.weather)) return false;
  if (when.kinds?.length && !when.kinds.includes(conditions.kind)) return false;
  if (when.tags?.length) {
    const have = new Set((conditions.tags ?? []).map(tag => cleanText(tag, 40).toLocaleLowerCase('ru')));
    if (!when.tags.every(tag => have.has(cleanText(tag, 40).toLocaleLowerCase('ru')))) return false;
  }
  return true;
}

/** The speed in km/h in these conditions, with the rules that changed it. */
export function speedIn(mode, conditions = {}) {
  const matched = (mode.rules ?? []).filter(rule => ruleHolds(rule, conditions));
  const factor = matched.reduce((product, rule) => product * rule.factor, 1);
  return { kmh: mode.speed * factor, factor, matched };
}

/** Kilometres in a day on the move in ordinary conditions (what a hand-set «days» on a road is worth). */
export const dayKm = mode => mode.speed * mode.hours;

/* ---------------------------------------------------------------- roads */

/** What a road costs for a way of moving: null when this way cannot go along it, otherwise { km, kind, mult } (km: real, or the value of the days set by hand). */
export function legOf(mode, edge) {
  if (!mode.kinds.includes(edge.kind)) return null;
  const mult = edge.mult?.[mode.id] ?? 1;
  const days = edge.days?.[mode.id];
  const km = days !== undefined ? days * dayKm(mode) : edge.km;
  if (!(km > 0)) return null;
  return { km, kind: edge.kind, mult, byHand: days !== undefined };
}

class Heap {
  constructor() { this.items = []; }
  get size() { return this.items.length; }
  push(item) {
    const a = this.items;
    a.push(item);
    for (let i = a.length - 1; i > 0;) {
      const p = (i - 1) >> 1;
      if (a[p].cost <= a[i].cost) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const a = this.items;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      for (let i = 0; ;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l].cost < a[m].cost) m = l;
        if (r < a.length && a[r].cost < a[m].cost) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

/** The roads a way of moving can go along: place → [{ to, cost (km over the speed multiplier), edge, leg }]. */
function modeGraph(data, worldId, mode) {
  const graph = new Map();
  for (const edge of data.edges) {
    if (edge.worldId !== worldId) continue;
    const leg = legOf(mode, edge);
    if (!leg) continue;
    const cost = leg.km / leg.mult;
    for (const [a, b] of [[edge.fromId, edge.toId], [edge.toId, edge.fromId]]) {
      if (!graph.has(a)) graph.set(a, []);
      graph.get(a).push({ to: b, cost, edge, leg });
    }
  }
  return graph;
}

/** The quickest road between two places for a way of moving: { ok, legs: [{ edgeId, fromId, toId, km, kind, mult, hazards }], km } or { ok: false, reason }. */
function shortest(data, worldId, fromId, toId, mode) {
  if (fromId === toId) return { ok: true, legs: [], km: 0 };
  const graph = modeGraph(data, worldId, mode);
  const best = new Map([[fromId, 0]]);
  const via = new Map();
  const heap = new Heap();
  heap.push({ id: fromId, cost: 0 });
  while (heap.size) {
    const { id, cost } = heap.pop();
    if (cost > (best.get(id) ?? Infinity)) continue;
    if (id === toId) break;
    for (const next of graph.get(id) ?? []) {
      const total = cost + next.cost;
      if (total < (best.get(next.to) ?? Infinity)) {
        best.set(next.to, total);
        via.set(next.to, { from: id, ...next });
        heap.push({ id: next.to, cost: total });
      }
    }
  }
  if (!via.has(toId)) return { ok: false, reason: 'Нет пути по дорогам с известным расстоянием для этого способа движения.' };
  const legs = [];
  for (let cursor = toId; cursor !== fromId;) {
    const step = via.get(cursor);
    legs.unshift({ edgeId: step.edge.id, fromId: step.from, toId: cursor, km: step.leg.km, kind: step.leg.kind, mult: step.leg.mult, byHand: step.leg.byHand, hazards: step.edge.hazards ?? [] });
    cursor = step.from;
  }
  return { ok: true, legs, km: legs.reduce((sum, leg) => sum + leg.km, 0) };
}

/** The road through the places `stops` in turn (from, optionally via, to). */
export function findRoute(data, worldId, stops, mode) {
  const ids = stops.filter(Boolean);
  if (ids.length < 2) return { ok: false, reason: 'Выберите, откуда и куда.' };
  const legs = [];
  for (let at = 1; at < ids.length; at += 1) {
    const part = shortest(data, worldId, ids[at - 1], ids[at], mode);
    if (!part.ok) return part;
    legs.push(...part.legs);
  }
  if (!legs.length) return { ok: false, reason: 'Начало и конец пути — одно место.' };
  return { ok: true, legs, km: legs.reduce((sum, leg) => sum + leg.km, 0) };
}

/* ---------------------------------------------------------------- how long a stretch takes */

/**
 * Minutes a stretch of `km` takes at the speed of a way of moving in these conditions { part, season, weather, tags }; Infinity when the party cannot move there.
 * There is no schedule of days and nights here: the time is the distance over the speed, a rough estimate the story is free to ignore.
 */
export function minutesFor(mode, leg, km, conditions = {}) {
  const { kmh } = speedIn(mode, { ...conditions, kind: leg.kind });
  const pace = kmh * (leg.mult ?? 1);
  return pace > 0 ? (km / pace) * 60 : Infinity;
}

/**
 * From one or two places at once (the party stands in a place, or between two with a distance to each): how far every place is along the roads.
 * sources: [{ id, minutes, km }] → Map id → { minutes, km }.
 */
export function reachFrom(data, worldId, mode, sources, conditions = {}) {
  const graph = modeGraph(data, worldId, mode);
  const best = new Map();
  const heap = new Heap();
  for (const source of sources) {
    if (source.minutes < (best.get(source.id)?.minutes ?? Infinity)) { best.set(source.id, { minutes: source.minutes, km: source.km }); heap.push({ id: source.id, cost: source.minutes }); }
  }
  while (heap.size) {
    const { id, cost } = heap.pop();
    if (cost > (best.get(id)?.minutes ?? Infinity)) continue;
    for (const next of graph.get(id) ?? []) {
      const minutes = cost + minutesFor(mode, next.leg, next.leg.km, conditions);
      if (minutes < (best.get(next.to)?.minutes ?? Infinity)) {
        best.set(next.to, { minutes, km: best.get(id).km + next.leg.km });
        heap.push({ id: next.to, cost: minutes });
      }
    }
  }
  return best;
}

/* ---------------------------------------------------------------- words */

const plural = (n, one, few, many) => {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return few;
  return many;
};

/** «2 дня 5 ч» / «3 ч» / «40 мин» for minutes of trip time. */
export function formatSpan(minutes) {
  const total = Math.max(0, Math.round(minutes));
  const days = Math.floor(total / MINUTES_PER_DAY);
  const hours = Math.floor((total % MINUTES_PER_DAY) / 60);
  const mins = total % 60;
  const bits = [];
  if (days) bits.push(`${days} ${plural(days, 'день', 'дня', 'дней')}`);
  if (hours) bits.push(`${hours} ч`);
  if (!days && !hours) bits.push(`${mins} мин`);
  return bits.join(' ');
}

/* ---------------------------------------------------------------- the trip of a chat */

/**
 * Where the party is on the route: the road it is on (0 = the first road) and how far along it (0–1). A road finished is the next one started,
 * so «in the place» is always { leg: its number, fraction: 0 }, and only the end of the route is { leg: last, fraction: 1 }.
 */
export function normalizePosition(raw, legCount) {
  const count = Math.max(1, Number(legCount) || 1);
  let leg = Math.floor(Number(raw?.leg));
  let fraction = Number(raw?.fraction);
  if (!Number.isFinite(leg) || leg < 0) leg = 0;
  if (!Number.isFinite(fraction)) fraction = 0;
  fraction = Math.min(1, Math.max(0, Math.round(fraction * 1000) / 1000));
  if (leg >= count) { leg = count - 1; fraction = 1; }
  if (fraction >= 1 && leg < count - 1) { leg += 1; fraction = 0; }
  return { leg, fraction };
}

export function normalizeTrip(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const worldId = cleanText(raw.worldId, 80);
  const fromId = cleanText(raw.fromId, 80);
  const toId = cleanText(raw.toId, 80);
  const modeId = cleanText(raw.modeId, 90);
  if (!worldId || !fromId || !toId || !modeId) return null;
  const start = raw.start && typeof raw.start === 'object' ? raw.start : {};
  const at = raw.at && typeof raw.at === 'object' && Number.isFinite(Number(raw.at.leg)) ? { leg: Math.min(400, Math.max(0, Math.floor(Number(raw.at.leg)))), fraction: Math.min(1, Math.max(0, Math.round((Number(raw.at.fraction) || 0) * 1000) / 1000)) } : null;
  return {
    worldId, fromId, toId, modeId,
    ...(cleanText(raw.viaId, 80) ? { viaId: cleanText(raw.viaId, 80) } : {}),
    // along the streets of a map (core/town-route.js), not along the roads between records
    ...(cleanText(raw.mapId, 80) ? { mapId: cleanText(raw.mapId, 80) } : {}),
    tags: list(raw.tags),
    start: {
      ...(TRAVEL_PARTS.includes(start.part) ? { part: start.part } : {}),
      ...(cleanText(start.season, 40) ? { season: cleanText(start.season, 40) } : {}),
      ...(WEATHER_KIND_IDS.includes(start.weather) ? { weather: start.weather } : {}),
    },
    ...(at ? { at } : {}),
  };
}

/** The same trip with the party somewhere else on the route (the position is the person's mark, not a guess of the clock). */
export function setTripPosition(trip, position) {
  return normalizeTrip({ ...trip, at: { leg: position?.leg, fraction: position?.fraction } });
}

/**
 * Everything the tracker knows about a trip: the way of moving, the road, how long it is, where the party is (the person's mark), how far every stop is
 * from there, which other places lie within reach, and the text for the model.
 * trip: normalizeTrip(); options.conditions: { part, season, weather } now (they change the speed through the rules), else those of the start.
 * → { ok, reason, mode, route, legs, stops: [{ id, name, minutes, km, ahead, here }], total: { km, minutes }, position, reach: [{ id, minutes, km }], entryIds, line, summary, now }
 */
export function describeTrip(data, trip, { conditions = {}, names = null } = {}) {
  const world = data.worlds.find(item => item.id === trip.worldId);
  if (!world) return { ok: false, reason: 'Мир этого пути удалён.' };
  const mode = modesOf(world).find(item => item.id === trip.modeId) ?? rideModes(data, world.id).find(item => item.id === trip.modeId);
  if (!mode) return { ok: false, reason: 'Способ движения этого пути удалён.' };
  const byId = new Map(data.entries.map(entry => [entry.id, entry]));
  if (!byId.has(trip.fromId) || !byId.has(trip.toId)) return { ok: false, reason: 'Начало или конец пути удалены.', mode };
  // names: the places that may be spoken of (those that are on in the chat)
  const known = names ?? Object.fromEntries(data.entries.map(entry => [entry.id, entry.name]));
  const found = trip.mapId ? mapTripRoute(data, trip, mode, known) : findRoute(data, trip.worldId, [trip.fromId, trip.viaId, trip.toId], mode);
  if (!found.ok) return { ...found, mode };
  const now = { part: conditions.part ?? trip.start.part, season: conditions.season ?? trip.start.season, weather: conditions.weather ?? trip.start.weather, tags: trip.tags };
  const legs = found.legs.map(leg => ({ ...leg, minutes: minutesFor(mode, leg, leg.km, now) }));
  if (legs.some(leg => !Number.isFinite(leg.minutes))) return { ok: false, reason: 'В этих условиях по этой дороге не двигаются (скорость равна нулю).', mode, legs: found.legs };
  const nameOf = id => byId.get(id)?.name ?? '?';
  const stopIds = [trip.fromId, ...legs.map(leg => leg.toId)];
  const total = { km: legs.reduce((sum, leg) => sum + leg.km, 0), minutes: legs.reduce((sum, leg) => sum + leg.minutes, 0) };
  const position = { ...normalizePosition(trip.at, legs.length) };
  position.arrived = position.leg === legs.length - 1 && position.fraction >= 1;
  // the party and every stop as a number on one line (minutes and km from the start); the distance to a stop is the difference
  const before = index => ({ minutes: legs.slice(0, index).reduce((sum, leg) => sum + leg.minutes, 0), km: legs.slice(0, index).reduce((sum, leg) => sum + leg.km, 0) });
  const at = { minutes: before(position.leg).minutes + position.fraction * legs[position.leg].minutes, km: before(position.leg).km + position.fraction * legs[position.leg].km };
  position.stopIndex = position.fraction === 0 ? position.leg : position.arrived ? legs.length : -1;
  const stops = stopIds.map((id, index) => {
    const place = before(index);
    const minutes = Math.abs(place.minutes - at.minutes);
    return { id, name: nameOf(id), minutes, km: Math.abs(place.km - at.km), ahead: place.minutes > at.minutes + 1e-9, here: index === position.stopIndex };
  });
  // other places within reach of the roads from where the party is (they matter when somebody names one: a change of the road, of the goal, a talk)
  const left = stopIds[position.leg];
  const right = stopIds[position.leg + 1];
  const sources = position.stopIndex >= 0
    ? [{ id: stopIds[position.stopIndex], minutes: 0, km: 0 }]
    : [{ id: left, minutes: position.fraction * legs[position.leg].minutes, km: position.fraction * legs[position.leg].km }, { id: right, minutes: (1 - position.fraction) * legs[position.leg].minutes, km: (1 - position.fraction) * legs[position.leg].km }];
  const reach = [...(trip.mapId ? [] : reachFrom(data, trip.worldId, mode, sources, now))]
    .filter(([id]) => !stopIds.includes(id) && byId.has(id))
    .map(([id, value]) => ({ id, minutes: value.minutes, km: value.km }))
    .sort((a, b) => a.minutes - b.minutes)
    .slice(0, 80);

  // on a map: where exactly they are, which street it is and what stands beside them
  const around = trip.mapId ? surroundings(data, trip.mapId, legs[position.leg], position.fraction, known) : null;
  const sided = list => list.map(item => `${item.name}${item.side ? ` (on the ${item.side === 'справа' ? 'right' : 'left'})` : ''}`).join(', ');
  const passed = trip.mapId ? legs.filter(leg => leg.side).map(leg => ({ name: nameOf(leg.toId), side: leg.side })) : [];
  const upcoming = stops.filter(stop => stop.ahead);
  const behind = stops.filter(stop => !stop.ahead && !stop.here);
  let nowRu = position.arrived ? 'Прибыли'
    : position.stopIndex >= 0 ? `Сейчас: в «${nameOf(stopIds[position.stopIndex])}»`
      : `Сейчас: между «${nameOf(left)}» и «${nameOf(right)}», примерно ${Math.round(position.fraction * 100)}%`;
  if (around && !position.arrived) nowRu += `${around.street ? `. Улица «${around.street}»` : ''}${around.near.length ? `. Рядом: ${around.near.map(item => `${item.name}${item.side ? ` (${item.side})` : ''}`).join(', ')}` : ''}`;
  const hazards = (position.arrived ? [] : legs[position.leg].hazards ?? []).slice(0, 6);
  const span = stop => formatSpan(stop.minutes);
  const line = [
    '## Journey in progress',
    `The party travels from ${nameOf(trip.fromId)} to ${nameOf(trip.toId)} by ${mode.name}${mode.ride === 'companion' ? ' (a rare companion that only its owners have: do not give such transport to anyone else unless the author says so)' : mode.ride ? ' (a beast widely used as transport in this world)' : ''}, route: ${stopIds.map(nameOf).join(' → ')} (${Math.round(total.km)} km, about ${formatSpan(total.minutes)} of travel in all).`,
    position.arrived ? `Now: the party has arrived at ${nameOf(trip.toId)}.`
      : position.stopIndex >= 0 ? `Now (as marked by the narrator): in ${nameOf(stopIds[position.stopIndex])}.`
        : `Now (as marked by the narrator): on the way from ${nameOf(left)} to ${nameOf(right)}, about ${Math.round(position.fraction * 100)}% of this stretch.`,
    found.streets?.length ? `The way goes along the streets: ${found.streets.join(', then ')}.` : '',
    passed.length ? `Places they walk past, in order: ${sided(passed)}.` : '',
    around && !position.arrived && around.street ? `Right now they are on the street ${around.street}.` : '',
    around && !position.arrived && around.near.length ? `Right beside them at this moment: ${sided(around.near)}.` : '',
    upcoming.length ? `Ahead: ${upcoming.map(stop => `${stop.name} (about ${span(stop)})`).join(', ')}.` : '',
    behind.length ? `Behind: ${behind.map(stop => `${stop.name} (about ${span(stop)})`).join(', ')}.` : '',
    hazards.length ? `Dangers of the road: ${hazards.join('; ')}.` : '',
    position.arrived ? '' : 'The times are rough estimates of travel time, not a schedule: days of travel may be longer or shorter in the story. Keep the pace believable (the party does not arrive sooner than the road allows unless the story changes the plan), and if the story has already placed the party somewhere else, follow the story.',
  ].filter(Boolean).join('\n');
  return {
    ok: true, mode, legs, stops, total, position, reach, km: total.km,
    route: stopIds.map(id => byId.get(id)).filter(Boolean),
    entryIds: [...new Set(stopIds)],
    ...(around ? { map: { id: trip.mapId, point: position.arrived ? around.point : around.point, points: legs.flatMap(leg => leg.points) } } : {}),
    line,
    summary: `${modeGlyph(mode) ? `${modeGlyph(mode)} ` : ''}${mode.name}: ${nameOf(trip.fromId)} → ${nameOf(trip.toId)}, ${Math.round(total.km)} км, около ${formatSpan(total.minutes)}`,
    now: nowRu,
  };
}
