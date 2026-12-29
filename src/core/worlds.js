/**
 * Encyclopedia of worlds: the knowledge base that replaces lorebooks. It lives in its own file
 * (`zakulisie-worlds.json`), not in the extension settings, because it can be huge (hundreds of cards).
 *
 * data = {
 *   version: 1,
 *   worlds:  [{ id, name, kind: 'original'|'fandom', image?, narrators: 'all'|[ids], modes?: [ways of moving, see worlds-travel.js] }]
 *   entries: [{ id, worldId, type, folderId?, parentId?, kinOf? (a variant of another species: flora/fauna/creature), name, aliases[], image?,
 *               sections: [{ id, kind, title, text, ru?, when, keys[], knows[] }],     first section: kind 'essence' («Базовая информация»)
 *               fields: { …by type }, tags[] }]
 *   links:   [{ fromId, toId, rel }]                  «входит в», «правит», «член рода»…
 *   members: [{ clanId, cardId?, name?, role, branch }]   clans/roles refer to character cards
 *   edges:   [{ id, worldId, fromId, toId, kind: 'road'|'drive'|'foot'|'sea'|'pass', km?, days: {by way of moving}, mult: {by way of moving}, hazards[], source }]
 *   maps:    [{ id, worldId, name, source, image, width, height, kmPerPx?, pinBubble?, pixelsPerGrid, size: {cols, rows}, pins: [{ entryId, x, y }] }]   (see worlds-maps.js)
 * }
 *
 * Every function returns a new object and never mutates its input. Which worlds/entries take part in a
 * chat is stored in the chat, not here.
 */
import { uniqueId } from './ids.js';
import { cleanLook, cleanLooks } from './map-marks.js';
import { auIsEmpty, normalizeAu } from './au-notes.js';
import { normalizePassport } from './world-passport.js';
import { NAME_CASES, syncNameWords } from './name-library.js';
import { cleanModes, cleanRide } from './worlds-travel.js';
import { cleanPlan } from './house-plan.js';
import { TEMPLATE_LIMIT, cleanTemplates } from './furniture.js';
import { townOf } from './town-plan.js';
import { cleanBuild, cleanCity, cleanLabels } from './city-map.js';
import { cleanStreets } from './worlds-maps.js';

export const WORLDS_VERSION = 1;
export const WORLDS_LIMITS = Object.freeze({
  worlds: 50, entries: 6000, name: 120, alias: 60, aliases: 12, sections: 40, title: 80, text: 12000, keys: 20, key: 160, knows: 20, know: 60,
  notes: 3000, note: 30000, links: 30000, members: 6000, edges: 6000, hazards: 12, tags: 20, tag: 40, description: 600, folders: 200, attached: 40,
});

export const WORLD_KINDS = Object.freeze(['original', 'fandom']);

/** Card types, grouped the way the library tabs group them. */
export const ENTRY_GROUPS = Object.freeze({
  place: ['continent', 'country', 'region', 'city', 'village', 'district', 'infrastructure', 'room', 'object'],
  living: ['flora', 'fauna', 'creature', 'ecosystem'],
  kin: ['clan', 'companion'],
  people: ['race', 'folk'],
  society: ['organization', 'religion', 'law', 'house', 'clothing', 'expression'],
  things: ['currency', 'resource', 'item'],
  system: ['magic', 'technology', 'disease', 'system'],
  history: ['event'],
});
export const ENTRY_TYPES = Object.freeze(Object.values(ENTRY_GROUPS).flat());

/** When a section goes to the model. */
export const SECTION_RULES = Object.freeze(['always', 'mention', 'scene', 'named', 'near', 'travel', 'keys', 'secret', 'never']);
export const SECTION_KINDS = Object.freeze(['essence', 'text', 'people']);
/** The one section of an organization that holds its people; the two older text sections are folded into it. */
export const PEOPLE_TITLE = 'Ключевые лица и управление';
const PEOPLE_OLD = Object.freeze([PEOPLE_TITLE, 'Структура и управление', 'Ключевые лица']);
export const EDGE_KINDS = Object.freeze(['road', 'drive', 'foot', 'sea', 'pass']);
export const EDGE_SOURCES = Object.freeze(['manual', 'map']);
export const ESSENCE_TITLE = 'Базовая информация';

/**
 * The notebook of a world: the entries of a lorebook that was loaded into it, as they were written (title, keys, text).
 * `entryId` is the card an entry became; an entry that could not be moved has none. It is a reading aid only: nothing in it goes to the model.
 */
export function cleanNotebook(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const seen = new Set();
  const notes = [];
  for (const item of Array.isArray(raw.notes) ? raw.notes : []) {
    const id = cleanText(item?.id, 120);
    const title = cleanText(item?.title, WORLDS_LIMITS.name);
    if (!id || !title || seen.has(id) || notes.length >= WORLDS_LIMITS.notes) continue;
    seen.add(id);
    notes.push({
      id,
      title,
      keys: cleanList(item.keys, 60, WORLDS_LIMITS.key),
      secondary: cleanList(item.secondary, 60, WORLDS_LIMITS.key),
      text: cleanProse(item.text, WORLDS_LIMITS.note),
      ...(item.entryId ? { entryId: String(item.entryId) } : {}),
    });
  }
  if (!notes.length) return null;
  return { name: cleanText(raw.name, WORLDS_LIMITS.name), file: cleanText(raw.file, 160), notes };
}

export function emptyWorlds() {
  return { version: WORLDS_VERSION, worlds: [], entries: [], links: [], members: [], edges: [], maps: [], mapTemplates: [], worldFolders: [], furnitureTemplates: [] };
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function cleanText(value, max) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** Section text keeps its line breaks: it is prose the user wrote. */
function cleanProse(value, max) {
  return String(value ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
}

function cleanList(raw, maxItems, maxLen) {
  const seen = new Set();
  const out = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    const value = cleanText(item, maxLen);
    const key = value.toLocaleLowerCase('ru');
    if (!value || seen.has(key)) continue;
    seen.add(key);
    out.push(value);
    if (out.length >= maxItems) break;
  }
  return out;
}

function pick(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback;
}

function number(value, { min = 0, max = 1e9 } = {}) {
  if (value === '' || value == null) return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : undefined;
}

/* ---------------------------------------------------------------- sections */

/** `knows`: for the rule «secret», the names of those who know it (the section goes only to them, when one of them is on stage). */
export function makeEntrySection({ kind = 'text', title = '', text = '', when, keys = [], knows = [], cards = [], id, ru = '' } = {}) {
  const isEssence = kind === 'essence';
  const attached = [...new Set((Array.isArray(cards) ? cards : []).map(item => String(item)).filter(Boolean))].slice(0, WORLDS_LIMITS.attached);
  return {
    id: id || uniqueId('sec'),
    kind: pick(kind, SECTION_KINDS, 'text'),
    title: cleanText(isEssence ? ESSENCE_TITLE : kind === 'people' ? PEOPLE_TITLE : title, WORLDS_LIMITS.title),
    text: cleanProse(text, WORLDS_LIMITS.text),
    when: pick(when, SECTION_RULES, isEssence ? 'mention' : 'near'),
    keys: cleanList(keys, WORLDS_LIMITS.keys, WORLDS_LIMITS.key),
    knows: cleanList(knows, WORLDS_LIMITS.knows, WORLDS_LIMITS.know),
    // the cards put into this section (ids of entries of the same world): shown inside it, they go to the model by their own rules
    ...(attached.length ? { cards: attached } : {}),
    // the Russian original of a translated section: for the author and for Siesta's check of the translation; it never goes to the model
    ...(String(ru ?? '').trim() ? { ru: cleanProse(ru, WORLDS_LIMITS.text) } : {}),
  };
}

/** The first section is always the essence («Базовая информация»); there is exactly one. */
export function normalizeEntrySections(raw) {
  const list = (Array.isArray(raw) ? raw : []).slice(0, WORLDS_LIMITS.sections).map(section => makeEntrySection(section || {}));
  const essence = list.find(section => section.kind === 'essence') || makeEntrySection({ kind: 'essence' });
  const rest = list.filter(section => section.kind !== 'essence');
  return [essence, ...rest];
}

/**
 * An organization has exactly one section of its people («Ключевые лица и управление»): the old «Структура и управление» and «Ключевые лица» are folded
 * into it with their texts. A secret or a switched-off one that differs from the rest stays apart, so that nothing hidden starts going out.
 * Another type of record has no such section: what was written there stays as an ordinary text.
 */
export function withPeopleSection(type, sections) {
  if (type !== 'organization') {
    return sections.flatMap(section => (section.kind !== 'people' ? [section] : section.text.trim() ? [{ ...section, kind: 'text' }] : []));
  }
  const old = sections.filter(section => section.kind === 'people' || (section.kind === 'text' && PEOPLE_OLD.includes(section.title)));
  const base = old.find(section => section.kind === 'people' && section.text.trim()) ?? old.find(section => section.text.trim()) ?? old[0];
  const hidden = section => section.when === 'secret' || section.when === 'never';
  const merged = old.filter(section => section === base || !section.text.trim() || section.when === base.when || (!hidden(section) && !hidden(base)));
  if (merged.length === 1 && base.kind === 'people') return sections;
  const texts = key => [...new Set(merged.map(section => String(section[key] ?? '').trim()).filter(Boolean))].join('\n\n');
  const lists = key => [...new Set(merged.flatMap(section => section[key] ?? []))];
  const people = makeEntrySection({
    ...(base ?? {}), kind: 'people', title: PEOPLE_TITLE, text: texts('text'), ru: texts('ru'), keys: lists('keys'), knows: lists('knows'), cards: lists('cards'),
  });
  if (!base) return [...sections.slice(0, 2), people, ...sections.slice(2)];
  const at = sections.indexOf(merged[0]);
  const rest = sections.filter(section => !merged.includes(section));
  return [...rest.slice(0, at), people, ...rest.slice(at)];
}

/** One person of an organization as the model reads it. */
export function memberLine(member, name) {
  const says = (label, text) => (String(text ?? '').trim() ? ` ${label}: ${String(text).trim().replace(/\s+/g, ' ').replace(/[.\s]+$/, '')}.` : '');
  const head = `${name}${member.role ? ` — ${member.role}` : ''}${member.branch ? ` (${member.branch})` : ''}`;
  const rest = `${says('Powers, rights and duties', member.duties)}${says('How subordinates treat them and what the public knows', member.view)}`;
  return rest ? `${head}.${rest}` : head;
}

export function essenceOf(entry) {
  return entry.sections.find(section => section.kind === 'essence') || null;
}

/* ---------------------------------------------------------------- normalize (import safety) */

function cleanFields(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [key, value] of Object.entries(raw).slice(0, 40)) {
    const name = cleanText(key, 40);
    if (!name) continue;
    if (Array.isArray(value)) out[name] = cleanList(value, 30, 200);
    else if (typeof value === 'number' || typeof value === 'boolean') out[name] = value;
    else out[name] = cleanText(value, 400);
  }
  return out;
}

/**
 * How the name and the nicknames decline, word by word (the same rows as in the names library: { word, same, gen, dat, acc, ins, pre }).
 * Only words that have something written (forms, or «не склоняется») are stored; the rest is rebuilt from the name when the card is opened.
 */
export function cleanWords(name, aliases, raw) {
  return syncNameWords(name, aliases, Array.isArray(raw) ? raw : []).filter(word => word.same || NAME_CASES.some(([key]) => word[key]));
}

/** Which narrators (the character cards that tell the chat, by their file name) a card or a world goes to: 'all' or a list. */
export function cleanNarrators(value) {
  return Array.isArray(value) ? [...new Set(value.map(item => String(item).slice(0, 200)).filter(Boolean))].slice(0, 50) : 'all';
}

function cleanEntry(raw, worldIds) {
  const id = String(raw?.id ?? '');
  const name = cleanText(raw?.name, WORLDS_LIMITS.name);
  const worldId = String(raw?.worldId ?? '');
  if (!id || !name || !worldIds.has(worldId)) return null;
  const aliases = cleanList(raw.aliases, WORLDS_LIMITS.aliases, WORLDS_LIMITS.alias);
  const words = cleanWords(name, aliases, raw.words);
  return {
    id,
    worldId,
    type: pick(raw.type, ENTRY_TYPES, 'object'),
    ...(raw.folderId ? { folderId: String(raw.folderId) } : {}),
    ...(raw.parentId ? { parentId: String(raw.parentId) } : {}),
    ...(raw.kinOf ? { kinOf: String(raw.kinOf) } : {}),
    name,
    aliases,
    ...(raw.image ? { image: String(raw.image).slice(0, 300) } : {}),
    ...(raw.lang === 'en' ? { lang: 'en' } : {}),
    ...(raw.archived ? { archived: true } : {}),
    // how big the card is meant to be («опорная», «фон»; an ordinary one carries nothing), see world-passport.js
    ...(raw.importance === 'anchor' || raw.importance === 'background' ? { importance: raw.importance } : {}),
    ...(Array.isArray(raw.narrators) ? { narrators: cleanNarrators(raw.narrators) } : {}),
    sections: withPeopleSection(pick(raw.type, ENTRY_TYPES, 'object'), normalizeEntrySections(raw.sections)),
    fields: cleanFields(raw.fields),
    tags: cleanList(raw.tags, WORLDS_LIMITS.tags, WORLDS_LIMITS.tag),
    ...(words.length ? { words } : {}),
    ...(cleanPlan(raw.plan) ? { plan: cleanPlan(raw.plan) } : {}),
    ...(cleanRide(raw.ride) ? { ride: cleanRide(raw.ride) } : {}),
  };
}

/** The line of a road drawn on a map: { mapId, points: [{ x, y }] } in the pixels of that map; fewer than two points means no line. */
function cleanRoadPath(raw) {
  const mapId = cleanText(raw?.mapId, 80);
  const points = [];
  for (const point of Array.isArray(raw?.points) ? raw.points.slice(0, 400) : []) {
    const x = number(point?.x, { min: 0, max: 1e6 });
    const y = number(point?.y, { min: 0, max: 1e6 });
    if (x !== undefined && y !== undefined) points.push({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
  }
  return mapId && points.length >= 2 ? { mapId, points } : null;
}

function cleanEdge(raw, worldIds, entryIds) {
  const id = String(raw?.id ?? '');
  if (!id || !worldIds.has(String(raw?.worldId)) || !entryIds.has(String(raw?.fromId)) || !entryIds.has(String(raw?.toId))) return null;
  // by way of moving: the key is the id of one (the starting four, or the user's own, see worlds-travel.js)
  const days = {};
  for (const [key, value] of Object.entries(raw.days && typeof raw.days === 'object' ? raw.days : {}).slice(0, 24)) {
    const v = number(value, { min: 0, max: 5000 });
    if (v !== undefined && cleanText(key, 40)) days[cleanText(key, 40)] = v;
  }
  const mult = {};
  for (const [key, value] of Object.entries(raw.mult && typeof raw.mult === 'object' ? raw.mult : {}).slice(0, 24)) {
    const v = number(value, { min: 0.05, max: 20 });
    if (v !== undefined && cleanText(key, 40)) mult[cleanText(key, 40)] = v;
  }
  const km = number(raw.km, { min: 0, max: 1e6 });
  const path = cleanRoadPath(raw.path);
  return {
    id,
    worldId: String(raw.worldId),
    fromId: String(raw.fromId),
    toId: String(raw.toId),
    kind: pick(raw.kind, EDGE_KINDS, 'road'),
    ...(km !== undefined ? { km } : {}),
    ...(path ? { path } : {}),
    days,
    mult,
    hazards: cleanList(raw.hazards, WORLDS_LIMITS.hazards, 120),
    source: pick(raw.source, EDGE_SOURCES, 'manual'),
  };
}

function cleanMap(raw, worldIds, entryIds) {
  const id = String(raw?.id ?? '');
  if (!id || !worldIds.has(String(raw?.worldId))) return null;
  const pins = (Array.isArray(raw.pins) ? raw.pins : [])
    .filter(pin => entryIds.has(String(pin?.entryId)) && Number.isFinite(Number(pin.x)) && Number.isFinite(Number(pin.y)))
    .slice(0, 2000)
    .map(pin => ({ entryId: String(pin.entryId), x: Number(pin.x), y: Number(pin.y), ...cleanLook(pin), ...(number(pin.sizeKm, { min: 0.01, max: 1000 }) !== undefined ? { sizeKm: number(pin.sizeKm, { min: 0.01, max: 1000 }) } : {}), ...(pin.x2 != null && pin.y2 != null && Number.isFinite(Number(pin.x2)) && Number.isFinite(Number(pin.y2)) ? { x2: Number(pin.x2), y2: Number(pin.y2) } : {}) }));
  return {
    id,
    worldId: String(raw.worldId),
    name: cleanText(raw.name, 120) || 'Карта',
    source: ['wonderdraft', 'dungeondraft', 'other'].includes(raw.source) ? raw.source : 'other',
    image: String(raw.image ?? '').slice(0, 300),
    ...(number(raw.width, { min: 1, max: 100000 }) !== undefined ? { width: number(raw.width, { min: 1, max: 100000 }) } : {}),
    ...(number(raw.height, { min: 1, max: 100000 }) !== undefined ? { height: number(raw.height, { min: 1, max: 100000 }) } : {}),
    ...(number(raw.kmPerPx, { min: 1e-9, max: 1e6 }) !== undefined ? { kmPerPx: number(raw.kmPerPx, { min: 1e-9, max: 1e6 }) } : {}),
    ...(raw.pinBubble === true ? { pinBubble: true } : {}),
    ...(raw.hideNames === true ? { hideNames: true } : {}),
    ...(Array.isArray(raw.hiddenLabels) && raw.hiddenLabels.length ? { hiddenLabels: [...new Set(raw.hiddenLabels.map(kind => String(kind).slice(0, 40)))].slice(0, 60) } : {}),
    ...(cleanLooks(raw.looks) ? { looks: cleanLooks(raw.looks) } : {}),
    ...(raw.town && typeof raw.town === 'object' ? { town: townOf(raw.town) } : {}),
    ...(cleanCity(raw.city) ? { city: cleanCity(raw.city) } : {}),
    ...(cleanLabels(raw.labels).length ? { labels: cleanLabels(raw.labels) } : {}),
    ...(cleanBuild(raw.build) ? { build: cleanBuild(raw.build) } : {}),
    ...(cleanStreets(raw.streets).length ? { streets: cleanStreets(raw.streets) } : {}),
    pixelsPerGrid: number(raw.pixelsPerGrid, { min: 1, max: 4096 }) ?? 256,
    size: { cols: number(raw.size?.cols, { min: 1, max: 5000 }) ?? 1, rows: number(raw.size?.rows, { min: 1, max: 5000 }) ?? 1 },
    pins,
  };
}

/** What is told of a person of an organization besides the position: the powers, and how the person is seen. */
const MEMBER_NOTES = Object.freeze(['duties', 'view']);
const memberNotes = raw => Object.fromEntries(MEMBER_NOTES.map(key => [key, cleanProse(raw?.[key], 1500)]).filter(([, text]) => text));

/** Clean any parsed JSON into a valid document: broken parts are dropped, never thrown. */
export function normalizeWorlds(input) {
  const data = emptyWorlds();
  if (!input || typeof input !== 'object') return data;
  const worldIds = new Set();
  for (const raw of Array.isArray(input.worlds) ? input.worlds : []) {
    const id = String(raw?.id ?? '');
    const name = cleanText(raw?.name, WORLDS_LIMITS.name);
    if (!id || !name || worldIds.has(id) || data.worlds.length >= WORLDS_LIMITS.worlds) continue;
    worldIds.add(id);
    data.worlds.push({
      id,
      name,
      kind: pick(raw.kind, WORLD_KINDS, 'fandom'),
      ...(raw.image ? { image: String(raw.image).slice(0, 300) } : {}),
      ...(cleanProse(raw.description, WORLDS_LIMITS.description) ? { description: cleanProse(raw.description, WORLDS_LIMITS.description) } : {}),
      ...(raw.folderId ? { folderId: String(raw.folderId) } : {}),
      narrators: raw.narrators === 'all' || !Array.isArray(raw.narrators) ? 'all' : raw.narrators.map(String).slice(0, 50),
      ...(auIsEmpty(raw.au) ? {} : { au: normalizeAu(raw.au) }),
      ...(cleanText(raw.calendarId, 80) ? { calendarId: cleanText(raw.calendarId, 80) } : {}),
      ...(Object.keys(normalizePassport(raw.passport)).length ? { passport: normalizePassport(raw.passport) } : {}),
      ...(raw.archived ? { archived: true } : {}),
      ...(cleanNotebook(raw.notebook) ? { notebook: cleanNotebook(raw.notebook) } : {}),
      ...(Array.isArray(raw.modes) ? { modes: cleanModes(raw.modes) } : {}),
    });
  }
  // folders of the worlds (and folders in folders): a folder whose parent is gone or makes a loop goes to the top
  const folderIds = new Set();
  for (const raw of Array.isArray(input.worldFolders) ? input.worldFolders : []) {
    const id = String(raw?.id ?? '');
    const name = cleanText(raw?.name, WORLDS_LIMITS.name);
    if (!id || !name || folderIds.has(id) || data.worldFolders.length >= WORLDS_LIMITS.folders) continue;
    folderIds.add(id);
    data.worldFolders.push({ id, name, ...(raw.parentId ? { parentId: String(raw.parentId) } : {}) });
  }
  const folderParent = new Map(data.worldFolders.map(folder => [folder.id, folder.parentId]));
  for (const folder of data.worldFolders) {
    let step = folder.parentId;
    const seen = new Set([folder.id]);
    while (step && folderIds.has(step) && !seen.has(step)) { seen.add(step); step = folderParent.get(step); }
    if (folder.parentId && (!folderIds.has(folder.parentId) || (step && seen.has(step)))) delete folder.parentId;
  }
  for (const world of data.worlds) if (world.folderId && !folderIds.has(world.folderId)) delete world.folderId;
  const entryIds = new Set();
  for (const raw of Array.isArray(input.entries) ? input.entries : []) {
    if (data.entries.length >= WORLDS_LIMITS.entries) break;
    const entry = cleanEntry(raw, worldIds);
    if (!entry || entryIds.has(entry.id)) continue;
    entryIds.add(entry.id);
    data.entries.push(entry);
  }
  for (const entry of data.entries) {
    for (const section of entry.sections) {
      if (section.cards) { section.cards = section.cards.filter(id => entryIds.has(id) && id !== entry.id); if (!section.cards.length) delete section.cards; }
    }
    if (entry.parentId && (!entryIds.has(entry.parentId) || entry.parentId === entry.id)) delete entry.parentId;
    if (entry.kinOf && (!entryIds.has(entry.kinOf) || entry.kinOf === entry.id)) delete entry.kinOf;
  }
  const seenLinks = new Set();
  for (const raw of Array.isArray(input.links) ? input.links : []) {
    const fromId = String(raw?.fromId ?? '');
    const toId = String(raw?.toId ?? '');
    const rel = cleanText(raw?.rel, 60);
    const key = `${fromId}|${toId}|${rel}`;
    if (!entryIds.has(fromId) || !entryIds.has(toId) || fromId === toId || seenLinks.has(key) || data.links.length >= WORLDS_LIMITS.links) continue;
    seenLinks.add(key);
    data.links.push({ fromId, toId, rel });
  }
  for (const raw of Array.isArray(input.members) ? input.members : []) {
    const clanId = String(raw?.clanId ?? '');
    const cardId = cleanText(raw?.cardId, 80);
    const name = cleanText(raw?.name, WORLDS_LIMITS.name);
    if (!entryIds.has(clanId) || (!cardId && !name) || data.members.length >= WORLDS_LIMITS.members) continue;
    data.members.push({ clanId, ...(cardId ? { cardId } : { name }), role: cleanText(raw.role, 120), branch: cleanText(raw.branch, 80), ...memberNotes(raw) });
  }
  const edgeIds = new Set();
  for (const raw of Array.isArray(input.edges) ? input.edges : []) {
    const edge = cleanEdge(raw, worldIds, entryIds);
    if (!edge || edgeIds.has(edge.id) || data.edges.length >= WORLDS_LIMITS.edges) continue;
    edgeIds.add(edge.id);
    data.edges.push(edge);
  }
  const mapIds = new Set();
  for (const raw of Array.isArray(input.maps) ? input.maps : []) {
    const map = cleanMap(raw, worldIds, entryIds);
    if (!map || mapIds.has(map.id)) continue;
    mapIds.add(map.id);
    data.maps.push(map);
  }
  data.furnitureTemplates = cleanTemplates(input.furnitureTemplates);
  // shared templates of maps belong to no world: the same cleaning as a map, with no pins and no cities
  for (const raw of Array.isArray(input.mapTemplates) ? input.mapTemplates.slice(0, 50) : []) {
    const map = cleanMap({ ...raw, worldId: '-', pins: [], city: null }, new Set(['-']), new Set());
    if (!map || data.mapTemplates.some(item => item.id === map.id)) continue;
    delete map.worldId;
    data.mapTemplates.push(map);
  }
  return data;
}

/* ---------------------------------------------------------------- templates of furniture (the same in every world) */

/** A piece of a house plan kept as a template; one with the same name is replaced. → { data, template } */
export function saveFurnitureTemplate(data, item) {
  const next = clone(data);
  const [template] = cleanTemplates([{ ...item, id: uniqueId('tmpl') }]);
  if (!template) throw new TypeError('В вещи нет ни одной фигуры');
  const list = next.furnitureTemplates ?? [];
  const same = list.findIndex(other => other.name.toLowerCase() === template.name.toLowerCase());
  if (same >= 0) list[same] = { ...template, id: list[same].id }; else if (list.length >= TEMPLATE_LIMIT) throw new RangeError('Слишком много шаблонов вещей'); else list.push(template);
  next.furnitureTemplates = list;
  return { data: next, template: same >= 0 ? list[same] : template, replaced: same >= 0 };
}

export function removeFurnitureTemplate(data, id) {
  const next = clone(data);
  next.furnitureTemplates = (next.furnitureTemplates ?? []).filter(template => template.id !== id);
  return { data: next };
}

/* ---------------------------------------------------------------- worlds */

export function addWorld(data, { name, kind = 'fandom', image = '', description = '', folderId = '' } = {}) {
  const next = clone(data);
  if (next.worlds.length >= WORLDS_LIMITS.worlds) throw new RangeError('Слишком много миров');
  const clean = cleanText(name, WORLDS_LIMITS.name);
  if (!clean) throw new TypeError('У мира должно быть название');
  const world = { id: uniqueId('world'), name: clean, kind: pick(kind, WORLD_KINDS, 'fandom'), ...(image ? { image: String(image) } : {}), ...(cleanProse(description, WORLDS_LIMITS.description) ? { description: cleanProse(description, WORLDS_LIMITS.description) } : {}), ...(folderId && (next.worldFolders ?? []).some(item => item.id === folderId) ? { folderId } : {}), narrators: 'all' };
  next.worlds.push(world);
  return { data: next, world };
}

export function updateWorld(data, worldId, changes = {}) {
  const next = clone(data);
  const world = next.worlds.find(candidate => candidate.id === worldId);
  if (!world) throw new RangeError('Мир не найден');
  if ('name' in changes) {
    const clean = cleanText(changes.name, WORLDS_LIMITS.name);
    if (!clean) throw new TypeError('У мира должно быть название');
    world.name = clean;
  }
  if ('kind' in changes) world.kind = pick(changes.kind, WORLD_KINDS, world.kind);
  if ('image' in changes) {
    if (changes.image) world.image = String(changes.image).slice(0, 300);
    else delete world.image;
  }
  if ('narrators' in changes) world.narrators = cleanNarrators(changes.narrators);
  if ('archived' in changes) { if (changes.archived) world.archived = true; else delete world.archived; }
  if ('notebook' in changes) {
    const notebook = cleanNotebook(changes.notebook);
    if (notebook) world.notebook = notebook; else delete world.notebook;
  }
  if ('au' in changes) {
    if (auIsEmpty(changes.au)) delete world.au; else world.au = normalizeAu(changes.au);
  }
  if ('passport' in changes) {
    const passport = normalizePassport(changes.passport);
    if (Object.keys(passport).length) world.passport = passport; else delete world.passport;
  }
  // the calendar the days of this world are told in: 'earth', the id of one of one's own, or nothing (as in the chat)
  if ('calendarId' in changes) {
    const id = cleanText(changes.calendarId, 80);
    if (id) world.calendarId = id; else delete world.calendarId;
  }
  if ('description' in changes) {
    const text = cleanProse(changes.description, WORLDS_LIMITS.description);
    if (text) world.description = text; else delete world.description;
  }
  if ('folderId' in changes) {
    if (changes.folderId && next.worldFolders.some(folder => folder.id === changes.folderId)) world.folderId = String(changes.folderId);
    else delete world.folderId;
  }
  return { data: next, world };
}

/**
 * One narrator, one world. `value`: the id of a narrator (the world is his: it takes part in his chats and nowhere else), 'all' (no
 * narrator chosen: the world is switched on in a chat by hand) or 'none' (it goes to nobody). A narrator taken from another world leaves
 * that world with nobody, so two worlds never come into one chat unasked.
 */
export function bindNarrator(data, worldId, value) {
  const next = clone(data);
  const world = next.worlds.find(candidate => candidate.id === worldId);
  if (!world) throw new RangeError('Мир не найден');
  if (value === 'all') world.narrators = 'all';
  else if (value === 'none' || !value) world.narrators = [];
  else {
    world.narrators = cleanNarrators([value]);
    for (const other of next.worlds) if (other !== world && Array.isArray(other.narrators) && other.narrators.includes(value)) other.narrators = other.narrators.filter(id => id !== value);
  }
  return { data: next, world };
}

/* ---------------------------------------------------------------- folders of the worlds */

export function addWorldFolder(data, { name, parentId = '' } = {}) {
  const next = clone(data);
  next.worldFolders ??= [];
  if (next.worldFolders.length >= WORLDS_LIMITS.folders) throw new RangeError('Слишком много папок');
  const clean = cleanText(name, WORLDS_LIMITS.name);
  if (!clean) throw new TypeError('У папки должно быть название');
  const folder = { id: uniqueId('wfolder'), name: clean, ...(parentId && next.worldFolders.some(item => item.id === parentId) ? { parentId } : {}) };
  next.worldFolders.push(folder);
  return { data: next, folder };
}

export function renameWorldFolder(data, folderId, name) {
  const next = clone(data);
  const folder = (next.worldFolders ?? []).find(item => item.id === folderId);
  if (!folder) throw new RangeError('Папка не найдена');
  const clean = cleanText(name, WORLDS_LIMITS.name);
  if (!clean) throw new TypeError('У папки должно быть название');
  folder.name = clean;
  return { data: next, folder };
}

/** A folder goes; what lay in it (worlds and folders) goes one level up, nothing is lost. */
export function removeWorldFolder(data, folderId) {
  const next = clone(data);
  const folder = (next.worldFolders ?? []).find(item => item.id === folderId);
  if (!folder) return next;
  for (const world of next.worlds) if (world.folderId === folderId) { if (folder.parentId) world.folderId = folder.parentId; else delete world.folderId; }
  for (const item of next.worldFolders) if (item.parentId === folderId) { if (folder.parentId) item.parentId = folder.parentId; else delete item.parentId; }
  next.worldFolders = next.worldFolders.filter(item => item.id !== folderId);
  return next;
}

/** Worlds (and folders) into a folder ('' = the top). A folder cannot go into itself or into what lies inside it. */
export function moveToWorldFolder(data, { worldIds = [], folderIds = [] } = {}, targetId = '') {
  const next = clone(data);
  next.worldFolders ??= [];
  if (targetId && !next.worldFolders.some(item => item.id === targetId)) throw new RangeError('Папка не найдена');
  const inside = new Set();
  const stack = [...folderIds];
  while (stack.length) { const id = stack.pop(); if (inside.has(id)) continue; inside.add(id); for (const item of next.worldFolders) if (item.parentId === id) stack.push(item.id); }
  if (targetId && inside.has(targetId)) throw new RangeError('Папку нельзя положить внутрь неё самой');
  for (const world of next.worlds) if (worldIds.includes(world.id)) { if (targetId) world.folderId = targetId; else delete world.folderId; }
  for (const folder of next.worldFolders) if (folderIds.includes(folder.id)) { if (targetId) folder.parentId = targetId; else delete folder.parentId; }
  return next;
}

/** Several worlds go with everything in them (the caller asks the person first). */
export function removeWorlds(data, worldIds = []) {
  let next = data;
  for (const id of worldIds) next = removeWorld(next, id);
  return next;
}

/** Character cards that were removed for good leave every clan and organisation. */
export function forgetCards(data, cardIds) {
  const gone = new Set(cardIds);
  const next = clone(data);
  next.members = (next.members ?? []).filter(member => !gone.has(member.cardId));
  return next;
}

/* ---------------------------------------------------------------- cards put into sections */

/** A card is put into a section of another card: it is shown inside that section. Both are in one world; a card cannot hold itself. */
export function attachCard(data, entryId, sectionId, cardId) {
  const next = clone(data);
  const entry = next.entries.find(item => item.id === entryId);
  const card = next.entries.find(item => item.id === cardId);
  if (!entry || !card) throw new RangeError('Карточка не найдена');
  if (entry.worldId !== card.worldId) throw new RangeError('Карточки из разных миров');
  if (entryId === cardId) throw new RangeError('Карточку нельзя подвязать к самой себе');
  const section = entry.sections.find(item => item.id === sectionId);
  if (!section) throw new RangeError('Раздел не найден');
  section.cards = [...new Set([...(section.cards ?? []), cardId])].slice(0, WORLDS_LIMITS.attached);
  return { data: next, entry, card };
}

export function detachCard(data, entryId, sectionId, cardId) {
  const next = clone(data);
  const section = next.entries.find(item => item.id === entryId)?.sections.find(item => item.id === sectionId);
  if (section?.cards) { section.cards = section.cards.filter(id => id !== cardId); if (!section.cards.length) delete section.cards; }
  return next;
}

/**
 * The cards once put into sections of this card that do not lie inside it: [{ card, sections: [section] }]. Nothing puts cards into
 * sections any more (what belongs to a card lies «inside» it), but what was put there stays until the user decides.
 */
export function looseAttached(data, entryId) {
  const entry = data.entries.find(item => item.id === entryId);
  if (!entry) return [];
  const found = new Map();
  for (const section of entry.sections) {
    for (const id of section.cards ?? []) {
      const card = data.entries.find(item => item.id === id && item.worldId === entry.worldId);
      if (!card || card.parentId === entryId) continue;
      if (!found.has(id)) found.set(id, { card, sections: [] });
      found.get(id).sections.push(section);
    }
  }
  return [...found.values()];
}

/** Take a card out of every section of another card (the card itself stays as it is). */
function detachEverywhere(data, entryId, cardId) {
  return (data.entries.find(item => item.id === entryId)?.sections ?? []).reduce((next, section) => detachCard(next, entryId, section.id, cardId), data);
}

/** A card goes inside another («Входит в»); a card cannot lie inside itself or inside what lies in it. */
export function putInside(data, parentId, cardId) {
  const parent = data.entries.find(item => item.id === parentId);
  const card = data.entries.find(item => item.id === cardId);
  if (!parent || !card) throw new RangeError('Карточка не найдена');
  if (parent.worldId !== card.worldId) throw new RangeError('Карточки из разных миров');
  if (pathOf(data, parentId).some(step => step.id === cardId)) throw new RangeError('Запись не может лежать внутри самой себя');
  return updateEntry(data, cardId, { parentId }).data;
}

/** Take a card out of this one: it stays in the world, one level up (where this card itself lies). */
export function takeOut(data, parentId, cardId) {
  const parent = data.entries.find(item => item.id === parentId);
  const card = data.entries.find(item => item.id === cardId);
  if (!parent || !card) throw new RangeError('Карточка не найдена');
  const next = card.parentId === parentId ? updateEntry(data, cardId, { parentId: parent.parentId ?? '' }).data : data;
  return detachEverywhere(next, parentId, cardId);
}

/** Removing a world removes everything that belongs to it. */
export function removeWorld(data, worldId) {
  const next = clone(data);
  next.worlds = next.worlds.filter(world => world.id !== worldId);
  next.entries = next.entries.filter(entry => entry.worldId !== worldId);
  next.edges = next.edges.filter(edge => edge.worldId !== worldId);
  next.maps = next.maps.filter(map => map.worldId !== worldId);
  return pruneDangling(next);
}

/* ---------------------------------------------------------------- entries */

/** One card made from a spec and checked against `next` (not yet added). `id` may be given (the importer needs it to link parents). */
function buildEntry(next, { id, worldId, type = 'object', name, aliases, parentId, kinOf, folderId, image, sections, fields, tags, essence, words, lang, narrators, importance } = {}) {
  if (!next.worlds.some(world => world.id === worldId)) throw new RangeError('Сначала выберите мир');
  if (next.entries.length >= WORLDS_LIMITS.entries) throw new RangeError('Слишком много карточек');
  const clean = cleanText(name, WORLDS_LIMITS.name);
  if (!clean) throw new TypeError('У карточки должно быть название');
  if (parentId && !next.entries.some(entry => entry.id === parentId && entry.worldId === worldId)) throw new RangeError('Родитель в другом мире или не найден');
  if (kinOf && !next.entries.some(entry => entry.id === kinOf && entry.worldId === worldId)) throw new RangeError('Основной вид в другом мире или не найден');
  const sectionList = normalizeEntrySections(sections);
  if (essence != null) sectionList[0] = makeEntrySection({ ...sectionList[0], kind: 'essence', text: essence });
  const aliasList = cleanList(aliases, WORLDS_LIMITS.aliases, WORLDS_LIMITS.alias);
  const wordList = cleanWords(clean, aliasList, words);
  return {
    id: id ? String(id) : uniqueId('entry'),
    worldId,
    type: pick(type, ENTRY_TYPES, 'object'),
    ...(folderId ? { folderId: String(folderId) } : {}),
    ...(parentId ? { parentId } : {}),
    ...(kinOf ? { kinOf } : {}),
    name: clean,
    aliases: aliasList,
    ...(image ? { image: String(image).slice(0, 300) } : {}),
    ...(lang === 'en' ? { lang: 'en' } : {}),
    ...(importance === 'anchor' || importance === 'background' ? { importance } : {}),
    ...(Array.isArray(narrators) ? { narrators: cleanNarrators(narrators) } : {}),
    sections: withPeopleSection(pick(type, ENTRY_TYPES, 'object'), sectionList),
    fields: cleanFields(fields),
    tags: cleanList(tags, WORLDS_LIMITS.tags, WORLDS_LIMITS.tag),
    ...(wordList.length ? { words: wordList } : {}),
  };
}

export function addEntry(data, spec = {}) {
  const next = clone(data);
  const entry = buildEntry(next, spec);
  next.entries.push(entry);
  return { data: next, entry };
}

/** Many cards at once (an import): one copy of the data instead of one per card. A parent must come earlier in the list than its children. */
export function addEntries(data, specs = []) {
  const next = clone(data);
  const entries = [];
  for (const spec of specs) {
    const entry = buildEntry(next, spec);
    next.entries.push(entry);
    entries.push(entry);
  }
  return { data: next, entries };
}

function wouldKinLoop(entries, entryId, baseId) {
  const byId = new Map(entries.map(entry => [entry.id, entry]));
  for (let cursor = baseId, steps = 0; cursor && steps < 1000; cursor = byId.get(cursor)?.kinOf, steps += 1) {
    if (cursor === entryId) return true;
  }
  return false;
}

function wouldLoop(entries, entryId, parentId) {
  const byId = new Map(entries.map(entry => [entry.id, entry]));
  for (let cursor = parentId; cursor; cursor = byId.get(cursor)?.parentId) {
    if (cursor === entryId) return true;
  }
  return false;
}

export function updateEntry(data, entryId, changes = {}) {
  const next = clone(data);
  const entry = next.entries.find(candidate => candidate.id === entryId);
  if (!entry) throw new RangeError('Карточка не найдена');
  if ('name' in changes) {
    const clean = cleanText(changes.name, WORLDS_LIMITS.name);
    if (!clean) throw new TypeError('У карточки должно быть название');
    entry.name = clean;
  }
  if ('type' in changes) entry.type = pick(changes.type, ENTRY_TYPES, entry.type);
  if ('aliases' in changes) entry.aliases = cleanList(changes.aliases, WORLDS_LIMITS.aliases, WORLDS_LIMITS.alias);
  if ('tags' in changes) entry.tags = cleanList(changes.tags, WORLDS_LIMITS.tags, WORLDS_LIMITS.tag);
  if ('narrators' in changes) {
    if (Array.isArray(changes.narrators)) entry.narrators = cleanNarrators(changes.narrators);
    else delete entry.narrators;
  }
  if ('importance' in changes) {
    if (changes.importance === 'anchor' || changes.importance === 'background') entry.importance = changes.importance;
    else delete entry.importance;
  }
  if ('lang' in changes) {
    if (changes.lang === 'en') entry.lang = 'en';
    else delete entry.lang;
  }
  if ('name' in changes || 'aliases' in changes || 'words' in changes) {
    // the forms follow the name: a word that is no longer there is dropped, forms already written for the others are kept
    const words = cleanWords(entry.name, entry.aliases, 'words' in changes ? changes.words : entry.words);
    if (words.length) entry.words = words;
    else delete entry.words;
  }
  if ('fields' in changes) entry.fields = cleanFields(changes.fields);
  if ('sections' in changes) entry.sections = normalizeEntrySections(changes.sections);
  if ('sections' in changes || 'type' in changes) entry.sections = withPeopleSection(entry.type, entry.sections);
  if ('essence' in changes) {
    const essence = essenceOf(entry);
    essence.text = cleanProse(changes.essence, WORLDS_LIMITS.text);
  }
  if ('plan' in changes) {
    const plan = cleanPlan(changes.plan);
    if (plan) entry.plan = plan;
    else delete entry.plan;
  }
  if ('ride' in changes) {
    const ride = cleanRide(changes.ride);
    if (ride) entry.ride = ride;
    else delete entry.ride;
  }
  if ('image' in changes) {
    if (changes.image) entry.image = String(changes.image).slice(0, 300);
    else delete entry.image;
  }
  if ('folderId' in changes) {
    if (changes.folderId) entry.folderId = String(changes.folderId);
    else delete entry.folderId;
  }
  if ('parentId' in changes) {
    if (changes.parentId) {
      const parent = next.entries.find(candidate => candidate.id === changes.parentId);
      if (!parent || parent.worldId !== entry.worldId) throw new RangeError('Родитель в другом мире или не найден');
      if (wouldLoop(next.entries, entryId, changes.parentId)) throw new RangeError('Карточка не может входить в саму себя');
      entry.parentId = changes.parentId;
    } else delete entry.parentId;
  }
  if ('kinOf' in changes) {
    if (changes.kinOf) {
      const base = next.entries.find(candidate => candidate.id === changes.kinOf);
      if (!base || base.worldId !== entry.worldId) throw new RangeError('Основной вид в другом мире или не найден');
      if (wouldKinLoop(next.entries, entryId, changes.kinOf)) throw new RangeError('Вид не может быть разновидностью самого себя');
      entry.kinOf = changes.kinOf;
    } else delete entry.kinOf;
  }
  if ('worldId' in changes && changes.worldId !== entry.worldId) {
    if (!next.worlds.some(world => world.id === changes.worldId)) throw new RangeError('Мир не найден');
    entry.worldId = changes.worldId;
    delete entry.parentId; // a parent lives in the old world
    delete entry.kinOf;
    for (const other of next.entries) if (other.kinOf === entryId) delete other.kinOf;
    for (const child of next.entries) if (child.parentId === entryId) delete child.parentId;
    next.edges = next.edges.filter(edge => edge.fromId !== entryId && edge.toId !== entryId);
    next.links = next.links.filter(link => link.fromId !== entryId && link.toId !== entryId);
  }
  return { data: next, entry };
}

/**
 * Move a card to another world. With `withInside` (the default) everything that sits inside it (sub-places and the like) goes along and keeps its
 * place in the tree; the moved card itself lands at the top level of the new world. Without it, what was inside steps up to the card's old parent.
 * Roads and ties between moved cards stay; ties and roads to cards left behind, and pins on the old world's maps, are dropped.
 * → { data, moved } (moved = how many cards changed world)
 */
export function moveEntries(data, entryId, worldId, { withInside = true } = {}) {
  const next = clone(data);
  const entry = next.entries.find(candidate => candidate.id === entryId);
  if (!entry) throw new RangeError('Карточка не найдена');
  if (!next.worlds.some(world => world.id === worldId)) throw new RangeError('Мир не найден');
  if (entry.worldId === worldId) return { data: next, moved: 0 };
  const ids = new Set([entryId]);
  if (withInside) {
    const queue = [entryId];
    while (queue.length) {
      const parent = queue.pop();
      for (const child of next.entries) if (child.parentId === parent && !ids.has(child.id)) { ids.add(child.id); queue.push(child.id); }
    }
  } else {
    for (const child of next.entries) {
      if (child.parentId !== entryId) continue;
      if (entry.parentId) child.parentId = entry.parentId;
      else delete child.parentId;
    }
  }
  const oldWorld = entry.worldId;
  for (const card of next.entries) if (ids.has(card.id)) card.worldId = worldId;
  delete entry.parentId;
  for (const card of next.entries) {
    // a species and its variants stay together only when both moved
    if (card.kinOf && ids.has(card.id) !== ids.has(card.kinOf)) delete card.kinOf;
  }
  next.edges = next.edges.filter(edge => {
    const from = ids.has(edge.fromId);
    const to = ids.has(edge.toId);
    if (from && to) { edge.worldId = worldId; delete edge.path; return true; } // the line was drawn on a map of the old world
    return !from && !to;
  });
  next.links = next.links.filter(link => ids.has(link.fromId) === ids.has(link.toId));
  for (const map of next.maps) if (map.worldId === oldWorld) map.pins = map.pins.filter(pin => !ids.has(pin.entryId));
  return { data: next, moved: ids.size };
}

/**
 * Independent copies of records in other worlds. `withInside` takes everything that lies in them. Between the copies the nesting, the
 * related species, the attachments, the ties, the roads and the clans stay; ties to records that were not copied, and pins on maps, are
 * not carried. A copy shares only the picture file. `member(cardId, worldId)` → { cardId } or { name }: who a member of a clan is there.
 * → { data, made (records made), tops: [the id of every copied record that lies in no copied one] }
 */
export function cloneEntries(data, entryIds, worldIds, { withInside = true, member = null } = {}) {
  const next = clone(data);
  const source = next.entries.filter(entry => entryIds.includes(entry.id));
  if (!source.length) throw new RangeError('Карточка не найдена');
  const ids = new Set(source.map(entry => entry.id));
  if (withInside) {
    const queue = [...ids];
    while (queue.length) {
      const parent = queue.pop();
      for (const child of next.entries) if (child.parentId === parent && !child.archived && !ids.has(child.id)) { ids.add(child.id); queue.push(child.id); }
    }
  }
  const originals = next.entries.filter(entry => ids.has(entry.id));
  const targets = [...new Set(worldIds)].filter(id => next.worlds.some(world => world.id === id) && originals.some(entry => entry.worldId !== id));
  if (!targets.length) throw new RangeError('Выберите другой мир');
  if (next.entries.length + originals.length * targets.length > WORLDS_LIMITS.entries) throw new RangeError('Слишком много записей в энциклопедии');
  const links = [...next.links];
  const edges = [...next.edges];
  const members = [...next.members];
  const tops = [];
  for (const worldId of targets) {
    const names = new Map(originals.map(entry => [entry.id, uniqueId('entry')]));
    for (const original of originals) {
      const copy = clone(original);
      copy.id = names.get(original.id);
      copy.worldId = worldId;
      delete copy.folderId;
      delete copy.narrators;
      delete copy.archived;
      if (names.has(copy.parentId)) copy.parentId = names.get(copy.parentId);
      else { delete copy.parentId; tops.push(copy.id); }
      if (names.has(copy.kinOf)) copy.kinOf = names.get(copy.kinOf); else delete copy.kinOf;
      if (copy.ride?.speciesId) { if (names.has(copy.ride.speciesId)) copy.ride.speciesId = names.get(copy.ride.speciesId); else delete copy.ride.speciesId; }
      for (const section of copy.sections) {
        // «Базовая информация» is found by its kind, so every section may take a new id
        section.id = uniqueId('sec');
        if (!section.cards) continue;
        section.cards = section.cards.filter(id => names.has(id)).map(id => names.get(id));
        if (!section.cards.length) delete section.cards;
      }
      next.entries.push(copy);
    }
    for (const link of links) if (names.has(link.fromId) && names.has(link.toId)) next.links.push({ ...link, fromId: names.get(link.fromId), toId: names.get(link.toId) });
    for (const edge of edges) {
      if (!names.has(edge.fromId) || !names.has(edge.toId)) continue;
      const { path: _drawn, ...road } = clone(edge);
      next.edges.push({ ...road, id: uniqueId('edge'), worldId, fromId: names.get(edge.fromId), toId: names.get(edge.toId) });
    }
    for (const item of members) {
      if (!names.has(item.clanId)) continue;
      const { cardId, name, ...rest } = item;
      const who = cardId ? member?.(cardId, worldId) : { name };
      if (who?.cardId || who?.name) next.members.push({ ...rest, ...who, clanId: names.get(item.clanId) });
    }
  }
  return { data: next, made: originals.length * targets.length, tops };
}

/**
 * Records into the Archive (`on`) or back. A record in the Archive keeps its world and every tie, it is only out of sight and sends
 * nothing to the model. What sits inside goes along unless `withInside` is false. → { data, count (records that changed) }
 */
export function archiveEntries(data, entryIds, on, { withInside = true } = {}) {
  const next = clone(data);
  const ids = new Set(next.entries.filter(entry => entryIds.includes(entry.id)).map(entry => entry.id));
  if (!ids.size) throw new RangeError('Запись не найдена');
  if (withInside) {
    const queue = [...ids];
    while (queue.length) {
      const parent = queue.pop();
      for (const child of next.entries) if (child.parentId === parent && !ids.has(child.id)) { ids.add(child.id); queue.push(child.id); }
    }
  }
  let count = 0;
  for (const entry of next.entries) {
    if (!ids.has(entry.id) || Boolean(entry.archived) === Boolean(on)) continue;
    if (on) entry.archived = true; else delete entry.archived;
    count += 1;
  }
  return { data: next, count };
}

/**
 * The encyclopedia as the worlds show it: without the records in the Archive and without the ties that lead to them. Only for reading:
 * changes are always made to the whole data. A record whose holder is in the Archive shows under the nearest holder that is not.
 */
export function liveData(data) {
  if (!data?.entries?.some(entry => entry.archived)) return data;
  const byId = new Map(data.entries.map(entry => [entry.id, entry]));
  const live = id => byId.has(id) && !byId.get(id).archived;
  const climb = (entry, key) => {
    const seen = new Set([entry.id]);
    let id = entry[key];
    while (id && !live(id) && !seen.has(id)) { seen.add(id); id = byId.get(id)?.[key]; }
    return id && live(id) && id !== entry.id ? id : '';
  };
  const entries = data.entries.filter(entry => !entry.archived).map(entry => {
    const copy = { ...entry };
    for (const key of ['parentId', 'kinOf']) {
      if (!copy[key]) continue;
      const found = climb(entry, key);
      if (found) copy[key] = found; else delete copy[key];
    }
    if (copy.sections.some(section => section.cards?.some(id => !live(id)))) {
      copy.sections = copy.sections.map(section => (section.cards ? { ...section, cards: section.cards.filter(live) } : section));
    }
    return copy;
  });
  return {
    ...data,
    entries,
    links: (data.links ?? []).filter(link => live(link.fromId) && live(link.toId)),
    members: (data.members ?? []).filter(member => live(member.clanId)),
    edges: (data.edges ?? []).filter(edge => live(edge.fromId) && live(edge.toId)),
    maps: (data.maps ?? []).map(map => ({ ...map, pins: (map.pins ?? []).filter(pin => live(pin.entryId)) })),
  };
}

/** Every picture file the encyclopedia uses: what a removal leaves unused can be taken off the server. */
export function picturesOf(data) {
  return [...new Set([
    ...(data?.entries ?? []).map(entry => entry.image),
    ...(data?.maps ?? []).map(map => map.image),
    ...(data?.mapTemplates ?? []).map(map => map.image),
    ...(data?.worlds ?? []).map(world => world.image),
    ...(data?.worlds ?? []).flatMap(world => (world.modes ?? []).map(mode => mode.icon)),
  ].filter(Boolean))];
}

/** Children of a removed card step up to its parent (or to the top). */
export function removeEntry(data, entryId) {
  const next = clone(data);
  const entry = next.entries.find(candidate => candidate.id === entryId);
  if (!entry) return next;
  for (const child of next.entries) {
    if (child.parentId !== entryId) continue;
    if (entry.parentId) child.parentId = entry.parentId;
    else delete child.parentId;
  }
  for (const variant of next.entries) {
    if (variant.kinOf !== entryId) continue;
    if (entry.kinOf) variant.kinOf = entry.kinOf;
    else delete variant.kinOf;
  }
  next.entries = next.entries.filter(candidate => candidate.id !== entryId);
  return pruneDangling(next);
}

/** Drop links, members, edges and pins that point at cards which no longer exist. */
function pruneDangling(next) {
  const ids = new Set(next.entries.map(entry => entry.id));
  next.links = next.links.filter(link => ids.has(link.fromId) && ids.has(link.toId));
  next.members = next.members.filter(member => ids.has(member.clanId));
  next.edges = next.edges.filter(edge => ids.has(edge.fromId) && ids.has(edge.toId));
  for (const map of next.maps) map.pins = map.pins.filter(pin => ids.has(pin.entryId));
  for (const entry of next.entries) for (const section of entry.sections) if (section.cards) { section.cards = section.cards.filter(id => ids.has(id)); if (!section.cards.length) delete section.cards; }
  const mapIds = new Set(next.maps.map(map => map.id));
  for (const edge of next.edges) if (edge.path && !mapIds.has(edge.path.mapId)) delete edge.path;
  return next;
}

/**
 * Related species: the base species of a variant, its variants and the other variants of the same base («зайцы»: беляк, русак, пустынный заяц).
 * → { base: entry|null, variants: [entry], siblings: [entry] }  (all in the same world; sorted by name)
 */
export function kinOfEntry(data, entryId) {
  const entry = data.entries.find(item => item.id === entryId);
  const sort = list => list.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  if (!entry) return { base: null, variants: [], siblings: [] };
  const base = entry.kinOf ? data.entries.find(item => item.id === entry.kinOf && item.worldId === entry.worldId) ?? null : null;
  const variants = sort(data.entries.filter(item => item.kinOf === entryId && item.worldId === entry.worldId));
  const siblings = base ? sort(data.entries.filter(item => item.kinOf === base.id && item.id !== entryId && item.worldId === entry.worldId)) : [];
  return { base, variants, siblings };
}

/* ---------------------------------------------------------------- links and members */

export function addLink(data, fromId, toId, rel = '') {
  const next = clone(data);
  const from = next.entries.find(entry => entry.id === fromId);
  const to = next.entries.find(entry => entry.id === toId);
  if (!from || !to) throw new RangeError('Карточка не найдена');
  if (fromId === toId) throw new RangeError('Нельзя связать карточку саму с собой');
  const clean = cleanText(rel, 60);
  if (next.links.some(link => link.fromId === fromId && link.toId === toId && link.rel === clean)) return next;
  if (next.links.length >= WORLDS_LIMITS.links) throw new RangeError('Слишком много связей');
  next.links.push({ fromId, toId, rel: clean });
  return next;
}

/**
 * Many links at once (one copy of the data, not one per link: an import adds thousands). `specs`: [{ fromId, toId, rel }].
 * A link that already stands (the same word, either direction), a link to itself and a link to a missing card are skipped. → { data, added }
 */
export function addLinks(data, specs = []) {
  const next = clone(data);
  const ids = new Set(next.entries.map(entry => entry.id));
  const have = new Set(next.links.map(link => `${link.fromId}|${link.toId}|${link.rel}`));
  let added = 0;
  for (const spec of specs) {
    const fromId = String(spec?.fromId ?? '');
    const toId = String(spec?.toId ?? '');
    const rel = cleanText(spec?.rel, 60);
    if (!ids.has(fromId) || !ids.has(toId) || fromId === toId || have.has(`${fromId}|${toId}|${rel}`) || have.has(`${toId}|${fromId}|${rel}`)) continue;
    if (next.links.length >= WORLDS_LIMITS.links) break;
    next.links.push({ fromId, toId, rel });
    have.add(`${fromId}|${toId}|${rel}`);
    added += 1;
  }
  return { data: next, added };
}

export function removeLink(data, fromId, toId, rel) {
  const next = clone(data);
  next.links = next.links.filter(link => !(link.fromId === fromId && link.toId === toId && (rel === undefined || link.rel === rel)));
  return next;
}

/** Every card a given card is linked with, in either direction, with where the link points. */
export function linksOf(data, entryId) {
  const out = [];
  for (const link of data.links) {
    if (link.fromId === entryId) out.push({ entryId: link.toId, rel: link.rel, direction: 'out' });
    else if (link.toId === entryId) out.push({ entryId: link.fromId, rel: link.rel, direction: 'in' });
  }
  return out;
}

/** The types of card that hold people: their members are links to character cards, or plain names. */
export const MEMBER_TYPES = Object.freeze(['clan', 'organization', 'room', 'companion']);

/** Add a member to a clan/organization: a character card (cardId) or just a name. One person may sit in many clans. */
export function addMember(data, clanId, { cardId = '', name = '', role = '', branch = '' } = {}) {
  const next = clone(data);
  if (!next.entries.some(entry => entry.id === clanId)) throw new RangeError('Карточка не найдена');
  const card = cleanText(cardId, 80);
  const plain = cleanText(name, WORLDS_LIMITS.name);
  if (!card && !plain) throw new TypeError('Нужна карточка или имя');
  const same = member => member.clanId === clanId && (card ? member.cardId === card : !member.cardId && member.name === plain);
  if (next.members.some(same)) return next;
  if (next.members.length >= WORLDS_LIMITS.members) throw new RangeError('Слишком много членов');
  next.members.push({ clanId, ...(card ? { cardId: card } : { name: plain }), role: cleanText(role, 120), branch: cleanText(branch, 80) });
  return next;
}

/** Change the role or the branch of a member (found by its card or its plain name). */
export function updateMember(data, clanId, { cardId = '', name = '' } = {}, changes = {}) {
  const next = clone(data);
  const member = next.members.find(item => item.clanId === clanId && (cardId ? item.cardId === cardId : !item.cardId && item.name === name));
  if (!member) return next;
  if (Object.hasOwn(changes, 'role')) member.role = cleanText(changes.role, 120);
  for (const key of MEMBER_NOTES) if (Object.hasOwn(changes, key)) { const text = cleanProse(changes[key], 1500); if (text) member[key] = text; else delete member[key]; }
  if (Object.hasOwn(changes, 'branch')) member.branch = cleanText(changes.branch, 80);
  return next;
}

export function removeMember(data, clanId, { cardId = '', name = '' } = {}) {
  const next = clone(data);
  next.members = next.members.filter(member => !(member.clanId === clanId && (cardId ? member.cardId === cardId : member.name === name)));
  return next;
}

/**
 * One person, one line: a member written by a plain name (from notes) who is also there as a character card is folded into the card,
 * with the role and notes the card line lacks. The name is compared with the card's name and aliases, in any order of words
 * («Бейфонг Тоф» is «Тоф»); two cards that fit leave the line as it is. → the same data when there is nothing to fold.
 */
export function tidyMembers(data, characters = []) {
  const words = text => String(text ?? '').toLowerCase().replace(/ё/g, 'е').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const within = (a, b) => a.length > 0 && a.every(word => b.includes(word));
  const cards = new Map(characters.map(card => [card.id, [card.name, ...(card.aliases ?? [])].map(words)]));
  const fits = (plain, id) => (cards.get(id) ?? []).some((known, index) => (within(plain, known) && within(known, plain))
    || (index === 0 && (within(plain, known) || within(known, plain))));
  const members = data.members ?? [];
  const out = members.map(member => ({ ...member }));
  const gone = new Set();
  const fold = (to, from) => { for (const key of ['role', 'branch', ...MEMBER_NOTES]) if (!out[to][key] && out[from][key]) out[to][key] = out[from][key]; gone.add(from); };
  out.forEach((member, index) => {
    if (member.cardId) {
      const first = out.findIndex(item => item.clanId === member.clanId && item.cardId === member.cardId);
      if (first < index) fold(first, index);
      return;
    }
    const plain = words(member.name);
    const linked = out.map((item, at) => at).filter(at => out[at].clanId === member.clanId && out[at].cardId && !gone.has(at) && fits(plain, out[at].cardId));
    if (linked.length === 1) { fold(linked[0], index); return; }
    const twin = out.findIndex((item, at) => at < index && !gone.has(at) && item.clanId === member.clanId && !item.cardId && within(plain, words(item.name)) && within(words(item.name), plain));
    if (twin >= 0) fold(twin, index);
  });
  return gone.size ? { ...data, members: out.filter((member, index) => !gone.has(index)) } : data;
}

export function membersOf(data, clanId) {
  return data.members.filter(member => member.clanId === clanId);
}

/** The clans a character card belongs to. */
export function clansOfCard(data, cardId) {
  const ids = new Set(data.members.filter(member => member.cardId === cardId).map(member => member.clanId));
  return data.entries.filter(entry => ids.has(entry.id));
}

/* ---------------------------------------------------------------- edges (roads) */

export function addEdge(data, fields = {}) {
  const next = clone(data);
  const from = next.entries.find(entry => entry.id === fields.fromId);
  const to = next.entries.find(entry => entry.id === fields.toId);
  if (!from || !to) throw new RangeError('Карточка не найдена');
  if (from.worldId !== to.worldId) throw new RangeError('Дорога не может соединять разные миры');
  if (from.id === to.id) throw new RangeError('Дорога должна вести в другое место');
  if (next.edges.length >= WORLDS_LIMITS.edges) throw new RangeError('Слишком много дорог');
  const edge = cleanEdge({ ...fields, id: uniqueId('edge'), worldId: from.worldId }, new Set([from.worldId]), new Set([from.id, to.id]));
  next.edges.push(edge);
  return { data: next, edge };
}

export function updateEdge(data, edgeId, changes = {}) {
  const next = clone(data);
  const index = next.edges.findIndex(edge => edge.id === edgeId);
  if (index < 0) throw new RangeError('Дорога не найдена');
  const merged = { ...next.edges[index], ...changes, id: edgeId, worldId: next.edges[index].worldId, fromId: next.edges[index].fromId, toId: next.edges[index].toId };
  const edge = cleanEdge(merged, new Set([merged.worldId]), new Set([merged.fromId, merged.toId]));
  next.edges[index] = edge;
  return { data: next, edge };
}

export function removeEdge(data, edgeId) {
  const next = clone(data);
  next.edges = next.edges.filter(edge => edge.id !== edgeId);
  return next;
}

/** Days for one transport; derives from km and a base speed (km per day) when no days were set by hand. */
export function edgeDays(edge, transport, speeds = { foot: 30, horse: 60, cart: 40, ship: 100 }) {
  if (edge.days?.[transport] !== undefined) return edge.days[transport];
  if (edge.km !== undefined && speeds[transport]) return Math.round((edge.km / speeds[transport]) * 10) / 10;
  return undefined;
}

/* ---------------------------------------------------------------- reading */

export function entriesOfWorld(data, worldId) {
  return data.entries.filter(entry => entry.worldId === worldId);
}

export function childrenOf(data, entryId) {
  return data.entries.filter(entry => entry.parentId === entryId);
}

/** The card and everything inside it, at any depth: a set of ids. */
export function descendantsOf(data, rootId) {
  const out = new Set([rootId]);
  const queue = [rootId];
  while (queue.length) {
    const parent = queue.pop();
    for (const entry of data.entries) if (entry.parentId === parent && !out.has(entry.id)) { out.add(entry.id); queue.push(entry.id); }
  }
  return out;
}

/** The chain from the top place down to the card itself (the bar is in Roppongi, Roppongi is in Tokyo). */
export function pathOf(data, entryId) {
  const byId = new Map(data.entries.map(entry => [entry.id, entry]));
  const chain = [];
  const seen = new Set();
  for (let cursor = byId.get(entryId); cursor && !seen.has(cursor.id); cursor = byId.get(cursor.parentId)) {
    seen.add(cursor.id);
    chain.unshift(cursor);
  }
  return chain;
}

function matchKey(value) {
  return String(value ?? '').toLocaleLowerCase('ru').replace(/ё/g, 'е');
}

/** Search by name, alias and the essence line; names first. `worldIds` narrows to chosen worlds, `type` to a card type. */
export function searchEntries(data, query, { worldIds, type } = {}) {
  const q = matchKey(query).trim();
  const worlds = worldIds ? new Set(worldIds) : null;
  const pool = data.entries.filter(entry => (!worlds || worlds.has(entry.worldId)) && (!type || entry.type === type));
  if (!q) return pool;
  const scored = [];
  for (const entry of pool) {
    const name = matchKey(entry.name);
    let score = 0;
    if (name === q) score = 4;
    else if (name.startsWith(q)) score = 3;
    else if (name.includes(q) || entry.aliases.some(alias => matchKey(alias).includes(q))) score = 2;
    else if (matchKey(essenceOf(entry)?.text).includes(q)) score = 1;
    if (score) scored.push({ entry, score });
  }
  return scored.sort((a, b) => b.score - a.score || a.entry.name.localeCompare(b.entry.name, 'ru')).map(item => item.entry);
}

/** Rough token estimate (about 3 characters per token for Russian) of a card's sections, for the size badge. */
export function entryTokens(entry) {
  const chars = entry.sections.reduce((sum, section) => sum + section.text.length + section.title.length, 0) + entry.name.length;
  return Math.ceil(chars / 3);
}

/* ---------------------------------------------------------------- migration from the old library */

/**
 * Turn the old locations library (folders + locations) into encyclopedia entries of one world.
 * Folders become `folderId`s only as names: the old folder name is kept in `tags`, so nothing is lost.
 * The old description goes into the first text section, the first sentence into the essence.
 */
export function entriesFromLibrary(library, { worldId, worldName = 'Мой мир', kind = 'original' } = {}) {
  let data = emptyWorlds();
  let id = worldId;
  if (!id) {
    const created = addWorld(data, { name: worldName, kind });
    data = created.data;
    id = created.world.id;
  } else {
    data = { ...data, worlds: [{ id, name: worldName, kind, narrators: 'all' }] };
  }
  const folderNames = new Map((library?.folders || []).map(folder => [folder.id, folder.name]));
  const idMap = new Map();
  const pending = [];
  for (const location of library?.locations || []) {
    const description = String(location.description || '').trim();
    const firstSentence = description.split(/(?<=[.!?…])\s/)[0] || '';
    const made = addEntry(data, {
      worldId: id,
      type: 'object',
      name: location.name,
      aliases: location.aliases,
      image: location.image,
      lang: location.lang,
      tags: [folderNames.get(location.folderId), ...(location.traits || [])].filter(Boolean),
      essence: firstSentence.slice(0, 300),
      sections: description && description.length > firstSentence.length ? [{ kind: 'essence' }, { title: 'Описание', text: description, when: 'scene' }] : [{ kind: 'essence' }],
    });
    data = made.data;
    idMap.set(location.id, made.entry.id);
    if (location.parentId) pending.push([made.entry.id, location.parentId]);
  }
  for (const [entryId, oldParent] of pending) {
    const parentId = idMap.get(oldParent);
    if (parentId && parentId !== entryId && !wouldLoop(data.entries, entryId, parentId)) data = updateEntry(data, entryId, { parentId }).data;
  }
  return { data, worldId: id, idMap };
}
