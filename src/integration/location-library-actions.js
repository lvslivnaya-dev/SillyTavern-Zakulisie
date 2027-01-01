/**
 * The location library as the Studio uses it: kept in SillyTavern's extension
 * settings (so it outlives every chat), edited through the core functions, and
 * connected to the open chat through location-links.js.
 *
 * Every change to a place re-syncs the open chat right away; other chats catch up
 * when they are opened (see syncChat).
 */
import { cloneToWorlds, moveToWorld, setWorldPersona } from '../core/world-cards.js';
import { addWorldFolder, moveToWorldFolder, removeWorldFolder } from '../core/world-folders.js';
import {
  LIBRARY_LIMITS, cardIsEnglish, cardRussianSections, looksParts, withLooksTexts, textIsRussian, saveAuTemplate, removeAuTemplate, addCharacterDrafts, countLatinAliases, stripLatinAliases, addName, checkCardSources, updateName, moveLibraryCharacters, moveLibraryEntries, noteFinder, refreshLibraryCharacter, addDrafts, addFolder, addItemDrafts, addLibraryCharacter, addLibraryItem, addLocation, duplicateLibraryCharacter, duplicateLocation, emptyLibrary, exportLibrary,
  folderWithDescendants, importLibrary, normalizeLibrary, removeFolder, removeLibraryCharacter, removeLibraryItem, removeLocation, uniqueId, updateFolder, answerLinks, updateLibraryCharacter, updateLibraryItem, updateLocation,
} from '../core/index.js';
import { draftFromMarkdown, draftsFromMarkdownFiles, draftsFromMarkdownNote } from './location-import.js';
import { draftFromPersonaNote, draftFromQuestionnaire, draftsFromPersonaNotes, draftsFromQuestionnaires } from './character-import.js';
import { addFromTreePicture, newLibraryFiles, placeFromLibraryPath } from './library-inbox.js';
import { cardLinks, linkCards, syncCardLinks, unlinkCards } from './card-links.js';
import { linkOperations, linkedCards, saveCardDraft, syncOperations, unlinkOperations } from './location-links.js';
import { itemLinkOperations, itemUnlinkOperations, linkedItems, saveItemDraft, syncItemOperations } from './item-links.js';
import { nameFromFile } from './wardrobe-inbox.js';
import { PLACE_PROMPT, THING_PROMPT, parseDescription, parsePersonaLook, personaLookPrompt } from './vision.js';

/** Names a new entry gets before the model (or the user) names it. */
const PLACEHOLDERS = { places: 'Новая локация', items: 'Новая вещь', characters: 'Новый персонаж' };
const IDS = { places: 'place', items: 'thing', characters: 'card' };
const LABELS = { places: 'Локации', items: 'Вещи', characters: 'Карточки' };

/**
 * A section with its translation put in. The Russian text it had is kept as its original (`ru`: for the author, never sent to a model);
 * an original written earlier stays, it is not overwritten by a later pass.
 */
export const withRussianKept = (section, translated) => {
  const english = translated.get(section.id);
  if (english === undefined) return section;
  return { ...section, text: english, ...(!section.ru?.trim() && textIsRussian(section.text) ? { ru: section.text } : {}) };
};

/**
 * The people of the worlds (folders, cards of characters and personas, bonds), repaired once per session and cached.
 * `backing` ({ read() → the saved library or null, write(library) }): where it lives. The encyclopedia's own file (worlds-store.js) in the
 * tavern; without it, `settings().locationLibrary` (the old place; the tests use it).
 */
export function createLocationLibraryStore({ settings, save, onChange, backing = null, shape = library => library }) {
  let cache = null;
  let unsaved = false;
  return {
    get() {
      if (!cache) {
        try {
          const stored = normalizeLibrary(backing ? backing.read() : settings().locationLibrary);
          cache = shape(stored);
          unsaved = cache !== stored;
        }
        catch (error) { console.error('[Kulisy] Location library could not be read; starting empty.', error); cache = emptyLibrary(); }
      }
      return cache;
    },
    set(next) {
      cache = shape(normalizeLibrary(next));
      unsaved = false;
      if (backing) backing.write(cache);
      else { settings().locationLibrary = cache; save(); }
      try { onChange?.(); } catch (error) { console.error('[Kulisy] Library change listener failed.', error); }
      return cache;
    },
    /** What `shape` added on reading is written down (nothing to add: nothing is written). */
    settle() { this.get(); if (unsaved) this.set(cache); return !unsaved; },
  };
}

function summary(result) {
  const parts = [`добавлено: ${result.added.length}`];
  if (result.skipped.length) parts.push(`пропущено (уже есть): ${result.skipped.length}`);
  return parts.join(', ');
}

/**
 * Studio callbacks.
 * deps: { library (store), getState(), commitOperations(ops), replaceState(state) (attaching cards is not journaled), confirm(title, html) → boolean,
 *         listBooks() → names, loadBook(name) → book, notify(text),
 *         pictures: upload(dataUrl, name) → path, removeImage(path), imageForModel(path) → dataUrl, inbox: { list() } (the folder «Библиотека»),
 *         ask(dataUrl, prompt) → text (the same model as the wardrobe), log(level, text, error) }
 */
export function createLibraryCallbacks(deps) {
  const { library, getState, commitOperations, confirm } = deps;

  /** Re-sync the open chat after a library change. `keepTraits` / `keepDescriptions`: what removed entries leave behind. */
  async function syncOpenChat(keepTraits, keepDescriptions) {
    const operations = [
      ...syncOperations(getState(), library.get(), { keepTraits }),
      ...syncItemOperations(getState(), library.get(), { keepDescriptions }),
    ];
    if (operations.length) await commitOperations(operations);
    // Cards that left the library are let go of their characters.
    const synced = syncCardLinks(getState(), library.get());
    if (synced !== getState() && deps.replaceState) await deps.replaceState(synced);
  }

  function descriptionsOf(ids) {
    const map = new Map();
    for (const item of library.get().items ?? []) if (ids.has(item.id) && item.description) map.set(item.id, item.description);
    return map;
  }

  /** Import into a folder: places or things, from the same kinds of drafts. */
  function addDraftsOf(kind, drafts, folderId) {
    if (kind === 'characters') return addCharacterDrafts(library.get(), drafts, folderId);
    return kind === 'items' ? addItemDrafts(library.get(), drafts, folderId) : addDrafts(library.get(), drafts, folderId);
  }

  /** The cards of one shelf: the persona cards, or the cards of characters. */
  const scoped = persona => (library.get().characters ?? []).filter(card => Boolean(card.persona) === Boolean(persona));
  const notesOf = (files, persona) => (persona ? draftsFromPersonaNotes(files) : draftsFromQuestionnaires(files));

  const entriesOf = kind => (kind === 'characters' ? library.get().characters ?? [] : kind === 'items' ? library.get().items ?? [] : library.get().locations);
  const entryOf = (kind, id) => {
    const entry = entriesOf(kind).find(candidate => candidate.id === id);
    if (!entry) throw new Error(kind === 'characters' ? 'Такой карточки уже нет.' : kind === 'items' ? 'Такой вещи уже нет.' : 'Такой локации уже нет.');
    return entry;
  };
  /** The places with all their parts (rooms, rooms of rooms); things and cards as they are. */
  function withParts(kind, ids) {
    const all = new Set(ids ?? []);
    if (kind !== 'places') return [...all];
    const places = library.get().locations;
    for (let grew = true; grew;) {
      grew = false;
      for (const place of places) if (place.parentId && all.has(place.parentId) && !all.has(place.id)) { all.add(place.id); grew = true; }
    }
    return [...all];
  }
  /** Translate entries one by one after one question; one that fails does not stop the rest, the failures are reported at the end. */
  async function translateMany(kind, ids, lead = '', onProgress) {
    const wanted = new Set(ids);
    const todo = entriesOf(kind).filter(entry => wanted.has(entry.id) && entry.lang !== 'en' && (entry.description.trim() || (entry.traits ?? []).length));
    if (!todo.length) return { done: [], failed: [] };
    if (!await confirm('Перевод на английский', `${lead ? `${lead}. ` : ''}Перевести на английский: ${todo.length}. Это запросы к модели (описание и черты), текст в библиотеке заменится переводом. Продолжить?`)) return { done: [], failed: [] };
    const done = [];
    const failed = [];
    for (const [index, entry] of todo.entries()) {
      onProgress?.(`Перевожу «${entry.name}» (${index + 1} из ${todo.length})…`);
      try { await translateEntry(kind, entry.id); done.push(entry.id); }
      catch (error) { failed.push({ id: entry.id, name: entry.name, why: error?.message ?? String(error) }); deps.log?.('warn', `«${entry.name}» не переведена`, error); }
    }
    if (failed.length) throw new Error(`Переведено: ${done.length}. Не удалось: ${failed.map(item => `${item.name} (${item.why})`).join('; ')}`);
    deps.notify?.(`Переведено на английский: ${done.length}`);
    return { done, failed };
  }
  /** Change one entry of any kind, then bring the open chat in line. */
  async function change(kind, id, changes) {
    const current = library.get();
    library.set(kind === 'characters' ? updateLibraryCharacter(current, id, changes) : kind === 'items' ? updateLibraryItem(current, id, changes) : updateLocation(current, id, changes));
    await syncOpenChat();
    return entryOf(kind, id);
  }

  /** A place or a thing into English: the description, and the traits of a place, through the model. The entry is marked (lang). */
  async function translateEntry(kind, id) {
    if (!deps.translateSections) throw new Error('Перевод здесь не подключён.');
    const entry = entryOf(kind, id);
    if (entry.lang === 'en') throw new Error(`«${entry.name}» уже на английском.`);
    const parts = [{ id: 'description', title: 'Описание', text: entry.description }];
    if (kind === 'places' && entry.traits.length) parts.push({ id: 'traits', title: 'Черты', text: entry.traits.join('\n') });
    if (!parts.some(part => part.text.trim())) throw new Error(`У «${entry.name}» нечего переводить: нет описания.`);
    const done = new Map((await deps.translateSections(parts)).map(item => [item.id, item.text]));
    const now = entryOf(kind, id);
    if (now.description !== entry.description || (kind === 'places' && now.traits.join('\n') !== entry.traits.join('\n'))) throw new Error(`«${entry.name}» изменилась во время перевода — запустите перевод ещё раз.`);
    const changes = { lang: 'en' };
    if (done.has('description')) changes.description = done.get('description');
    if (done.has('traits')) {
      const lines = done.get('traits').split(/\r?\n/).map(line => line.replace(/^[-*•]\s*/, '').trim()).filter(Boolean);
      if (lines.length !== entry.traits.length) throw new Error(`Черты «${entry.name}» вернулись в другом числе (${lines.length} вместо ${entry.traits.length}): повторите перевод.`);
      changes.traits = lines;
    }
    await change(kind, id, changes);
  }

  /** Delete pictures from the server that no entry uses any more (a copy of a place shares its picture). */
  async function forgetImages(paths) {
    const used = new Set([...library.get().locations, ...(library.get().items ?? []), ...(library.get().characters ?? [])].flatMap(entry => [entry.image, entry.refImage]).filter(Boolean));
    for (const path of new Set(paths.filter(Boolean))) {
      if (used.has(path) || !deps.removeImage) continue;
      try { await deps.removeImage(path); } catch (error) { deps.log?.('warn', 'Старая картинка библиотеки не удалилась с сервера', error); }
    }
  }

  /** Ask the picture model about an entry's picture: description (and traits for a place); the name only if it is a placeholder or the model's own. */
  async function describe(kind, id) {
    if (kind === 'characters') throw new Error('Для карточек персонажей описания по картинке пока нет.');
    const entry = entryOf(kind, id);
    if (!entry.image) throw new Error('Сначала добавьте картинку.');
    if (!deps.ask) throw new Error('Модель для картинок не настроена.');
    const answer = parseDescription(await deps.ask(await deps.imageForModel(entry.image), kind === 'items' ? THING_PROMPT : PLACE_PROMPT));
    if (!answer.description && !answer.name) throw new Error('Модель ничего не описала. Видит ли она картинки?');
    const fresh = entryOf(kind, id);
    const changes = {};
    if (answer.description) changes.description = answer.description;
    if (answer.name && (fresh.autoName || fresh.name === PLACEHOLDERS[kind])) { changes.name = answer.name; changes.autoName = true; }
    if (kind !== 'items' && answer.traits?.length) changes.traits = [...fresh.traits, ...answer.traits];
    return change(kind, id, changes);
  }

  /** «Новый персонаж», «Новый персонаж 2»…: a card name nobody in the folder has. */
  function freeCardName(folderId, base) {
    const taken = new Set((library.get().characters ?? []).filter(card => card.folderId === folderId).map(card => card.name.toLocaleLowerCase('ru-RU')));
    let name = base;
    for (let number = 2; taken.has(name.toLocaleLowerCase('ru-RU')); number += 1) name = `${base} ${number}`;
    return name;
  }

  /**
   * The names of cards tied to an entry of the name library go into that entry (added, never taken away: other cards of the same
   * character may still use them): the card's name and its other names become the entry's other names.
   */
  function shareNames(cardIds) {
    if (!deps.names) return;
    for (const id of cardIds) {
      const card = (library.get().characters ?? []).find(candidate => candidate.id === id);
      const entry = card?.nameId ? deps.names.get().entries.find(item => item.id === card.nameId) : null;
      if (!entry) continue;
      const have = new Set([entry.name, ...entry.aliases].map(name => name.toLocaleLowerCase('ru-RU')));
      const more = [card.name, ...card.aliases].filter(name => !have.has(name.toLocaleLowerCase('ru-RU')));
      if (more.length) deps.names.change(names => updateName(names, entry.id, { aliases: [...entry.aliases, ...more] }));
    }
  }

  /** The folder for an import with none open: a top folder of this name (reused if there is one). */
  function folderFor(folderId, name) {
    if (folderId) return folderId;
    const wanted = String(name || 'Импорт').trim().slice(0, 120) || 'Импорт';
    const existing = library.get().folders.find(folder => !folder.parentId && folder.name.toLocaleLowerCase('ru-RU') === wanted.toLocaleLowerCase('ru-RU'));
    if (existing) return existing.id;
    const { library: next, folder } = addFolder(library.get(), { name: wanted });
    library.set(next);
    return folder.id;
  }

  function traitsOf(ids) {
    const map = new Map();
    for (const location of library.get().locations) if (ids.has(location.id)) map.set(location.id, location.traits);
    return map;
  }

  /**
   * Cards removed for good: the card, its sections, records, closet and pictures, what other cards remember of it, and outside the library
   * (deps.cardTraces / deps.forgetTraces) the tavern persona, the clans, the forms of the name. Chats are asked about separately.
   * `auto`: by the term of the Archive, nothing is asked. `tavernGone`: the persona was just removed in the tavern. → how many.
   */
  async function removeCards(cardIds, { auto = false, tavernGone = false } = {}) {
    const cards = (library.get().characters ?? []).filter(card => cardIds.includes(card.id));
    if (!cards.length) return 0;
    const found = await deps.cardTraces?.(cards) ?? { avatars: [], personas: [], chats: { only: [], mixed: [], failed: 0 } };
    if (!auto) {
      const names = `${cards.slice(0, 25).map(card => card.name).join(', ')}${cards.length > 25 ? ` и ещё ${cards.length - 25}` : ''}`;
      const lines = [
        tavernGone ? `Персона удалена в таверне. Стереть и всё, что осталось в Закулисье: ${names}?` : `Удалить насовсем: ${names}?`,
        'Сотрутся разделы, записи, шкафы, картинки, склонения имени и участие в родах.',
        ...(found.personas.length ? [`Персоны таверны тоже удалятся: ${found.personas.map(item => item.name).join(', ')}.`] : []),
        ...(found.chats.only.length || found.chats.mixed.length ? ['Про чаты спрошу отдельно.'] : []),
      ];
      if (!await confirm('Удалить карточку', lines.join('\n'))) return 0;
    }
    let chats = false;
    if (!auto && found.chats.only.length) {
      chats = await confirm(`Удалить и чаты (${found.chats.only.length})?`, [
        'В этих чатах играли только за удаляемых:', deps.chatList?.(found.chats.only) ?? '',
        ...(found.chats.mixed.length ? [`\nОстанутся (там играли и за других):\n${deps.chatList?.(found.chats.mixed) ?? ''}`] : []),
        '\n«Да» сотрёт чаты насовсем. «Нет» оставит их.',
      ].join('\n'));
    }
    const gone = new Set(cards.map(card => card.id));
    let next = cards.reduce((result, card) => removeLibraryCharacter(result, card.id), library.get());
    // what other cards remember: who knows a record, whom it is about
    next = {
      ...next,
      characters: next.characters.map(card => (!card.records?.some(record => [...(record.knowsIds ?? []), ...(record.aboutIds ?? [])].some(id => gone.has(id))) ? card : {
        ...card,
        records: card.records.map(record => {
          const clean = { ...record };
          for (const key of ['knowsIds', 'aboutIds']) if (clean[key]) clean[key] = clean[key].filter(id => !gone.has(id));
          return clean;
        }),
      })),
    };
    library.set(next);
    const result = await deps.forgetTraces?.(cards, found, { chats });
    if (result?.open) deps.notify?.('Открытый сейчас чат не удалён: перейдите в другой и удалите его в таверне.');
    if (result?.failed) deps.notify?.(`Не удалились чаты: ${result.failed}. Подробности в консоли.`);
    await syncOpenChat();
    await forgetImages(cards.flatMap(card => [card.image, card.refImage]));
    return cards.length;
  }

  const callbacks = {
    onLibraryGet: () => ({ library: library.get(), linkedIds: [...linkedCards(getState()).keys()], linkedItemIds: [...linkedItems(getState()).keys()], linkedCharacterIds: [...cardLinks(getState()).keys()] }),

    onLibraryAddFolder: ({ name, parentId = '' }) => {
      const { library: next, folder } = addFolder(library.get(), { name, parentId });
      library.set(next);
      return folder;
    },
    onLibrarySaveAuTemplate: ({ name, au }) => { library.set(saveAuTemplate(library.get(), { name, au })); },
    onLibraryRemoveAuTemplate: ({ id }) => { library.set(removeAuTemplate(library.get(), id)); },
    onLibraryUpdateFolder: ({ folderId, changes }) => { library.set(updateFolder(library.get(), folderId, changes)); },
    onLibraryRemoveFolder: async ({ folderId }) => {
      const current = library.get();
      const ids = folderWithDescendants(current, folderId);
      const inside = current.locations.filter(location => ids.has(location.folderId));
      const things = (current.items ?? []).filter(item => ids.has(item.folderId));
      const people = (current.characters ?? []).filter(card => ids.has(card.folderId));
      const folder = current.folders.find(item => item.id === folderId);
      if (!folder) return false;
      if (inside.length || things.length || people.length || ids.size > 1) {
        const ok = await confirm('Удалить папку', `Папка «${folder.name}» и всё внутри (локаций: ${inside.length}, вещей: ${things.length}, карточек: ${people.length}, папок: ${ids.size - 1}) будут удалены из библиотеки. В открытом чате места и вещи останутся обычными, а персонажи — без карточек.${people.some(card => card.persona && card.avatar) ? ' Персоны таверны за этими карточками тоже удалятся (чаты останутся).' : ''} Продолжить?`);
        if (!ok) return false;
      }
      const traces = people.length ? await deps.cardTraces?.(people) : null;
      const keep = traitsOf(new Set(inside.map(location => location.id)));
      const keepDescriptions = descriptionsOf(new Set(things.map(item => item.id)));
      library.set(removeFolder(current, folderId, { withContents: true }).library);
      await syncOpenChat(keep, keepDescriptions);
      // their tavern personas and other traces go too; the chats stay
      if (traces) await deps.forgetTraces?.(people, traces, { chats: false });
      await forgetImages([...inside, ...things, ...people].flatMap(entry => [entry.image, entry.refImage]));
      return true;
    },

    onLibraryAddLocation: fields => {
      const { library: next, location } = addLocation(library.get(), fields);
      library.set(next);
      return location;
    },
    onLibraryUpdateLocation: async ({ locationId, changes }) => {
      library.set(updateLocation(library.get(), locationId, changes));
      await syncOpenChat();
    },
    onLibraryDuplicateLocation: ({ locationId, folderId }) => {
      const { library: next, location } = duplicateLocation(library.get(), locationId, { folderId });
      library.set(next);
      return location;
    },
    onLibraryRemoveLocation: async ({ locationId }) => {
      const location = library.get().locations.find(item => item.id === locationId);
      if (!location) return false;
      const ok = await confirm('Удалить локацию', `«${location.name}» будет удалена из библиотеки. В открытом чате её находки останутся как обычная локация чата. Продолжить?`);
      if (!ok) return false;
      const keep = traitsOf(new Set([locationId]));
      library.set(removeLocation(library.get(), locationId));
      await syncOpenChat(keep);
      await forgetImages([location.image]);
      return true;
    },

    /**
     * Switch places (or, with kind 'items', things) on/off for the open chat.
     * `folderId` switches a whole folder (with subfolders).
     */
    onLibraryLink: async ({ libraryIds = [], folderId = '', on = true, kind = 'places', pick = {} }) => {
      const things = kind === 'items';
      let ids = [...libraryIds];
      if (folderId) {
        const folders = folderWithDescendants(library.get(), folderId);
        ids = entriesOf(kind).filter(entry => folders.has(entry.folderId)).map(entry => entry.id);
      }
      if (kind === 'characters') {
        // Cards are attached to characters of the chat; that is not a journal record, so the state is replaced as it is.
        if (!deps.replaceState) throw new Error('Карточки здесь подключить нельзя.');
        const before = getState();
        if (on) {
          const result = linkCards(before, library.get(), ids, pick);
          for (const skip of result.skipped) deps.notify?.(`Карточка «${skip.name}» не подключена: ${skip.why}`);
          for (const swap of result.replaced) deps.notify?.(`Карточка «${swap.by}» встала на место карточки «${swap.name}»: у героя «${swap.entityName}» одна карточка`);
          if (result.state !== before) await deps.replaceState(result.state);
          return result.linked.length;
        }
        const attached = new Set(cardLinks(before).keys());
        const after = unlinkCards(before, ids, library.get());
        if (after !== before) await deps.replaceState(after);
        return ids.filter(cardId => attached.has(cardId)).length;
      }
      const operations = things
        ? (on ? itemLinkOperations(getState(), library.get(), ids) : itemUnlinkOperations(getState(), ids))
        : (on ? linkOperations(getState(), library.get(), ids) : unlinkOperations(getState(), ids));
      if (operations.length) await commitOperations(operations);
      return operations.length;
    },

    /** Keep a place found in this chat: it goes into a folder of the library (a folder is required). */
    onLibrarySaveCard: async ({ locationId, folderId }) => {
      if (!folderId) throw new Error('Сначала выберите папку');
      const { draft, operations } = saveCardDraft(getState(), locationId);
      const { library: next, location } = addLocation(library.get(), { ...draft, folderId });
      library.set(next);
      await commitOperations(operations(location.id));
      return location;
    },

    onLibraryAddItem: fields => {
      const { library: next, item } = addLibraryItem(library.get(), fields);
      library.set(next);
      return item;
    },
    onLibraryUpdateItem: async ({ itemId, changes }) => {
      library.set(updateLibraryItem(library.get(), itemId, changes));
      await syncOpenChat();
    },
    onLibraryRemoveItem: async ({ itemId }) => {
      const item = (library.get().items ?? []).find(candidate => candidate.id === itemId);
      if (!item) return false;
      const ok = await confirm('Удалить вещь', `«${item.name}» будет удалена из библиотеки. В открытом чате она останется как обычная вещь чата. Продолжить?`);
      if (!ok) return false;
      const keepDescriptions = descriptionsOf(new Set([itemId]));
      library.set(removeLibraryItem(library.get(), itemId));
      await syncOpenChat(undefined, keepDescriptions);
      await forgetImages([item.image]);
      return true;
    },
    /** Keep a thing of this chat: it goes into a folder of the library. */
    onLibrarySaveItem: async ({ itemId, folderId }) => {
      if (!folderId) throw new Error('Сначала выберите папку');
      const { draft, operations } = saveItemDraft(getState(), itemId);
      const { library: next, item } = addLibraryItem(library.get(), { ...draft, folderId });
      library.set(next);
      await commitOperations(operations(item.id));
      return item;
    },

    /** A card of a character: new (the template's sections) in a folder, edited, copied, deleted. */
    /**
     * A card for a character of the chat, written right from the «Персонажи» page (someone temporary or specific): it goes into the folder
     * «Временные» of the library, already attached to that character. The card of the character, if there is one, is returned as it is.
     */
    onLibraryCardFromCharacter: async ({ entityId }) => {
      if (!deps.replaceState) throw new Error('Карточки здесь подключить нельзя.');
      const before = getState();
      const entity = before.entities?.[entityId];
      if (!entity) throw new Error('Персонаж не найден.');
      const had = [...cardLinks(before)].find(([, id]) => id === entityId)?.[0];
      if (had) return (library.get().characters ?? []).find(card => card.id === had) ?? null;
      const folderId = folderFor('', 'Временные');
      let card = null;
      for (let attempt = 0; attempt < 5 && !card; attempt += 1) {
        try { card = addLibraryCharacter(library.get(), { folderId, name: attempt ? `${entity.name} (${attempt + 1})` : entity.name, aliases: (entity.aliases ?? []).slice(0, 10), gender: before.ui?.genders?.[entityId] ?? '' }); }
        catch (error) { if (attempt === 4 || !/уже есть карточка/.test(error?.message ?? '')) throw error; }
      }
      library.set(card.library);
      const result = linkCards(before, library.get(), [card.character.id], { [card.character.id]: entityId });
      if (result.state !== before) await deps.replaceState(result.state);
      return card.character;
    },
    /** Take the English nicknames off all cards (after a question: it cannot be undone). → how many nicknames went. */
    onLibraryStripLatinAliases: async () => {
      const found = countLatinAliases(library.get());
      if (!found.aliases) { deps.notify?.('В кличках карточек нечего убирать'); return 0; }
      const ok = await deps.confirm?.('Почистить клички?', `В ${found.cards} карточках ${found.aliases} кличек будут убраны или исправлены: английские (Izana, Mikey…) уйдут, из остальных уберутся скобки с их содержимым, кавычки и лишние знаки по краям. Имена самих карточек и склонения останутся. Вернуть нельзя.`);
      if (!ok) return 0;
      const result = stripLatinAliases(library.get());
      library.set(result.library);
      await syncOpenChat();
      deps.notify?.(`Клички почищены: ${result.aliases} (карточек: ${result.cards})`);
      return result.aliases;
    },
    onLibraryAddCharacter: fields => {
      // An empty card (no name yet) gets «Новый персонаж», «Новый персонаж 2»…: the name is typed in the open card
      let named = String(fields?.name ?? '').trim() ? fields : { ...fields, name: freeCardName(fields?.folderId ?? '', PLACEHOLDERS.characters) };
      if (named !== fields && fields?.persona) named = { ...fields, name: freeCardName(fields?.folderId ?? '', 'Новая персона') };
      const { library: next, character } = addLibraryCharacter(library.get(), named);
      library.set(next);
      return character;
    },
    // The characters and personas of the worlds (core/world-cards.js): the cards stay in the library, only their world changes.
    // Folders for the characters of a world (core/world-folders.js): `world` = { id, name }.
    onWorldFolderAdd: ({ world, name }) => {
      const { library: next, folder } = addWorldFolder(library.get(), world, name);
      library.set(next);
      return folder;
    },
    onWorldFolderMove: ({ world, cardIds, folderId = '' }) => {
      const result = moveToWorldFolder(library.get(), world, cardIds, folderId);
      if (result.moved.length) library.set(result.library);
      return { moved: result.moved, skipped: result.skipped };
    },
    onWorldFolderRemove: ({ world, folderId }) => {
      const result = removeWorldFolder(library.get(), world, folderId);
      library.set(result.library);
      return { removed: result.removed, skipped: result.skipped };
    },
    onWorldCardMove: async ({ cardIds, worldId = '' }) => {
      library.set(moveToWorld(library.get(), cardIds, worldId));
      await syncOpenChat();
      await deps.worldsChanged?.();
    },
    /** Cards removed for good, with one question for all of them. → how many (0 = refused). */
    onWorldCardsRemove: ({ cardIds, auto = false, tavernGone = false }) => removeCards(cardIds, { auto, tavernGone }),
    onWorldCardClone: ({ cardId, worldIds }) => {
      const { library: next, cards } = cloneToWorlds(library.get(), cardId, worldIds);
      library.set(next);
      return cards.map(card => card.id);
    },
    onWorldPersonaActive: async ({ worldId, cardId = '' }) => {
      library.set(setWorldPersona(library.get(), worldId, cardId));
      await syncOpenChat();
      await deps.worldsChanged?.();
    },
    onLibraryUpdateCharacter: async ({ cardId, changes }) => {
      const before = (library.get().characters ?? []).find(card => card.id === cardId)?.links ?? [];
      const next = updateLibraryCharacter(library.get(), cardId, changes);
      library.set(changes?.links === undefined ? next : answerLinks(next, cardId, before));
      shareNames([cardId]);
      await syncOpenChat();
    },
    /**
     * Tie a card to an entry of the name library, so that its names are kept there once (nameId: the entry; '' = untie; '__new' = make
     * an entry from the card, or take the one with the same name). Several cards may share one entry (one character in different AUs).
     */
    onLibraryLinkName: ({ cardId, nameId }) => {
      if (!deps.names) throw new Error('Имена здесь подключить нельзя.');
      const card = (library.get().characters ?? []).find(candidate => candidate.id === cardId);
      if (!card) throw new RangeError('Такой карточки нет');
      let target = String(nameId ?? '');
      if (target === '__new') {
        deps.names.change(names => addName(names, { name: card.name, aliases: card.aliases }).library);
        target = deps.names.get().entries.find(entry => entry.name.toLocaleLowerCase('ru-RU') === card.name.toLocaleLowerCase('ru-RU'))?.id ?? '';
      } else if (target && !deps.names.get().entries.some(entry => entry.id === target)) throw new Error('Такой записи в «Именах» нет.');
      library.set(updateLibraryCharacter(library.get(), cardId, { nameId: target }));
      shareNames([cardId]);
      deps.notify?.(target ? `Карточка «${card.name}» связана с записью в «Именах»` : `Карточка «${card.name}» больше не связана с «Именами»`);
      return target;
    },
    onLibraryDuplicateCharacter: ({ cardId, folderId }) => {
      const { library: next, character } = duplicateLibraryCharacter(library.get(), cardId, { folderId });
      library.set(next);
      return character;
    },
    /** The anketas found in a picked folder, to choose from: [{ path (of the file), name, folder, sections, exists }]. exists = the library has this note's card already. */
    onLibraryPreviewNotes: ({ files, persona = false, kind = 'characters' }) => {
      const lower = value => String(value).toLocaleLowerCase('ru-RU');
      // Places and things: every note is one entry; «уже есть» = the same name already stands in the library.
      if (kind !== 'characters') {
        const known = new Set(entriesOf(kind).map(entry => lower(entry.name)));
        return (files ?? []).map(file => ({ file, drafts: kind === 'places' ? draftsFromMarkdownNote(file.path, file.text) : [draftFromMarkdown(file.path, file.text)].filter(Boolean) })).filter(item => item.drafts.length).map(({ file, drafts }) => ({
          path: file.path, name: drafts[0].name, folder: drafts[0].folderPath.join(' › '), sections: drafts.length - 1, size: drafts.reduce((sum, draft) => sum + draft.description.length, 0), exists: known.has(lower(drafts[0].name)),
        }));
      }
      const have = scoped(persona);
      return (files ?? []).map(file => ({ file, draft: (persona ? draftFromPersonaNote : draftFromQuestionnaire)(file.path, file.text) })).filter(item => item.draft).map(({ file, draft }) => ({
        path: file.path, name: draft.name, folder: draft.folderPath.join(' › '), sections: draft.sections.length,
        exists: have.some(card => (card.source && lower(card.source.path) === lower(draft.source.path)) || lower(card.name) === lower(draft.name)),
      }));
    },
    /** Compare the cards that came from notes with the notes read now (files: [{ path, text }]): the changed ones are marked. */
    onLibraryCheckNotes: ({ files, persona = false }) => {
      const result = checkCardSources({ ...library.get(), characters: scoped(persona) }, notesOf(files, persona));
      const marked = new Map(result.library.characters.map(card => [card.id, card]));
      library.set({ ...library.get(), characters: (library.get().characters ?? []).map(card => marked.get(card.id) ?? card) });
      return { changed: result.changed, same: result.same, missing: result.missing };
    },
    /** Load cards again from their notes, in Russian as written; cardIds = which ones (empty: all that are marked changed). */
    onLibraryRefreshCards: async ({ files, cardIds, persona = false }) => {
      const noteOf = noteFinder(notesOf(files, persona));
      const wanted = cardIds?.length ? new Set(cardIds) : null;
      let next = library.get();
      const updated = [];
      const skipped = [];
      for (const card of scoped(persona)) {
        if (!card.source || (wanted ? !wanted.has(card.id) : !card.source.stale)) continue;
        const draft = noteOf(card);
        if (!draft) { skipped.push(card.name); continue; }
        next = refreshLibraryCharacter(next, card.id, draft);
        updated.push(card.id);
      }
      if (updated.length) { library.set(next); shareNames(updated); await syncOpenChat(); }
      deps.notify?.(`Карточки из заметок: обновлено ${updated.length}${skipped.length ? `, заметки не найдены: ${skipped.length}` : ''}`);
      return { updated, skipped };
    },
    /** A card into English, section by section; the card then holds the translation (the Russian stays in the note). */
    onLibraryTranslateCard: async ({ cardId, onProgress }) => {
      if (!deps.translateSections) throw new Error('Перевод здесь не подключён.');
      const card = (library.get().characters ?? []).find(candidate => candidate.id === cardId);
      if (!card) throw new RangeError('Такой карточки нет');
      if (cardIsEnglish(card)) throw new Error('Карточка уже на английском. Чтобы получить новый перевод, сначала загрузите русский текст («Обновить из Obsidian»).');
      // The records about a persona are text too: they go with the sections (their ids are told apart by a prefix).
      const about = { name: card.name, gender: card.gender };
      const sent = [
        ...card.sections.map(section => ({ id: section.id, title: section.title, text: section.text, about })),
        ...looksParts(card).map(part => ({ ...part, about })),
        ...(card.records ?? []).map((record, index) => ({ id: `record:${record.id}`, title: `Запись ${index + 1}`, text: record.text, about })),
      ];
      const translated = new Map((await deps.translateSections(sent, onProgress)).map(item => [item.id, item.text]));
      const now = (library.get().characters ?? []).find(candidate => candidate.id === cardId);
      if (!now || now.sections.some(section => sent.find(item => item.id === section.id)?.text !== section.text)
        || looksParts(now).some(part => sent.find(item => item.id === part.id)?.text !== part.text)
        || (now.records ?? []).some(record => sent.find(item => item.id === `record:${record.id}`)?.text !== record.text)) throw new Error('Карточка изменилась во время перевода — запустите перевод ещё раз.');
      library.set(updateLibraryCharacter(library.get(), cardId, {
        sections: now.sections.map(section => withRussianKept(section, translated)),
        ...(now.records?.length ? { records: now.records.map(record => ({ ...record, text: translated.get(`record:${record.id}`) ?? record.text })) } : {}),
        ...(now.looks ? { looks: withLooksTexts(now.looks, translated) } : {}),
        lang: 'en',
      }));
      await syncOpenChat();
      deps.notify?.(`Карточка «${card.name}» переведена на английский`);
      return { translated: translated.size };
    },
    /**
     * Some sections of a card into English, WHATEVER language the card is in: a section added to a translated card stays Russian until this.
     * `sectionIds` = which ones; none = every section still written in Russian. The other sections are left as they are.
     * The card is marked English when no Russian section is left.
     */
    onLibraryTranslateSections: async ({ cardId, sectionIds = null, recordTexts = null, onProgress }) => {
      if (!deps.translateSections) throw new Error('Перевод здесь не подключён.');
      const card = (library.get().characters ?? []).find(candidate => candidate.id === cardId);
      if (!card) throw new RangeError('Такой карточки нет');
      const wanted = sectionIds ? new Set(sectionIds) : null;
      // The records about a persona are written separately from the sections: a record added to a translated card stays Russian until this.
      // `recordTexts` = which records (by their text, the id of a fresh one is not known to the editor); none and no sections named = every Russian record.
      const flat = text => String(text ?? '').replace(/\s+/g, ' ').trim();
      const onlyRecords = Array.isArray(recordTexts) && !wanted;
      const pickedRecords = Array.isArray(recordTexts) ? new Set(recordTexts.map(flat)) : null;
      const records = (card.records ?? []).filter(record => (pickedRecords ? pickedRecords.has(flat(record.text)) && record.text.trim() : textIsRussian(record.text)));
      const about = { name: card.name, gender: card.gender };
      const sent = [
        ...(onlyRecords ? [] : (wanted ? [
          ...card.sections.filter(section => wanted.has(section.id) && section.text.trim()),
          // «Внешность» holds the other two looks as well
          ...(card.sections.some(section => wanted.has(section.id) && section.kind === 'visual') ? looksParts(card).filter(part => textIsRussian(part.text)) : []),
        ] : cardRussianSections(card))
          .map(section => ({ id: section.id, title: section.title, text: section.text, about }))),
        ...(wanted ? [] : records.map((record, index) => ({ id: `record:${record.id}`, title: `Запись ${index + 1}`, text: record.text, about }))),
      ];
      if (!sent.length) throw new Error(onlyRecords || wanted ? 'Здесь нечего переводить: текст пустой.' : 'Русских разделов нет: всё уже на английском.');
      const translated = new Map((await deps.translateSections(sent, onProgress)).map(item => [item.id, item.text]));
      const now = (library.get().characters ?? []).find(candidate => candidate.id === cardId);
      if (!now || now.sections.some(section => sent.some(item => item.id === section.id && item.text !== section.text))
        || looksParts(now).some(part => sent.some(item => item.id === part.id && item.text !== part.text))
        || (now.records ?? []).some(record => sent.some(item => item.id === `record:${record.id}` && item.text !== record.text))) throw new Error('Раздел изменился во время перевода — запустите перевод ещё раз.');
      const sections = now.sections.map(section => withRussianKept(section, translated));
      const looks = now.looks ? withLooksTexts(now.looks, translated) : null;
      library.set(updateLibraryCharacter(library.get(), cardId, {
        sections,
        ...(looks ? { looks } : {}),
        ...(now.records?.length ? { records: now.records.map(record => ({ ...record, text: translated.get(`record:${record.id}`) ?? record.text })) } : {}),
        ...(cardRussianSections({ sections, looks }).length ? {} : { lang: 'en' }),
      }));
      await syncOpenChat();
      deps.notify?.(`«${card.name}»: переведено разделов ${translated.size}`);
      return { translated: translated.size };
    },
    /**
     * Several cards into English, one after another; one that fails does not stop the rest. A card that is English but has Russian sections gets just those.
     * `ask: false` = the caller has asked already (the world's «Перевести весь мир»): no question, the failed come back in `failed` instead of an
     * error, and `shouldStop()` is heard between the cards.
     */
    onLibraryTranslateCards: async ({ cardIds, onProgress, ask = true, shouldStop = null }) => {
      const cards = (library.get().characters ?? []).filter(card => cardIds?.includes(card.id) && (!cardIsEnglish(card) || cardRussianSections(card).length));
      if (!cards.length) return { done: [], failed: [] };
      const sections = cards.reduce((sum, card) => sum + card.sections.filter(section => section.text.trim()).length, 0);
      if (ask && !await confirm('Перевод карточек', `Перевести на английский карточек: ${cards.length}. Это около ${sections} запросов к модели, по одному на раздел; русский текст в карточках заменится переводом (оригиналы в Obsidian останутся). Продолжить?`)) return { done: [], failed: [] };
      const done = [];
      const failed = [];
      for (const [index, card] of cards.entries()) {
        if (shouldStop?.()) return { done, failed, stopped: true };
        onProgress?.(`Перевожу «${card.name}» (${index + 1} из ${cards.length})…`);
        const step = (at, total, title) => onProgress?.(`Перевожу «${card.name}» (${index + 1} из ${cards.length}): ${title}, ${at + 1} из ${total}…`);
        try { await (cardIsEnglish(card) ? callbacks.onLibraryTranslateSections({ cardId: card.id, onProgress: step }) : callbacks.onLibraryTranslateCard({ cardId: card.id, onProgress: step })); done.push(card.id); }
        catch (error) { failed.push({ id: card.id, name: card.name, why: error?.message ?? String(error) }); deps.log?.('warn', `Карточка «${card.name}» не переведена`, error); }
      }
      if (failed.length && ask) throw new Error(`Переведено: ${done.length}. Не удалось:${failed.map(item => `${item.name} (${item.why})`).join('; ')}`);
      return { done, failed };
    },
    /** Places, things or cards (kind) into another folder; the ones whose name is taken there stay and are reported. */
    onLibraryMoveEntries: ({ kind = 'places', ids, folderId }) => {
      const result = moveLibraryEntries(library.get(), kind, ids, folderId);
      if (result.moved.length) library.set(result.library);
      deps.notify?.(`${LABELS[kind]}: перенесено ${result.moved.length}${result.skipped.length ? `, осталось на месте: ${result.skipped.length} (имя уже занято в той папке)` : ''}`);
      return { moved: result.moved, skipped: result.skipped };
    },
    /** Several places, things or cards at once, after one question. → how many were deleted. */
    onLibraryRemoveEntries: async ({ kind = 'places', ids }) => {
      if (kind === 'characters') return callbacks.onLibraryRemoveCards({ cardIds: ids });
      const wanted = new Set(ids ?? []);
      const doomed = entriesOf(kind).filter(entry => wanted.has(entry.id));
      if (!doomed.length) return 0;
      const names = doomed.slice(0, 8).map(entry => `«${entry.name}»`).join(', ');
      const what = kind === 'items' ? 'вещей' : 'локаций';
      if (!await confirm(kind === 'items' ? 'Удалить вещи' : 'Удалить локации', `Будет удалено ${what}: ${doomed.length} (${names}${doomed.length > 8 ? ' и другие' : ''}). В открытом чате они останутся как обычные, уже без связи с библиотекой. Продолжить?`)) return 0;
      let next = library.get();
      if (kind === 'items') {
        const keepDescriptions = descriptionsOf(wanted);
        for (const entry of doomed) next = removeLibraryItem(next, entry.id);
        library.set(next);
        await syncOpenChat(undefined, keepDescriptions);
      } else {
        const keep = traitsOf(wanted);
        for (const entry of doomed) next = removeLocation(next, entry.id);
        library.set(next);
        await syncOpenChat(keep);
      }
      await forgetImages(doomed.flatMap(entry => [entry.image, entry.refImage]));
      return doomed.length;
    },
    /** One place or thing into English; a place takes its parts (rooms) with it, each one by itself. */
    onLibraryTranslateEntry: async ({ kind = 'places', id, onProgress }) => {
      const ids = withParts(kind, [id]);
      if (ids.length === 1) {
        onProgress?.('Перевожу описание и черты…');
        await translateEntry(kind, id);
        deps.notify?.('Переведено на английский');
        return true;
      }
      const result = await translateMany(kind, ids, `Переведено будет ${ids.length}: само место и его подлокации`, onProgress);
      return result.done.length > 0;
    },
    /** Several at once (cards go the card way; places bring their parts); one that fails does not stop the rest. */
    onLibraryTranslateEntries: async ({ kind = 'places', ids, onProgress }) => {
      if (kind === 'characters') return callbacks.onLibraryTranslateCards({ cardIds: ids, onProgress });
      return translateMany(kind, withParts(kind, ids ?? []), '', onProgress);
    },
    /**
     * «Check the entries and translate what is not translated»: looks over the whole shelf (cards: the persona ones or the others, as the
     * page shows them), tells how many are English already, and sends the rest to the same translation as the «Перевести» buttons
     * (one question first; a failed one does not stop the rest). Nothing is left to translate: it says so and asks nothing.
     */
    onLibraryTranslateMissing: async ({ kind = 'places', persona = false, folderId = '', onProgress } = {}) => {
      // With a folder open only that folder (and the folders inside it) is looked over; with none, the whole shelf.
      const inFolder = folderId ? folderWithDescendants(library.get(), folderId) : null;
      const shelf = kind === 'characters'
        ? (library.get().characters ?? []).filter(card => Boolean(card.persona) === Boolean(persona))
        : entriesOf(kind);
      const mine = inFolder ? shelf.filter(entry => inFolder.has(entry.folderId)) : shelf;
      const hasText = kind === 'characters'
        ? entry => entry.sections.some(section => section.text.trim()) || (entry.records ?? []).length > 0
        : entry => Boolean(entry.description.trim() || (entry.traits ?? []).length);
      const filled = mine.filter(hasText);
      const missing = filled.filter(entry => kind === 'characters' ? (!cardIsEnglish(entry) || cardRussianSections(entry).length > 0) : entry.lang !== 'en');
      const empty = mine.length - filled.length;
      const summary = `${inFolder ? 'В этой папке проверено' : 'Проверено'} записей: ${mine.length}. На английском: ${filled.length - missing.length}${missing.length ? `, ещё не переведено: ${missing.length}` : ''}${empty ? `, пустых (нечего переводить): ${empty}` : ''}.`;
      if (!missing.length) {
        deps.notify?.(`${summary} Переводить нечего.`);
        return { checked: mine.length, done: [], failed: [] };
      }
      const ids = missing.map(entry => entry.id);
      const result = kind === 'characters'
        ? await callbacks.onLibraryTranslateCards({ cardIds: ids, onProgress })
        : await translateMany(kind, withParts(kind, ids), summary.replace(/\.$/, ''), onProgress);
      return { checked: mine.length, ...result };
    },
    /** Several cards into another folder; the ones whose name is taken there stay and are reported. */
    onLibraryMoveCards: ({ cardIds, folderId }) => {
      const result = moveLibraryCharacters(library.get(), cardIds, folderId);
      if (result.moved.length) library.set(result.library);
      deps.notify?.(`Карточек перенесено: ${result.moved.length}${result.skipped.length ? `, осталось на месте: ${result.skipped.length} (имя уже занято в той папке)` : ''}`);
      return { moved: result.moved, skipped: result.skipped };
    },
    /** Several cards at once, after one question. */
    onLibraryRemoveCards: async ({ cardIds }) => {
      const wanted = new Set(cardIds ?? []);
      const doomed = (library.get().characters ?? []).filter(card => wanted.has(card.id));
      if (!doomed.length) return 0;
      const names = doomed.slice(0, 8).map(card => `«${card.name}»`).join(', ');
      if (!await confirm('Удалить карточки', `Будет удалено карточек: ${doomed.length} (${names}${doomed.length > 8 ? ' и другие' : ''}). Персонажи в открытом чате останутся, но без карточек. Продолжить?`)) return 0;
      let next = library.get();
      for (const card of doomed) next = removeLibraryCharacter(next, card.id);
      library.set(next);
      await syncOpenChat();
      await forgetImages(doomed.map(card => card.image));
      return doomed.length;
    },
    onLibraryRemoveCharacter: async ({ cardId }) => (await removeCards([cardId])) > 0,

    /**
     * Pictures of the folder «Гардероб/Вещи» become things of the library: the folder «Вещи» (and a folder per subfolder of it) is made
     * when missing, the thing's name is the file's name when it is a name. The picture stays where it lies. files: [{ path, public }].
     * Returns { added, described, failed, undescribed }.
     */
    onLibraryImportThings: async ({ files = [], describe: describeNow = false, onProgress = () => {} } = {}) => {
      const result = { added: 0, described: 0, failed: 0, undescribed: 0 };
      const folderNamed = (name, parentId) => {
        let found = library.get().folders.find(folder => !folder.persona && folder.name === name && (folder.parentId ?? '') === parentId);
        if (!found) {
          const added = addFolder(library.get(), { name, parentId });
          library.set(added.library);
          found = library.get().folders.find(folder => folder.id === added.folder.id) ?? added.folder;
        }
        return found.id;
      };
      const made = [];
      for (const [index, file] of files.entries()) {
        try {
          const parts = String(file.path).split('/').filter(Boolean);
          parts.shift(); // «Вещи»
          const fileName = parts.pop() ?? '';
          const root = folderNamed('Вещи', '');
          const folderId = parts[0] ? folderNamed(parts[0], root) : root;
          const added = addLibraryItem(library.get(), { folderId, name: nameFromFile(fileName) || PLACEHOLDERS.items, image: file.public });
          library.set(added.library);
          made.push({ id: added.item.id, path: file.path });
          result.added += 1;
        } catch (error) {
          result.failed += 1;
          deps.log?.('warn', `Картинка из папки не стала вещью: ${file.path}`, error);
        }
        try { onProgress(index + 1, files.length, 'add'); } catch { /* the page may be gone */ }
      }
      if (describeNow) {
        for (const [index, item] of made.entries()) {
          try { onProgress(index + 1, made.length, 'describe'); } catch { /* the page may be gone */ }
          try { await describe('items', item.id); result.described += 1; }
          catch (error) { result.undescribed += 1; deps.log?.('warn', `Вещь из папки создана, но не описалась: ${item.path}`, error); }
        }
      }
      return result;
    },

    /** A new place, thing or card from a picture, in `folderId`; `describe`: ask the model right away. */
    onLibraryAddFromImage: async ({ kind = 'places', folderId, imageDataUrl, describe: describeNow = false }) => {
      if (!folderId) throw new Error('Сначала откройте папку.');
      const image = await deps.upload(imageDataUrl, uniqueId(IDS[kind] ?? 'place'), kind);
      let entry;
      try {
        const fields = { folderId, name: kind === 'characters' ? freeCardName(folderId, PLACEHOLDERS[kind]) : PLACEHOLDERS[kind], image };
        const result = kind === 'characters' ? addLibraryCharacter(library.get(), fields) : kind === 'items' ? addLibraryItem(library.get(), fields) : addLocation(library.get(), fields);
        library.set(result.library);
        entry = result.character ?? result.item ?? result.location;
      } catch (error) {
        await forgetImages([image]);
        throw error;
      }
      if (describeNow && kind !== 'characters') {
        try { return await describe(kind, entry.id); }
        catch (error) { throw new Error(`Добавлено, но описать картинку не вышло: ${error.message}`); }
      }
      return entry;
    },
    /**
     * Pictures dropped into the folder «Библиотека/<Места|Вещи>/<папки>» become places and things. The picture stays where it
     * lies: the entry points at that file. The folders under the shelf are the library's folders (made when missing). Entries are
     * made first, all of them; describing comes after, one by one, and a failure never stops the rest.
     * deps.inbox: { list() → [{ path, public }] }; onProgress(done, total, stage).
     * Returns { added, described, failed, undescribed, skipped: [{ path, problem }] } or null when declined.
     */
    onLibraryImportInbox: async ({ describe: describeNow = false, onProgress = () => {} } = {}) => {
      if (!deps.inbox) throw new Error('Папка для картинок не подключена.');
      const files = newLibraryFiles(await deps.inbox.list(), library.get());
      if (!files.length) throw new Error('В папке «Библиотека» нет новых картинок.');
      const placed = files.map(file => ({ ...file, place: placeFromLibraryPath(file.path) }));
      const skipped = placed.filter(file => file.place.problem).map(file => ({ path: file.path, problem: file.place.problem }));
      const todo = placed.filter(file => !file.place.problem);
      if (!todo.length) return { added: 0, described: 0, failed: 0, undescribed: 0, skipped };
      const ok = await confirm('Забрать картинки из папки',
        `Новых записей: ${todo.length}. Картинки останутся в своих папках, записи будут показывать их оттуда; нужных папок в библиотеке я заведу сам.${describeNow ? ` Модель опишет каждую (${todo.length} запросов, по одному).` : ''} Продолжить?`);
      if (!ok) return null;
      const result = { added: 0, described: 0, failed: 0, undescribed: 0, skipped };
      const made = [];
      let working = library.get();
      for (const [index, file] of todo.entries()) {
        try {
          const added = addFromTreePicture(working, file.place, file.public, PLACEHOLDERS[file.place.kind]);
          working = added.library;
          made.push({ kind: file.place.kind, id: added.entry.id, path: file.path });
          result.added += 1;
        } catch (error) {
          result.failed += 1;
          deps.log?.('warn', `Картинка из папки не стала записью: ${file.path}`, error);
        }
        try { onProgress(index + 1, todo.length, 'add'); } catch { /* the page may be gone */ }
      }
      if (made.length) library.set(working);
      if (describeNow) {
        for (const [index, item] of made.entries()) {
          try { onProgress(index + 1, made.length, 'describe'); } catch { /* the page may be gone */ }
          try { await describe(item.kind, item.id); result.described += 1; }
          catch (error) { result.undescribed += 1; deps.log?.('warn', `Запись из папки создана, но не описалась: ${item.path}`, error); }
        }
      }
      return result;
    },
    onLibrarySetImage: async ({ kind = 'places', id, imageDataUrl }) => {
      const old = entryOf(kind, id).image ?? '';
      const image = await deps.upload(imageDataUrl, uniqueId(IDS[kind] ?? 'place'), kind);
      const entry = await change(kind, id, { image });
      await forgetImages([old]);
      // A persona's card: her picture is also her avatar in SillyTavern (the chat, its own lists), so it goes there too.
      if (kind === 'characters' && entry?.persona && entry.avatar && deps.setPersonaAvatar) {
        try { await deps.setPersonaAvatar(entry.avatar, imageDataUrl); }
        catch (error) { deps.log?.('warn', `Картинка карточки «${entry.name}» не стала аватаром персоны в таверне`, error); }
      }
      return entry;
    },
    /** The full-length reference of a character card (or a persona's): kept beside the card, shown in its window, not sent to the model. */
    onLibrarySetRefImage: async ({ id, imageDataUrl }) => {
      const old = entryOf('characters', id).refImage ?? '';
      const refImage = await deps.upload(imageDataUrl, uniqueId('ref'), 'characters');
      const entry = await change('characters', id, { refImage });
      await forgetImages([old]);
      return entry;
    },
    onLibraryRemoveRefImage: async ({ id }) => {
      const old = entryOf('characters', id).refImage ?? '';
      const entry = await change('characters', id, { refImage: '' });
      await forgetImages([old]);
      return entry;
    },
    onLibraryRemoveImage: async ({ kind = 'places', id }) => {
      const old = entryOf(kind, id).image ?? '';
      const entry = await change(kind, id, { image: '' });
      await forgetImages([old]);
      // The picture of a persona's card is also her avatar in SillyTavern: removing it there too, else the old face stays in the chat and the lists.
      if (kind === 'characters' && entry?.persona && entry.avatar && deps.setPersonaAvatar) {
        try { await deps.setPersonaAvatar(entry.avatar, ''); }
        catch (error) { deps.log?.('warn', `Аватар персоны «${entry.name}» в таверне не сбросился`, error); }
      }
      return entry;
    },
    onLibraryDescribe: ({ kind = 'places', id }) => describe(kind, id),
    /**
     * The looks (and, on request, the voice) of a persona card from a picture: `picture` (a data: URL) when one was picked, else the card's
     * own, else her picture in SillyTavern. Only the text comes back: the card changes when the user puts it into a section.
     */
    /** The same for a card of any character (not only a persona's): the one entry point of the picture step of «Написать разделы». */
    onCardDescribe: payload => callbacks.onPersonaDescribe(payload),
    onPersonaDescribe: async ({ cardId, picture = '', useRef = false, wishes = '', voice = false, voiceWishes = '' }) => {
      const card = (library.get().characters ?? []).find(item => item.id === cardId);
      if (!card) throw new Error('Такой карточки нет.');
      if (!deps.ask) throw new Error('Модель для картинок не настроена.');
      let source = picture ? (deps.prepareImage ? await deps.prepareImage(picture) : picture)
        : useRef && card.refImage ? await deps.imageForModel(card.refImage)
        : card.image ? await deps.imageForModel(card.image) : card.avatar && deps.avatarForModel ? await deps.avatarForModel(card.avatar) : '';
      if (!source) throw new Error('У карточки нет картинки: добавьте её слева от имени.');
      // A light JPEG, as in the Pudrenitsa window: a big PNG of a portrait can be too heavy for a gateway.
      if (deps.lightImage) source = await deps.lightImage(source);
      let reply;
      try { reply = await deps.ask(source, personaLookPrompt({ wishes, voice, voiceWishes, name: card.name, gender: card.gender }), { maxTokens: 12000, timeoutMs: 420_000, persona: true }); }
      catch (error) { deps.log?.('error', `Описание персоны «${card.name}» по картинке не получилось`, error); throw error; }
      const answer = parsePersonaLook(reply, { voice });
      if (!answer.looks) throw new Error('Модель ничего не описала. Видит ли она картинки? Если она думает долго, проверьте лимит в «Настройки → Модели и API → Картинки».');
      return { looks: answer.looks, voice: voice ? answer.voice : '' };
    },

    onLibraryExport: ({ folderId = '' } = {}) => JSON.stringify(exportLibrary(library.get(), folderId), null, 2),
    onLibraryImportJson: ({ text, folderId = '' }) => {
      let data;
      try { data = JSON.parse(String(text ?? '')); }
      catch { throw new Error('Файл не читается как JSON'); }
      const result = importLibrary(library.get(), data, folderId);
      library.set(result.library);
      deps.notify?.(`Импорт библиотеки: ${summary(result)}`);
      return result;
    },

    /** files: [{ path: webkitRelativePath, text }] from a picked folder; subfolders become folders. */
    onLibraryImportMarkdown: ({ files, folderId, kind = 'places', persona = false }) => {
      // No folder open: a folder named after the picked folder of notes.
      const drafts = kind === 'characters' ? notesOf(files, persona) : draftsFromMarkdownFiles(files, { split: kind !== 'characters', longerThan: kind === 'items' ? LIBRARY_LIMITS.itemDescription : 0 });
      if (!drafts.length) throw new Error(kind === 'characters' ? (persona ? 'В выбранной папке нет заметок персон: нужны .md с именем в первой строке, абзацем внешности и абзацем голоса.' : 'В выбранной папке нет анкет: нужны заметки .md с разделами «### …».') : 'В выбранной папке нет заметок .md.');
      // The persona cards with no folder open go to their own place, not into a folder named after the notes.
      const result = addDraftsOf(kind, drafts, persona && !folderId ? '' : folderFor(folderId, String(files?.[0]?.path ?? '').split(/[\\/]/)[0]));
      library.set(result.library);
      deps.notify?.(`${LABELS[kind]} из заметок: ${summary(result)}`);
      return result;
    },
  };
  return callbacks;
}

/** Operations that bring a just-opened chat in line with the library (names, geography, removed entries). */
export function syncChat(state, store) {
  return [...syncOperations(state, store.get()), ...syncItemOperations(state, store.get())];
}

/** The same for the cards attached to a just-opened chat: the state itself, or the very same state when nothing changed. */
export function syncChatCards(state, store) {
  return syncCardLinks(state, store.get());
}
