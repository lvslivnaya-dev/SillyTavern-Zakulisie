/**
 * Персонажи и персоны миров. Карточки остаются в библиотеке (location-library.js), им добавляется только `worldId`; карточки без мира
 * (и те, чей мир удалён) — это Архив: ничего никуда не переписывается.
 *
 * Клон — отдельная карточка со своими разделами и записями: правка клона не трогает оригинал. В мире включена одна персона (`active`).
 *
 * Pure: no DOM, no SillyTavern.
 */
import { uniqueId } from './ids.js';
import { addLibraryCharacter, updateLibraryCharacter } from './location-library.js';

const list = library => library?.characters ?? [];
const find = (library, cardId) => {
  const card = list(library).find(item => item.id === cardId);
  if (!card) throw new RangeError('Такой карточки нет');
  return card;
};

/** The characters (or the personas) of a world, by name. */
export function cardsOfWorld(library, worldId, persona = false) {
  return list(library).filter(card => card.worldId === worldId && Boolean(card.persona) === persona).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
}

/** A persona card whose persona the tavern no longer has (it was removed there). `avatars`: those the tavern has, null when unknown. */
export const personaGone = (card, avatars) => Boolean(card?.persona && card.avatar && Array.isArray(avatars) && !avatars.includes(card.avatar));

/**
 * The cards offered where one is to be tied to a record: those of the world `worldId` first (personas, then characters), then the cards of
 * no world, then the other worlds. Personas removed in the tavern are not offered. → [{ label, cards }], empty groups left out.
 */
export function cardChoices(cards, worlds, worldId, avatars) {
  const alive = (cards ?? []).filter(card => !personaGone(card, avatars)).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  const known = new Set((worlds ?? []).map(world => world.id));
  const here = (worlds ?? []).filter(world => world.id === worldId);
  const places = [...here, { id: '', name: 'Без мира (Архив)' }, ...(worlds ?? []).filter(world => world.id !== worldId)];
  return places.flatMap(place => [true, false].map(persona => ({
    label: `${place.name}: ${persona ? 'персоны' : 'персонажи'}`,
    cards: alive.filter(card => Boolean(card.persona) === persona && (known.has(card.worldId) ? card.worldId : '') === place.id),
  }))).filter(group => group.cards.length);
}

/** The cards that lie in no world of the encyclopedia: the Archive. */
export function archivedCards(library, worldIds, persona = false) {
  const known = new Set(worldIds);
  return list(library).filter(card => Boolean(card.persona) === persona && !known.has(card.worldId)).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
}

/** Put cards into a world ('' = the Archive). A persona that moves stops being the active one. */
export function moveToWorld(library, cardIds, worldId) {
  let next = library;
  for (const id of cardIds) {
    const card = find(next, id);
    if ((card.worldId ?? '') === worldId) continue;
    next = updateLibraryCharacter(next, id, { worldId, active: false });
  }
  return next;
}

/** A copy of the card in every chosen world: the same name and picture, its own sections, records and closet. → { library, cards } */
export function cloneToWorlds(library, cardId, worldIds) {
  const { id: _id, active: _active, avatar: _avatar, narrators: _narrators, source: _source, autoName: _auto, worldId: _world, ...fields } = JSON.parse(JSON.stringify(find(library, cardId)));
  let next = library;
  const cards = [];
  for (const worldId of [...new Set(worldIds)].filter(Boolean)) {
    const copy = JSON.parse(JSON.stringify(fields));
    copy.sections = copy.sections.map(({ id: _section, ...rest }) => rest);
    if (copy.records) copy.records = copy.records.map(record => ({ ...record, id: uniqueId('rec') }));
    const made = addLibraryCharacter(next, { ...copy, worldId });
    next = made.library;
    cards.push(made.card ?? made.character);
  }
  return { library: next, cards };
}

/** The persona of a world that is switched on; the others of that world are switched off. '' switches all off. */
export function setWorldPersona(library, worldId, cardId) {
  if (cardId) {
    const card = find(library, cardId);
    if (!card.persona || card.worldId !== worldId) throw new RangeError('Это не персона этого мира');
  }
  let next = library;
  for (const card of cardsOfWorld(library, worldId, true)) {
    const on = card.id === cardId;
    if (Boolean(card.active) !== on) next = updateLibraryCharacter(next, card.id, { active: on });
  }
  return next;
}

export const activePersona = (library, worldId) => (worldId ? cardsOfWorld(library, worldId, true).find(card => card.active) ?? null : null);

/**
 * In the chat of a world the persona is the one switched on there. Whatever else SillyTavern happens to wear is not
 * to become the persona of the chat, unless the chat has already been written as it (the person kept an earlier one).
 * `avatar`, `name`: the worn persona of SillyTavern.
 */
export function wornPersonaIsForeign(active, avatar, name, chat) {
  if (!active || active.avatar === avatar) return false;
  const wrote = personaAvatarsInChat(chat).includes(avatar)
    || (chat ?? []).some(message => message?.is_user && !message.force_avatar && name && message.name === name);
  return !wrote;
}

/** May this card come into a chat of the world `worldId` ('' = a chat of no world)? Cards of other worlds may not by themselves. */
export const cardFitsWorld = (card, worldId) => !card.worldId || card.worldId === worldId;

/**
 * Whose picture stands for each character of a chat → { entityId: image path }. In a chat of a world: the card tied to the character if it is
 * of that world, else the card of that name in the world, else the tied card, else a namesake in the Archive; namesakes of OTHER worlds are
 * never taken. In a chat of no world the tied card comes first, then a namesake (the Archive before the worlds).
 * `linked` is a Map entityId → card.
 */
export function pickPortraits(entities, library, linked, worldId = '') {
  const norm = value => String(value ?? '').trim().toLocaleLowerCase('ru-RU').replace(/ё/g, 'е');
  const index = cards => {
    const byName = new Map();
    for (const card of cards) for (const name of [card.name, ...(card.aliases ?? [])]) if (norm(name) && !byName.has(norm(name))) byName.set(norm(name), card);
    return byName;
  };
  const pictured = list(library).filter(card => card.image);
  const own = index(pictured.filter(card => worldId && card.worldId === worldId));
  const loose = index(pictured.filter(card => !card.worldId));
  const any = worldId ? new Map() : index(pictured);
  const out = {};
  for (const entity of entities ?? []) {
    const names = [entity.name, ...(entity.aliases ?? [])].map(norm);
    const named = byName => names.map(name => byName.get(name)).find(Boolean);
    const tied = linked?.get(entity.id);
    const card = [worldId && tied?.worldId === worldId ? tied : null, named(own), tied, named(loose), named(any)].find(item => item?.image);
    if (card) out[entity.id] = card.image;
  }
  return out;
}

/** The persona avatars the user's messages of a chat were written under (SillyTavern keeps them in `force_avatar`). */
export function personaAvatarsInChat(chat) {
  const found = new Set();
  for (const message of chat ?? []) {
    if (!message?.is_user || !message.force_avatar) continue;
    const value = String(message.force_avatar);
    const raw = /[?&]file=([^&]+)/.exec(value)?.[1] ?? /User(?:%20| )Avatars\/([^?]+)/.exec(value)?.[1];
    if (!raw) continue;
    try { found.add(decodeURIComponent(raw)); } catch { found.add(raw); }
  }
  return [...found];
}

/**
 * Whom a card may know: → (other) => boolean. A card of a world — only the cards of that world. A card outside the worlds — the cards
 * outside the worlds from its own top folder (one fandom), and the personas outside the worlds; with no folder of its own to tell by
 * («Без папки», a persona) — everyone outside the worlds.
 */
export function circleOf(library, card) {
  const worldId = card?.worldId ?? '';
  if (worldId) return other => (other.worldId ?? '') === worldId;
  const folders = new Map((library?.folders ?? []).map(folder => [folder.id, folder]));
  const top = id => {
    let folder = folders.get(id);
    for (let step = 0; folder?.parentId && folders.has(folder.parentId) && step < 50; step += 1) folder = folders.get(folder.parentId);
    return folder ?? null;
  };
  const own = top(card?.folderId);
  const named = own && !own.hidden && own.name !== 'Без папки';
  return other => !other.worldId && (!named || other.persona === true || top(other.folderId)?.id === own.id);
}
