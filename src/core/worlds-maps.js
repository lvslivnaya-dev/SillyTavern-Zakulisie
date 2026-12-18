import { uniqueId } from './ids.js';
import { addEdge, cloneEntries, moveEntries, updateEdge } from './worlds.js';
import { METRES, TOWN, redrawTown, townLayout, townOf, townPlanOf } from './town-plan.js';

/**
 * Maps of the encyclopedia: a picture (first of all a PNG exported from Wonderdraft), pins that point at cards, and a scale for measuring.
 * The map is for looking and measuring only: it is never sent to the model, only the distances that were written as roads are.
 *
 * map = { id, worldId, name, source: 'wonderdraft' | 'dungeondraft' | 'other', image, width, height,   (width/height: pixels of the picture)
 *         kmPerPx?, pixelsPerGrid, size: { cols, rows },                                                   (the last two: for Dungeondraft maps)
 *         pins: [{ entryId, x, y }] }                                                                       (x, y: pixels of the picture)
 * Every function returns new data and never mutates its input.
 */
export const MAP_SOURCES = Object.freeze(['wonderdraft', 'dungeondraft', 'other']);

const clone = value => JSON.parse(JSON.stringify(value));

function mapOf(next, mapId) {
  const map = next.maps.find(item => item.id === mapId);
  if (!map) throw new RangeError('Карта не найдена');
  return map;
}

export function addMap(data, { worldId, name = 'Карта', image, width, height, source = 'wonderdraft', kmPerPx } = {}) {
  const next = clone(data);
  if (!next.worlds.some(world => world.id === worldId)) throw new RangeError('Сначала выберите мир');
  if (!image) throw new TypeError('У карты должна быть картинка');
  if (next.maps.length >= 50) throw new RangeError('Слишком много карт');
  const w = Math.round(Number(width));
  const h = Math.round(Number(height));
  if (!(w > 0 && h > 0)) throw new TypeError('Не известен размер картинки карты');
  const map = {
    id: uniqueId('map'), worldId, name: String(name).replace(/\s+/g, ' ').trim().slice(0, 120) || 'Карта',
    source: MAP_SOURCES.includes(source) ? source : 'other', image: String(image).slice(0, 300), width: w, height: h,
    ...(Number(kmPerPx) > 0 ? { kmPerPx: Number(kmPerPx) } : {}), pixelsPerGrid: 256, size: { cols: Math.max(1, Math.round(w / 256)), rows: Math.max(1, Math.round(h / 256)) }, pins: [],
  };
  next.maps.push(map);
  return { data: next, map };
}

/** A map drawn by the extension (core/town-plan.js): no picture file, the scale is known. */
export function addTownMap(data, { worldId, name, size, sea, lake, style, wish, seed = 1 } = {}) {
  const next = clone(data);
  if (!next.worlds.some(world => world.id === worldId)) throw new RangeError('Сначала выберите мир');
  if (next.maps.length >= 50) throw new RangeError('Слишком много карт');
  const town = townOf({ seed, size, sea, lake, style, wish });
  const map = {
    id: uniqueId('map'), worldId, name: String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Карта',
    source: 'other', image: '', width: TOWN.w, height: TOWN.h, kmPerPx: METRES[town.size] / 1000, pixelsPerGrid: 256, size: { cols: 4, rows: 3 }, pins: [], town,
  };
  next.maps.push(map);
  return { data: next, map };
}

/** Another size, water or seed of a drawn map: the pins go to the nearest houses of the new picture. */
export function setTown(data, mapId, changes) {
  const next = clone(data);
  const map = mapOf(next, mapId);
  if (!map.town) throw new RangeError('Эта карта — картинка, её не перерисовать');
  const drawn = redrawTown(townPlanOf(map, next.entries), changes);
  const scaled = drawn.size !== map.town.size;
  map.town = townOf(drawn);
  if (scaled) map.kmPerPx = METRES[drawn.size] / 1000;
  for (const spot of drawn.spots) Object.assign(map.pins.find(pin => pin.entryId === spot.entryId), { x: spot.x, y: spot.y });
  // a named road of the town follows the new picture (or goes with its road); a street drawn by hand stays where it was drawn
  if (map.streets) {
    const roads = mainRoads(map.town);
    map.streets = map.streets.flatMap(street => (!street.road ? [street] : roads.has(street.road) ? [{ ...street, points: cleanStreets([{ ...street, points: roads.get(street.road).points }])[0].points }] : []));
  }
  return { data: next, map };
}

const sameName = value => String(value ?? '').toLocaleLowerCase('ru').replace(/ё/g, 'е').trim();

/**
 * A map into a world (the same one too, as a copy). `copy`: the map stays where it was and a new one is made. `cards`: the records
 * of the pins go along (copied or moved with it); without them a pin stays only where the other world has a record of that name.
 * → { data, map, lost (pins that did not come) }
 */
export function transferMap(data, mapId, worldId, { copy = false, cards = false } = {}) {
  let next = clone(data);
  const source = mapOf(next, mapId);
  if (!next.worlds.some(world => world.id === worldId)) throw new RangeError('Мир не найден');
  const away = source.worldId !== worldId;
  if (!away && !copy) throw new RangeError('Карта уже в этом мире');
  if (copy && next.maps.length >= 50) throw new RangeError('Слишком много карт');
  const before = new Map(next.entries.map(entry => [entry.id, entry]));
  const pinned = source.pins.map(pin => pin.entryId).filter(id => before.has(id));
  const swapped = new Map(); // the record of a pin in the new world, by the old one
  if (away && cards && pinned.length) {
    // what holds comes before what lies inside, so that the nesting is kept
    const depth = id => { let n = 0; for (let cursor = before.get(id)?.parentId; cursor && n < 50; cursor = before.get(cursor)?.parentId) n += 1; return n; };
    const ordered = [...pinned].sort((a, b) => depth(a) - depth(b));
    if (copy) {
      const known = new Set(next.entries.map(entry => entry.id));
      next = cloneEntries(next, ordered, [worldId]).data;
      const made = next.entries.filter(entry => !known.has(entry.id));
      for (const id of ordered) { const twin = made.find(entry => entry.name === before.get(id).name && ![...swapped.values()].includes(entry.id)); if (twin) swapped.set(id, twin.id); }
    } else {
      const lines = next.edges.filter(edge => edge.path?.mapId === mapId).map(edge => ({ id: edge.id, path: edge.path }));
      // the map goes first: moving a record takes its pins off the maps of the old world
      mapOf(next, mapId).worldId = worldId;
      for (const id of ordered) next = moveEntries(next, id, worldId).data;
      for (const line of lines) { const edge = next.edges.find(item => item.id === line.id); if (edge && edge.worldId === worldId) edge.path = line.path; }
      for (const id of ordered) swapped.set(id, id);
    }
  } else {
    for (const id of pinned) {
      const twin = away ? next.entries.find(entry => entry.worldId === worldId && !entry.archived && sameName(entry.name) === sameName(before.get(id).name)) : before.get(id);
      if (twin) swapped.set(id, twin.id);
    }
  }
  const original = mapOf(next, mapId);
  const pins = source.pins.filter(pin => swapped.has(pin.entryId)).map(pin => ({ ...pin, entryId: swapped.get(pin.entryId) }));
  const map = copy ? { ...clone(source), id: uniqueId('map'), name: (away ? source.name : `${source.name} (копия)`).slice(0, 120) } : original;
  map.worldId = worldId;
  map.pins = pins;
  if (copy) next.maps.push(map);
  // a line of a road stays on the map only while the road is of the same world
  else for (const edge of next.edges) if (edge.path?.mapId === mapId && edge.worldId !== worldId) delete edge.path;
  return { data: next, map, lost: source.pins.length - pins.length };
}

const STREETS_MAX = 120;
const streetName = value => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
/** main road, street, plain road, footpath; the old «drive» (a way for carts) is a plain road */
export const STREET_KIND_IDS = Object.freeze(['main', 'street', 'road', 'foot', 'quarter']); // «quarter» is the outline of a block, nobody walks along it
const streetKind = value => (STREET_KIND_IDS.includes(value) ? value : 'road');
const streetPoints = list => (Array.isArray(list) ? list : []).map(p => ({ x: Math.round(Number(p?.x)), y: Math.round(Number(p?.y)) })).filter(p => Number.isFinite(p.x) && Number.isFinite(p.y)).slice(0, 200);

/** Only sound streets: a name, a kind, at least two points. road: the line of a drawn town it was taken from. */
export function cleanStreets(raw) {
  return (Array.isArray(raw) ? raw : []).slice(0, STREETS_MAX).map(street => ({
    id: String(street?.id ?? '') || uniqueId('street'), name: streetName(street?.name), kind: streetKind(street?.kind),
    points: streetPoints(street?.points),
    ...(String(street?.about ?? '').trim() ? { about: String(street.about).trim().slice(0, 600) } : {}),
    ...(typeof street?.road === 'string' && street.road ? { road: street.road.slice(0, 12) } : {}),
  })).filter(street => street.name && street.points.length > 1);
}

export function addStreet(data, mapId, { name, kind, points } = {}) {
  const next = clone(data);
  const map = mapOf(next, mapId);
  const [street] = cleanStreets([{ name, kind, points }]);
  if (!streetName(name)) throw new TypeError('Напишите название улицы');
  if (!street) throw new TypeError('Проведите улицу по карте: нужны хотя бы две точки');
  if ((map.streets?.length ?? 0) >= STREETS_MAX) throw new RangeError('Слишком много улиц');
  map.streets = [...(map.streets ?? []), street];
  return { data: next, map, street };
}

export function updateStreet(data, mapId, streetId, changes = {}) {
  const next = clone(data);
  const map = mapOf(next, mapId);
  map.streets = (map.streets ?? []).map(street => (street.id === streetId ? { ...street, ...('name' in changes ? { name: streetName(changes.name) || street.name } : {}), ...('kind' in changes ? { kind: streetKind(changes.kind) } : {}), ...('about' in changes ? { about: String(changes.about ?? '').trim().slice(0, 600) } : {}), ...(Array.isArray(changes.points) && streetPoints(changes.points).length > 1 ? { points: streetPoints(changes.points) } : {}) } : street));
  return { data: next, map };
}

export function removeStreet(data, mapId, streetId) {
  const next = clone(data);
  const map = mapOf(next, mapId);
  map.streets = (map.streets ?? []).filter(street => street.id !== streetId);
  if (!map.streets.length) delete map.streets;
  return { data: next, map };
}

/** The main roads and rings of a drawn town by their marks: { road key → { points, name } }. */
function mainRoads(town) {
  const layout = townLayout(town);
  const sheet = points => points.map(p => ({ x: Math.min(TOWN.w, Math.max(0, p.x)), y: Math.min(TOWN.h, Math.max(0, p.y)) }));
  return new Map([
    ...layout.roads.map((road, i) => [`r${i}`, { points: sheet(road.line), name: `${road.name[0].toUpperCase()}${road.name.slice(1)}` }]),
    ...layout.rings.map((ring, i) => [`g${i}`, { points: sheet(ring), name: `Кольцо ${i + 1}` }]),
  ]);
}

/** The roads of a drawn town become streets, to be given names. */
export function takeMainStreets(data, mapId) {
  const next = clone(data);
  const map = mapOf(next, mapId);
  if (!map.town) throw new RangeError('Дороги берутся только с нарисованной карты');
  const taken = new Set((map.streets ?? []).map(street => street.road));
  const made = [...mainRoads(map.town)].filter(([road]) => !taken.has(road)).map(([road, item]) => ({ road, kind: 'main', ...item }));
  if (!made.length) throw new RangeError('Все дороги этой карты уже в списке улиц');
  map.streets = cleanStreets([...(map.streets ?? []), ...made]);
  return { data: next, map };
}

/* ---------------------------------------------------------------- shared templates: a map without its pins, for any world */

const TEMPLATE_KEYS = ['name', 'source', 'image', 'width', 'height', 'kmPerPx', 'streets', 'town', 'labels', 'build', 'hiddenLabels', 'pixelsPerGrid', 'size'];
const bare = map => Object.fromEntries(TEMPLATE_KEYS.filter(key => map[key] !== undefined).map(key => [key, clone(map[key])]));

/** Keep a map as a shared template (picture, streets, scale; no pins). One of the same name is replaced. → { data, template, replaced } */
export function saveMapTemplate(data, mapId) {
  const next = clone(data);
  const map = mapOf(next, mapId);
  next.mapTemplates ??= [];
  const at = next.mapTemplates.findIndex(item => sameName(item.name) === sameName(map.name));
  if (at < 0 && next.mapTemplates.length >= 50) throw new RangeError('Слишком много шаблонов карт');
  const template = { id: at < 0 ? uniqueId('maptmpl') : next.mapTemplates[at].id, ...bare(map) };
  if (at < 0) next.mapTemplates.push(template); else next.mapTemplates[at] = template;
  return { data: next, template, replaced: at >= 0 };
}

/** A new map of a world made from a shared template. → { data, map } */
export function addMapFromTemplate(data, templateId, worldId) {
  const next = clone(data);
  if (!next.worlds.some(world => world.id === worldId)) throw new RangeError('Сначала выберите мир');
  if (next.maps.length >= 50) throw new RangeError('Слишком много карт');
  const template = (next.mapTemplates ?? []).find(item => item.id === templateId);
  if (!template) throw new RangeError('Шаблон карты не найден');
  const map = { id: uniqueId('map'), worldId, ...bare(template), pins: [] };
  next.maps.push(map);
  return { data: next, map };
}

export function removeMapTemplate(data, templateId) {
  const next = clone(data);
  next.mapTemplates = (next.mapTemplates ?? []).filter(item => item.id !== templateId);
  return { data: next };
}

export function updateMap(data, mapId, changes = {}) {
  const next = clone(data);
  const map = mapOf(next, mapId);
  if ('name' in changes) map.name = String(changes.name).replace(/\s+/g, ' ').trim().slice(0, 120) || map.name;
  if ('image' in changes && changes.image) map.image = String(changes.image).slice(0, 300);
  if ('width' in changes && Number(changes.width) > 0) map.width = Math.round(Number(changes.width));
  if ('height' in changes && Number(changes.height) > 0) map.height = Math.round(Number(changes.height));
  if ('pinBubble' in changes) { if (changes.pinBubble) map.pinBubble = true; else delete map.pinBubble; } // a bubble with the picture and name when the mouse is over a pin
  if ('hideNames' in changes) { if (changes.hideNames) map.hideNames = true; else delete map.hideNames; } // only the signs of the pins, no names beside them
  // the kinds of pins (and 'streets') whose names are not written on this map
  if ('hiddenLabels' in changes) { if (changes.hiddenLabels?.length) map.hiddenLabels = [...new Set(changes.hiddenLabels)]; else delete map.hiddenLabels; }
  if ('kmPerPx' in changes) {
    if (Number(changes.kmPerPx) > 0) map.kmPerPx = Number(changes.kmPerPx);
    else delete map.kmPerPx;
  }
  return { data: next, map };
}

export function removeMap(data, mapId) {
  const next = clone(data);
  next.maps = next.maps.filter(map => map.id !== mapId);
  for (const edge of next.edges) if (edge.path?.mapId === mapId) delete edge.path; // the line was drawn on this map
  return next;
}

/** Put a card on the map (or move its pin there): one pin per card on one map. Coordinates are clamped to the picture. */
export function setPin(data, mapId, entryId, x, y) {
  const next = clone(data);
  const map = mapOf(next, mapId);
  const entry = next.entries.find(item => item.id === entryId);
  if (!entry || entry.worldId !== map.worldId) throw new RangeError('Карточка из другого мира или не найдена');
  const px = Math.min(map.width, Math.max(0, Number(x)));
  const py = Math.min(map.height, Math.max(0, Number(y)));
  if (!Number.isFinite(px) || !Number.isFinite(py)) throw new TypeError('Не понятно, куда поставить булавку');
  const pin = map.pins.find(item => item.entryId === entryId);
  if (pin) { pin.x = px; pin.y = py; } else map.pins.push({ entryId, x: px, y: py });
  return { data: next, map };
}

/** A long room (a corridor): a pin with two ends, from (x, y) to (x2, y2). */
export function setSegment(data, mapId, entryId, x, y, x2, y2) {
  const next = clone(data);
  const map = mapOf(next, mapId);
  const entry = next.entries.find(item => item.id === entryId);
  if (!entry || entry.worldId !== map.worldId) throw new RangeError('Карточка из другого мира или не найдена');
  const clamp = (value, max) => Math.min(max, Math.max(0, Number(value)));
  const point = { x: clamp(x, map.width), y: clamp(y, map.height), x2: clamp(x2, map.width), y2: clamp(y2, map.height) };
  if (!Object.values(point).every(Number.isFinite)) throw new TypeError('Не понятно, куда поставить отрезок');
  if (Math.hypot(point.x2 - point.x, point.y2 - point.y) < 1) throw new RangeError('Начало и конец отрезка в одной точке: выберите два разных места');
  const pin = map.pins.find(item => item.entryId === entryId);
  if (pin) Object.assign(pin, point); else map.pins.push({ entryId, ...point });
  return { data: next, map };
}

/** Move a pin to a new place; a long room moves as a whole (both ends by the same distance). */
export function movePin(data, mapId, entryId, x, y) {
  const next = clone(data);
  const map = mapOf(next, mapId);
  const pin = map.pins.find(item => item.entryId === entryId);
  if (!pin) throw new RangeError('Булавки нет на карте');
  const dx = Number(x) - pin.x;
  const dy = Number(y) - pin.y;
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) throw new TypeError('Не понятно, куда переставить булавку');
  const clamp = (value, max) => Math.min(max, Math.max(0, value));
  pin.x = clamp(pin.x + dx, map.width); pin.y = clamp(pin.y + dy, map.height);
  if (pin.x2 !== undefined) { pin.x2 = clamp(pin.x2 + dx, map.width); pin.y2 = clamp(pin.y2 + dy, map.height); }
  return { data: next, map };
}

export function removePin(data, mapId, entryId) {
  const next = clone(data);
  const map = mapOf(next, mapId);
  map.pins = map.pins.filter(pin => pin.entryId !== entryId);
  return next;
}

/** How wide a settlement is when nobody has said, in km: it keeps a town from covering half of the map of the world. */
export const SETTLEMENT_KM = Object.freeze({ village: 0.5, city: 3 });
/** The width of the settlement of a pin, in km; 0 for a pin that is not a settlement. */
export const settlementKm = (pin, entry) => (SETTLEMENT_KM[entry?.type] ? pin?.sizeKm ?? SETTLEMENT_KM[entry.type] : 0);

/** The own width of a settlement; an empty value takes the usual width of its kind back. */
export function setPinSize(data, mapId, entryId, km) {
  const next = clone(data);
  const map = mapOf(next, mapId);
  const pin = map.pins.find(item => item.entryId === entryId);
  if (!pin) throw new RangeError('Булавки нет на карте');
  const value = Number(km);
  if (value > 0) pin.sizeKm = Math.min(1000, Math.max(0.01, value)); else delete pin.sizeKm;
  return { data: next, map };
}

/** Length in pixels of a path through points [{ x, y }, …]. */
export function pathPixels(points) {
  let total = 0;
  for (let i = 1; i < (points?.length ?? 0); i += 1) total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  return total;
}

/** Kilometres of a path, or null when the map has no scale yet. */
export function pathKm(map, points) {
  return map?.kmPerPx > 0 ? pathPixels(points) * map.kmPerPx : null;
}

/** Scale from two points of the picture and the distance between them in km. */
export function kmPerPxFrom(a, b, km) {
  const px = Math.hypot(b.x - a.x, b.y - a.y);
  const value = Number(km);
  if (!(px > 0) || !(value > 0)) throw new RangeError('Нужны две разные точки и расстояние больше нуля');
  return value / px;
}

/** Scale from the width of the whole picture in km (when the map's width is known, e.g. from the map's settings). */
export function kmPerPxFromWidth(map, widthKm) {
  const value = Number(widthKm);
  if (!(value > 0) || !(map?.width > 0)) throw new RangeError('Нужна ширина карты в километрах больше нуля');
  return value / map.width;
}

/** The distance between two pinned cards in a straight line, in km (null: no scale or a card is not pinned). */
export function pinDistanceKm(map, entryA, entryB) {
  const a = map.pins.find(pin => pin.entryId === entryA);
  const b = map.pins.find(pin => pin.entryId === entryB);
  return a && b ? pathKm(map, [a, b]) : null;
}

/** Write a measured distance as a road between two cards: a road between them (either direction) is updated, otherwise one is made. Source: map. */
export function writeRoadKm(data, fromId, toId, km, { kind, mapId = '', points = null } = {}) {
  const value = Math.round(Number(km) * 10) / 10;
  if (!(value > 0)) throw new RangeError('Расстояние должно быть больше нуля');
  // the line of the road on the map (when it was drawn): kept with the road, so the map can show it
  const line = mapId && Array.isArray(points) && points.length >= 2 ? { path: { mapId, points } } : {};
  const existing = data.edges.find(edge => (edge.fromId === fromId && edge.toId === toId) || (edge.fromId === toId && edge.toId === fromId));
  if (existing) return { ...updateEdge(data, existing.id, { km: value, source: 'map', ...(kind ? { kind } : {}), ...line }), created: false };
  return { ...addEdge(data, { fromId, toId, kind: kind || 'road', km: value, source: 'map', ...line }), created: true };
}

/** Take the line of a road off the map (the road itself, with its kilometres, stays). */
export function clearRoadLine(data, edgeId) {
  const next = JSON.parse(JSON.stringify(data));
  const edge = next.edges.find(item => item.id === edgeId);
  if (edge) delete edge.path;
  return next;
}
