/**
 * «Мир целиком»: one world of the encyclopedia with everything it has (cards and their settings, ties, clan members, roads, maps, the AU,
 * the characters and personas of the world and their bonds, the pictures if asked) as one JSON file, and back. For moving a world to another
 * computer and for keeping a copy. Loading always makes a NEW world with new ids: nothing that is already there is touched.
 *
 * Not carried: what belongs to a chat or to this computer only (the switches of chats, the persona of the tavern, wardrobe closets, ties to
 * the lists of names).
 *
 * Pure: no DOM, no SillyTavern. Reading and writing the pictures is the caller's job (exchange.js).
 */
import { WORLDS_LIMITS, normalizeWorlds } from '../core/worlds.js';
import { addLibraryCharacter, folderPath, updateLibraryCharacter } from '../core/location-library.js';
import { addBond } from '../core/bond-records.js';
import { uniqueId } from '../core/ids.js';
import { ensureFolderChain } from './library-inbox.js';

export const WORLD_FILE_KIND = 'zakulisie-world';
const PICTURE = /^\/?(user\/images\/|api\/plugins\/kulisy-images\/)/;

const copy = value => JSON.parse(JSON.stringify(value));
const norm = value => String(value ?? '').toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();

/** The world → the object of the file (pictures are added by the caller as `pictures: { path: dataUrl }`). */
export function packWorld(data, library, worldId, now = new Date()) {
  const world = data.worlds.find(item => item.id === worldId);
  if (!world) throw new RangeError('Мир не найден');
  const entries = data.entries.filter(entry => entry.worldId === worldId);
  const ids = new Set(entries.map(entry => entry.id));
  const cards = (library?.characters ?? []).filter(card => card.worldId === worldId)
    .map(card => ({ ...card, folder: folderPath(library, card.folderId).map(step => step.name) }));
  const cardIds = new Set(cards.map(card => card.id));
  return copy({
    kind: WORLD_FILE_KIND, version: 1, exportedAt: now.toISOString(),
    world, entries,
    links: data.links.filter(link => ids.has(link.fromId) && ids.has(link.toId)),
    members: data.members.filter(member => ids.has(member.clanId)),
    edges: data.edges.filter(edge => edge.worldId === worldId),
    maps: data.maps.filter(map => map.worldId === worldId),
    cards,
    bonds: (library?.bonds ?? []).filter(bond => bond.cardIds.length && bond.cardIds.every(id => cardIds.has(id))),
  });
}

/** Every string of a value passed through `fn`; a field whose string becomes '' is dropped. */
function mapStrings(value, fn) {
  if (typeof value === 'string') return fn(value);
  if (Array.isArray(value)) return value.map(item => mapStrings(item, fn)).filter(item => item !== undefined);
  if (!value || typeof value !== 'object') return value;
  const out = {};
  for (const [key, item] of Object.entries(value)) {
    const next = mapStrings(item, fn);
    if (typeof item === 'string' && item && !next) continue;
    out[fn(key)] = next;
  }
  return out;
}

/** The paths of the pictures the file points at. */
export function picturePaths(pack) {
  const found = new Set();
  mapStrings({ ...pack, pictures: undefined }, text => { if (PICTURE.test(text)) found.add(text); return text; });
  return [...found];
}

/** The text of a file → the pack, or an error in words. */
export function readWorldFile(text) {
  let pack;
  try { pack = JSON.parse(String(text ?? '').replace(/^﻿/, '')); } catch { throw new TypeError('Это не файл мира: он не читается.'); }
  if (pack?.kind !== WORLD_FILE_KIND || !pack.world?.name || !Array.isArray(pack.entries)) throw new TypeError('Это не файл мира Закулисья.');
  return pack;
}

/**
 * The pack → a new world in the encyclopedia and its cards in the library. `paths`: Map «path in the file → path here» ('' = the picture is
 * not here, the field is dropped); a path that is not in the map stays. → { data, library, world, entries, cards, skipped: [name] }
 */
export function unpackWorld(data, library, pack, { paths = new Map() } = {}) {
  if (data.worlds.length >= WORLDS_LIMITS.worlds) throw new RangeError('Слишком много миров: новый не добавить.');
  if (data.entries.length + pack.entries.length > WORLDS_LIMITS.entries) throw new RangeError('В энциклопедии не хватит места на карточки этого мира.');
  const source = mapStrings(copy({ ...pack, pictures: undefined }), text => (paths.has(text) ? paths.get(text) : text));

  const taken = new Set(data.worlds.map(world => norm(world.name)));
  let name = source.world.name;
  for (let n = 2; taken.has(norm(name)); n += 1) name = `${source.world.name} (${n})`;

  const ids = new Map([[source.world.id, uniqueId('world')]]);
  for (const entry of source.entries) {
    ids.set(entry.id, uniqueId('entry'));
    for (const section of entry.sections ?? []) if (section.id) ids.set(section.id, uniqueId('sec'));
  }
  for (const edge of source.edges ?? []) ids.set(edge.id, uniqueId('edge'));
  for (const map of source.maps ?? []) ids.set(map.id, uniqueId('map'));

  // the characters and personas first: members of clans point at their new ids
  let books = library;
  const skipped = [];
  const made = [];
  for (const card of source.cards ?? []) {
    try {
      const folder = !card.persona && card.folder?.length ? ensureFolderChain(books, card.folder) : { library: books, folderId: '' };
      const { id, links: _links, folderId: _folder, folder: _path, worldId: _world, active: _active, avatar: _avatar, closet: _closet, nameId: _name, narrators: _narrators, source: _note, autoName: _auto, sections = [], ...fields } = card;
      const added = addLibraryCharacter(folder.library, { ...fields, ...(fields.raceId ? { raceId: ids.get(fields.raceId) ?? '' } : {}), folderId: folder.folderId, sections: sections.map(({ id: _section, ...rest }) => rest), worldId: ids.get(source.world.id) });
      books = added.library;
      ids.set(id, added.character.id);
      made.push({ id: added.character.id, records: card.records, links: card.links, sections: added.character.sections });
    } catch (error) { skipped.push(`${card.name}: ${error?.message ?? error}`); }
  }

  const remap = value => mapStrings(value, text => ids.get(text) ?? text);
  for (const card of made) if (card.records?.length) books = updateLibraryCharacter(books, card.id, { records: remap(card.records) });
  for (const card of made) if (card.sections.some(section => section.about)) books = updateLibraryCharacter(books, card.id, { sections: card.sections.map(section => (section.about ? { ...section, about: ids.get(section.about) ?? section.about } : section)) });
  // links to the cards that came in the same file; a card left outside it is let go
  for (const card of made) if (card.links?.length) books = updateLibraryCharacter(books, card.id, { links: card.links.filter(link => ids.has(link.id)).map(link => ({ ...link, id: ids.get(link.id) })) });
  for (const bond of source.bonds ?? []) {
    const cardIds = bond.cardIds.map(id => ids.get(id)).filter(Boolean);
    if (cardIds.length !== bond.cardIds.length) continue;
    try { const { id: _id, ...fields } = bond; books = addBond(books, { ...fields, cardIds }).library; } catch (error) { skipped.push(`связь персонажей: ${error?.message ?? error}`); }
  }

  const world = remap({ ...source.world, name });
  delete world.archived;
  // one narrator, one world: a narrator who already has a world here stays with it
  const busy = new Set(data.worlds.flatMap(item => (Array.isArray(item.narrators) ? item.narrators : [])));
  if (Array.isArray(world.narrators)) world.narrators = world.narrators.filter(id => !busy.has(id));

  const next = normalizeWorlds({
    ...data,
    worlds: [...data.worlds, world],
    entries: [...data.entries, ...remap(source.entries)],
    links: [...data.links, ...remap(source.links ?? [])],
    members: [...data.members, ...remap(source.members ?? [])],
    edges: [...data.edges, ...remap(source.edges ?? [])],
    maps: [...data.maps, ...remap(source.maps ?? [])],
  });
  return { data: next, library: books, world: next.worlds.find(item => item.id === world.id), entries: next.entries.filter(entry => entry.worldId === world.id).length, cards: made.length, skipped };
}
