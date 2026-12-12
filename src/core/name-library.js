/**
 * The name library: how each name is spelled and declined. It lives in the extension
 * settings (not in a chat), so it is shared by all chats and never rolls back with a swipe.
 *
 * library = { version: 1, enabled: true, folders: [{ id, name, off }], entries: [entry] }
 * entry   = { id, name, aliases[], gender: '' | 'm' | 'f', off, folderId, words: [word] }
 *            folderId '' = no folder; a switched-off folder switches off all its names (they stay ticked on inside).
 * word    = { word, same, gen, dat, acc, ins, pre }
 *           one word of the name or of an alias; `same` = it does not decline;
 *           the five forms are what the word turns into in the cases of Russian.
 *
 * What goes to the model (buildNamesPrompt): only the entries of people on stage and of names
 * said in the last posts, one short line each. Every function returns a new library.
 */
import { namesSoundAlike } from './phonetic.js';
import { normalizeAlias, uniqueId } from './ids.js';

export const NAMES_VERSION = 1;
export const NAME_LIMITS = Object.freeze({ folders: 60, folderName: 50, entries: 400, name: 80, aliases: 10, alias: 60, form: 60, prompt: 12, promptCharacters: 6000, others: 60, othersCharacters: 2500 });
export const NAME_CASES = Object.freeze([['gen', 'род.', 'кого'], ['dat', 'дат.', 'кому'], ['acc', 'вин.', 'кого (видеть)'], ['ins', 'тв.', 'кем'], ['pre', 'пр.', 'о ком']]);
export const NAMES_TAG = 'NAMES';

export function emptyNames() {
  return { version: NAMES_VERSION, enabled: true, folders: [], entries: [] };
}

const clone = value => JSON.parse(JSON.stringify(value));
const clip = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const wordKey = value => String(value ?? '').normalize('NFKC').toLocaleLowerCase('ru-RU');

/** «Манджиро Сано» → ['Манджиро', 'Сано']: the words that decline apart. */
export function splitWords(text) {
  // «(дом Изаны)» is a remark, not a part of the name; «Какучо!» is the name with a mark of the post around it.
  const bare = String(text ?? '').replace(/\([^)]*\)?/g, ' ');
  return clip(bare, NAME_LIMITS.name).split(/\s+/).map(word => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')).filter(Boolean);
}

/**
 * Every way the name and its aliases are written in the cases of Russian, as whole phrases: «Манджиро Сано» → «Манджиро Сано»,
 * «Манджиро Сано», «Сано Манджиро»… (each word in the same case, in both orders). What a card uses to notice the character in the posts.
 * The names themselves are not repeated.
 */
export function recognitionForms(entry) {
  const byWord = new Map((entry?.words ?? []).map(item => [wordKey(item.word), item]));
  const own = new Set([entry?.name, ...(entry?.aliases ?? [])].map(wordKey));
  const forms = new Set();
  for (const name of [entry?.name, ...(entry?.aliases ?? [])]) {
    const words = splitWords(name);
    if (!words.length) continue;
    // A nickname of several words is declined as a whole phrase (its own row): «Соломенная шляпа» → «Соломенной шляпы»… (not in the other order)
    const phrase = name === entry?.name ? '' : phraseOf(name);
    const unit = phrase ? byWord.get(wordKey(phrase)) : null;
    if (unit) {
      for (const [key] of NAME_CASES) forms.add(unit.same ? phrase : (unit[key] || phrase));
      continue;
    }
    for (const [key] of NAME_CASES) {
      const parts = words.map(word => { const item = byWord.get(wordKey(word)); return item && !item.same && item[key] ? item[key] : word; });
      forms.add(parts.join(' '));
      if (parts.length > 1) forms.add([...parts].reverse().join(' '));
    }
    if (words.length > 1) forms.add([...words].reverse().join(' '));
  }
  return [...forms].filter(form => form && !own.has(wordKey(form)));
}

/** A nickname of several words as one phrase: «Соломенная  шляпа (кличка)» → «Соломенная шляпа»; '' for one word. */
export function phraseOf(alias) {
  const words = splitWords(alias);
  return words.length > 1 ? words.join(' ') : '';
}

/**
 * What declines, once each, in reading order: every word of the name (an initial like «Д.» is left out: nothing to decline) and every
 * nickname: a nickname of one word is a word, a nickname of several words is one phrase («Соломенная шляпа») with forms of its own.
 */
export function wordsFor(name, aliases = []) {
  const seen = new Set();
  const list = [];
  const add = word => {
    const key = wordKey(word);
    if (!word || seen.has(key)) return;
    seen.add(key);
    list.push(word);
  };
  for (const word of splitWords(name)) if ([...word].length > 1) add(word);
  for (const alias of aliases) {
    const phrase = phraseOf(alias);
    if (phrase) add(phrase);
    else for (const word of splitWords(alias)) add(word);
  }
  return list;
}

function cleanWord(item, word) {
  const out = { word, same: item?.same === true };
  for (const [key] of NAME_CASES) out[key] = out.same ? '' : clip(item?.[key], NAME_LIMITS.form);
  return out;
}

/** Keep the forms already written for words that are still there; new words start empty. */
function syncWords(name, aliases, previous = []) {
  const known = new Map(previous.map(item => [wordKey(item.word), item]));
  return wordsFor(name, aliases).map(word => cleanWord(known.get(wordKey(word)) ?? phraseFromWords(word, known), word));
}

/** A phrase that is new as a row but whose words were written one by one before: their forms are joined (nothing the user typed is lost). */
function phraseFromWords(phrase, known) {
  const parts = splitWords(phrase);
  if (parts.length < 2) return undefined;
  const items = parts.map(part => known.get(wordKey(part)));
  if (items.some(item => !item)) return undefined;
  if (items.every(item => item.same)) return { same: true };
  const out = {};
  for (const [key] of NAME_CASES) {
    if (items.some(item => !item.same && !item[key])) return undefined;
    // the case of the first letter follows the phrase as written («Соломенная шляпа»: «Шляпы» → «шляпы»)
    const follow = (form, original) => ([...original][0] === [...original][0]?.toLocaleLowerCase('ru-RU') ? form.charAt(0).toLocaleLowerCase('ru-RU') + form.slice(1) : form);
    out[key] = items.map((item, index) => (item.same ? parts[index] : follow(item[key], parts[index]))).join(' ');
  }
  return out;
}

function cleanEntry(raw) {
  const name = clip(raw?.name, NAME_LIMITS.name);
  if (!name) return null;
  const aliases = [...new Set((Array.isArray(raw.aliases) ? raw.aliases : []).map(alias => clip(alias, NAME_LIMITS.alias)).filter(alias => alias && wordKey(alias) !== wordKey(name)))].slice(0, NAME_LIMITS.aliases);
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : uniqueId('name'),
    name,
    aliases,
    gender: raw.gender === 'm' || raw.gender === 'f' ? raw.gender : '',
    off: raw.off === true,
    folderId: typeof raw.folderId === 'string' ? raw.folderId : '',
    words: syncWords(name, aliases, Array.isArray(raw.words) ? raw.words : []),
  };
}

/** Tolerant: anything broken becomes an empty library, a bad entry is dropped. */
export function normalizeNames(raw) {
  if (!raw || typeof raw !== 'object') return emptyNames();
  const folders = [];
  const folderIds = new Set();
  for (const item of Array.isArray(raw.folders) ? raw.folders : []) {
    const name = clip(item?.name, NAME_LIMITS.folderName);
    const id = typeof item?.id === 'string' && item.id ? item.id : '';
    if (!name || !id || folderIds.has(id) || folders.length >= NAME_LIMITS.folders) continue;
    folderIds.add(id);
    folders.push({ id, name, off: item.off === true });
  }
  const seen = new Set();
  const entries = [];
  for (const item of Array.isArray(raw.entries) ? raw.entries : []) {
    const entry = cleanEntry(item);
    if (!entry || seen.has(entry.id)) continue;
    if (!folderIds.has(entry.folderId)) entry.folderId = '';
    seen.add(entry.id);
    entries.push(entry);
    if (entries.length >= NAME_LIMITS.entries) break;
  }
  return { version: NAMES_VERSION, enabled: raw.enabled !== false, folders, entries };
}

/** Add one name; the same name (any case) is not added twice. → { library, entry, added } */
export function addName(library, { name, aliases = [], gender = '', folderId = '' } = {}) {
  const next = clone(normalizeNames(library));
  const entry = cleanEntry({ name, aliases, gender, folderId: next.folders.some(folder => folder.id === folderId) ? folderId : '' });
  if (!entry) throw new Error('Впишите имя.');
  const same = next.entries.find(item => wordKey(item.name) === wordKey(entry.name));
  if (same) return { library: next, entry: same, added: false };
  if (next.entries.length >= NAME_LIMITS.entries) throw new Error(`В библиотеке уже ${NAME_LIMITS.entries} имён.`);
  next.entries.push(entry);
  return { library: next, entry, added: true };
}

/** patch: { name, aliases, gender, off, words } (words: forms to merge by word). */
export function updateName(library, id, patch = {}) {
  const next = clone(normalizeNames(library));
  const index = next.entries.findIndex(item => item.id === id);
  if (index < 0) throw new Error('Имя не найдено.');
  const entry = next.entries[index];
  const merged = { ...entry };
  for (const key of ['name', 'aliases', 'gender', 'off']) if (key in patch) merged[key] = patch[key];
  if ('folderId' in patch) merged.folderId = next.folders.some(folder => folder.id === patch.folderId) ? patch.folderId : '';
  if (Array.isArray(patch.words)) {
    const byWord = new Map(patch.words.map(item => [wordKey(item.word), item]));
    merged.words = entry.words.map(item => (byWord.has(wordKey(item.word)) ? { ...item, ...byWord.get(wordKey(item.word)), word: item.word } : item));
  }
  const clean = cleanEntry(merged);
  if (!clean) throw new Error('У имени должно быть написание.');
  next.entries[index] = { ...clean, id };
  return next;
}

export function removeName(library, id) {
  const next = clone(normalizeNames(library));
  next.entries = next.entries.filter(item => item.id !== id);
  return next;
}

// ---- Folders and bulk changes -------------------------------------------------------

export function addNameFolder(library, name) {
  const next = clone(normalizeNames(library));
  const clean = clip(name, NAME_LIMITS.folderName);
  if (!clean) throw new Error('Назовите папку.');
  const same = next.folders.find(folder => wordKey(folder.name) === wordKey(clean));
  if (same) return { library: next, folder: same, added: false };
  if (next.folders.length >= NAME_LIMITS.folders) throw new Error(`Папок уже ${NAME_LIMITS.folders}.`);
  const folder = { id: uniqueId('namefolder'), name: clean, off: false };
  next.folders.push(folder);
  return { library: next, folder, added: true };
}

/** patch: { name, off }. */
export function updateNameFolder(library, id, patch = {}) {
  const next = clone(normalizeNames(library));
  const folder = next.folders.find(item => item.id === id);
  if (!folder) throw new Error('Папка не найдена.');
  if ('name' in patch) {
    const clean = clip(patch.name, NAME_LIMITS.folderName);
    if (!clean) throw new Error('У папки должно быть название.');
    if (next.folders.some(item => item.id !== id && wordKey(item.name) === wordKey(clean))) throw new Error('Папка с таким названием уже есть.');
    folder.name = clean;
  }
  if ('off' in patch) folder.off = Boolean(patch.off);
  return next;
}

/** The folder goes; its names stay, without a folder. */
export function removeNameFolder(library, id) {
  const next = clone(normalizeNames(library));
  next.folders = next.folders.filter(folder => folder.id !== id);
  for (const entry of next.entries) if (entry.folderId === id) entry.folderId = '';
  return next;
}

/** Several names at once: { off } switches them, { folderId } moves them ('' = out of any folder). */
export function changeNames(library, ids, change = {}) {
  const next = clone(normalizeNames(library));
  const chosen = new Set(ids ?? []);
  const folderId = 'folderId' in change && next.folders.some(folder => folder.id === change.folderId) ? change.folderId : '';
  for (const entry of next.entries) {
    if (!chosen.has(entry.id)) continue;
    if ('off' in change) entry.off = Boolean(change.off);
    if ('folderId' in change) entry.folderId = folderId;
  }
  return next;
}

/** A name that is switched on by itself and whose folder is not switched off. */
export function isSending(library, entry) {
  return !entry.off && !(library.folders ?? []).some(folder => folder.id === entry.folderId && folder.off);
}

/** Entries that still have no forms for a word that could decline: what «Заполнить склонения» asks for. */
export function wordsToFill(entry) {
  return entry.words.filter(item => !item.same && !NAME_CASES.some(([key]) => item[key]));
}

// ---- What the model gets ------------------------------------------------------

const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Names that count as «on stage»: the entity names and aliases of those present. */
function stageNames(state, presentIds) {
  const names = [];
  for (const id of presentIds ?? []) {
    const entity = state?.entities?.[id];
    if (entity) names.push(entity.name, ...(entity.aliases ?? []));
  }
  return names.filter(Boolean);
}

/** A word and the forms written for it: any of them in a text means the name was said. */
const formsOf = item => [item.word, ...NAME_CASES.map(([key]) => item[key])].filter(Boolean);
/** A word counts by its beginning (a stem); words shorter than 3 letters are not searched. */
const saidIn = (body, form) => { const word = wordKey(form); return word.length >= 3 && new RegExp(`(?<![\\p{L}])${escapeRegex(word)}`, 'u').test(body); };

/**
 * Which entries go to the model now: those of people on stage (same name or same sound)
 * and those whose words occur in `text` (the last posts). A word counts by its beginning, so «Рёна»
 * and «Рёном» both find «Рён»; words shorter than 3 letters are not searched.
 */
export function selectNames(library, state, { presentIds = [], text = '', linkedIds = [] } = {}) {
  const lib = normalizeNames(library);
  if (!lib.enabled) return [];
  const stage = stageNames(state, presentIds);
  const stageKeys = new Set(stage.map(name => normalizeAlias(name)));
  const body = String(text ?? '').toLocaleLowerCase('ru-RU');
  // Entries tied to the cards of those on stage go whatever they are called in the chat.
  const linked = new Set(linkedIds);
  const picked = [];
  for (const entry of lib.entries) {
    if (!isSending(lib, entry)) continue;
    const names = [entry.name, ...entry.aliases];
    const onStage = linked.has(entry.id) || names.some(name => stageKeys.has(normalizeAlias(name)) || stage.some(other => namesSoundAlike(name, other)));
    const said = !onStage && body && entry.words.some(item => formsOf(item).some(form => saidIn(body, form)));
    if (onStage || said) picked.push({ entry, onStage });
  }
  // People on stage first, then those only mentioned.
  return picked.sort((left, right) => Number(right.onStage) - Number(left.onStage)).map(item => item.entry);
}

const LATIN_ONLY = /^[\p{Script=Latin}'.-]+$/u;

function wordText(item) {
  // A Latin spelling does not decline in a Russian text: no line for it.
  if (item.same && LATIN_ONLY.test(item.word)) return '';
  if (item.same) return `${item.word} — НЕ СКЛОНЯЕТСЯ: во всех падежах только «${item.word}», без окончаний`;
  const forms = NAME_CASES.filter(([key]) => item[key]).map(([key, label]) => `${label} ${item[key]}`);
  return forms.length ? `${item.word} — ${forms.join(', ')}` : '';
}

/** One line: «Манджиро Сано (Майки): Манджиро — род. …; Сано — не склоняется». */
export function nameLine(entry) {
  const head = entry.aliases.length ? `${entry.name} (${entry.aliases.join(', ')})` : entry.name;
  const parts = entry.words.map(wordText).filter(Boolean);
  return `${head}: ${parts.length ? parts.join('; ') : 'пишется именно так'}`;
}

export const NAMES_RULES = Object.freeze([
  'Write these names exactly as spelled here, in every post.',
  'Decline them by the forms shown. A word marked «НЕ СКЛОНЯЕТСЯ» is indeclinable: write it exactly as given in EVERY case (genitive, dative, accusative, instrumental, prepositional) and never add or change its endings (no -а, -у, -ом, -е, -ы, -ой). The same holds for it inside dialogue and the narration.',
  'Do not invent other spellings or other forms.',
  'These are the user\'s own spellings. Use them even when an original work, a wiki, an English sheet or your own habit suggests another transliteration (an English or Japanese name of a listed person is written the way it is listed here). Only a name that is not listed here may be spelled as you choose.',
]);

export const NAMES_OTHERS = 'Others of this story, spelled only like this:';

/** A name for the short list: a nickname written in small letters («верхушка», «медик») is a word to find the person by, not a spelling. */
const spellingsOf = entry => {
  const seen = new Set();
  return [entry.name, ...(entry.aliases ?? [])]
    .map(item => String(item ?? '').replace(/\([^)]*\)?/g, ' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').replace(/\s+/g, ' ').trim())
    .filter((item, index) => item && (index === 0 || /^\p{Lu}/u.test(item)) && !seen.has(wordKey(item)) && seen.add(wordKey(item)));
};

/** «Какучо (Какучё, Хитто)» for everybody who has no full line: one person per name, `taken` = the full lines. */
function otherLines(others, taken) {
  const seen = new Set(taken.map(entry => wordKey(entry.name)));
  const lines = [];
  let size = 0;
  for (const entry of others ?? []) {
    const [head, ...rest] = spellingsOf(entry);
    if (!head || seen.has(wordKey(entry.name))) continue;
    seen.add(wordKey(entry.name));
    const line = rest.length ? `${head} (${rest.join(', ')})` : head;
    if (lines.length >= NAME_LIMITS.others || size + line.length > NAME_LIMITS.othersCharacters) break;
    size += line.length;
    lines.push(line);
  }
  return lines;
}

/** The words of a name as one editable list (names and aliases of a card): the forms already written are kept. */
export function syncNameWords(name, aliases = [], previous = []) {
  return syncWords(name, aliases, previous);
}

/** A card as an entry of the name list: its names, and the words with their forms. */
export function cardNameEntry(card) {
  const aliases = (card.aliases ?? []).filter(alias => wordKey(alias) !== wordKey(card.name));
  return { id: card.id, name: card.name, aliases, gender: '', off: false, folderId: '', words: syncWords(card.name, aliases, card.words ?? []) };
}

/**
 * Only what is needed now: the words of the main name always, a nickname only when the last posts said it
 * (and the nicknames in the head the same way).
 */
function neededOnly(entry, text) {
  const body = String(text ?? '').toLocaleLowerCase('ru-RU');
  const said = word => Boolean(body) && saidIn(body, word);
  const aliases = entry.aliases.filter(alias => splitWords(alias).some(word => said(word)));
  const keep = new Set([...splitWords(entry.name), ...aliases.flatMap(splitWords), ...aliases.map(phraseOf).filter(Boolean), ...entry.words.filter(item => formsOf(item).some(said)).map(item => item.word)].map(wordKey));
  return { ...entry, aliases, words: entry.words.filter(item => keep.has(wordKey(item.word))) };
}

/**
 * One person may have several cards, and one of them may say a word declines while another says it does not («Коконой»).
 * Then the model gets contradicting lines and picks the declined one. «Не склоняется» wins: the word is indeclinable
 * everywhere, and a phrase whose every word is such goes the same way.
 */
export function agreeOnIndeclinable(entries) {
  const same = new Set();
  for (const entry of entries) for (const item of entry.words) if (item.same) same.add(wordKey(item.word));
  if (!same.size) return entries;
  const fixed = item => ({ ...item, same: true, gen: '', dat: '', acc: '', ins: '', pre: '' });
  return entries.map(entry => ({
    ...entry,
    words: entry.words.map(item => {
      if (item.same) return item;
      const parts = splitWords(item.word).map(wordKey);
      return parts.length && parts.every(part => same.has(part)) ? fixed(item) : item;
    }),
  }));
}

/**
 * The wrapped block, or '' when nobody is on the list. Whoever is on stage (`linkedIds`) goes with every word that has forms, named or not:
 * they may come in by description alone. `needed`: the others (only named in the posts) go with the main name and the nicknames that were said.
 */
export function buildNamesPrompt(library, state, options = {}) {
  const entries = agreeOnIndeclinable(selectNames(library, state, options).slice(0, NAME_LIMITS.prompt).map(entry => (options.needed && !(options.linkedIds ?? []).includes(entry.id) ? neededOnly(entry, options.text) : entry)));
  const lines = [];
  let size = 0;
  for (const entry of entries) {
    const line = nameLine(entry);
    // a long line does not shut out the shorter ones after it (it used to: everybody past the fifth person silently fell out of the block)
    if (size + line.length > NAME_LIMITS.promptCharacters) continue;
    size += line.length;
    lines.push(line);
  }
  const rest = normalizeNames(library).enabled ? otherLines(options.others, entries.slice(0, lines.length)) : [];
  if (!lines.length && !rest.length) return '';
  return [`[${NAMES_TAG}]`, ...lines, ...(rest.length ? [NAMES_OTHERS, ...rest] : []), 'Rules:', ...NAMES_RULES.map(rule => `- ${rule}`), `[/${NAMES_TAG}]`].join('\n');
}
