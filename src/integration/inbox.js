/**
 * «Входящие от ИИ»: notes an AI has put into the file `zakulisie-inbox.md` of the user files (tools/zk.mjs writes it) → the encyclopedia and
 * the library of characters. Only the extension writes the encyclopedia, so an open tavern never overwrites what the AI has written.
 *
 * A block of the file: `=== ФАЙЛ: <мир>/<Энциклопедия|Персонажи|Персоны|Паспорт|Календарь>/<название>.md ===` and the note.
 * A calendar goes into the library of calendars (settings.calendarSystems, passed in and given back as `calendars`) and becomes the
 * calendar of its world when the world has none yet.
 * A new card is added at once (a world that is not there yet is made); a change of a card that is there waits for the person's word.
 *
 * Pure: no DOM, no SillyTavern. The file itself is read and rewritten by exchange.js.
 */
import { cardByName } from './card-bonds.js';
import { addWorld, archiveEntries, updateWorld } from '../core/worlds.js';
import { moveToWorld } from '../core/world-cards.js';
import { addLibraryCharacter, cleanCardAliases, updateLibraryCharacter } from '../core/location-library.js';
import { bodyFields } from '../core/intim.js';
import { isRequiredSection, sectionsFromParts } from '../core/character-cards.js';
import { applySync, compareNotes } from './worlds-sync.js';
import { draftFromPersonaNote, draftFromQuestionnaire } from './character-import.js';
import { parseNote } from './worlds-import.js';
import { readFrontMatter } from './location-import.js';
import { applyPassportChange, isPassportNote, readPassportNote, takePassport } from './passport-note.js';
import { openQueue } from '../core/world-passport.js';
import { READY_SYSTEMS } from '../core/calendar-system.js';
import { NAME_CASES, wordsFor } from '../core/name-library.js';
import { birthdayWords, calendarSummary, genderOf, isCalendarNote, readBirthday, readCalendarNote, sameCalendar } from './calendar-note.js';

export const INBOX_FILE = 'zakulisie-inbox.md';
export const INBOX_PARTS = Object.freeze({ cards: 'Энциклопедия', characters: 'Персонажи', personas: 'Персоны', passport: 'Паспорт', calendar: 'Календарь' });

/** The calendar a world tells its days in: null = the earthly one (or none chosen), undefined = chosen but gone from the library. */
function worldSystem(world, systems) {
  const id = world?.calendarId;
  if (!id || id === 'earth') return null;
  return [...READY_SYSTEMS, ...systems].find(item => item.id === id);
}

/** «пол» and «день_рождения» of a questionnaire → { gender?, birthday?, birthCalendar? }; what cannot be read is told in `problems`. */
function personOf(draft, world, systems, path, problems) {
  const out = {};
  if (draft.genderText) {
    const gender = genderOf(draft.genderText);
    if (gender) out.gender = gender; else problems.push({ path, reason: `пол «${draft.genderText}» не понят (нужно «м» или «ж»): поле пропущено` });
  }
  if (draft.birthdayText) {
    const system = worldSystem(world, systems);
    if (system === undefined) problems.push({ path, reason: 'календаря мира нет в библиотеке: день рождения пропущен' });
    else {
      const birthday = readBirthday(draft.birthdayText, system);
      if (birthday) Object.assign(out, { birthday, birthCalendar: system?.id ?? '', birthdayShown: birthdayWords(birthday, system) });
      else problems.push({ path, reason: `день рождения «${draft.birthdayText}» не день календаря ${system ? `«${system.name}»` : 'земного'}: поле пропущено` });
    }
  }
  if (draft.bodyText) {
    const body = bodyFields(draft.bodyText);
    for (const [key, word] of [['age', 'возраст'], ['height', 'рост'], ['weight', 'вес']]) {
      if (draft.bodyText[key] && !body[key]) problems.push({ path, reason: `${word} «${draft.bodyText[key]}» не число (рост в сантиметрах, вес в килограммах): поле пропущено` });
    }
    if (Object.keys(body).length) out.body = body;
  }
  if (draft.formsText?.length) out.words = readForms(draft.formsText, path, problems);
  return out;
}

/** «Катара: Катары, Катаре, Катару, Катарой, Катаре» / «Твинклтоуз: не склоняется» → [{ word, same, gen… }]; a bad line is told and skipped. */
function readForms(lines, path, problems) {
  const words = [];
  for (const line of lines) {
    const at = line.indexOf(':');
    const word = at > 0 ? line.slice(0, at).trim() : '';
    const rest = at > 0 ? line.slice(at + 1).trim() : '';
    if (word && /^(не склоняется|несклоняемое|=|-|—)$/i.test(rest)) { words.push({ word, same: true, ...Object.fromEntries(NAME_CASES.map(([key]) => [key, ''])) }); continue; }
    const forms = rest.split(',').map(form => form.trim());
    if (!word || forms.length !== NAME_CASES.length || forms.some(form => !form)) {
      problems.push({ path, reason: `склонение «${line}» не понято (нужно «слово: род., дат., вин., тв., пр.» или «слово: не склоняется»): строка пропущена` });
      continue;
    }
    words.push({ word, same: false, ...Object.fromEntries(NAME_CASES.map(([key], index) => [key, forms[index]])) });
  }
  return words;
}

/** The sent forms of the words this card has (its name and nicknames); the others are told in `problems`. */
function formsFor(words, name, aliases, path, problems) {
  const own = new Map(wordsFor(name, aliases).map(word => [norm(word), word]));
  return (words ?? []).flatMap(item => {
    const word = own.get(norm(item.word));
    if (word) return [{ ...item, word }];
    problems.push({ path, reason: `«${item.word}» нет среди имени и других обращений карточки: склонение пропущено` });
    return [];
  });
}

const formsLine = item => `${item.word}: ${item.same ? 'не склоняется' : NAME_CASES.map(([key]) => item[key] || '?').join(', ')}`;
const sameForms = (a, b) => Boolean(a) && Boolean(b) && Boolean(a.same) === Boolean(b.same) && NAME_CASES.every(([key]) => (a[key] ?? '') === (b[key] ?? ''));

/** The record of «Народы и расы» of a world by a name or another name of it, '' when there is none. */
function raceIdOf(data, worldId, name) {
  const wanted = norm(name);
  if (!wanted) return '';
  return data.entries.find(entry => entry.worldId === worldId && (entry.type === 'race' || entry.type === 'folk') && [entry.name, ...entry.aliases].some(item => norm(item) === wanted))?.id ?? '';
}

/** A member written by a plain name that is a card of the world (an owner of a companion, a member of a clan) is tied to that card. */
function tieMembers(data, library, worldId) {
  const cards = new Map();
  for (const card of library.characters ?? []) if (card.worldId === worldId) for (const name of [card.name, ...(card.aliases ?? [])]) if (!cards.has(norm(name))) cards.set(norm(name), card.id);
  const mine = new Set(data.entries.filter(entry => entry.worldId === worldId).map(entry => entry.id));
  let changed = false;
  const members = data.members.map(member => {
    const cardId = mine.has(member.clanId) && !member.cardId ? cards.get(norm(member.name)) : '';
    if (!cardId || data.members.some(other => other.clanId === member.clanId && other.cardId === cardId)) return member;
    changed = true;
    const { name: _name, ...rest } = member;
    return { ...rest, cardId };
  });
  return changed ? { ...data, members } : data;
}

/** What waits in the queue of a world and has been made by now leaves it. */
function pruneQueue(data, library, worldId) {
  const world = data.worlds.find(item => item.id === worldId);
  if (!world?.passport?.queue?.length) return data;
  const names = [...data.entries.filter(entry => entry.worldId === worldId).map(entry => entry.name), ...(library.characters ?? []).filter(card => card.worldId === worldId).map(card => card.name)];
  const queue = openQueue(world.passport, names);
  return queue.length === world.passport.queue.length ? data : updateWorld(data, worldId, { passport: { ...world.passport, queue } }).data;
}

const norm = value => String(value ?? '').toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();

/** A note that asks to put its record or card away into the Archive: `в_архив: да`. Nothing else of such a note is read. */
const YES = /^(да|yes|true|1|\+)$/;
const wantsArchive = text => { const data = readFrontMatter(text).data; return YES.test(norm([].concat(data['в_архив'] ?? data['архив'] ?? [])[0])); };
/** The name a note stands for: its `название` / `title`, else the file name. */
const noteName = file => { const data = readFrontMatter(file.text).data; return String([].concat(data['название'] ?? data.title ?? [])[0] ?? '').trim() || String(file.path).split('/').pop().replace(/\.md$/i, ''); };
const flat = value => String(value ?? '').replace(/\s+/g, ' ').trim();

function placeOf(file) {
  const parts = String(file.path).split('/').filter(Boolean);
  return parts.length >= 3 ? { world: parts[0], part: parts[1] } : null;
}

const GENDER_WORDS = { male: 'мужской', female: 'женский' };

/** «### Отношения: Дракен» of a note is the plate about that card (integration/card-bonds.js), not a general section. */
function tiedPlates(sections, people) {
  return sections.map(section => {
    const name = /^отношения\s*:\s*(.+)$/i.exec(section.title)?.[1];
    const other = name && cardByName(name, people);
    return other ? { ...section, kind: 'relationships', about: other.id } : section;
  });
}

/** What differs between a questionnaire and a card of the library: new nicknames, new and changed sections. */
function cardChanges(card, draft, people = []) {
  const changes = [];
  const push = change => changes.push({ id: `${card.id}:${changes.length}`, ...change });
  const known = new Set([card.name, ...(card.aliases ?? [])].map(norm));
  const fresh = cleanCardAliases(draft.aliases, { latin: false }).filter(alias => !known.has(norm(alias)));
  if (draft.raceId && draft.raceId !== (card.raceId ?? '')) push({ kind: 'race', title: 'Раса', before: draft.raceBefore, after: draft.race, value: draft.raceId });
  if (draft.person?.gender && draft.person.gender !== (card.gender ?? '')) push({ kind: 'gender', title: 'Пол', before: GENDER_WORDS[card.gender] ?? '', after: GENDER_WORDS[draft.person.gender], value: draft.person.gender });
  if (draft.person?.birthday && (draft.person.birthday !== (card.birthday ?? '') || draft.person.birthCalendar !== (card.birthCalendar ?? ''))) {
    push({ kind: 'birthday', title: 'День рождения', before: card.birthday ?? '', after: draft.person.birthdayShown, value: { birthday: draft.person.birthday, birthCalendar: draft.person.birthCalendar } });
  }
  const body = draft.person?.body;
  const bodyNow = bodyFields(card);
  const bodyChanged = body ? Object.keys(body).filter(key => body[key] !== bodyNow[key]) : [];
  if (bodyChanged.length) {
    const word = { age: 'возраст', height: 'рост', weight: 'вес' };
    const unit = { age: '', height: ' см', weight: ' кг' };
    const show = values => bodyChanged.map(key => `${word[key]} ${values[key] ? `${values[key]}${unit[key]}` : '—'}`).join(', ');
    push({ kind: 'body', title: 'Возраст, рост, вес', before: show(bodyNow), after: show(body), value: Object.fromEntries(bodyChanged.map(key => [key, body[key]])) });
  }
  if (fresh.length) push({ kind: 'aliases', title: 'Другие названия', before: (card.aliases ?? []).join(', '), after: [...card.aliases, ...fresh].join(', '), value: [...card.aliases, ...fresh] });
  const stored = new Map((card.words ?? []).map(item => [norm(item.word), item]));
  const forms = (draft.person?.words ?? []).filter(item => !sameForms(item, stored.get(norm(item.word))));
  if (forms.length) {
    push({ kind: 'words', title: 'Склонения', before: forms.map(item => stored.get(norm(item.word))).filter(item => item && (item.same || NAME_CASES.some(([key]) => item[key]))).map(formsLine).join('\n'), after: forms.map(formsLine).join('\n'), value: forms });
  }
  for (const title of draft.dropSections ?? []) {
    const own = card.sections.find(item => norm(item.title) === norm(title));
    if (own && (card.persona || !isRequiredSection(own))) push({ kind: 'section-remove', title: own.title, before: own.text, after: 'раздел удаляется', value: own.title });
  }
  for (const section of tiedPlates(sectionsFromParts(draft.sections), people.filter(other => other.id !== card.id))) {
    const own = card.sections.find(item => norm(item.title) === norm(section.title));
    if (!own || !flat(own.text)) push({ kind: 'section-add', title: section.title, before: '', after: section.text, value: section });
    else if (flat(own.text) !== flat(section.text)) push({ kind: 'section', title: section.title, before: own.text, after: section.text, value: section });
  }
  return changes;
}

/**
 * Take in what needs no question. files: the blocks of the inbox [{ path, text }].
 * → { data, library, calendars, added: [{ world, name, persona? }], worlds: [made worlds], pending: [item], done: [files that need nothing more], problems: [{ path, reason }] }
 * A pending item: { path, text, kind: 'entry' | 'card' | 'passport' | 'calendar', world, worldId, name, type?, entryId? | cardId?, changes }.
 */
export function runInbox(data, library, files, { calendars = [] } = {}) {
  let out = data;
  let systems = calendars;
  let books = library;
  const added = [];
  const worlds = [];
  const pending = [];
  const done = [];
  const problems = [];
  const groups = new Map();
  for (const file of files ?? []) {
    const place = placeOf(file);
    if (!place || !Object.values(INBOX_PARTS).includes(place.part)) { problems.push({ path: file.path, reason: 'непонятно, в какой мир и раздел' }); done.push(file); continue; }
    const key = norm(place.world);
    if (!groups.has(key)) groups.set(key, { name: place.world, files: [] });
    groups.get(key).files.push({ ...file, part: place.part });
  }
  for (const group of groups.values()) {
    let world = out.worlds.find(item => norm(item.name) === norm(group.name) && !item.archived) ?? out.worlds.find(item => norm(item.name) === norm(group.name));
    const archiving = group.files.filter(file => [INBOX_PARTS.cards, INBOX_PARTS.characters, INBOX_PARTS.personas].includes(file.part) && wantsArchive(file.text));
    for (const file of archiving) {
      const found = world && archiveItem(out, books, world, file);
      if (found) pending.push(found);
      else { problems.push({ path: file.path, reason: world ? `«${noteName(file)}» нет в мире: убирать в Архив нечего` : 'такого мира нет' }); done.push(file); }
    }
    const readable = group.files.filter(file => !archiving.includes(file)).filter(file => {
      if (file.part === INBOX_PARTS.passport) {
        if (isPassportNote(file.text)) return true;
        problems.push({ path: file.path, reason: 'это не паспорт мира' });
        done.push(file);
        return false;
      }
      if (file.part === INBOX_PARTS.calendar) {
        const note = isCalendarNote(file.text) ? readCalendarNote(file.text) : { system: null, problems: ['это не календарь (нет «тип: календарь»)'] };
        if (note.system) return true;
        problems.push({ path: file.path, reason: note.problems.join('; ') });
        done.push(file);
        return false;
      }
      const ok = file.part === INBOX_PARTS.cards ? parseNote(file.path, file.text) : { spec: (file.part === INBOX_PARTS.personas ? draftFromPersonaNote : draftFromQuestionnaire)(file.path, file.text) };
      if (ok.spec) return true;
      problems.push({ path: file.path, reason: ok.skip ?? 'в анкете нет ни одного заполненного раздела' });
      done.push(file);
      return false;
    });
    if (!readable.length) continue;
    const isNew = !world;
    try {
      if (!world) {
        const made = addWorld(out, { name: group.name });
        out = made.data;
        world = made.world;
        worlds.push(world.name);
      }
    } catch (error) { for (const file of readable) problems.push({ path: file.path, reason: error?.message ?? String(error) }); continue; }

    for (const file of readable.filter(item => item.part === INBOX_PARTS.passport)) {
      const note = readPassportNote(file.text);
      for (const reason of note.problems) problems.push({ path: file.path, reason });
      const taken = takePassport(out, world.id, note, { isNew });
      out = taken.data;
      if (taken.applied) added.push({ world: world.name, name: 'паспорт мира', passport: true });
      if (taken.changes.length) pending.push({ path: file.path, text: file.text, kind: 'passport', world: world.name, worldId: world.id, name: 'Паспорт мира', changes: taken.changes });
      else done.push(file);
    }

    for (const file of readable.filter(item => item.part === INBOX_PARTS.calendar)) {
      const { system } = readCalendarNote(file.text);
      const kept = systems.find(item => item.id === system.id);
      if (kept && !sameCalendar(kept, system)) {
        pending.push({ path: file.path, text: file.text, kind: 'calendar', world: world.name, worldId: world.id, name: `Календарь «${system.name}»`,
          changes: [{ id: `calendar:${system.id}:0`, kind: 'calendar', title: 'Календарь', before: calendarSummary(kept), after: calendarSummary(system), value: system }] });
      } else {
        if (!kept) { systems = [...systems, system]; added.push({ world: world.name, name: `календарь «${system.name}»`, calendar: true }); }
        done.push(file);
      }
      // the calendar of the world: given when the world has none; another one already chosen stays, the person changes it in the passport
      if (!world.calendarId) { out = updateWorld(out, world.id, { calendarId: system.id }).data; world = out.worlds.find(item => item.id === world.id); }
      else if (world.calendarId !== system.id) problems.push({ path: file.path, reason: `у мира уже свой календарь: «${system.name}» сохранён в библиотеку, сменить можно в паспорте мира` });
    }

    const notes = readable.filter(file => file.part === INBOX_PARTS.cards);
    if (notes.length) {
      const first = compareNotes(out, notes, { worldId: world.id });
      if (first.added.length) {
        out = applySync(out, notes, first, { addedIds: new Set(first.added.map(item => item.id)) }).data;
        added.push(...first.added.map(item => ({ world: world.name, name: item.name })));
      }
      // compared again: a new card may be what an older one now ties to
      const plan = compareNotes(out, notes, { worldId: world.id });
      const waiting = new Map(plan.changed.map(card => [card.path, card]));
      for (const file of notes) {
        const card = waiting.get(file.path);
        if (card) pending.push({ path: file.path, text: file.text, kind: 'entry', world: world.name, worldId: world.id, name: card.name, type: card.type, entryId: card.entryId, changes: card.changes });
        else done.push(file);
      }
    }

    for (const file of readable.filter(item => item.part === INBOX_PARTS.characters || item.part === INBOX_PARTS.personas)) {
      const persona = file.part === INBOX_PARTS.personas;
      const draft = (persona ? draftFromPersonaNote : draftFromQuestionnaire)(file.path, file.text);
      if (draft.race) {
        draft.raceId = raceIdOf(out, world.id, draft.race);
        if (!draft.raceId) problems.push({ path: file.path, reason: `расы «${draft.race}» в мире нет: поле пропущено` });
      }
      draft.person = personOf(draft, world, systems, file.path, problems);
      const mine = (books.characters ?? []).filter(card => card.worldId === world.id && Boolean(card.persona) === persona);
      const card = mine.find(item => norm(item.name) === norm(draft.name)) ?? mine.find(item => (item.aliases ?? []).some(alias => norm(alias) === norm(draft.name)));
      if (draft.person.words) {
        const aliases = card ? [...(card.aliases ?? []), ...cleanCardAliases(draft.aliases, { latin: false })] : cleanCardAliases(draft.aliases, { latin: false });
        draft.person.words = formsFor(draft.person.words, card?.name ?? draft.name, aliases, file.path, problems);
      }
      if (!card) {
        try {
          books = addLibraryCharacter(books, { name: draft.name, aliases: cleanCardAliases(draft.aliases, { latin: false }), sections: sectionsFromParts(draft.sections), worldId: world.id, ...(draft.raceId ? { raceId: draft.raceId } : {}), gender: draft.person.gender, birthday: draft.person.birthday, birthCalendar: draft.person.birthCalendar, ...(draft.person.body ?? {}), ...(draft.person.words?.length ? { words: draft.person.words } : {}), ...(persona ? { persona: true } : {}) }).library;
          added.push({ world: world.name, name: draft.name, persona });
          done.push(file);
        } catch (error) { problems.push({ path: file.path, reason: error?.message ?? String(error) }); done.push(file); }
        continue;
      }
      draft.raceBefore = out.entries.find(entry => entry.id === card.raceId)?.name ?? '';
      const changes = cardChanges(card, draft, (books.characters ?? []).filter(other => other.worldId === card.worldId));
      if (changes.length) pending.push({ path: file.path, text: file.text, kind: 'card', world: world.name, worldId: world.id, name: card.name, persona, cardId: card.id, changes });
      else done.push(file);
    }
    out = pruneQueue(tieMembers(out, books, world.id), books, world.id);
  }
  return { data: out, library: books, calendars: systems, added, worlds, pending, done, problems };
}

/** A note `в_архив: да` → a pending item that puts the record or the card of its name away, or null when the world has no such. */
function archiveItem(data, library, world, file) {
  const name = norm(noteName(file));
  const named = item => [item.name, ...(item.aliases ?? [])].some(other => norm(other) === name);
  if (file.part === INBOX_PARTS.cards) {
    const entry = data.entries.find(item => item.worldId === world.id && !item.archived && norm(item.name) === name) ?? data.entries.find(item => item.worldId === world.id && !item.archived && named(item));
    if (!entry) return null;
    return { path: file.path, text: file.text, kind: 'entry-archive', world: world.name, worldId: world.id, name: entry.name, entryId: entry.id,
      changes: [{ id: `${entry.id}:archive`, kind: 'archive', title: 'В Архив', before: `в мире «${world.name}»`, after: 'в Архиве, вместе с вложенными записями: ничего не удаляется', value: entry.id }] };
  }
  const persona = file.part === INBOX_PARTS.personas;
  const mine = (library.characters ?? []).filter(card => card.worldId === world.id && Boolean(card.persona) === persona);
  const card = mine.find(item => norm(item.name) === name) ?? mine.find(named);
  if (!card) return null;
  return { path: file.path, text: file.text, kind: 'card', world: world.name, worldId: world.id, name: card.name, persona, cardId: card.id,
    changes: [{ id: `${card.id}:archive`, kind: 'archive', title: 'В Архив', before: `в мире «${world.name}»`, after: 'в Архиве: карточка цела, её можно вернуть', value: '' }] };
}

/** Take the ticked changes of the pending items. → { data, library, calendars, applied, failed: [{ name, title, reason }] } */
export function applyPending(data, library, pending, changeIds, { calendars = [] } = {}) {
  let out = data;
  let books = library;
  let systems = calendars;
  let applied = 0;
  const failed = [];
  for (const item of pending) {
    const chosen = item.changes.filter(change => changeIds.has(change.id));
    if (!chosen.length) continue;
    if (item.kind === 'passport') {
      for (const change of chosen) {
        try { out = applyPassportChange(out, item.worldId, change); applied += 1; } catch (error) { failed.push({ name: item.name, title: change.title, reason: error?.message ?? String(error) }); }
      }
      continue;
    }
    if (item.kind === 'calendar') {
      for (const change of chosen) { systems = [...systems.filter(other => other.id !== change.value.id), change.value]; applied += 1; }
      continue;
    }
    if (item.kind === 'entry-archive') {
      try { out = archiveEntries(out, [item.entryId], true).data; applied += 1; } catch (error) { failed.push({ name: item.name, title: 'В Архив', reason: error?.message ?? String(error) }); }
      continue;
    }
    if (item.kind === 'entry') {
      const result = applySync(out, [item], { worldId: item.worldId, added: [], changed: [item] }, { changeIds });
      out = result.data;
      applied += result.applied;
      failed.push(...result.failed);
      continue;
    }
    for (const change of chosen) {
      try {
        const card = (books.characters ?? []).find(other => other.id === item.cardId);
        if (!card) throw new RangeError('Такой карточки нет');
        if (change.kind === 'aliases') books = updateLibraryCharacter(books, card.id, { aliases: change.value });
        else if (change.kind === 'race') books = updateLibraryCharacter(books, card.id, { raceId: change.value });
        else if (change.kind === 'gender') books = updateLibraryCharacter(books, card.id, { gender: change.value });
        else if (change.kind === 'birthday') books = updateLibraryCharacter(books, card.id, change.value);
        else if (change.kind === 'body') books = updateLibraryCharacter(books, card.id, change.value);
        else if (change.kind === 'archive') books = moveToWorld(books, [card.id], '');
        else if (change.kind === 'section-remove') books = updateLibraryCharacter(books, card.id, { sections: card.sections.filter(section => norm(section.title) !== norm(change.value)) });
        else if (change.kind === 'words') {
          const sent = new Map(change.value.map(item => [norm(item.word), item]));
          books = updateLibraryCharacter(books, card.id, { words: [...(card.words ?? []).filter(item => !sent.has(norm(item.word))), ...change.value] });
        }
        else {
          const at = card.sections.findIndex(section => norm(section.title) === norm(change.value.title));
          const sections = at < 0 ? [...card.sections, change.value] : card.sections.map((section, i) => (i === at ? { ...section, text: change.value.text } : section));
          books = updateLibraryCharacter(books, card.id, { sections });
        }
        applied += 1;
      } catch (error) { failed.push({ name: item.name, title: change.title, reason: error?.message ?? String(error) }); }
    }
  }
  return { data: out, library: books, calendars: systems, applied, failed };
}
