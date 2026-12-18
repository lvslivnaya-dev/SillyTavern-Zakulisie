/** Puts a built town (integration/city-build.js) on its map: the invented places become cards, every place gets its pin. Pure: no DOM. */
import { addEntry } from './worlds.js';
import { setPin } from './worlds-maps.js';

const clone = value => JSON.parse(JSON.stringify(value));
const sameName = value => String(value ?? '').toLocaleLowerCase('ru').replace(/ё/g, 'е').trim();

export function applyCity(data, mapId, result, { entryId = '' } = {}) {
  let next = clone(data);
  const map = next.maps.find(item => item.id === mapId);
  if (!map) throw new RangeError('Карта не найдена');
  const town = entryId ? next.entries.find(entry => entry.id === entryId && entry.worldId === map.worldId) : null;
  map.kmPerPx = result.kmPerPx;
  map.labels = result.labels;
  map.build = { ...result.build, ...(town ? { entryId: town.id } : {}) };
  const ids = new Map();
  for (const place of result.places ?? []) {
    // a card of that name is already in the world: it is pinned, not written twice
    const known = next.entries.find(entry => entry.worldId === map.worldId && !entry.archived && sameName(entry.name) === sameName(place.name));
    if (known) { ids.set(place.id, known.id); continue; }
    const made = addEntry(next, { worldId: map.worldId, type: 'infrastructure', name: place.name, parentId: town?.id, essence: place.essence, sections: place.sections });
    next = made.data;
    ids.set(place.id, made.entry.id);
  }
  for (const spot of result.spots ?? []) {
    const id = ids.get(spot.id) ?? spot.id;
    if (next.entries.some(entry => entry.id === id && entry.worldId === map.worldId)) next = setPin(next, mapId, id, spot.x, spot.y).data;
  }
  return { data: next, map: next.maps.find(item => item.id === mapId), added: (result.places ?? []).length };
}

/** A free point of the picture, the nearest to its middle: away from the pins that are there. */
function freeSpot(map) {
  const gap = Math.min(map.width, map.height) * 0.09;
  for (let ring = 1; ring <= 8; ring += 1) {
    for (let step = 0; step < ring * 6; step += 1) {
      const angle = (step / (ring * 6)) * Math.PI * 2 + ring;
      const x = Math.round(map.width / 2 + Math.cos(angle) * gap * ring);
      const y = Math.round(map.height / 2 + Math.sin(angle) * gap * ring);
      if (x > 0 && y > 0 && x < map.width && y < map.height && map.pins.every(pin => Math.hypot(pin.x - x, pin.y - y) >= gap)) return { x, y };
    }
  }
  return { x: Math.round(map.width / 2), y: Math.round(map.height / 2) };
}

/**
 * The cards of places that a built town still lacks get their pins. A card is dealt with once (build.placed): a pin taken away by hand
 * does not come back. cards: ids that belong on this map. → { data, added: [ids] }
 */
export function settleCards(data, mapId, cards) {
  const next = clone(data);
  const map = next.maps.find(item => item.id === mapId);
  if (!map?.build) return { data, added: [] };
  const dealt = new Set(map.build.placed ?? []);
  const pinned = new Set(map.pins.map(pin => pin.entryId));
  const added = [];
  for (const id of cards) {
    if (dealt.has(id) || pinned.has(id)) continue;
    map.pins.push({ entryId: id, ...freeSpot(map) });
    added.push(id);
  }
  const placed = [...new Set([...dealt, ...pinned, ...cards])];
  if (!added.length && placed.length === dealt.size) return { data, added };
  map.build = { ...map.build, placed };
  return { data: next, added };
}
