/**
 * Which worlds and cards of the encyclopedia take part in a chat. This belongs to the chat (chat metadata), not to the encyclopedia:
 * the same world can be on in one chat and off in another.
 *
 * selection = { worlds: { [worldId]: boolean }, entries: { [entryId]: boolean } }
 *
 * A world tied to one narrator takes part by itself (the planner then lets it into that narrator's chats only).
 * A world without a narrator card is off until it is switched on in the chat, whatever its kind (several narrators of an earlier
 * version count as tied). A card follows its world, and only a card that was switched off by hand stays out.
 * Every function returns a new object and never mutates its input.
 */
import { ENTRY_GROUPS } from './worlds.js';

export const CHAT_SELECTION_KEY = 'zakulisie_worlds';
/** The trip of the chat (core/worlds-travel.js normalizeTrip): where the heroes are going now. */
export const CHAT_TRIP_KEY = 'zakulisie_trip';
/** The hints about the trip the person answered «Нет» to (keys, the last ones): they are not asked again. */
export const CHAT_JOURNEY_DISMISSED_KEY = 'zakulisie_journey_dismissed';

export function emptySelection() {
  return { worlds: {}, entries: {} };
}

function flags(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [key, value] of Object.entries(raw)) if (typeof value === 'boolean') out[String(key).slice(0, 80)] = value;
  return out;
}

export function normalizeSelection(raw) {
  return { worlds: flags(raw?.worlds), entries: flags(raw?.entries) };
}

/** The narrator a world belongs to; '' when it has none, or several of an earlier version. */
export const worldNarrator = world => (!world?.archived && Array.isArray(world?.narrators) && world.narrators.length === 1 ? world.narrators[0] : '');

export function worldIsOn(selection, world) {
  if (world.archived) return false; // a world put into the Archive sends nothing
  if (worldNarrator(world)) return true;
  const set = selection?.worlds?.[world.id];
  // without a narrator card a world waits for its switch; several narrators of an earlier version still count as tied
  return typeof set === 'boolean' ? set : Array.isArray(world.narrators) && world.narrators.length > 0;
}

export function entryIsOn(selection, entry, world) {
  if (entry.archived) return false; // a record in the Archive sends nothing
  if (world && !worldIsOn(selection, world)) return false;
  const set = selection?.entries?.[entry.id];
  return typeof set === 'boolean' ? set : true;
}

export function setWorldOn(selection, worldId, on) {
  const next = normalizeSelection(selection);
  next.worlds[worldId] = Boolean(on);
  return next;
}

/** Switching a card on removes the exception (it follows its world again); switching it off records one. */
export function setEntryOn(selection, entryId, on) {
  const next = normalizeSelection(selection);
  if (on) delete next.entries[entryId];
  else next.entries[entryId] = false;
  return next;
}

/** Forget choices about worlds and cards that no longer exist. */
export function pruneSelection(selection, data) {
  const worldIds = new Set(data.worlds.map(world => world.id));
  const entryIds = new Set(data.entries.map(entry => entry.id));
  const next = normalizeSelection(selection);
  for (const id of Object.keys(next.worlds)) if (!worldIds.has(id)) delete next.worlds[id];
  for (const id of Object.keys(next.entries)) if (!entryIds.has(id)) delete next.entries[id];
  return next;
}

const PLACE_TYPES = new Set(ENTRY_GROUPS.place);

const byIdOf = data => new Map(data.entries.map(entry => [entry.id, entry]));

function holderOff(byId, selection, entry) {
  if (!PLACE_TYPES.has(entry.type)) return null;
  const seen = new Set([entry.id]);
  for (let holder = byId.get(entry.parentId); holder && PLACE_TYPES.has(holder.type) && !seen.has(holder.id); holder = byId.get(holder.parentId)) {
    if (!entryIsOn(selection, holder)) return holder;
    seen.add(holder.id);
  }
  return null;
}

/** The place that holds this one and is switched off (or in the Archive): what is inside it is off with it. null: none. */
export function offHolder(data, selection, entry) {
  return holderOff(byIdOf(data), selection, entry);
}

/** Entries that take part in the chat. */
export function activeEntries(data, selection) {
  const worlds = new Map(data.worlds.map(world => [world.id, world]));
  const byId = byIdOf(data);
  return data.entries.filter(entry => worlds.has(entry.worldId) && entryIsOn(selection, entry, worlds.get(entry.worldId)) && !holderOff(byId, selection, entry));
}

/**
 * The secret sections of the entries that are on in this chat (the rule «Секрет: только тем, кто знает», with a text): for the page «Секреты».
 * A world or a record tied to a narrator is of that narrator's chats only (as in the planner), so `narratorIds` says who narrates this one.
 * → [{ entry, section, world }]
 */
export function secretSectionsOf(data, selection, narratorIds = []) {
  const worlds = new Map(data.worlds.map(world => [world.id, world]));
  const ours = scope => !Array.isArray(scope) || narratorIds.some(id => scope.includes(id));
  return activeEntries(data, selection).filter(entry => ours(worlds.get(entry.worldId)?.narrators) && ours(entry.narrators)).flatMap(entry => entry.sections
    .filter(section => section.when === 'secret' && section.text.trim())
    .map(section => ({ entry, section, world: worlds.get(entry.worldId) })));
}

/** The places marked by hand in the drawer: where the scene is and where the heroes are going. */
export const CHAT_PLACE_KEY = 'zakulisie_place_mark';

export function normalizePlaceMark(raw) {
  const id = value => (typeof value === 'string' ? value.slice(0, 120) : '');
  return { here: id(raw?.here), going: id(raw?.going) };
}

/** A new mark of one kind takes the place of the old one; a place is either where we are or where we go. */
export function setPlaceMark(mark, entryId, mode, on) {
  const next = normalizePlaceMark(mark);
  const kind = mode === 'going' ? 'going' : 'here';
  const other = kind === 'here' ? 'going' : 'here';
  if (!on) { if (next[kind] === entryId) next[kind] = ''; return next; }
  next[kind] = entryId;
  if (next[other] === entryId) next[other] = '';
  return next;
}
