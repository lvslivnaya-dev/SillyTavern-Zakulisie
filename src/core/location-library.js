/**
 * The library: places and things the user keeps across chats, sorted into folders
 * like a gallery (one folder — say, a fandom — holds both its places and its things). It lives in the extension settings, not in a chat, so it is not
 * journaled and never rolls back with a swipe.
 *
 * library = {
 *   version: 1,
 *   folders:   [{ id, name, parentId? }]                      folders may nest
 *   locations: [{ id, folderId, name, aliases[], description, traits[], parentId?, image?, autoName? }]
 *   items:     [{ id, folderId, name, aliases[], description, importance, ownerName?, image?, autoName? }]
 *   characters:[{ id, folderId, name, aliases[], sections[], image?, refImage? }]   cards, see character-cards.js (refImage: a full-length reference, only for the eye)
 *
 * `image` is a picture on the SillyTavern server (user/images/…), like a wardrobe card's;
 * `autoName`: the name came from the model, so describing the picture again may rename it.
 * }
 *
 * A library thing is a template: switched on in a chat it becomes that chat's item
 * (who holds it, where it lies — those belong to the chat). `ownerName` is who it
 * usually belongs to: the chat item goes to the character of that name, if there is one.
 *
 * Rule: a location or a thing in the library always sits in a folder — first a folder, then a
 * place. (A place the chronicler found in one chat stays in that chat until it is
 * saved into a folder.) `parentId` is geography (the bar is in Roppongi), folders are
 * just shelves (a fandom, a city, a story).
 *
 * Every function returns a new library and never mutates its input.
 */
import { bodyFields, cleanIntim, cleanOrientation } from './intim.js';
import { cleanTags, tagged } from './tags.js';
import { addBond, cleanBonds } from './bond-records.js';
import { uniqueId } from './ids.js';
import { auIsEmpty, normalizeAu } from './au-notes.js';
import { NAME_CASES, syncNameWords } from './name-library.js';
import { ITEM_IMPORTANCE } from './world.js';
import { cleanImagePath } from './wardrobe.js';
import { makeSection, normalizeSections, personaTemplateSections, sectionsFromParts, templateSections } from './character-cards.js';
import { cleanLooks, cleanRecords } from './persona-card.js';

export const LIBRARY_VERSION = 1;
export const LIBRARY_LIMITS = Object.freeze({
  folders: 300, locations: 2000, items: 3000, characters: 1500, name: 120, alias: 60, aliases: 12, description: 8000, itemDescription: 2000, traits: 20, trait: 300,
});
/** Where locations whose folder went missing (a broken import, a hand-edited file) are rescued to. */
export const RESCUE_FOLDER_NAME = 'Восстановленные';

export function emptyLibrary() {
  return { version: LIBRARY_VERSION, folders: [], locations: [], items: [], characters: [] };
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function cleanText(value, max) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** Description keeps its line breaks: it is prose the user wrote. */
function cleanProse(value, max) {
  return String(value ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
}

function cleanList(values, max, itemMax) {
  const seen = new Set();
  const result = [];
  for (const value of Array.isArray(values) ? values : []) {
    const text = cleanText(value, itemMax);
    const key = text.toLocaleLowerCase('ru-RU');
    if (!text || seen.has(key)) continue;
    seen.add(key);
    result.push(text);
    if (result.length >= max) break;
  }
  return result;
}

function requireName(value) {
  const name = cleanText(value, LIBRARY_LIMITS.name);
  if (!name) throw new TypeError('Нужно название');
  return name;
}

/** Walking up from `startId` never reaches `forbiddenId` (no folder inside itself, no place inside itself). */
function noLoop(list, startId, forbiddenId) {
  const visited = new Set();
  let current = startId;
  while (current) {
    if (current === forbiddenId || visited.has(current)) return false;
    visited.add(current);
    current = list.find(item => item.id === current)?.parentId ?? '';
  }
  return true;
}

/** Repair whatever was loaded from settings or a file: drops junk, rescues orphans, breaks loops. */
export function normalizeLibrary(input) {
  const library = emptyLibrary();
  if (!input || typeof input !== 'object') return library;
  library.auTemplates = cleanAuTemplates(input.auTemplates);
  if (!library.auTemplates.length) delete library.auTemplates;
  const folderIds = new Set();
  for (const raw of Array.isArray(input.folders) ? input.folders : []) {
    const id = String(raw?.id ?? '');
    const name = cleanText(raw?.name, LIBRARY_LIMITS.name);
    if (!id || !name || folderIds.has(id) || library.folders.length >= LIBRARY_LIMITS.folders) continue;
    folderIds.add(id);
    library.folders.push({ id, name, ...(raw.parentId ? { parentId: String(raw.parentId) } : {}), ...(cleanText(raw.worldId, 80) ? { worldId: cleanText(raw.worldId, 80) } : {}), ...(raw.persona && raw.hidden ? { persona: true, hidden: true } : {}), ...(auIsEmpty(raw.au) ? {} : { au: normalizeAu(raw.au) }) });
  }
  for (const folder of library.folders) {
    if (folder.parentId && (!folderIds.has(folder.parentId) || !noLoop(library.folders, folder.parentId, folder.id))) delete folder.parentId;
  }
  const locationIds = new Set();
  let rescueId = '';
  /** The folder of an entry, or the rescue folder when its own is gone. */
  const shelfOf = raw => {
    const folderId = String(raw?.folderId ?? '');
    if (folderIds.has(folderId)) return folderId;
    if (!rescueId) {
      rescueId = library.folders.find(folder => folder.name === RESCUE_FOLDER_NAME && !folder.parentId)?.id ?? '';
      if (!rescueId) {
        rescueId = uniqueId('folder');
        library.folders.push({ id: rescueId, name: RESCUE_FOLDER_NAME });
        folderIds.add(rescueId);
      }
    }
    return rescueId;
  };
  for (const raw of Array.isArray(input.locations) ? input.locations : []) {
    const id = String(raw?.id ?? '');
    const name = cleanText(raw?.name, LIBRARY_LIMITS.name);
    if (!id || !name || locationIds.has(id) || library.locations.length >= LIBRARY_LIMITS.locations) continue;
    const folderId = shelfOf(raw);
    locationIds.add(id);
    library.locations.push({
      id, folderId, name,
      aliases: cleanList(raw.aliases, LIBRARY_LIMITS.aliases, LIBRARY_LIMITS.alias),
      description: cleanProse(raw.description, LIBRARY_LIMITS.description),
      traits: cleanList(raw.traits, LIBRARY_LIMITS.traits, LIBRARY_LIMITS.trait),
      ...(raw.parentId ? { parentId: String(raw.parentId) } : {}),
      ...(raw.lang === 'en' ? { lang: 'en' } : {}),
      ...tagged(raw),
      ...picture(raw),
    });
  }
  for (const location of library.locations) {
    if (location.parentId && (!locationIds.has(location.parentId) || !noLoop(library.locations, location.parentId, location.id))) delete location.parentId;
  }
  const itemIds = new Set();
  for (const raw of Array.isArray(input.items) ? input.items : []) {
    const id = String(raw?.id ?? '');
    const name = cleanText(raw?.name, LIBRARY_LIMITS.name);
    if (!id || !name || itemIds.has(id) || library.items.length >= LIBRARY_LIMITS.items) continue;
    itemIds.add(id);
    library.items.push(itemEntry(id, shelfOf(raw), name, raw));
  }
  const cardIds = new Set();
  for (const raw of Array.isArray(input.characters) ? input.characters : []) {
    const id = String(raw?.id ?? '');
    const name = cleanText(raw?.name, LIBRARY_LIMITS.name);
    if (!id || !name || cardIds.has(id) || library.characters.length >= LIBRARY_LIMITS.characters) continue;
    cardIds.add(id);
    library.characters.push(characterEntry(id, shelfOf(raw), name, raw));
  }
  // Folders are shared by every shelf, personas included: only the hidden home of the persona cards keeps its mark (an earlier version kept folders apart for personas).
  // Records between characters and the links of a card: only to the cards that are still there.
  const have = new Set(library.characters.map(card => card.id));
  for (const card of library.characters) if (card.links) setLinks(card, card.links.filter(link => have.has(link.id)));
  const bonds = cleanBonds(input.bonds).map(bond => ({ ...bond, cardIds: bond.cardIds.filter(id => have.has(id)) })).filter(bond => bond.cardIds.length);
  if (bonds.length) library.bonds = bonds;
  return library;
}

/** The folder the persona cards sit in when no folder of theirs is open: it is not shown in the list of folders. */
export const PERSONA_HOME_NAME = 'Персоны';
/** Where an entry made with no folder open («во всей библиотеке») goes; the folder is made once, when it is first needed. */
export const NO_FOLDER_NAME = 'Без папки';

/** Its id (made when missing), in `next` itself. */
export function ensurePersonaHome(next) {
  const found = next.folders.find(folder => folder.persona && folder.hidden);
  if (found) return found.id;
  if (next.folders.length >= LIBRARY_LIMITS.folders) throw new RangeError('Слишком много папок');
  const folder = { id: uniqueId('folder'), name: PERSONA_HOME_NAME, persona: true, hidden: true };
  next.folders.push(folder);
  return folder.id;
}

/** Its id (made when missing, in `next` itself): the top folder «Без папки» of the ordinary shelves. */
export function ensureNoFolder(next) {
  return ensureFolder(next, NO_FOLDER_NAME, '');
}

/** The picture fields of an entry: { image?, autoName? }. */
function picture(raw) {
  const image = cleanImagePath(raw?.image);
  return { ...(image ? { image } : {}), ...(raw?.autoName ? { autoName: true } : {}) };
}

/** image / autoName changes: a name typed by hand drops autoName. */
function applyPicture(entry, fields, oldName) {
  if (fields.image !== undefined) {
    const image = cleanImagePath(fields.image);
    if (image) entry.image = image; else delete entry.image;
  }
  if (fields.autoName) entry.autoName = true;
  else if (fields.autoName === false || (fields.name != null && entry.name !== oldName)) delete entry.autoName;
}

/**
 * The words of a card's names with their case forms (what the name library used to hold): one entry for each word of the name and the
 * nicknames. Stored only when something is written (a form, or «не склоняется»); otherwise the card has no `words`.
 */
function cleanCardWords(raw, name, aliases) {
  const words = syncNameWords(name, aliases, Array.isArray(raw) ? raw : []);
  return words.some(word => word.same || NAME_CASES.some(([key]) => word[key])) ? words : null;
}

/** A persona card always has its looks and its voice: a section of each kind, in front (an empty one is added when missing). */
function withPersonaSections(sections) {
  const list = [...sections];
  const next = [];
  for (const [kind, title] of [['visual', 'Внешность'], ['voice', 'Голос']]) {
    const at = list.findIndex(section => section.kind === kind);
    next.push(at >= 0 ? list.splice(at, 1)[0] : makeSection({ kind, title, text: '' }));
  }
  // The hidden character is the last one of the sections that are always there.
  const at = list.findIndex(section => section.kind === 'private');
  const hidden = at >= 0 ? list.splice(at, 1)[0] : makeSection({ kind: 'private', title: 'Скрытый характер', text: '' });
  return [...next, ...list, hidden];
}

const MONTH_LENGTHS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/**
 * A birthday is a day and a month, no year: 'MM-DD' (29 February allowed), or '' when it is not one. `own`: it belongs to a calendar
 * of one's own (card.birthCalendar), whose months the library does not know: any month and day such a calendar may have.
 */
export function cleanBirthday(value, own = false) {
  const match = /^(\d{1,2})-(\d{1,2})$/.exec(String(value ?? '').trim());
  if (!match) return '';
  const month = Number(match[1]);
  const day = Number(match[2]);
  if (month < 1 || month > (own ? 36 : 12) || day < 1 || day > (own ? 99 : MONTH_LENGTHS[month - 1])) return '';
  return `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** { birthday, birthCalendar? } of a card, or nothing: a calendar without a birthday is not kept. */
function birthdayFields(value, calendar) {
  const own = cleanText(calendar, 80);
  const birthday = cleanBirthday(value, Boolean(own));
  return birthday ? { birthday, ...(own ? { birthCalendar: own } : {}) } : {};
}

/** The tavern characters (narrators) a card lives with: their avatar file names, unique, at most 30. */
export function cleanNarrators(value) {
  return [...new Set((Array.isArray(value) ? value : []).map(item => cleanText(item, 200)).filter(Boolean))].slice(0, 30);
}

export const CARD_LINKS = Object.freeze({ max: 40, note: 80 });

/** The cards a card is tied to («Связанные карточки»): [{ id, note? }], each once, never itself. `note` — who that one is to the owner. */
export function cleanCardLinks(value, selfId = '') {
  const seen = new Set([selfId]);
  const list = [];
  for (const item of Array.isArray(value) ? value : []) {
    const id = cleanText(item?.id, 80);
    if (!id || seen.has(id) || list.length >= CARD_LINKS.max) continue;
    seen.add(id);
    const note = cleanText(item.note, CARD_LINKS.note);
    list.push({ id, ...(note ? { note } : {}) });
  }
  return list;
}

/** The links of a card written into it (the field goes when none is left). */
function setLinks(card, value) {
  const links = cleanCardLinks(value, card.id);
  if (links.length) card.links = links; else delete card.links;
}

/**
 * Whoever a card has newly chosen in «Отношения» gets that card chosen back: an empty plate on their side, to be filled or not.
 * Only the NEW ties (not in `before`): a plate the user has removed on the other side does not come back with every save.
 */
export function answerLinks(library, cardId, before = []) {
  const had = new Set(before.map(link => link.id));
  const card = (library.characters ?? []).find(item => item.id === cardId);
  let next = library;
  for (const { id } of card?.links ?? []) {
    if (had.has(id)) continue;
    const other = (next.characters ?? []).find(item => item.id === id);
    if (!other || (other.links ?? []).some(link => link.id === cardId)) continue;
    next = updateLibraryCharacter(next, id, { links: [...(other.links ?? []), { id: cardId }] });
  }
  return next;
}

/** A clean library character card from loose fields. */
function characterEntry(id, folderId, name, raw) {
  const aliases = cleanCardAliases(raw?.aliases);
  const words = cleanCardWords(raw?.words, name, aliases);
  return {
    id, folderId, name,
    aliases,
    ...(words ? { words } : {}),
    ...(raw?.gender === 'male' || raw?.gender === 'female' ? { gender: raw.gender } : {}),
    ...birthdayFields(raw?.birthday, raw?.birthCalendar),
    ...bodyFields(raw),
    ...(cleanOrientation(raw?.orientation) ? { orientation: cleanOrientation(raw.orientation) } : {}),
    ...(cleanIntim(raw?.intim) ? { intim: cleanIntim(raw.intim) } : {}),
    // the record of «Народы и расы» of the card's world
    ...(cleanText(raw?.raceId, 80) ? { raceId: cleanText(raw.raceId, 80) } : {}),
    ...(raw?.persona !== true && cleanNarrators(raw?.narrators).length ? { narrators: cleanNarrators(raw.narrators) } : {}),
    ...(raw?.persona === true ? { persona: true, ...(cleanText(raw.avatar, 200) ? { avatar: cleanText(raw.avatar, 200) } : {}), ...(cleanRecords(raw.records).length ? { records: cleanRecords(raw.records) } : {}), } : {}),
    ...(cleanLooks(raw?.looks) ? { looks: cleanLooks(raw.looks) } : {}),
    sections: raw?.persona === true ? withPersonaSections(normalizeSections(raw?.sections)) : normalizeSections(raw?.sections),
    ...(raw?.lang === 'en' ? { lang: 'en' } : {}),
    ...(cleanText(raw?.nameId, 80) ? { nameId: cleanText(raw.nameId, 80) } : {}),
    ...(cleanCloset(raw?.closet) ? { closet: cleanCloset(raw.closet) } : {}),
    ...(cleanCardLinks(raw?.links, id).length ? { links: cleanCardLinks(raw.links, id) } : {}),
    // the world of the encyclopedia the card lives in (none: the Archive), and whether this persona is the one switched on there
    ...(cleanText(raw?.worldId, 80) ? { worldId: cleanText(raw.worldId, 80) } : {}),
    ...(raw?.persona === true && raw.active === true && cleanText(raw?.worldId, 80) ? { active: true } : {}),
    ...(cleanSource(raw?.source) ? { source: cleanSource(raw.source) } : {}),
    ...(cleanImagePath(raw?.refImage) ? { refImage: cleanImagePath(raw.refImage) } : {}),
    ...tagged(raw),
    ...picture(raw),
  };
}

/** The closet of a card: wardrobe cards and saved looks tied to the character → { cardIds, lookIds }, or null when empty. */
function cleanCloset(raw) {
  const ids = (list, max) => [...new Set((Array.isArray(list) ? list : []).map(id => cleanText(id, 80)).filter(Boolean))].slice(0, max);
  const cardIds = ids(raw?.cardIds, 3000);
  const lookIds = ids(raw?.lookIds, 500);
  // «Personal» pieces: only this character may have them in their closet (a subset of its pieces).
  const ownIds = ids(raw?.ownIds, 3000).filter(id => cardIds.includes(id));
  // «Locked» pieces are part of the character: on them in every chat, never taken off.
  const fixedIds = ids(raw?.fixedIds, 100).filter(id => cardIds.includes(id));
  return cardIds.length || lookIds.length ? { cardIds, lookIds, ...(ownIds.length ? { ownIds } : {}), ...(fixedIds.length ? { fixedIds } : {}) } : null;
}

/**
 * Pieces of the wardrobe that belong to one character alone: wardrobe card id → the library card whose closet marks it as personal
 * («только у него»). If two cards claim the same piece, the first one in the library keeps it.
 */
export function personalPieces(library) {
  const owners = new Map();
  for (const card of library?.characters ?? []) for (const id of card.closet?.ownIds ?? []) if (!owners.has(id)) owners.set(id, card.id);
  return owners;
}

/** Where a card came from (a note of the Obsidian folder): { path, hash, stale? }, or null. */
function cleanSource(raw) {
  const path = cleanText(raw?.path, 400);
  const hash = cleanText(raw?.hash, 40);
  return path && hash ? { path, hash, ...(raw.stale ? { stale: true } : {}) } : null;
}

/** A clean library thing from loose fields. */
function itemEntry(id, folderId, name, raw) {
  const ownerName = cleanText(raw?.ownerName, LIBRARY_LIMITS.name);
  return {
    id, folderId, name,
    aliases: cleanList(raw?.aliases, LIBRARY_LIMITS.aliases, LIBRARY_LIMITS.alias),
    description: cleanProse(raw?.description, LIBRARY_LIMITS.itemDescription),
    importance: ITEM_IMPORTANCE.includes(raw?.importance) ? raw.importance : 'normal',
    ...(ownerName ? { ownerName } : {}),
    ...(raw?.lang === 'en' ? { lang: 'en' } : {}),
    ...tagged(raw),
    ...picture(raw),
  };
}

// ---- Folders --------------------------------------------------------------

export function addFolder(library, { name, parentId = '' } = {}) {
  const next = clone(library);
  if (next.folders.length >= LIBRARY_LIMITS.folders) throw new RangeError('Слишком много папок');
  if (parentId && !next.folders.some(folder => folder.id === parentId)) throw new RangeError('Такой папки нет');
  const folder = { id: uniqueId('folder'), name: requireName(name), ...(parentId ? { parentId } : {}) };
  next.folders.push(folder);
  return { library: next, folder };
}

/** Saved AU («шаблоны АУ»): { id, name, au }, shared by all folders; the name is what the user sees in the list. */
export function cleanAuTemplates(raw) {
  const seen = new Set();
  const list = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    const id = String(item?.id ?? '');
    const name = cleanText(item?.name, LIBRARY_LIMITS.name);
    const au = normalizeAu(item?.au);
    if (!id || !name || seen.has(id) || auIsEmpty(au) || list.length >= 60) continue;
    seen.add(id);
    list.push({ id, name, au });
  }
  return list;
}

/** Save an AU under a name. The same name (any case) replaces the older template, so «Универ» is not kept twice. */
export function saveAuTemplate(library, { name, au }) {
  const next = clone(library);
  const title = requireName(name);
  const clean = normalizeAu(au);
  if (auIsEmpty(clean)) throw new RangeError('В АУ пока ничего не написано: сохранять нечего');
  const list = cleanAuTemplates(next.auTemplates);
  const same = list.find(item => item.name.toLocaleLowerCase('ru-RU') === title.toLocaleLowerCase('ru-RU'));
  if (same) { same.au = clean; same.name = title; } else list.push({ id: uniqueId('au'), name: title, au: clean });
  next.auTemplates = list;
  return next;
}

export function removeAuTemplate(library, id) {
  const next = clone(library);
  const list = cleanAuTemplates(next.auTemplates).filter(item => item.id !== id);
  if (list.length) next.auTemplates = list; else delete next.auTemplates;
  return next;
}

export function updateFolder(library, folderId, changes = {}) {
  const next = clone(library);
  const folder = next.folders.find(candidate => candidate.id === folderId);
  if (!folder) throw new RangeError('Такой папки нет');
  if (changes.name != null) folder.name = requireName(changes.name);
  if (changes.au !== undefined) { const au = normalizeAu(changes.au); if (auIsEmpty(au)) delete folder.au; else folder.au = au; }
  if (changes.parentId !== undefined) {
    const parentId = String(changes.parentId ?? '');
    if (parentId && !next.folders.some(candidate => candidate.id === parentId)) throw new RangeError('Такой папки нет');
    if (parentId && !noLoop(next.folders, parentId, folder.id)) throw new RangeError('Папку нельзя положить внутрь неё самой');
    if (parentId) folder.parentId = parentId; else delete folder.parentId;
  }
  return next;
}

/** IDs of a folder and every folder inside it. */
export function folderWithDescendants(library, folderId) {
  const ids = new Set([folderId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const folder of library.folders) {
      if (folder.parentId && ids.has(folder.parentId) && !ids.has(folder.id)) { ids.add(folder.id); grew = true; }
    }
  }
  return ids;
}

/**
 * Remove a folder. A folder with places, things or folders inside is removed only
 * with `withContents: true` (the UI asks first) — then everything inside goes too.
 * Returns { library, removedLocationIds, removedItemIds } so chats linked to them can be told.
 */
export function removeFolder(library, folderId, { withContents = false } = {}) {
  if (!library.folders.some(folder => folder.id === folderId)) throw new RangeError('Такой папки нет');
  const ids = folderWithDescendants(library, folderId);
  const inside = library.locations.filter(location => ids.has(location.folderId));
  const things = (library.items ?? []).filter(item => ids.has(item.folderId));
  const people = (library.characters ?? []).filter(card => ids.has(card.folderId));
  if (!withContents && (inside.length || things.length || people.length || ids.size > 1)) throw new RangeError('Папка не пуста');
  const removed = new Set(inside.map(location => location.id));
  const next = clone(library);
  next.folders = next.folders.filter(folder => !ids.has(folder.id));
  next.locations = next.locations.filter(location => !removed.has(location.id));
  next.items = (next.items ?? []).filter(item => !ids.has(item.folderId));
  next.characters = (next.characters ?? []).filter(card => !ids.has(card.folderId));
  for (const location of next.locations) if (removed.has(location.parentId)) delete location.parentId;
  return { library: next, removedLocationIds: [...removed], removedItemIds: things.map(item => item.id), removedCharacterIds: people.map(card => card.id) };
}

// ---- Locations ------------------------------------------------------------

function applyLocationFields(next, location, fields) {
  const oldName = location.name;
  if (fields.name != null) location.name = requireName(fields.name);
  if (fields.folderId != null) {
    if (!next.folders.some(folder => folder.id === fields.folderId)) throw new RangeError('Сначала выберите папку');
    location.folderId = fields.folderId;
  }
  if (fields.aliases != null) location.aliases = cleanList(fields.aliases, LIBRARY_LIMITS.aliases, LIBRARY_LIMITS.alias);
  if (fields.description != null) location.description = cleanProse(fields.description, LIBRARY_LIMITS.description);
  if (fields.traits != null) location.traits = cleanList(fields.traits, LIBRARY_LIMITS.traits, LIBRARY_LIMITS.trait);
  if (fields.lang !== undefined) { if (fields.lang === 'en') location.lang = 'en'; else delete location.lang; }
  else if (location.lang === 'en' && fields.description !== undefined && writtenInRussian(location.description)) delete location.lang;
  if (fields.parentId !== undefined) {
    const parentId = String(fields.parentId ?? '');
    if (parentId && !next.locations.some(candidate => candidate.id === parentId)) throw new RangeError('Такой локации нет');
    if (parentId && !noLoop(next.locations, parentId, location.id)) throw new RangeError('Место не может находиться внутри самого себя');
    if (parentId) location.parentId = parentId; else delete location.parentId;
  }
  if (fields.tags !== undefined) { const tags = cleanTags(fields.tags); if (tags.length) location.tags = tags; else delete location.tags; }
  applyPicture(location, fields, oldName);
}

/** Add a place. It must name an existing folder: there are no loose places in the library. */
export function addLocation(library, fields = {}) {
  const next = clone(library);
  if (next.locations.length >= LIBRARY_LIMITS.locations) throw new RangeError('Слишком много локаций');
  if (!fields.folderId) fields = { ...fields, folderId: ensureNoFolder(next) };
  const location = { id: uniqueId('place'), folderId: '', name: '', aliases: [], description: '', traits: [] };
  applyLocationFields(next, location, { name: fields.name ?? '', ...fields });
  next.locations.push(location);
  return { library: next, location };
}

export function updateLocation(library, locationId, changes = {}) {
  const next = clone(library);
  const location = next.locations.find(candidate => candidate.id === locationId);
  if (!location) throw new RangeError('Такой локации нет');
  applyLocationFields(next, location, changes);
  return next;
}

/** Copy a place into the same folder (or another): a quick way to make "the same bar, but the upstairs". */
export function duplicateLocation(library, locationId, { folderId } = {}) {
  const source = library.locations.find(candidate => candidate.id === locationId);
  if (!source) throw new RangeError('Такой локации нет');
  const { id, ...fields } = clone(source);
  return addLocation(library, { ...fields, name: `${source.name} (копия)`.slice(0, LIBRARY_LIMITS.name), folderId: folderId ?? source.folderId });
}

export function removeLocation(library, locationId) {
  const next = clone(library);
  next.locations = next.locations.filter(location => location.id !== locationId);
  for (const location of next.locations) if (location.parentId === locationId) delete location.parentId;
  return next;
}

// ---- Things -----------------------------------------------------------------

function applyItemFields(next, item, fields) {
  const oldName = item.name;
  if (fields.name != null) item.name = requireName(fields.name);
  if (fields.folderId != null) {
    if (!next.folders.some(folder => folder.id === fields.folderId)) throw new RangeError('Сначала выберите папку');
    item.folderId = fields.folderId;
  }
  if (fields.aliases != null) item.aliases = cleanList(fields.aliases, LIBRARY_LIMITS.aliases, LIBRARY_LIMITS.alias);
  if (fields.description != null) item.description = cleanProse(fields.description, LIBRARY_LIMITS.itemDescription);
  if (fields.lang !== undefined) { if (fields.lang === 'en') item.lang = 'en'; else delete item.lang; }
  else if (item.lang === 'en' && fields.description !== undefined && writtenInRussian(item.description)) delete item.lang;
  if (fields.importance != null) item.importance = ITEM_IMPORTANCE.includes(fields.importance) ? fields.importance : 'normal';
  if (fields.ownerName !== undefined) {
    const ownerName = cleanText(fields.ownerName, LIBRARY_LIMITS.name);
    if (ownerName) item.ownerName = ownerName; else delete item.ownerName;
  }
  if (fields.tags !== undefined) { const tags = cleanTags(fields.tags); if (tags.length) item.tags = tags; else delete item.tags; }
  applyPicture(item, fields, oldName);
}

/** Add a thing. Like a place, it must sit in an existing folder. */
export function addLibraryItem(library, fields = {}) {
  const next = clone(library);
  next.items ??= [];
  if (next.items.length >= LIBRARY_LIMITS.items) throw new RangeError('Слишком много вещей');
  if (!fields.folderId) fields = { ...fields, folderId: ensureNoFolder(next) };
  const item = { id: uniqueId('thing'), folderId: '', name: '', aliases: [], description: '', importance: 'normal' };
  applyItemFields(next, item, { name: fields.name ?? '', ...fields });
  next.items.push(item);
  return { library: next, item };
}

export function updateLibraryItem(library, itemId, changes = {}) {
  const next = clone(library);
  const item = (next.items ?? []).find(candidate => candidate.id === itemId);
  if (!item) throw new RangeError('Такой вещи нет');
  applyItemFields(next, item, changes);
  return next;
}

export function removeLibraryItem(library, itemId) {
  const next = clone(library);
  next.items = (next.items ?? []).filter(item => item.id !== itemId);
  return next;
}

/** Things whose name, alias, description or usual owner contains the query. */
export function searchLibraryItems(library, query) {
  const wanted = cleanText(query, 200).toLocaleLowerCase('ru-RU');
  if (!wanted) return [];
  return (library.items ?? []).filter(item => [item.name, ...item.aliases, item.description, item.ownerName ?? '']
    .some(text => text.toLocaleLowerCase('ru-RU').includes(wanted)));
}

// ---- Character cards ------------------------------------------------------------

/** A card's name is free in its folder: the lorebook prompter must never have to guess between two cards of one name. Other folders may repeat it. */
function assertNameFree(next, card) {
  // the same name may live in two worlds: they never meet in one chat
  const clash = (next.characters ?? []).find(other => other.id !== card.id && other.folderId === card.folderId && (other.worldId ?? '') === (card.worldId ?? '') && sameName(other.name, card.name));
  if (!clash) return;
  const folder = next.folders.find(item => item.id === card.folderId);
  throw new RangeError(`В папке «${folder?.name ?? '…'}» уже есть карточка «${clash.name}». В одной папке имена не повторяются, чтобы суфлёр не путался; в другой папке такое же имя можно.`);
}

function applyCharacterFields(next, card, fields) {
  const oldName = card.name;
  if (fields.name != null) card.name = requireName(fields.name);
  if (fields.folderId != null) {
    if (!next.folders.some(folder => folder.id === fields.folderId)) throw new RangeError('Сначала выберите папку');
    card.folderId = fields.folderId;
  }
  if (fields.aliases != null) card.aliases = cleanCardAliases(fields.aliases);
  if (fields.tags !== undefined) { const tags = cleanTags(fields.tags); if (tags.length) card.tags = tags; else delete card.tags; }
  // keepIntim: the card editor does not show the intimate sections, so what it saves must not wipe what the window «Интим» wrote meanwhile
  const given = fields.sections != null && fields.keepIntim ? [...fields.sections.filter(section => section.kind !== 'nsfw'), ...(card.sections ?? []).filter(section => section.kind === 'nsfw')] : fields.sections;
  if (given != null) card.sections = card.persona ? withPersonaSections(normalizeSections(given)) : normalizeSections(given);
  if (fields.words !== undefined || fields.name != null || fields.aliases != null) {
    const words = cleanCardWords(fields.words ?? card.words, card.name, card.aliases);
    if (words) card.words = words; else delete card.words;
  }
  if (card.persona) {
    if (fields.avatar !== undefined) { const avatar = cleanText(fields.avatar, 200); if (avatar) card.avatar = avatar; else delete card.avatar; }
    if (fields.records !== undefined) { const records = cleanRecords(fields.records); if (records.length) card.records = records; else delete card.records; }
  }
  if (fields.looks !== undefined) { const looks = cleanLooks(fields.looks); if (looks) card.looks = looks; else delete card.looks; }
  if (fields.worldId !== undefined) { const worldId = cleanText(fields.worldId, 80); if (worldId) card.worldId = worldId; else { delete card.worldId; delete card.active; } }
  if (fields.active !== undefined) { if (fields.active === true && card.persona && card.worldId) card.active = true; else delete card.active; }
  if (fields.closet !== undefined) { const closet = cleanCloset(fields.closet); if (closet) card.closet = closet; else delete card.closet; }
  if (fields.nameId !== undefined) { const nameId = cleanText(fields.nameId, 80); if (nameId) card.nameId = nameId; else delete card.nameId; }
  if (fields.narrators !== undefined && !card.persona) { const narrators = cleanNarrators(fields.narrators); if (narrators.length) card.narrators = narrators; else delete card.narrators; }
  if (fields.links !== undefined) setLinks(card, fields.links);
  if (fields.birthday !== undefined || fields.birthCalendar !== undefined) {
    const next = birthdayFields(fields.birthday ?? card.birthday, fields.birthCalendar ?? card.birthCalendar);
    delete card.birthday; delete card.birthCalendar;
    Object.assign(card, next);
  }
  if (['age', 'ageSecret', 'height', 'weight'].some(key => fields[key] !== undefined)) {
    const body = bodyFields({ age: fields.age ?? card.age, ageSecret: fields.ageSecret ?? card.ageSecret, height: fields.height ?? card.height, weight: fields.weight ?? card.weight });
    delete card.age; delete card.ageSecret; delete card.height; delete card.weight;
    Object.assign(card, body);
  }
  if (fields.orientation !== undefined) { const orientation = cleanOrientation(fields.orientation); if (orientation) card.orientation = orientation; else delete card.orientation; }
  if (fields.intim !== undefined) { const intim = cleanIntim(fields.intim); if (intim) card.intim = intim; else delete card.intim; }
  if (fields.gender !== undefined) { if (fields.gender === 'male' || fields.gender === 'female') card.gender = fields.gender; else delete card.gender; }
  if (fields.raceId !== undefined) { const raceId = cleanText(fields.raceId, 80); if (raceId) card.raceId = raceId; else delete card.raceId; }
  if (fields.lang !== undefined) { if (fields.lang === 'en') card.lang = 'en'; else delete card.lang; }
  // the texts were written again in Russian: the old mark «English» goes
  else if (card.lang === 'en' && fields.sections !== undefined && !cardIsEnglish(card)) delete card.lang;
  if (fields.source !== undefined) { const source = cleanSource(fields.source); if (source) card.source = source; else delete card.source; }
  // the full-length reference picture: kept with the card, never sent to the model
  if (fields.refImage !== undefined) { const refImage = cleanImagePath(fields.refImage); if (refImage) card.refImage = refImage; else delete card.refImage; }
  applyPicture(card, fields, oldName);
  assertNameFree(next, card);
}

/** A description typed again in Russian (more Cyrillic than Latin letters): the mark «English» of a place or a thing no longer fits. */
function writtenInRussian(text) {
  const cyrillic = (String(text ?? '').match(/[А-Яа-яЁё]/g) ?? []).length;
  const latin = (String(text ?? '').match(/[A-Za-z]/g) ?? []).length;
  return cyrillic > latin;
}

/**
 * Is the text of the card English NOW? The mark `lang: 'en'` is put by the translation and could stay when the user wrote the card
 * in Russian again; so the letters decide: the mark counts only while the Latin ones are most of the text.
 */
export function cardIsEnglish(card) {
  if (card?.lang !== 'en') return false;
  const text = (card.sections ?? []).map(section => section.text ?? '').join(' ');
  const cyrillic = (text.match(/[А-Яа-яЁё]/g) ?? []).length;
  const latin = (text.match(/[A-Za-z]/g) ?? []).length;
  return !cyrillic || latin > cyrillic;
}

/** Is this text written mostly in Russian letters? (an empty text is not.) */
export function textIsRussian(text) {
  const value = String(text ?? '');
  return (value.match(/[А-Яа-яЁё]/g) ?? []).length > (value.match(/[A-Za-z]/g) ?? []).length;
}

/** The texts of the other two looks: they are kept apart from the sections, and are translated with them. → [{ id, title, text }] */
export function looksParts(card) {
  const looks = card?.looks;
  return [
    { id: 'looks:then', title: 'Внешность в прошлом', text: looks?.then?.text },
    { id: 'looks:recognize', title: 'По чему узнать', text: looks?.then?.recognize },
    { id: 'looks:after', title: 'Внешность после смены облика', text: looks?.after?.text },
  ].filter(part => String(part.text ?? '').trim());
}

/** The looks with the translated texts (a Map by the ids of looksParts) put in; the rest stays. */
export const withLooksTexts = (looks, texts) => ({
  ...looks,
  then: { ...looks?.then, text: texts.get('looks:then') ?? looks?.then?.text ?? '', recognize: texts.get('looks:recognize') ?? looks?.then?.recognize ?? '' },
  after: { ...looks?.after, text: texts.get('looks:after') ?? looks?.after?.text ?? '' },
});

/** The sections of a card that are written in Russian (whatever the card's own mark says), the other looks too: what is left to translate. */
export function cardRussianSections(card) {
  return [...(card?.sections ?? []), ...looksParts(card)].filter(section => String(section.text ?? '').trim() && textIsRussian(section.text));
}

/** Add a character card (the template's sections, empty, unless `sections` is given). It must sit in an existing folder. */
export function addLibraryCharacter(library, fields = {}) {
  const next = clone(library);
  next.characters ??= [];
  if (next.characters.length >= LIBRARY_LIMITS.characters) throw new RangeError('Слишком много карточек');
  if (!fields.folderId) fields = { ...fields, folderId: fields.persona ? ensurePersonaHome(next) : ensureNoFolder(next) };
  const card = { id: uniqueId('card'), folderId: '', name: '', aliases: [], sections: fields.sections != null ? [] : fields.persona ? personaTemplateSections() : templateSections(), ...(fields.persona ? { persona: true } : {}) };
  applyCharacterFields(next, card, { name: fields.name ?? '', ...fields });
  next.characters.push(card);
  return { library: next, character: card };
}

/** A name written only in Latin letters («Izana Kurokawa», «Mikey»): the English version of a nickname. */
export const isLatinName = text => /\p{Script=Latin}/u.test(String(text ?? '')) && !/\p{Script=Cyrillic}/u.test(String(text ?? ''));

/**
 * A nickname tidied: brackets with what is inside, quotes and stray punctuation at the ends are taken off («Майки (Mikey)» → «Майки»,
 * «"Су"» → «Су»). A nickname that is written only in Latin letters, or that is nothing but signs, becomes ''.
 */
export function tidyAlias(alias, { latin = false } = {}) {
  const text = String(alias ?? '').replace(/[(\[{（][^)\]}）]*[)\]}）]/gu, ' ').replace(/[«»"“”„'‘’`]/gu, '').replace(/^[\s.,;:!?\-–—_/|]+|[\s.,;:!?\-–—_/|]+$/gu, '').replace(/\s+/g, ' ').trim();
  return text && (latin || !isLatinName(text)) ? text : '';
}

/**
 * The nicknames of a card, always tidy: no brackets, quotes or stray signs (see tidyAlias), no repeats. English ones are kept when typed
 * by hand (`latin`), and left out of what comes from notes and lorebooks (`latin: false`).
 */
export function cleanCardAliases(raw, { latin = true } = {}) {
  const tidy = cleanList(raw, LIBRARY_LIMITS.aliases * 3, LIBRARY_LIMITS.alias * 2).map(alias => tidyAlias(alias, { latin })).filter(Boolean);
  return cleanList(tidy.filter((alias, at) => tidy.findIndex(other => other.toLocaleLowerCase('ru-RU') === alias.toLocaleLowerCase('ru-RU')) === at), LIBRARY_LIMITS.aliases, LIBRARY_LIMITS.alias);
}

/** What the tidy-up would change: { aliases, cards } — English nicknames and signs in nicknames. Names of the cards themselves are not touched. */
export function countLatinAliases(library) {
  let aliases = 0;
  let cards = 0;
  for (const card of library.characters ?? []) {
    const found = (card.aliases ?? []).filter(alias => tidyAlias(alias) !== alias).length;
    aliases += found;
    if (found) cards += 1;
  }
  return { aliases, cards };
}

/** English nicknames taken off every card and signs cleared from the others (a card keeps its own name). → { library, aliases, cards } */
export function stripLatinAliases(library) {
  const next = clone(library);
  let aliases = 0;
  let cards = 0;
  for (const card of next.characters ?? []) {
    const tidy = (card.aliases ?? []).map(tidyAlias).filter(Boolean);
    const kept = tidy.filter((alias, at) => tidy.findIndex(other => other.toLocaleLowerCase('ru-RU') === alias.toLocaleLowerCase('ru-RU')) === at);
    if (kept.length === card.aliases.length && kept.every((alias, at) => alias === card.aliases[at])) continue;
    aliases += card.aliases.filter(alias => tidyAlias(alias) !== alias).length + (tidy.length - kept.length);
    cards += 1;
    applyCharacterFields(next, card, { aliases: kept });
  }
  return { library: next, aliases, cards };
}

export function updateLibraryCharacter(library, cardId, changes = {}) {
  const next = clone(library);
  const card = (next.characters ?? []).find(candidate => candidate.id === cardId);
  if (!card) throw new RangeError('Такой карточки нет');
  applyCharacterFields(next, card, changes);
  return next;
}

/** Move several cards into one folder. A card whose name is already taken there is left where it was and listed in `skipped`. */
export function moveLibraryCharacters(library, cardIds, folderId) {
  return moveLibraryEntries(library, 'characters', cardIds, folderId);
}

/** The same for places ('places'), things ('items') and cards ('characters'). */
export function moveLibraryEntries(library, kind, ids, folderId) {
  const shelf = kind === 'characters' ? 'characters' : kind === 'items' ? 'items' : 'locations';
  const update = kind === 'characters' ? updateLibraryCharacter : kind === 'items' ? updateLibraryItem : updateLocation;
  if (!library.folders.some(folder => folder.id === folderId)) throw new RangeError('Сначала выберите папку');
  let next = library;
  const moved = [];
  const skipped = [];
  for (const id of new Set(ids ?? [])) {
    const card = (next[shelf] ?? []).find(candidate => candidate.id === id);
    if (!card || card.folderId === folderId) continue;
    try { next = update(next, id, { folderId }); moved.push(id); }
    catch (error) { skipped.push({ id, name: card.name, why: error?.message ?? String(error) }); }
  }
  return { library: next, moved, skipped };
}

export function removeLibraryCharacter(library, cardId) {
  const next = clone(library);
  next.characters = (next.characters ?? []).filter(card => card.id !== cardId);
  for (const card of next.characters) {
    if (card.links) setLinks(card, card.links.filter(link => link.id !== cardId));
    // the plate of «Отношения» about the one who is gone goes with them
    if (card.sections?.some(section => section.about === cardId)) card.sections = card.sections.filter(section => section.about !== cardId);
  }
  return next;
}

/** Copy a card next to the original (to make "the same, but in another story"). The copy has no picture of its own. */
export function duplicateLibraryCharacter(library, cardId, { folderId } = {}) {
  const source = (library.characters ?? []).find(candidate => candidate.id === cardId);
  if (!source) throw new RangeError('Такой карточки нет');
  const { id, image, refImage: _ref, autoName, source: _note, ...fields } = clone(source);
  const sections = fields.sections.map(({ id: sectionId, ...rest }) => rest);
  const target = folderId ?? source.folderId;
  const taken = new Set((library.characters ?? []).filter(card => card.folderId === target).map(card => card.name.toLocaleLowerCase('ru-RU')));
  let name = `${source.name} (копия)`.slice(0, LIBRARY_LIMITS.name);
  for (let number = 2; taken.has(name.toLocaleLowerCase('ru-RU')) && number < 100; number += 1) name = `${source.name} (копия ${number})`.slice(0, LIBRARY_LIMITS.name);
  return addLibraryCharacter(library, { ...fields, sections, name, folderId: target });
}

/** → a function: card → the draft read from its note (the same path; else the same file name when it is the only one — the picked folder may be a level higher or lower), or null. */
export function noteFinder(drafts) {
  const found = new Map();
  const byFile = new Map();
  const lower = value => String(value).toLocaleLowerCase('ru-RU');
  for (const draft of drafts ?? []) {
    if (!draft?.source) continue;
    found.set(lower(draft.source.path), draft);
    const base = lower(draft.source.path.split('/').pop());
    byFile.set(base, byFile.has(base) ? null : draft);
  }
  return card => (card?.source ? found.get(lower(card.source.path)) ?? byFile.get(lower(card.source.path.split('/').pop())) ?? null : null);
}

/**
 * Compare the cards that came from notes with the notes as they are now. `drafts` are the questionnaires read from the folder
 * (character-import.js: each carries source = { path, hash }). A card whose note has another hash is marked stale; one whose
 * note is gone is listed as missing; the others are cleared of the mark. → { library, changed: [id], same: n, missing: [id] }
 */
export function checkCardSources(library, drafts) {
  const next = clone(library);
  const noteOf = noteFinder(drafts);
  const changed = [];
  const missing = [];
  let same = 0;
  for (const card of next.characters ?? []) {
    if (!card.source) continue;
    const draft = noteOf(card);
    if (!draft) { missing.push(card.id); continue; }
    if (draft.source.hash === card.source.hash) { same += 1; delete card.source.stale; } else { card.source.stale = true; changed.push(card.id); }
  }
  return { library: next, changed, same, missing };
}

/**
 * Load a card again from its note (Russian, as written): its sections are replaced by the note's; a section that keeps its title
 * keeps its id and its own «when» / keys. The name and the picture stay, new aliases are added. The card is Russian again until translated.
 */
export function refreshLibraryCharacter(library, cardId, draft) {
  const next = clone(library);
  const card = (next.characters ?? []).find(candidate => candidate.id === cardId);
  if (!card) throw new RangeError('Такой карточки нет');
  if (!draft?.source) throw new RangeError('Для этой карточки нет заметки');
  const old = new Map(card.sections.map(section => [section.title.toLocaleLowerCase('ru-RU'), section]));
  card.sections = normalizeSections(sectionsFromParts(draft.sections).map(section => {
    const had = old.get(section.title.toLocaleLowerCase('ru-RU'));
    return had ? { ...section, id: had.id, ...(had.when ? { when: had.when } : {}), ...(had.keys ? { keys: had.keys } : {}), } : section;
  }));
  card.aliases = cleanCardAliases([...card.aliases, ...cleanCardAliases(draft.aliases, { latin: false })])
    .filter(alias => alias.toLocaleLowerCase('ru-RU') !== card.name.toLocaleLowerCase('ru-RU'));
  // a note knows nothing of the plates of «Отношения»: they stay
  card.sections.push(...[...old.values()].filter(section => section.about && !card.sections.some(item => item.id === section.id)));
  if (card.persona) card.sections = withPersonaSections(card.sections);
  card.source = { path: draft.source.path, hash: draft.source.hash };
  delete card.lang;
  return next;
}

/** Cards whose name, alias or text contains the query. */
export function searchLibraryCharacters(library, query) {
  const wanted = cleanText(query, 200).toLocaleLowerCase('ru-RU');
  if (!wanted) return [];
  return (library.characters ?? []).filter(card => [card.name, ...card.aliases, ...card.sections.flatMap(section => [section.text])]
    .some(text => text.toLocaleLowerCase('ru-RU').includes(wanted)));
}

// ---- Queries ---------------------------------------------------------------

/** What a gallery page shows: the folders, places and things directly inside `folderId` ('' = the top). */
export function folderContents(library, folderId = '') {
  const byName = (a, b) => a.name.localeCompare(b.name, 'ru');
  return {
    folders: library.folders.filter(folder => (folder.parentId ?? '') === folderId).sort(byName),
    locations: folderId ? library.locations.filter(location => location.folderId === folderId).sort(byName) : [],
    items: folderId ? (library.items ?? []).filter(item => item.folderId === folderId).sort(byName) : [],
    characters: folderId ? (library.characters ?? []).filter(card => card.folderId === folderId).sort(byName) : [],
  };
}

/** Breadcrumbs of a folder from the top: [{ id, name }, ...]. */
export function folderPath(library, folderId) {
  const path = [];
  const visited = new Set();
  let current = library.folders.find(folder => folder.id === folderId);
  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    path.unshift({ id: current.id, name: current.name });
    current = current.parentId ? library.folders.find(folder => folder.id === current.parentId) : null;
  }
  return path;
}

/** Places whose name, alias, description or trait contains the query (case-insensitive). */
export function searchLocations(library, query) {
  const wanted = cleanText(query, 200).toLocaleLowerCase('ru-RU');
  if (!wanted) return [];
  return library.locations.filter(location => [location.name, ...location.aliases, location.description, ...location.traits]
    .some(text => text.toLocaleLowerCase('ru-RU').includes(wanted)));
}

// ---- Export, import, drafts --------------------------------------------------

export const LIBRARY_EXPORT_KIND = 'kulisy-locations';

/** The whole library, or one folder with everything inside it, as a shareable object. */
export function exportLibrary(library, folderId = '') {
  if (!folderId) return { kind: LIBRARY_EXPORT_KIND, version: LIBRARY_VERSION, ...clone(library) };
  if (!library.folders.some(folder => folder.id === folderId)) throw new RangeError('Такой папки нет');
  const ids = folderWithDescendants(library, folderId);
  const folders = clone(library.folders.filter(folder => ids.has(folder.id)));
  // The exported folder becomes a top-level one in the file.
  for (const folder of folders) if (folder.id === folderId) delete folder.parentId;
  const locations = clone(library.locations.filter(location => ids.has(location.folderId)));
  const kept = new Set(locations.map(location => location.id));
  for (const location of locations) if (location.parentId && !kept.has(location.parentId)) delete location.parentId;
  const items = clone((library.items ?? []).filter(item => ids.has(item.folderId)));
  const characters = clone((library.characters ?? []).filter(card => ids.has(card.folderId)));
  // Records between characters go along when everyone they are about is in the exported folder.
  const cardsOut = new Set(characters.map(card => card.id));
  const bonds = clone(cleanBonds(library.bonds).filter(bond => bond.cardIds.every(id => cardsOut.has(id))));
  return { kind: LIBRARY_EXPORT_KIND, version: LIBRARY_VERSION, folders, locations, items, characters, ...(bonds.length ? { bonds } : {}) };
}

function sameName(left, right) {
  return String(left).toLocaleLowerCase('ru-RU').replace(/ё/g, 'е') === String(right).toLocaleLowerCase('ru-RU').replace(/ё/g, 'е');
}

/** The folder named `name` directly inside `parentId` ('' = top), created when missing. */
function ensureFolder(next, name, parentId) {
  const existing = next.folders.find(folder => (folder.parentId ?? '') === parentId && sameName(folder.name, name));
  if (existing) return existing.id;
  if (next.folders.length >= LIBRARY_LIMITS.folders) throw new RangeError('Слишком много папок');
  const folder = { id: uniqueId('folder'), name: requireName(name), ...(parentId ? { parentId } : {}) };
  next.folders.push(folder);
  return folder.id;
}

/**
 * Add drafts — { folderPath: ['Сибуя'], name, aliases, description, traits, parentName? } —
 * into `targetFolderId` ('' only if every draft has a folderPath). Folders on the path are
 * reused by name or created. A place whose name already exists in its folder is skipped,
 * so importing the same thing twice changes nothing.
 * Returns { library, added: [ids], skipped: [names] }.
 */
export function addDrafts(library, drafts, targetFolderId = '') {
  if (targetFolderId && !library.folders.some(folder => folder.id === targetFolderId)) throw new RangeError('Такой папки нет');
  const next = clone(library);
  const added = [];
  const skipped = [];
  const placed = [];
  for (const draft of Array.isArray(drafts) ? drafts : []) {
    const name = cleanText(draft?.name, LIBRARY_LIMITS.name);
    if (!name) continue;
    let folderId = targetFolderId;
    for (const step of Array.isArray(draft.folderPath) ? draft.folderPath : []) {
      const stepName = cleanText(step, LIBRARY_LIMITS.name);
      if (stepName) folderId = ensureFolder(next, stepName, folderId);
    }
    if (!folderId) { skipped.push(name); continue; }
    if (next.locations.some(location => location.folderId === folderId && sameName(location.name, name))) { skipped.push(name); continue; }
    if (next.locations.length >= LIBRARY_LIMITS.locations) { skipped.push(name); continue; }
    const location = {
      id: uniqueId('place'), folderId, name,
      aliases: cleanList(draft.aliases, LIBRARY_LIMITS.aliases, LIBRARY_LIMITS.alias),
      description: cleanProse(draft.description, LIBRARY_LIMITS.description),
      traits: cleanList(draft.traits, LIBRARY_LIMITS.traits, LIBRARY_LIMITS.trait),
    };
    next.locations.push(location);
    added.push(location.id);
    placed.push({ location, parentName: cleanText(draft.parentName, LIBRARY_LIMITS.name) });
  }
  // Geography by name, once everything is in: "inside Роппонги" finds the Roppongi card.
  for (const { location, parentName } of placed) {
    if (!parentName) continue;
    const parent = next.locations.find(candidate => candidate.id !== location.id && sameName(candidate.name, parentName));
    if (parent && noLoop(next.locations, parent.id, location.id)) location.parentId = parent.id;
  }
  return { library: next, added, skipped };
}

/**
 * Thing drafts — { folderPath, name, aliases, description, importance?, ownerName? } —
 * the same way as addDrafts: a folder is required, a name already in its folder is skipped.
 */
export function addItemDrafts(library, drafts, targetFolderId = '') {
  if (targetFolderId && !library.folders.some(folder => folder.id === targetFolderId)) throw new RangeError('Такой папки нет');
  const next = clone(library);
  next.items ??= [];
  const added = [];
  const skipped = [];
  for (const draft of Array.isArray(drafts) ? drafts : []) {
    const name = cleanText(draft?.name, LIBRARY_LIMITS.name);
    if (!name) continue;
    let folderId = targetFolderId;
    for (const step of Array.isArray(draft.folderPath) ? draft.folderPath : []) {
      const stepName = cleanText(step, LIBRARY_LIMITS.name);
      if (stepName) folderId = ensureFolder(next, stepName, folderId);
    }
    if (!folderId || next.items.length >= LIBRARY_LIMITS.items
      || next.items.some(item => item.folderId === folderId && sameName(item.name, name))) { skipped.push(name); continue; }
    const item = itemEntry(uniqueId('thing'), folderId, name, draft);
    next.items.push(item);
    added.push(item.id);
  }
  return { library: next, added, skipped };
}

/**
 * Character drafts — { folderPath, name, aliases, sections: [{ kind?, title, text }] } — the same way as
 * addDrafts: a folder is required, a name already in its folder is skipped.
 */
export function addCharacterDrafts(library, drafts, targetFolderId = '') {
  if (targetFolderId && !library.folders.some(folder => folder.id === targetFolderId)) throw new RangeError('Такой папки нет');
  const next = clone(library);
  if (!targetFolderId && Array.isArray(drafts) && drafts.length && drafts.every(draft => draft?.persona)) targetFolderId = ensurePersonaHome(next);
  next.characters ??= [];
  const added = [];
  const skipped = [];
  for (const draft of Array.isArray(drafts) ? drafts : []) {
    const name = cleanText(draft?.name, LIBRARY_LIMITS.name);
    if (!name) continue;
    let folderId = targetFolderId;
    for (const step of Array.isArray(draft.folderPath) ? draft.folderPath : []) {
      const stepName = cleanText(step, LIBRARY_LIMITS.name);
      if (stepName) folderId = ensureFolder(next, stepName, folderId);
    }
    // A note already loaded stays one card, wherever the card was moved to in the library (the note's path is what ties them).
    const notePath = String(draft?.source?.path ?? '').toLocaleLowerCase('ru-RU');
    if (!folderId || next.characters.length >= LIBRARY_LIMITS.characters
      || (notePath && next.characters.some(card => card.source && card.source.path.toLocaleLowerCase('ru-RU') === notePath))
      || next.characters.some(card => card.folderId === folderId && sameName(card.name, name))) { skipped.push(name); continue; }
    const card = characterEntry(uniqueId('card'), folderId, name, { ...draft, aliases: cleanCardAliases(draft.aliases, { latin: false }), sections: sectionsFromParts(draft.sections) });
    next.characters.push(card);
    added.push(card.id);
  }
  return { library: next, added, skipped };
}

/**
 * Merge an exported file into the library under `targetFolderId` ('' = keep its top
 * folders at the top). Folders are matched by name at each level; places that already
 * exist by name in their folder are skipped. IDs from the file are never trusted.
 */
export function importLibrary(library, data, targetFolderId = '') {
  if (!data || typeof data !== 'object' || (data.kind != null && data.kind !== LIBRARY_EXPORT_KIND)) throw new TypeError('Это не файл библиотеки Закулисья');
  const incoming = normalizeLibrary(data);
  const pathOf = folderId => folderPath(incoming, folderId).map(step => step.name);
  const nameById = new Map(incoming.locations.map(location => [location.id, location.name]));
  const drafts = incoming.locations.map(location => ({
    folderPath: pathOf(location.folderId), name: location.name, aliases: location.aliases,
    description: location.description, traits: location.traits, parentName: nameById.get(location.parentId) ?? '',
  }));
  const placed = addDrafts(library, drafts, targetFolderId);
  const things = addItemDrafts(placed.library, incoming.items.map(item => ({ ...item, folderPath: pathOf(item.folderId) })), targetFolderId);
  const people = addCharacterDrafts(things.library, incoming.characters.map(({ links: _links, ...card }) => ({ ...card, folderPath: pathOf(card.folderId) })), targetFolderId);
  const result = { library: people.library, added: [...placed.added, ...things.added, ...people.added], skipped: [...placed.skipped, ...things.skipped, ...people.skipped] };
  // Records between characters ride with their cards: the cards got new ids, so each record is tied to the card of the same name and place.
  const here = result.library;
  const tail = (id, path) => { const steps = folderPath(here, id).map(step => step.name); return path.every((name, at) => sameName(steps[steps.length - path.length + at] ?? '', name)); };
  const newIdOf = new Map();
  for (const card of incoming.characters) {
    const path = pathOf(card.folderId);
    const found = (here.characters ?? []).find(other => Boolean(other.persona) === Boolean(card.persona) && sameName(other.name, card.name) && tail(other.folderId, path));
    if (found) newIdOf.set(card.id, found.id);
  }
  // the links of the cards that were added point at the cards here (a card that was already here keeps its own)
  const added = new Set(people.added);
  for (const card of incoming.characters) {
    const own = added.has(newIdOf.get(card.id)) ? here.characters.find(other => other.id === newIdOf.get(card.id)) : null;
    // the plates of «Отношения» look at the cards here too
    if (own) for (const section of own.sections) if (section.about) section.about = newIdOf.get(section.about) ?? section.about;
    if (own && card.links) setLinks(own, card.links.map(link => ({ ...link, id: newIdOf.get(link.id) })));
  }
  const markOf = (cardIds, text) => `${[...cardIds].sort().join('|')}#${String(text).trim().toLocaleLowerCase('ru-RU')}`;
  const known = new Set((here.bonds ?? []).map(bond => markOf(bond.cardIds, bond.text)));
  result.bondsAdded = 0;
  for (const bond of incoming.bonds ?? []) {
    const cardIds = bond.cardIds.map(id => newIdOf.get(id)).filter(Boolean);
    if (cardIds.length !== bond.cardIds.length || known.has(markOf(cardIds, bond.text))) continue;
    try { result.library = addBond(result.library, { ...bond, cardIds }).library; known.add(markOf(cardIds, bond.text)); result.bondsAdded += 1; } catch { /* a full list: the rest is left out */ }
  }
  // Empty folders of the file are kept too: someone shared a structure to fill.
  for (const folder of incoming.folders) {
    let parentId = targetFolderId;
    for (const step of pathOf(folder.id)) parentId = ensureFolder(result.library, step, parentId);
    // The AU of the folder comes along, but never over an AU the user already has on that folder.
    const here = result.library.folders.find(candidate => candidate.id === parentId);
    if (here && !auIsEmpty(folder.au) && auIsEmpty(here.au)) here.au = normalizeAu(folder.au);
  }
  return result;
}

/** What an exported file holds, to pick from: [{ id, kind: 'places' | 'items' | 'characters', name, folder }]. */
export function listExport(data) {
  if (!data || typeof data !== 'object' || (data.kind != null && data.kind !== LIBRARY_EXPORT_KIND)) throw new TypeError('Это не файл библиотеки Закулисья');
  const incoming = normalizeLibrary(data);
  const where = folderId => folderPath(incoming, folderId).map(step => step.name).join(' › ');
  const rows = (list, kind) => (list ?? []).map(entry => ({ id: entry.id, kind, name: entry.name, folder: where(entry.folderId), ...(entry.persona ? { persona: true } : {}) }));
  return [...rows(incoming.locations, 'places'), ...rows(incoming.items, 'items'), ...rows(incoming.characters, 'characters')];
}

/** The same file with only the picked entries (and the folders they stand in): what is not picked is not imported. */
export function selectFromExport(data, ids) {
  const incoming = normalizeLibrary(data);
  const picked = new Set(ids);
  const locations = incoming.locations.filter(entry => picked.has(entry.id));
  const kept = new Set(locations.map(entry => entry.id));
  for (const location of locations) if (location.parentId && !kept.has(location.parentId)) delete location.parentId;
  const items = incoming.items.filter(entry => picked.has(entry.id));
  const characters = incoming.characters.filter(entry => picked.has(entry.id));
  const used = new Set();
  for (const entry of [...locations, ...items, ...characters]) for (const folder of folderPath(incoming, entry.folderId)) used.add(folder.id);
  const cardIds = new Set(characters.map(card => card.id));
  const bonds = (incoming.bonds ?? []).filter(bond => bond.cardIds.every(id => cardIds.has(id)));
  return { kind: LIBRARY_EXPORT_KIND, version: LIBRARY_VERSION, folders: incoming.folders.filter(folder => used.has(folder.id)), locations, items, characters, ...(bonds.length ? { bonds } : {}) };
}
