/**
 * Всё, что остаётся от удалённой карточки за пределами библиотеки, и его уборка: персона таверны, чаты за неё, склонения в «Именах»,
 * участие в родах, следы в открытом чате. Здесь же уход из Архива по сроку и персоны таверны, у которых ещё нет карточки.
 */
import { removeName } from '../core/name-library.js';
import { addLibraryCharacter } from '../core/location-library.js';
import { forgetCards, picturesOf, removeEntry, removeWorlds } from '../core/worlds.js';
import { markWarned, normalizeArchive, tickArchive } from '../core/archive-clock.js';
import { deletePersonaChats, scanPersonaChats } from './persona-chats.js';

const chatLine = item => `${item.ownerName}: ${item.chat}`;
export const chatList = (items, limit = 15) => `${items.slice(0, limit).map(chatLine).join('\n')}${items.length > limit ? `\nи ещё ${items.length - limit}` : ''}`;

/**
 * deps: { library { get, set }, context() , personas { ready(), current(), remove(avatar) }, encyclopedia, settings, save(),
 *         changeNames(fn), getState(), replaceState(state), scan?, removeChats? }
 */
export function createCardWipe(deps) {
  /** Avatars whose tavern persona is being removed right now: the tavern's «persona deleted» must not ask again. */
  const leaving = new Set();
  const known = () => deps.context().powerUserSettings?.personas ?? {};

  /** What hangs on these cards, asked before anything is removed. */
  async function traces(cards) {
    const gone = new Set(cards.map(card => card.id));
    const stays = new Set((deps.library.get().characters ?? []).filter(card => !gone.has(card.id)).map(card => card.avatar).filter(Boolean));
    const avatars = [...new Set(cards.filter(card => card.persona && card.avatar && !stays.has(card.avatar)).map(card => card.avatar))];
    await deps.personas.ready();
    const chats = await (deps.scan ?? scanPersonaChats)({ context: deps.context(), avatars });
    return { avatars, personas: avatars.filter(avatar => known()[avatar] !== undefined).map(avatar => ({ avatar, name: String(known()[avatar]) })), chats };
  }

  /** The cards are already out of the library: take away the rest. `chats`: also delete the chats played only as these personas. */
  async function forget(cards, found, { chats = false } = {}) {
    const ids = new Set(cards.map(card => card.id));
    const result = { deleted: 0, open: 0, failed: 0 };
    if (chats) Object.assign(result, await (deps.removeChats ?? deletePersonaChats)({ context: deps.context(), chats: found.chats.only }));
    for (const { avatar } of found.personas) {
      leaving.add(avatar);
      try { await deps.personas.remove(avatar); }
      catch (error) { console.error('[Zakulisie] The tavern persona of a removed card stayed.', avatar, error); }
      finally { setTimeout(() => leaving.delete(avatar), 2000)?.unref?.(); }
    }
    const settings = deps.settings();
    let touched = false;
    for (const avatar of found.avatars) if (settings.personaPrivate?.[avatar] !== undefined) { delete settings.personaPrivate[avatar]; touched = true; }
    const archive = normalizeArchive(settings.archive);
    if ([...ids].some(id => archive.keep.includes(id) || archive.clock[id])) {
      archive.keep = archive.keep.filter(id => !ids.has(id));
      for (const id of ids) delete archive.clock[id];
      settings.archive = archive; touched = true;
    }
    if (touched) deps.save();
    // the forms of a name that served only these cards
    const used = new Set((deps.library.get().characters ?? []).map(card => card.nameId).filter(Boolean));
    const names = [...new Set(cards.map(card => card.nameId).filter(id => id && !used.has(id)))];
    if (names.length) deps.changeNames(library => names.reduce((next, id) => removeName(next, id), library));
    // clans and organisations of the encyclopedia
    try {
      await deps.encyclopedia.load();
      if ((deps.encyclopedia.data?.members ?? []).some(member => ids.has(member.cardId))) deps.encyclopedia.apply(data => forgetCards(data, [...ids]));
    } catch (error) { console.error('[Zakulisie] The clans still remember a removed card.', error); }
    // the open chat
    const state = deps.getState();
    const ui = state.ui ?? {};
    const next = { ...ui };
    let changed = false;
    for (const key of ['cardsAuto', 'cardsWorld']) {
      if (!(ui[key] ?? []).some(id => ids.has(id))) continue;
      next[key] = ui[key].filter(id => !ids.has(id));
      changed = true;
    }
    if (changed || ids.has(ui.personaCard)) {
      if (ids.has(next.personaCard)) delete next.personaCard;
      await deps.replaceState({ ...state, ui: next });
    }
    return result;
  }

  return { traces, forget, isLeaving: avatar => leaving.has(avatar) };
}

/**
 * The personas of the tavern that have no card get one, in the Archive (many come from an ordinary tavern).
 * A card still waiting for its tavern persona under the same name is not doubled. → the new library, or null when nothing was due.
 */
export function adoptPersonas(library, personas) {
  const cards = library.characters ?? [];
  const have = new Set(cards.filter(card => card.persona).map(card => card.avatar).filter(Boolean));
  const waiting = new Set(cards.filter(card => card.persona && !card.avatar).map(card => card.name.toLocaleLowerCase('ru-RU')));
  let next = library;
  for (const [avatar, raw] of Object.entries(personas ?? {})) {
    const name = String(raw ?? '').trim() || 'Персона';
    if (have.has(avatar) || waiting.has(name.toLocaleLowerCase('ru-RU'))) continue;
    for (let number = 1; number < 100; number += 1) {
      try { next = addLibraryCharacter(next, { name: number === 1 ? name : `${name} (${number})`, persona: true, avatar }).library; break; }
      catch (error) { if (number === 99) console.warn('[Zakulisie] A persona of the tavern got no card.', name, error); }
    }
  }
  return next === library ? null : next;
}

const dateText = stamp => new Date(stamp).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });

/**
 * One look at the Archive: remind of what goes soon, remove what is due. Only cards that have no world at all and worlds put into the
 * Archive by hand (records and worlds) are ever removed by time; a persona with chats, or the one worn now, waits for the user's own hand.
 *
 * deps: { library { get }, encyclopedia, settings(), save(), show(title, text) → Promise, wipe, removeCards(ids) → number,
 *         currentPersona(), forgetImages?(paths), now?() }
 */
export async function runArchive(deps) {
  const settings = deps.settings();
  if (!normalizeArchive(settings.archive).days) return { reminded: 0, removed: 0 };
  const api = deps.encyclopedia;
  await api.load();
  if (api.status !== 'ready') return { reminded: 0, removed: 0 };
  const now = deps.now?.() ?? Date.now();
  const cards = (deps.library.get().characters ?? []).filter(card => !card.worldId);
  const worlds = api.data.worlds.filter(world => world.archived);
  const entries = api.data.entries.filter(entry => entry.archived);
  const step = tickArchive(settings.archive, [...cards.map(card => card.id), ...entries.map(entry => entry.id), ...worlds.map(world => world.id)], now);
  settings.archive = step.settings;
  deps.save();
  const name = id => cards.find(card => card.id === id)?.name ?? entries.find(entry => entry.id === id)?.name ?? `мир «${worlds.find(world => world.id === id)?.name ?? '?'}»`;
  if (step.remind.length) {
    const lines = step.remind.slice(0, 30).map(item => `${name(item.id)} — ${dateText(item.due)}`);
    await deps.show('Скоро чистка Архива', `Эти вещи удалятся из Архива насовсем:\n${lines.join('\n')}${step.remind.length > 30 ? `\nи ещё ${step.remind.length - 30}` : ''}\n\nЧтобы оставить, откройте «Энциклопедия миров → Архив» и отметьте «Не удалять». Персоны, за которых есть чаты, сами не удаляются.`);
    settings.archive = markWarned(settings.archive, step.remind.map(item => item.id), deps.now?.() ?? Date.now());
    deps.save();
  }
  let removed = 0;
  const dueCards = cards.filter(card => step.remove.includes(card.id));
  if (dueCards.length) {
    const safe = [];
    for (const card of dueCards) {
      if (card.persona && card.avatar) {
        if (card.avatar === deps.currentPersona()) continue;
        const found = await deps.wipe.traces([card]);
        if (found.chats.only.length || found.chats.mixed.length || found.chats.failed) continue;
      }
      safe.push(card.id);
    }
    if (safe.length) removed += await deps.removeCards(safe);
  }
  const dueWorlds = worlds.filter(world => step.remove.includes(world.id)).map(world => world.id);
  const dueEntries = entries.filter(entry => step.remove.includes(entry.id)).map(entry => entry.id);
  if (dueWorlds.length || dueEntries.length) {
    const before = picturesOf(api.data);
    api.apply(data => removeWorlds(dueEntries.reduce((next, id) => removeEntry(next, id), data), dueWorlds));
    removed += dueWorlds.length + dueEntries.length;
    const used = new Set(picturesOf(api.data));
    const paths = before.filter(path => !used.has(path));
    if (paths.length) await deps.forgetImages?.(paths);
  }
  return { reminded: step.remind.length, removed };
}
