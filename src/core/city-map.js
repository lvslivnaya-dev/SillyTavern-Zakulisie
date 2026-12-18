/**
 * The map of a town inside a map of the world: an ordinary map with a picture (the person loads the picture of the town), joined to a spot
 * of the map of the world and, if the town has a card, to that card. Cards of the encyclopedia are pinned on it like on any map.
 *
 * map.city = { parentId, at: { x, y }, entryId? }
 *   parentId — the map of the world; at — the spot of the town on it; entryId — the card of the town
 * The town map tells no distances of its own; the picture is not sent to the model. Pure: no DOM.
 */
const clone = value => JSON.parse(JSON.stringify(value));
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const finite = value => Number.isFinite(Number(value));

export function cleanCity(raw) {
  // the old kind of a town map (built by hand on a piece of the world) kept its parent in from.mapId
  const parentId = String(raw?.parentId ?? raw?.from?.mapId ?? '').slice(0, 80);
  if (!parentId) return null;
  const old = raw.from && ['x', 'y', 'w', 'h'].every(key => finite(raw.from[key])) ? { x: Number(raw.from.x) + raw.from.w / 2, y: Number(raw.from.y) + raw.from.h / 2 } : { x: 0, y: 0 };
  const at = finite(raw.at?.x) && finite(raw.at?.y) ? { x: Number(raw.at.x), y: Number(raw.at.y) } : old;
  return { parentId, at, ...(raw.entryId ? { entryId: String(raw.entryId).slice(0, 80) } : {}) };
}

/** The names written over a built town: [{ t, k: 'street' | 'district', p: [[x, y]] }] in pixels of the picture. */
export function cleanLabels(raw) {
  return (Array.isArray(raw) ? raw : []).slice(0, 200).map(item => ({
    t: String(item?.t ?? '').replace(/\s+/g, ' ').trim().slice(0, 80), k: item?.k === 'district' ? 'district' : 'street',
    p: (Array.isArray(item?.p) ? item.p : []).slice(0, 200).map(point => [Math.round(Number(point?.[0])), Math.round(Number(point?.[1]))]).filter(point => point.every(Number.isFinite)),
  })).filter(item => item.t && item.p.length);
}

/** How a town map was built, so that it can be drawn again: a real place (query, size) or an invented one (seed, style, water, names). */
export function cleanBuild(raw) {
  if (!raw || (raw.source !== 'real' && raw.source !== 'gen')) return null;
  const text = (value, max) => String(value ?? '').slice(0, max);
  const list = value => (Array.isArray(value) ? value : []).map(item => text(item, 60)).filter(Boolean).slice(0, 20);
  return {
    source: raw.source, ...(raw.entryId ? { entryId: text(raw.entryId, 80) } : {}),
    ...(Array.isArray(raw.placed) && raw.placed.length ? { placed: raw.placed.map(item => text(item, 80)).filter(Boolean).slice(-500) } : {}),
    ...(raw.source === 'real' ? { query: text(raw.query, 200), size: raw.size === 'city' ? 'city' : 'district' }
      : { seed: Math.max(1, Math.round(Number(raw.seed)) || 1), style: text(raw.style, 20), water: text(raw.water, 20), roads: list(raw.roads), districts: list(raw.districts) }),
  };
}

/** The town maps joined to a map of the world. */
export const citiesOf = (data, mapId) => (data.maps ?? []).filter(map => map.city?.parentId === mapId);
/** The town map of a card on that map of the world, or null. */
export const cityOfEntry = (data, mapId, entryId) => citiesOf(data, mapId).find(map => map.city.entryId === entryId) ?? null;

/** The cards pinned on a town map, by name. */
export function cardsOfCity(data, cityMap) {
  const byId = new Map((data.entries ?? []).map(entry => [entry.id, entry]));
  return (cityMap?.pins ?? []).map(pin => byId.get(pin.entryId)).filter(entry => entry && !entry.archived).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
}

/**
 * Joins a map (just made from the picture of a town) to a spot of a map of the world. A card of the town gets one town map; a card that has
 * no pin on the world map gets one at the spot. → { data, map }
 */
export function markCity(data, mapId, { parentId, x, y, entryId = '' } = {}) {
  const next = clone(data);
  const map = next.maps.find(item => item.id === mapId);
  const parent = next.maps.find(item => item.id === parentId);
  if (!map) throw new RangeError('Карта не найдена');
  if (!parent || parent.city) throw new RangeError('Город прикрепляется к карте мира');
  if (map.worldId !== parent.worldId) throw new RangeError('Карта города и карта мира из разных миров');
  if (!finite(x) || !finite(y)) throw new TypeError('Не понятно, где на карте мира этот город');
  const entry = entryId ? next.entries.find(item => item.id === entryId && item.worldId === parent.worldId) : null;
  if (entryId && !entry) throw new RangeError('Карточка из другого мира или не найдена');
  if (entry && cityOfEntry(next, parentId, entry.id)) throw new RangeError('У этой карточки уже есть карта города');
  const pin = entry ? parent.pins.find(item => item.entryId === entry.id) : null;
  if (entry && !pin) parent.pins.push({ entryId: entry.id, x: clamp(Number(x), 0, parent.width), y: clamp(Number(y), 0, parent.height) });
  map.city = { parentId, at: { x: pin?.x ?? Number(x), y: pin?.y ?? Number(y) }, ...(entry ? { entryId: entry.id } : {}) };
  return { data: next, map };
}
