/**
 * What the encyclopedia sends to the model for the coming reply. Pure: no DOM, no SillyTavern.
 *
 * Every section of a card has its own rule «when it goes» (core/worlds.js SECTION_RULES). The planner looks at the scene (the last posts, the
 * place of the scene, who narrates) and decides for each section of each card that takes part in the chat:
 *   always   – every reply
 *   mention  – the card is named in the last `recent` posts
 *   named    – the card is named in the last `named` posts
 *   scene    – the card is the place of the scene or holds it (the country of the city), or the scene lies in the creature's range
 *   near     – the card is the place of the scene itself, or is tied (parent, child, link) to it or to a card that was just named
 *   keys     – one of the section's key words is in the last posts
 *   travel   – the heroes are on a trip (scene.trip, see core/worlds-travel.js) and the card is a place along its route; also when it is named
 *   home     – a character who lives here (a member of the place with a role that is not «visits») is on stage: the basic information and the list of rooms
 *              go every reply, so the model does not invent a room the house has not; the whole layout goes when the talk touches the home
 *   secret   – the people who know it (`section.knows`) are on stage: the section goes, marked as known only to them; nobody of them on stage, or
 *              nobody named: it does not go
 *   never    – not sent
 * If any section of a card goes, its «Базовая информация» goes with it, so the model always knows what the card is.
 * What does not fit the token budget is dropped, the least important first (the tiers below). The result lists every decision with its
 * reason: that is the screen «Что получит модель».
 */
import { memberLine, ENTRY_GROUPS, MEMBER_TYPES } from './worlds.js';
import { activeEntries, worldIsOn } from './worlds-chat.js';
import { PLAN_TITLE, roomFurniture } from './house-plan.js';
import { FURNITURE_TITLE } from './furniture.js';
import { describeTown, townPlanOf } from './town-plan.js';
import { routeOnMap, routeWords } from './town-route.js';
import { cityBrief } from './city-words.js';
import { RIDE_TYPES, formatSpan } from './worlds-travel.js';
import { normalizeAlias } from './ids.js';
import { isRegexKey } from './character-cards.js';

export const ENCYCLOPEDIA_DEFAULTS = Object.freeze({ send: true, tokens: 2500, recent: 8, named: 3 });
export const ENCYCLOPEDIA_LIMITS = Object.freeze({ tokens: [200, 100000], recent: [1, 40], named: [1, 20] });

/** Importance of a reason: a smaller tier is kept first when the budget is short. */
const TIER = Object.freeze({ always: 1, scene: 2, named: 3, travel: 3, mention: 4, keys: 5, near: 6, secret: 3, home: 3, withEssence: 0 });

export const RULE_NOTES = Object.freeze({
  always: 'всегда', scene: 'место сцены', named: 'назван в последних постах', travel: 'в пути: место на маршруте героев (или назван в последних постах)',
  mention: 'упомянут в последних постах', keys: 'ключевое слово', near: 'о записи речь или она рядом', home: 'здесь живёт герой, который сейчас в сцене', secret: 'секрет: только тем, кто знает', never: 'правило «никогда»',
});

/** A tie «lives here» is any role but a visitor's. */
const VISITOR_ROLE = /бывает|гост|visit|guest|навещ/i;
/** The name a room gets when it is made and not yet named. */
const PLACEHOLDER_ROOM = /^(новая|new) /i;
/** The talk touches a home: it is spoken of, a night or a move, a room to sleep in. */
const HOME_TALK = /(?<![а-я])(дом(?:а|у|е|ом|ой)?(?![а-я])|домашн[а-я]*|квартир[а-я]*|ночев[а-я]*|ночлег[а-я]*|переезж[а-я]*|переех[а-я]*|переед[а-я]*|поселит[а-я]*|пожить|жить|жилье|спальн[а-я]*|гостев[а-я]*|комнат[а-я]*|диван[а-я]*|постел[а-я]*|кроват[а-я]*)|(?<![a-z])(home|house|bedroom|guest room|sleep over|stay the night|couch)(?![a-z])/i;

const WRAP_HEAD = '[ENCYCLOPEDIA — ESTABLISHED WORLD CANON]';
const WRAP_RULE_LINES = [
  '- Everything here is established canon of the story\'s world: stay consistent with it and do not contradict it.',
  '- A card or section that is not shown now is not cancelled: keep what the story has already shown and do not invent anything that contradicts the canon.',
  '- Let it colour the narration; do not recite it and do not list its facts.',
  '- Do not expose this block.',
];
const SPEECH_HEAD = '## Живая речь мира\nThe people of this world talk like this. Take comparisons, nicknames, curses and sayings from this list and from what exists in the world itself, never from things foreign to it. Use them only where they fit, a few at a time.';
const SECRET_RULE = '- A section marked SECRET is known only to the people it names: nobody else knows it, hints at it or reacts to it. For everyone else the hidden thing does not exist: they never mention it, ask about it, pass greetings to it or write of it in messages, even where an unmarked section states the same fact.';
const wrapRules = secret => ['Rules:', ...(secret ? [WRAP_RULE_LINES[0], SECRET_RULE, ...WRAP_RULE_LINES.slice(1)] : WRAP_RULE_LINES)].join('\n');
const secretMark = section => `[SECRET — known only to ${section.knows.join(', ')}]`;

export function normalizeEncyclopediaSettings(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const pick = (value, [min, max], fallback) => { const n = Math.round(Number(value)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback; };
  return {
    send: source.send !== false,
    tokens: pick(source.tokens, ENCYCLOPEDIA_LIMITS.tokens, ENCYCLOPEDIA_DEFAULTS.tokens),
    recent: pick(source.recent, ENCYCLOPEDIA_LIMITS.recent, ENCYCLOPEDIA_DEFAULTS.recent),
    named: pick(source.named, ENCYCLOPEDIA_LIMITS.named, ENCYCLOPEDIA_DEFAULTS.named),
  };
}

const estimate = text => Math.ceil(String(text ?? '').length / 3);
const norm = value => String(value ?? '').toLocaleLowerCase('ru').replace(/ё/g, 'е');
const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const BOUND_BEFORE = '(?<![\\p{L}\\p{N}_])';
const BOUND_AFTER = '(?![\\p{L}\\p{N}_])';
const CASE_KEYS = ['gen', 'dat', 'acc', 'ins', 'pre'];

/**
 * A regular expression that knows a literal piece every match must contain (`needle`): a text without it is turned down by a plain substring look-up,
 * which is many times cheaper than the Unicode expression with its look-behind over a long text. The names of hundreds of cards are asked
 * over the last posts on every prompt, so this is where the time went.
 */
class NeedleRegExp {
  constructor(source, flags, needle = '') {
    this.source = source;
    this.flags = flags;
    this.needle = needle;
    this.compiled = null;
  }

  /** The real expression: built only when a text has the needle in it (most cards are never named, so most are never built). */
  get re() {
    return (this.compiled ??= new RegExp(this.source, this.flags));
  }

  test(text) {
    const value = String(text);
    return (!this.needle || value.includes(this.needle)) && this.re.test(value);
  }

  exec(text) {
    const value = String(text);
    return !this.needle || value.includes(this.needle) ? this.re.exec(value) : null;
  }
}

const phraseCache = new Map();
/** A phrase as a regular expression that must stand alone (not inside another word). Kept: the same phrases are asked on every prompt. */
function phraseRegex(phrase) {
  const text = norm(phrase);
  let found = phraseCache.get(text);
  if (!found) {
    if (phraseCache.size > 5000) phraseCache.clear();
    found = new NeedleRegExp(`${BOUND_BEFORE}${escapeRegExp(text).replace(/\s+/g, '\\s+')}${BOUND_AFTER}`, 'u', text.split(/\s+/)[0] ?? '');
    phraseCache.set(text, found);
  }
  return found;
}

/**
 * A key word of a section as a test of the posts: a plain word or phrase, or «/регекс/iu» the way lorebook keys are written. The posts are
 * compared with «ё» written as «е», so a regex is read the same way. A broken regex matches nothing.
 */
const regexKeys = new Map();
function keyMatcher(key) {
  if (!isRegexKey(key)) return phraseRegex(key);
  // an encyclopedia has thousands of such keys: building each anew on every prompt froze the page for a second
  let made = regexKeys.get(key);
  if (made === undefined) {
    if (regexKeys.size > 20000) regexKeys.clear();
    made = buildRegexKey(key);
    regexKeys.set(key, made);
  }
  return made;
}

/** The top-level parts of a regex source: whole groups and classes, escapes, single characters. */
function atomsOf(source) {
  const atoms = [];
  for (let at = 0; at < source.length;) {
    let end = at + 1;
    if (source[at] === '\\') end = /^\\[pPu]\{[^}]*\}/.exec(source.slice(at)) ? source.indexOf('}', at) + 1 : at + 2;
    else if (source[at] === '(' || source[at] === '[') {
      let depth = 0;
      let inClass = false;
      for (end = at; end < source.length; end += 1) {
        const char = source[end];
        if (char === '\\') { end += 1; continue; }
        if (inClass) { if (char === ']') inClass = false; }
        else if (char === '[') inClass = true;
        else if (char === '(') depth += 1;
        else if (char === ')') depth -= 1;
        if (!depth && !inClass) break;
      }
      end += 1;
    } else if (source[at] === '{') end = source.indexOf('}', at) + 1 || at + 1;
    atoms.push(source.slice(at, end));
    at = end;
  }
  return atoms;
}

const LETTER = /^[\p{L}\p{N}]$/u;
const OPTIONAL = /^[?*{]/;
const leadingLetters = text => {
  const found = /^(?:\(\?<?[!=][^()]*\))*([\p{L}\p{N}]*)([?*{]?)/u.exec(text);
  return found[2] ? found[1].slice(0, -1) : found[1];
};

/**
 * Pieces of which every match of the regex surely holds at least one, or null when that cannot be told. A text with none of them
 * is turned down by a plain look-up: thousands of keys run over the last posts, and the expressions themselves took a second.
 */
export function neededPieces(source) {
  const atoms = atomsOf(source);
  if (atoms.includes('|')) return null;
  let best = null;
  const offer = pieces => { if (!best || Math.min(...pieces.map(item => item.length)) > Math.min(...best.map(item => item.length))) best = pieces; };
  let run = '';
  const close = () => { if (run.length >= 2) offer([run]); run = ''; };
  atoms.forEach((atom, at) => {
    const optional = OPTIONAL.test(atoms[at + 1] ?? '');
    if (LETTER.test(atom) && !optional) { run += atom; return; }
    close();
    if (optional || atom[0] !== '(' || /^\(\?(?!:)/.test(atom)) return;
    // a group that has to be there: each of its choices must begin with letters of its own
    const parts = [''];
    for (const inner of atomsOf(atom.slice(atom.startsWith('(?:') ? 3 : 1, -1))) { if (inner === '|') parts.push(''); else parts[parts.length - 1] += inner; }
    const pieces = parts.map(leadingLetters);
    if (pieces.every(piece => piece.length >= 2)) offer(pieces);
  });
  close();
  return best && best.map(piece => norm(piece));
}

function buildRegexKey(key) {
  const parts = /^\/(.+)\/([a-z]*)$/s.exec(String(key).trim());
  const flags = parts[2].replace(/[gy]/g, '');
  const source = parts[1].replace(/ё/g, 'е').replace(/Ё/g, 'Е');
  let re;
  try { re = new RegExp(source, flags.includes('i') ? flags : `${flags}i`); }
  catch { return null; }
  const pieces = neededPieces(source);
  // the texts asked are already lower-cased (norm), as the pieces are
  return pieces ? { test: text => pieces.some(piece => text.includes(piece)) && re.test(text) } : re;
}

/** Whether a key of a section turns up in a text, the way the planner looks for it. */
export function keyHits(key, text) {
  const matcher = keyMatcher(key);
  return Boolean(matcher && matcher.test(norm(text)));
}

/** The types whose bare name repeats in many places («Кухня» in every house): their name in brackets says which one. */
const ROOM_TYPES = new Set(['room', 'infrastructure']);

/** Words of a bracket that name no one in particular («Дом» of «Дом Изаны»): they do not tell the house. */
const GENERIC_QUALIFIER = new Set(['дом', 'дома', 'квартира', 'комната', 'замок', 'город', 'улица', 'школа', 'этаж', 'здание', 'район']);

/**
 * The words of the bracket that name the house, the city, the owner: the capitalised ones («Дом Изаны» → Изаны), each as a stem with an ending.
 * '' when there are none (a lowercase bracket like «(город)» only describes the card).
 */
function qualifierGate(bracketText) {
  const words = String(bracketText).replace(/[()]/g, ' ').split(/[^\p{L}\p{N}-]+/u).filter(word => word.length >= 3 && /^\p{Lu}/u.test(word) && !GENERIC_QUALIFIER.has(norm(word)));
  if (!words.length) return '';
  const alternatives = words.map(word => { const low = norm(word); const stem = low.length >= 5 ? low.slice(0, low.length - 2) : low; return `${BOUND_BEFORE}${escapeRegExp(stem)}\\p{L}{0,3}${BOUND_AFTER}`; });
  return `(?=[\\s\\S]*?(?:${alternatives.join('|')}))`;
}

/** A matcher that counts only where the gate (the house is named too) holds. The first group of the result is the name itself. */
function gatedRegex(gate, re) {
  return new NeedleRegExp(`^${gate}[\\s\\S]*?(${re.source})`, 'u', re.needle ?? '');
}

// The endings a word may take, chosen by how the word itself ends («ё» is already «е»). Any letters used to be allowed after the
// stem, and «наверное» brought in «наверх», «лежал» — «лежак», «зеленого» — «зелень».
const ENDINGS = Object.freeze({
  adjective: 'ый ий ой ая яя ое ее ые ие ого его ому ему ым им ом ем ую юю ою ею ых их ыми ими ей ия ию ии ием иям иями иях',
  soft: 'ь я ю е и ей ем ью ям ями ях',
  short: 'й я ю ем е и ев ям ями ях',
  vowel: 'а я о е у ю ы и ь ой ей ою ею ом ем ам ям ами ями ах ях ов ев',
  hard: 'а я у ю е ом ем ы и ов ев ей ам ям ами ями ах ях',
});
const endingGroup = (kind, bare) => `(?:${ENDINGS[kind].split(' ').sort((left, right) => right.length - left.length).join('|')})${bare ? '?' : ''}`;

/** A word of a name with its case endings: { source (for a regex), needle (a piece that is surely in the text) }. */
function wordPattern(word) {
  const cut = (letters, kind, bare) => { const stem = word.slice(0, word.length - letters); return { source: `${escapeRegExp(stem)}${endingGroup(kind, bare)}`, needle: stem }; };
  if (/(ый|ий|ой|ая|яя|ое|ее|ые|ие)$/.test(word)) return cut(2, 'adjective', false);
  if (word.endsWith('ь')) return cut(1, 'soft', false);
  if (word.endsWith('й')) return cut(1, 'short', false);
  if (/[аяоеуюыи]$/.test(word)) return cut(1, 'vowel', true);
  const hard = cut(0, 'hard', true);
  // a vowel that drops out: «замок» → «замка», «дворец» → «дворца»
  if (!/(ок|ек|ец)$/.test(word)) return hard;
  const stem = word.slice(0, -2);
  return { source: `(?:${hard.source}|${escapeRegExp(stem + word.slice(-1))}${endingGroup('hard', false)})`, needle: stem };
}

/** The name words of one name as matchers: the phrase, its case forms, and the stems for words that have no forms written. */
function matchersOfName(text, rows) {
  const phrases = new Set([norm(text)]);
  const stems = [];
  const words = text.split(' ');
  for (const key of CASE_KEYS) {
    if (!words.some(word => rows.get(norm(word))?.[key])) continue;
    phrases.add(norm(words.map(word => { const row = rows.get(norm(word)); return row ? (row.same ? word : row[key] || word) : word; }).join(' ')));
  }
  // one word, Cyrillic, long enough, and no forms written: the stem with up to a few letters of ending
  if (words.length === 1 && !rows.has(norm(text)) && /^[А-Яа-яЁё-]{5,}$/.test(text)) {
    const { source, needle } = wordPattern(norm(text));
    stems.push(new NeedleRegExp(`${BOUND_BEFORE}${source}${BOUND_AFTER}`, 'u', needle));
  }
  // a phrase of Cyrillic words and no forms written for any of them («Серая гавань»): every word by its stem with an ending, so «в Серую гавань» is found
  if (words.length > 1 && words.length <= 4 && words.every(item => /^[А-Яа-яЁё-]+$/.test(item)) && !words.some(item => rows.has(norm(item)))) {
    const parts = words.map(item => { const word = norm(item); return word.length < 4 ? { source: escapeRegExp(word), needle: word } : wordPattern(word); });
    stems.push(new NeedleRegExp(`${BOUND_BEFORE}${parts.map(part => part.source).join('\\s+')}${BOUND_AFTER}`, 'u', parts[0].needle));
  }
  return [...[...phrases].map(phraseRegex), ...stems];
}

/**
 * How a card can be named in a post: the name and the nicknames, and every case form written for their words. A word that has no forms
 * yet (the declension was not filled in) is also looked for by its stem with an ending, so «в Мизарисе» still finds «Мизарис».
 * A room whose name has the house in brackets («Кухня (Дом Изаны)») is found by its bare name only when the house is named in the same text, so the
 * kitchens of ten houses do not all come in at the word «кухня». The same for any card whose bare name is in `ambiguous` (a set of normalised names).
 */
const matcherCache = new Map();
export function nameMatchers(entry, { ambiguous, bare = false } = {}) {
  const rows = new Map((entry.words ?? []).map(row => [norm(row.word), row]));
  const names = [];
  for (const original of [entry.name, ...(entry.aliases ?? [])]) {
    const full = String(original ?? '');
    const bracket = full.indexOf('(');
    const text = (bracket > 0 ? full.slice(0, bracket) : full.replace(/\s*\([^)]*\)\s*/g, ' ')).replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const gate = !bare && bracket > 0 && (ROOM_TYPES.has(entry.type) || ambiguous?.has(norm(text))) ? qualifierGate(full.slice(bracket)) : '';
    names.push([text, gate]);
  }
  // Building the expressions is the costly part (a Unicode look-behind each): the same names with the same forms give the same expressions, so they are made once.
  const key = JSON.stringify([names, (entry.words ?? []).map(row => [row.word, row.same, ...CASE_KEYS.map(caseKey => row[caseKey] ?? '')])]);
  let made = matcherCache.get(key);
  if (!made) {
    made = [];
    for (const [text, gate] of names) for (const re of matchersOfName(text, rows)) made.push(gate ? gatedRegex(gate, re) : re);
    if (matcherCache.size > 6000) matcherCache.clear();
    matcherCache.set(key, made);
  }
  return [...made];
}

/** What of the text a card was found by (the word, for «why» of the screen); '' when it was not. */
export function matchedWord(matchers, text) {
  for (const re of matchers) {
    const found = re.exec(text);
    if (found) return String(found[1] ?? found[0]).trim();
  }
  return '';
}

const hits = (matchers, text) => matchers.some(re => re.test(text));

/** Does the narrator (or one of them) fit the scope: 'all' / undefined, or a list of narrator ids. */
export function narratorAllowed(scope, narratorIds) {
  if (!Array.isArray(scope)) return true;
  return (narratorIds ?? []).some(id => scope.includes(id));
}

const HABITAT_KEYS = ['регионы', 'естественный_ареал', 'биомы', 'экосистемы', 'ареал', 'зона'];

function habitatText(entry) {
  const parts = [];
  for (const key of HABITAT_KEYS) {
    const value = entry.fields?.[key];
    if (Array.isArray(value)) parts.push(...value);
    else if (value) parts.push(String(value));
  }
  return norm(parts.join(' | '));
}

// The words about the furniture of a room take long to put together; a plan that was not changed is the same object.
const furnitureTexts = new WeakMap();
function furnitureText(house, roomId) {
  let rooms = furnitureTexts.get(house.plan);
  if (!rooms) furnitureTexts.set(house.plan, rooms = new Map());
  const key = `${roomId}
${house.name}`;
  if (!rooms.has(key)) rooms.set(key, roomFurniture(house.plan, roomId, { house: house.name }));
  return rooms.get(key);
}

/**
 * data: the encyclopedia; selection: the chat's choice (core/worlds-chat.js);
 * scene: { messages: string[] (oldest → newest, no system messages), place: string, narratorIds: string[], cardNames?: { cardId: name } (the names of the character cards that clans link to), present?: string[] (the names and nicknames of everyone on stage, the persona too: who can know a secret), trip?: { worldId, entryIds, line, modeName?, reach?: [{ id, minutes, km }] } (the trip in progress; `reach`: other places within reach by the roads, told only when named) };
 * options: normalized settings (`tokens` budget, `recent`, `named`) and `count(text)` for tokens.
 */
export function planEncyclopedia(data, selection, scene = {}, options = {}) {
  const settings = normalizeEncyclopediaSettings(options);
  const count = typeof options.count === 'function' ? options.count : estimate;
  const worlds = new Map(data.worlds.map(world => [world.id, world]));
  const messages = (scene.messages ?? []).map(text => norm(text));
  const recentText = messages.slice(-settings.recent).join('\n');
  const lastText = messages.slice(-settings.named).join('\n');
  const placeText = norm(scene.place ?? '');
  const narratorIds = scene.narratorIds ?? [];
  const onStage = new Set((scene.present ?? []).map(normalizeAlias).filter(Boolean));
  // the trip in progress goes as a short passage of its own (if the world of the trip is on in this chat); the places along its route are «in the way»
  const tripWorld = scene.trip ? worlds.get(scene.trip.worldId) : null;
  const trip = tripWorld && worldIsOn(selection, tripWorld) && narratorAllowed(tripWorld.narrators, narratorIds) && scene.trip.line ? scene.trip : null;
  const tripIds = new Set(trip?.entryIds ?? []);

  // the characters on stage (scene.cards: { id, names, raceId }): their race is spoken of, their companions come with them
  const stageCards = (scene.cards ?? []).filter(card => card.names.some(name => onStage.has(normalizeAlias(name))));
  // companions of the player's hero are with them always (scene.persona: their names), listed on stage or not
  const owners = new Set([...onStage, ...(scene.persona ?? []).map(normalizeAlias).filter(Boolean)]);
  const ownerCards = (scene.cards ?? []).filter(card => card.names.some(name => owners.has(normalizeAlias(name))));

  const candidates = [];
  let notNarrated = 0;
  for (const entry of activeEntries(data, selection)) {
    const world = worlds.get(entry.worldId);
    if (!narratorAllowed(world?.narrators, narratorIds) || !narratorAllowed(entry.narrators, narratorIds)) { notNarrated += 1; continue; }
    candidates.push(entry);
  }
  const byId = new Map(candidates.map(entry => [entry.id, entry]));
  const bareCount = new Map();
  for (const entry of candidates) { const bare = norm(String(entry.name ?? '').replace(/\s*\(.*$/, '').trim()); if (bare) bareCount.set(bare, (bareCount.get(bare) ?? 0) + 1); }
  const ambiguous = new Set([...bareCount].filter(([, n]) => n > 1).map(([name]) => name));
  const matchers = new Map(candidates.map(entry => [entry.id, nameMatchers(entry, { ambiguous })]));
  const mentionedRecent = new Set();
  const mentionedLast = new Set();
  const wordOf = new Map(); // what of the posts the card was found by
  const inScene = new Set();
  // The scene may carry the whole name of a record (the chronicler takes it from the list): then that record is the place,
  // and the like-named rooms of other houses are not.
  const placeParts = new Set(String(scene.place ?? '').split(';').map(part => norm(part.trim())).filter(Boolean));
  const exactPlaces = new Set(candidates.filter(entry => placeParts.has(norm(entry.name))).map(entry => entry.id));
  for (const entry of candidates) {
    const m = matchers.get(entry.id);
    if (recentText && hits(m, recentText)) { mentionedRecent.add(entry.id); wordOf.set(entry.id, matchedWord(m, recentText)); }
    if (lastText && hits(m, lastText)) mentionedLast.add(entry.id);
    if (exactPlaces.size ? exactPlaces.has(entry.id) : placeText && hits(m, placeText)) inScene.add(entry.id);
  }
  const raceIds = new Set(stageCards.map(card => card.raceId).filter(Boolean));
  for (const entry of candidates) {
    if (raceIds.has(entry.id) && !mentionedRecent.has(entry.id)) { mentionedRecent.add(entry.id); wordOf.set(entry.id, 'раса героя в сцене'); }
    if (entry.type !== 'companion') continue;
    const here = (data.members ?? []).some(member => member.clanId === entry.id && (member.cardId ? ownerCards.some(card => card.id === member.cardId) : owners.has(normalizeAlias(member.name))));
    if (!here) continue;
    mentionedLast.add(entry.id);
    if (!mentionedRecent.has(entry.id)) { mentionedRecent.add(entry.id); wordOf.set(entry.id, 'хозяин в сцене'); }
  }
  // The homes of the characters on stage: the place a card is tied to as a resident goes with the card, without anybody naming it
  const homeIds = new Set();
  const residenceIds = new Set(); // the rooms where somebody on stage lives (their own room, not the house around it)
  const stageCardIds = new Set(stageCards.map(card => card.id));
  for (const member of data.members ?? []) {
    if (!member.cardId || !stageCardIds.has(member.cardId) || !byId.has(member.clanId)) continue;
    if (byId.get(member.clanId).type !== 'room' || VISITOR_ROLE.test(String(member.role ?? ''))) continue;
    residenceIds.add(member.clanId);
    // a character tied to a room of the house is tied to the house as well: its basic information and the list of its rooms go too
    for (let cursor = member.clanId, seen = new Set(); cursor && byId.has(cursor) && !seen.has(cursor) && byId.get(cursor).type === 'room'; cursor = byId.get(cursor).parentId) { seen.add(cursor); homeIds.add(cursor); }
  }
  const homeTalk = HOME_TALK.test(lastText);
  // Places marked by hand (the drawer): only they go. «Мы здесь» sends the whole record, what holds it and «Направляемся» send
  // the basic information alone; no other place comes in by the words of the posts.
  let markedHere = byId.has(scene.mark?.here) ? scene.mark.here : '';
  // The mark does not hold the story back: when the place of the scene names another record of the encyclopedia and says nothing of the marked one
  // (nor of what holds it or lies in it), the story has moved on, and the mark follows it to the most exact place named.
  let markFollowed = null;
  if (markedHere && !exactPlaces.has(markedHere) && inScene.size && !inScene.has(markedHere)) {
    const related = id => { for (let cursor = byId.get(id)?.parentId, seen = new Set(); cursor && !seen.has(cursor); cursor = byId.get(cursor)?.parentId) { if (cursor === markedHere) return true; seen.add(cursor); } return false; };
    const holdsMarked = id => { for (let cursor = byId.get(markedHere)?.parentId, seen = new Set(); cursor && !seen.has(cursor); cursor = byId.get(cursor)?.parentId) { if (cursor === id) return true; seen.add(cursor); } return false; };
    const named = [...inScene].filter(id => ENTRY_GROUPS.place.includes(byId.get(id)?.type));
    if (named.length && !named.some(id => related(id) || holdsMarked(id))) {
      const deepest = named.filter(id => !named.some(other => other !== id && byId.get(other)?.parentId === id));
      const to = deepest[0] ?? named[0];
      markFollowed = { from: byId.get(markedHere)?.name ?? '', to: byId.get(to)?.name ?? '' };
      markedHere = to;
    }
  }
  const markedGoing = byId.has(scene.mark?.going) ? scene.mark.going : '';
  const placed = Boolean(markedHere || markedGoing);
  if (placed) { inScene.clear(); if (markedHere) inScene.add(markedHere); }
  const aboutOnly = new Set(markedGoing ? [markedGoing] : []);
  for (let cursor = byId.get(markedHere)?.parentId; cursor && byId.has(cursor) && !aboutOnly.has(cursor); cursor = byId.get(cursor).parentId) aboutOnly.add(cursor);
  // A room of the house the scene is in is found by its bare name («Кухня», «Комната Майки»): the house is the place already, so it need not be
  // named again in the post, and the kitchens of other houses stay out. (Elsewhere a room is found only when its house is named alongside.)
  const houseOfScene = new Set(inScene);
  for (const id of inScene) for (let cursor = byId.get(id)?.parentId; cursor && !houseOfScene.has(cursor); cursor = byId.get(cursor)?.parentId) houseOfScene.add(cursor);
  for (const entry of candidates) {
    if (entry.type !== 'room' || !houseOfScene.has(entry.parentId)) continue;
    const own = nameMatchers(entry, { ambiguous: new Set(), bare: true });
    if (!mentionedRecent.has(entry.id) && recentText && hits(own, recentText)) { mentionedRecent.add(entry.id); wordOf.set(entry.id, matchedWord(own, recentText)); }
    if (!mentionedLast.has(entry.id) && lastText && hits(own, lastText)) mentionedLast.add(entry.id);
    if (!placed && placeText && hits(own, placeText)) inScene.add(entry.id);
  }
  // The house record already says which room lies where, so the other rooms of the house in the scene are not kept for eight posts: one that was
  // named only long ago (not in the last few posts), is not the place of the scene and nobody on stage lives in it, waits until it is named again.
  for (const entry of candidates) {
    if (entry.type === 'room' && houseOfScene.has(entry.parentId) && !inScene.has(entry.id) && !residenceIds.has(entry.id) && !mentionedLast.has(entry.id)) mentionedRecent.delete(entry.id);
  }
  // the place of the scene and what holds it (the country of the city)
  const holders = new Set(inScene);
  for (const id of inScene) for (let cursor = byId.get(id)?.parentId; cursor && !holders.has(cursor); cursor = byId.get(cursor)?.parentId) holders.add(cursor);
  const holderNames = [...holders].map(id => norm(byId.get(id)?.name)).filter(name => name.length >= 3);
  // what is tied to the scene or to what was just named
  const adjacent = new Map();
  const tie = (a, b) => { if (!byId.has(a) || !byId.has(b)) return; (adjacent.get(a) ?? adjacent.set(a, new Set()).get(a)).add(b); (adjacent.get(b) ?? adjacent.set(b, new Set()).get(b)).add(a); };
  for (const entry of candidates) if (entry.parentId) tie(entry.id, entry.parentId);
  for (const entry of candidates) if (entry.kinOf) tie(entry.id, entry.kinOf); // a variant and its base species go together
  for (const link of data.links ?? []) tie(link.fromId, link.toId);
  const nearIds = new Set();
  // The rooms of a house are not neighbours of the house: the house record already lists them (and where each lies), so a room goes only when
  // it is the place of the scene or is named, not just because the house is.
  const isRoomOfHouse = (child, holder) => byId.get(child)?.type === 'room' && byId.get(child)?.parentId === holder;
  for (const id of new Set([...inScene, ...mentionedRecent])) for (const other of adjacent.get(id) ?? []) if (!isRoomOfHouse(other, id)) nearIds.add(other);

  // what is spoken of: named in the posts or the place of the scene; the base species of such a variant too
  const spoken = new Set([...inScene, ...mentionedRecent]);
  for (const id of [...spoken]) { const base = byId.get(id)?.kinOf; if (base) spoken.add(base); }

  // the habitat of a record is put together once, not for each of its sections
  const habitats = new Map();
  const habitatOf = entry => habitats.get(entry.id) ?? habitats.set(entry.id, habitatText(entry)).get(entry.id);
  const sectionHit = (entry, section) => {
    const rule = section.when;
    // an expression of the world is of use only when the narrator has it before it writes: its meaning goes with every reply
    if (entry.type === 'expression' && section.kind === 'essence' && rule !== 'secret' && rule !== 'never') return { tier: TIER.always, rule: 'always', note: 'живая речь мира' };
    if (rule === 'always') return { tier: TIER.always, rule };
    if (rule === 'home') return homeIds.has(entry.id) ? { tier: TIER.home, rule, note: 'здесь живёт герой, который сейчас в сцене' } : null;
    if (rule === 'scene') {
      if (section.title === PLAN_TITLE && homeIds.has(entry.id) && homeTalk) return { tier: TIER.home, rule: 'home', note: 'речь о доме, где живёт герой сцены: планировка' };
      if (holders.has(entry.id)) return { tier: TIER.scene, rule };
      const habitat = holderNames.length ? habitatOf(entry) : '';
      if (habitat && holderNames.some(name => habitat.includes(name))) return { tier: TIER.scene, rule, note: 'место сцены входит в ареал' };
      return null;
    }
    if (rule === 'named') return mentionedLast.has(entry.id) ? { tier: TIER.named, rule, note: `название встретилось в последних ${settings.named} постах` } : null;
    if (rule === 'travel') {
      if (tripIds.has(entry.id)) return { tier: TIER.travel, rule, note: 'на маршруте героев' };
      return mentionedLast.has(entry.id) ? { tier: TIER.travel, rule } : null;
    }
    // what stands in the room the scene is in goes without the room being named
    if (section.kind === 'furniture' && inScene.has(entry.id)) return { tier: TIER.scene, rule: 'scene', note: 'обстановка комнаты, где идёт сцена' };
    if (rule === 'mention') return mentionedRecent.has(entry.id) ? { tier: TIER.mention, rule, note: `в последних ${settings.recent} постах встретилось «${wordOf.get(entry.id) || entry.name}»` } : null;
    if (rule === 'keys') {
      const key = (section.keys ?? []).find(word => recentText && keyMatcher(word)?.test(recentText));
      return key ? { tier: TIER.keys, rule, note: `ключевое слово «${key}»` } : null;
    }
    // details go when the record itself is spoken of; a mere neighbour gives its basic information alone
    if (rule === 'near') {
      if (spoken.has(entry.id)) return { tier: TIER.near, rule };
      return nearIds.has(entry.id) && section.kind === 'essence' ? { tier: TIER.near, rule } : null;
    }
    if (rule === 'secret') {
      const here = (section.knows ?? []).filter(name => onStage.has(normalizeAlias(name)));
      return here.length ? { tier: TIER.secret, rule, note: `секрет: в сцене ${here.join(', ')}` } : null;
    }
    return null;
  };

  const items = [];
  let idle = 0;
  /** The members of a clan go as one more section of the card (they are written once, in «Члены рода»): names of the cards come from scene.cardNames. */
  const membersSection = entry => {
    // the people of an organization go inside its own section, by the rule chosen there
    if (!MEMBER_TYPES.includes(entry.type) || entry.type === 'organization') return [];
    const names = scene.cardNames ?? {};
    const lines = (data.members ?? []).filter(member => member.clanId === entry.id)
      .map(member => ({ name: member.cardId ? names[member.cardId] : member.name, role: member.role, branch: member.branch })).filter(member => member.name)
      .map(member => `${member.name}${member.role ? ` — ${member.role}` : ''}${member.branch ? ` (${member.branch})` : ''}`);
    return lines.length ? [{ id: `members:${entry.id}`, kind: 'members', title: entry.type === 'clan' ? 'Члены рода' : entry.type === 'room' ? 'Кто здесь живёт и бывает' : entry.type === 'companion' ? 'Хозяева' : 'Участники', text: lines.join('; '), when: 'mention', keys: [] }] : [];
  };
  const ownSections = entry => {
    if (entry.type !== 'organization') return entry.sections;
    const names = scene.cardNames ?? {};
    const lines = (data.members ?? []).filter(member => member.clanId === entry.id)
      .map(member => ({ member, name: member.cardId ? names[member.cardId] : member.name })).filter(item => item.name)
      .map(item => `- ${memberLine(item.member, item.name)}`).join('\n');
    return entry.sections.map(section => (section.kind === 'people' && lines ? { ...section, text: [lines, section.text].filter(text => text.trim()).join('\n\n') } : section));
  };
  /** Who lives in this very room: a room of two is shared, and neither thinks of it as the other's. */
  const residentsSection = entry => {
    if (!residenceIds.has(entry.id)) return [];
    const names = scene.cardNames ?? {};
    const people = [...new Set((data.members ?? []).filter(member => member.clanId === entry.id && !VISITOR_ROLE.test(String(member.role ?? '')))
      .map(member => (member.cardId ? names[member.cardId] : member.name)).filter(Boolean))];
    if (!people.length) return [];
    const house = byId.get(entry.parentId)?.type === 'room' ? byId.get(entry.parentId).name : '';
    const text = people.length > 1
      ? `${people.join(', ')} live in this room together: it is ONE shared room, the same place for all of them (nobody has another room of their own here). They know each other are in it and treat it as common ground.`
      : `${people[0]} lives in this room: it is their own room.`;
    return [{ id: `residents:${entry.id}`, kind: 'residents', title: 'Кто здесь живёт', text: `${text}${house ? ` The room is part of «${house}».` : ''}`, when: 'home', keys: [] }];
  };
  /** What the house has: its rooms by name (from the plan, else its own rooms), said to go every reply while one who lives here is on stage. */
  const homeSection = entry => {
    if (!homeIds.has(entry.id)) return [];
    const bare = name => String(name ?? '').replace(/\s*\([^)]*\)\s*$/, '').trim();
    const fromPlan = (entry.plan?.floors ?? []).flatMap(floor => (floor.rooms ?? []).map(room => bare(byId.get(room.entryId)?.name ?? room.name)));
    const own = candidates.filter(other => other.parentId === entry.id && other.type === 'room').map(other => bare(other.name));
    const rooms = [...new Set((fromPlan.length ? fromPlan : own).filter(name => name && !PLACEHOLDER_ROOM.test(name)))]; // «Новая комната» tells nothing
    if (!rooms.length) return [];
    return [{ id: `rooms:${entry.id}`, kind: 'rooms', title: 'Какие в доме есть помещения', text: `${rooms.join(', ')}. These are all the rooms of the house: there is no other room (no study, library, office, guest room, guest zone or spare bedroom unless it is listed; a person who has a study in another place or in his canon has none here). Do not invent a room, a door or a zone; if the story needs a place that is not listed, use only the listed ones or say that there is none. The same goes for windows, balconies, terraces, fences and gates: only those the plan names exist.`, when: 'home', keys: [] }];
  };
  /** Who lives in the house and in which room: every housemate knows the others and whose room is whose, even in passing. */
  const housematesSection = entry => {
    if (!homeIds.has(entry.id)) return [];
    const names = scene.cardNames ?? {};
    const bare = name => String(name ?? '').replace(/\s*\([^)]*\)\s*$/, '').trim();
    const inHouse = id => { for (let cursor = id, seen = new Set(); cursor && byId.has(cursor) && !seen.has(cursor); cursor = byId.get(cursor).parentId) { seen.add(cursor); if (cursor === entry.id) return true; } return false; };
    const rooms = new Map();
    for (const member of data.members ?? []) {
      const room = byId.get(member.clanId);
      if (!room || room.type !== 'room' || !inHouse(room.id) || VISITOR_ROLE.test(String(member.role ?? ''))) continue;
      const person = member.cardId ? names[member.cardId] : member.name;
      if (!person) continue;
      if (!rooms.has(room.id)) rooms.set(room.id, new Set());
      rooms.get(room.id).add(person);
    }
    const people = new Set([...rooms.values()].flatMap(set => [...set]));
    if (people.size < 2) return [];
    const lines = [...rooms].map(([id, set]) => {
      const who = [...set];
      const place = id === entry.id ? 'the house in general (no room of their own)' : `«${bare(byId.get(id).name)}»`;
      return `${who.join(' and ')} — ${place}${who.length > 1 && id !== entry.id ? ' (one room for them both)' : ''}`;
    });
    return [{ id: `housemates:${entry.id}`, kind: 'housemates', title: 'Кто живёт в доме и где', text: `${lines.join('; ')}. They all live under one roof and know each other, know who has which room and who is at home; they can mention a housemate or his room in passing, as people who live together do. Nobody has a room of their own beyond this list.`, when: 'home', keys: [] }];
  };
  /** How a beast carries people: a speed written in the card must not turn a rare beast into ordinary transport. */
  const rideSection = entry => {
    if (!RIDE_TYPES.includes(entry.type) || !entry.ride) return [];
    const { speed, run, used, tame } = entry.ride;
    const paces = [speed ? `шагом около ${speed} км/ч` : '', run ? `бегом около ${run} км/ч` : ''].filter(Boolean).join(', ');
    const about = paces ? ` (${paces})` : '';
    // how it is tamed is said only when the author chose it: nothing is guessed
    const taming = { none: 'Приручить нельзя.', hard: 'Приручить трудно.', easy: 'Приручить легко.' }[tame] ?? '';
    const text = entry.type === 'companion' ? (paces ? `Может везти своих хозяев${about}. Это редкость и есть только у них: другим героям такой транспорт не давай без прямого указания автора.` : '')
      : [taming, used ? `Широко используется как транспорт${about}.` : speed || run ? 'Как обычный транспорт не используется: не давай героям ездить на нём без прямого указания автора.' : ''].filter(Boolean).join(' ');
    return text ? [{ id: `ride:${entry.id}`, kind: 'ride', title: 'Как средство передвижения', text, when: 'mention', keys: [] }] : [];
  };
  const placeKinds = new Set(ENTRY_GROUPS.place);
  // a marked place (or what holds it) with a pin on a drawn map brings the whole map in words, once; only the places that are on
  const mapSections = new Map();
  const told = new Set();
  // the pin of a place on a map: its own, or of what holds it
  const pinOn = (map, id) => { for (let cursor = id, seen = new Set(); cursor && !seen.has(cursor); cursor = byId.get(cursor)?.parentId) { seen.add(cursor); if (map.pins.some(pin => pin.entryId === cursor)) return cursor; } return ''; };
  const way = map => {
    const from = markedHere && pinOn(map, markedHere);
    const to = markedGoing && pinOn(map, markedGoing);
    if (!from || !to || from === to || trip?.mapId === map.id) return ''; // a trip on this map tells the way itself
    const names = Object.fromEntries(map.pins.filter(pin => byId.has(pin.entryId)).map(pin => [pin.entryId, byId.get(pin.entryId).name]));
    return routeWords(routeOnMap(data, map, from, to, { names }), names[from], names[to]);
  };
  for (const id of [markedHere, markedGoing].filter(Boolean)) {
    let map = null;
    for (let cursor = id, seen = new Set(); cursor && !map && !seen.has(cursor); cursor = byId.get(cursor)?.parentId) { seen.add(cursor); map = (data.maps ?? []).find(item => item.town && item.pins.some(pin => pin.entryId === cursor)); }
    if (!map || told.has(map.id)) continue;
    told.add(map.id);
    const about = Object.fromEntries(map.pins.map(pin => [pin.entryId, byId.get(pin.entryId)?.sections.find(section => section.text.trim() && section.when !== 'secret' && section.when !== 'never')?.text ?? '']));
    mapSections.set(id, { id: `map:${map.id}`, kind: 'map', title: `Карта «${map.name}»`, text: [way(map), describeTown(townPlanOf(map, candidates), map.name, about)].filter(Boolean).join('\n'), when: 'scene', keys: [] });
  }
  // a picture map with distances: only the way itself
  if (markedHere && markedGoing && !told.size) {
    for (const map of data.maps ?? []) {
      const text = !map.town && !map.build && map.kmPerPx > 0 ? way(map) : '';
      if (text) { mapSections.set(markedHere, { id: `map:${map.id}`, kind: 'map', title: `Путь по карте «${map.name}»`, text, when: 'scene', keys: [] }); break; }
    }
  }
  // the furniture put on the plan of a house goes with the card of its room: while we are there, or when the room is named
  const furniture = new Map();
  for (const house of data.entries) {
    if (!house.plan || house.archived) continue;
    for (const room of house.plan.floors.flatMap(floor => floor.rooms)) {
      if (!room.entryId || !(room.items?.length || room.openings?.length)) continue;
      const text = furnitureText(house, room.id);
      if (text) furniture.set(room.entryId, { id: `furniture:${room.entryId}`, kind: 'furniture', title: FURNITURE_TITLE, text, when: 'mention', keys: [] });
    }
  }
  const holdsUs = id => { for (let cursor = markedHere, seen = new Set(); cursor && !seen.has(cursor); cursor = byId.get(cursor)?.parentId) { if (cursor === id) return true; seen.add(cursor); } return false; };
  /** What a place gives while places are marked by hand; undefined: this record goes by its own rules. */
  const markedHit = (entry, section) => {
    if (!placed || !placeKinds.has(entry.type)) return undefined;
    if (homeIds.has(entry.id) && entry.id !== markedHere && !aboutOnly.has(entry.id) && (section.when === 'home' || section.kind === 'essence' || (section.title === PLAN_TITLE && homeTalk))) return sectionHit(entry, section);
    if (entry.id === markedHere) return section.when === 'secret' ? sectionHit(entry, section) : { tier: TIER.scene, rule: 'scene', note: 'отмечено: мы здесь' };
    if (section.when === 'always') return { tier: TIER.always, rule: 'always' };
    if (section.kind === 'furniture') return holdsUs(entry.id) ? { tier: TIER.scene, rule: 'scene', note: 'обстановка комнаты, где мы' } : null;
    if (section.kind === 'map') return { tier: TIER.scene, rule: 'scene', note: 'карта: отмеченное место на ней' };
    // the layout of the house we are in (or go to) goes with its basics
    if (aboutOnly.has(entry.id) && section.title === PLAN_TITLE) return { tier: TIER.scene, rule: 'scene', note: 'планировка дома' };
    if (aboutOnly.has(entry.id) && section.kind === 'essence' && section.when !== 'secret') return { tier: TIER.scene, rule: 'scene', note: entry.id === markedGoing ? 'отмечено: направляемся' : 'место, где мы, внутри этого' };
    return null;
  };
  for (const entry of candidates) {
    const texted = [...ownSections(entry), ...homeSection(entry), ...housematesSection(entry), ...residentsSection(entry), ...membersSection(entry), ...rideSection(entry), ...(mapSections.has(entry.id) ? [mapSections.get(entry.id)] : []), ...(furniture.has(entry.id) ? [furniture.get(entry.id)] : [])].filter(section => section.text.trim());
    const hitsHere = [];
    const skipped = [];
    for (const section of texted) {
      if (section.when === 'never') { skipped.push({ section, status: 'skipped', why: RULE_NOTES.never }); continue; }
      if (section.when === 'secret' && !(section.knows ?? []).length) { skipped.push({ section, status: 'skipped', why: 'секрет: не указано, кто знает' }); continue; }
      const byMark = markedHit(entry, section);
      const hit = byMark === undefined ? sectionHit(entry, section) : byMark;
      if (hit) hitsHere.push({ section, ...hit });
      else skipped.push({ section, status: 'waiting', why: section.when === 'secret' ? `ждёт: никого из знающих (${section.knows.join(', ')}) нет в сцене` : `ждёт: ${RULE_NOTES[section.when]}` });
    }
    const essence = texted.find(section => section.kind === 'essence');
    // a neighbour with details «near»: they wait, its basic information still goes
    if (!hitsHere.length && essence && essence.when !== 'secret' && essence.when !== 'never' && nearIds.has(entry.id) && !(placed && placeKinds.has(entry.type)) && texted.some(section => section.when === 'near')) {
      hitsHere.push({ section: essence, tier: TIER.near, rule: 'near', note: 'рядом с упомянутым: только базовая информация' });
      const at = skipped.findIndex(item => item.section.id === essence.id);
      if (at >= 0) skipped.splice(at, 1);
    }
    if (!hitsHere.length) { idle += 1; continue; }
    if (essence && !hitsHere.some(hit => hit.section.id === essence.id) && essence.when !== 'secret' && essence.when !== 'never') {
      const best = Math.min(...hitsHere.map(hit => hit.tier));
      hitsHere.unshift({ section: essence, tier: best, rule: essence.when, note: 'суть идёт вместе с другими разделами записи' });
      const at = skipped.findIndex(item => item.section.id === essence.id);
      if (at >= 0) skipped.splice(at, 1);
    }
    for (const hit of hitsHere) items.push({ entry, section: hit.section, tier: hit.tier, rule: hit.rule, why: hit.note ?? RULE_NOTES[hit.rule], status: 'planned' });
    for (const item of skipped) items.push({ entry, section: item.section, tier: 99, rule: item.section.when, why: item.why, status: item.status });
  }

  // the budget: the most important first; an entry's header costs a little once
  const typeLabel = entry => entry.type;
  const order = [...new Set(items.filter(item => item.status === 'planned').sort((a, b) => a.tier - b.tier).map(item => item.entry.id))];
  const bestTier = new Map();
  for (const item of items) if (item.status === 'planned') bestTier.set(item.entry.id, Math.min(bestTier.get(item.entry.id) ?? 99, item.tier));
  // other places by the roads from where the party is: told only when somebody has just named one (a change of the road or the goal, a talk about it)
  let tripText = trip?.line ?? '';
  if (trip?.reach?.length) {
    const named = trip.reach.filter(item => mentionedRecent.has(item.id) && byId.has(item.id)).slice(0, 8);
    if (named.length) tripText += `\nFrom where the party is now${trip.modeName ? ` (by ${trip.modeName})` : ''}, along the known roads: ${named.map(item => `${byId.get(item.id).name} — about ${formatSpan(item.minutes)} (${Math.round(item.km)} km)`).join('; ')}.`;
  }
  const tripTokens = trip ? count(tripText) + 2 : 0;
  // a built town whose place takes part: its streets and travel times, once
  const nameOf = new Map(candidates.map(entry => [entry.id, entry.name]));
  let cityText = '';
  for (const map of data.maps ?? []) {
    if (!map.build) continue;
    const from = [markedHere, ...order].filter(Boolean).map(id => pinOn(map, id)).find(Boolean)
      ?? (order.includes(map.build.entryId) ? map.pins.find(pin => nameOf.has(pin.entryId))?.entryId : '');
    if (!from) continue;
    cityText = cityBrief(map, from, nameOf);
    // never more than a third of the room of the encyclopedia: then only the nearest places
    if (cityText && count(cityText) > settings.tokens / 3) cityText = cityBrief(map, from, nameOf, 4);
    break;
  }
  const cityTokens = cityText ? count(cityText) + 2 : 0;
  let left = settings.tokens - tripTokens - cityTokens;
  const headerPaid = new Set();
  const planned = items.filter(item => item.status === 'planned').sort((a, b) => a.tier - b.tier || (a.section.kind === 'essence' ? -1 : 1) - (b.section.kind === 'essence' ? -1 : 1));
  for (const item of planned) {
    const header = headerPaid.has(item.entry.id) ? 0 : count(`## ${item.entry.name} (${typeLabel(item.entry)})`) + 2;
    item.tokens = count(`${item.section.title}\n${item.section.text}`) + 3;
    if (item.tokens + header <= left) { left -= item.tokens + header; headerPaid.add(item.entry.id); item.status = 'sent'; }
    else { item.status = 'dropped'; item.why = `не влезло в лимит (${settings.tokens} ток.)`; }
  }
  for (const item of items) if (item.tokens == null) item.tokens = count(`${item.section.title}\n${item.section.text}`) + 3;
  // how much more room it would take to send everything that was planned (what the warning offers to raise the limit to)
  let missing = 0;
  const seen = new Set(headerPaid);
  for (const item of planned) {
    if (item.status !== 'dropped') continue;
    missing += item.tokens + (seen.has(item.entry.id) ? 0 : count(`## ${item.entry.name} (${typeLabel(item.entry)})`) + 2);
    seen.add(item.entry.id);
  }
  const needed = settings.tokens - left + missing;
  const maxLimit = ENCYCLOPEDIA_LIMITS.tokens[1];
  const suggest = Math.min(maxLimit, Math.ceil((needed + 50) / 100) * 100);

  // the text: entries by importance, in each the essence first
  const sent = items.filter(item => item.status === 'sent');
  const entriesSent = order.filter(id => sent.some(item => item.entry.id === id)).sort((a, b) => bestTier.get(a) - bestTier.get(b));
  const parts = [];
  const speech = []; // the expressions: one short list instead of a card each
  for (const id of entriesSent) {
    const mine = sent.filter(item => item.entry.id === id).sort((a, b) => (a.section.kind === 'essence' ? -1 : 0) - (b.section.kind === 'essence' ? -1 : 0) || entryOrder(a, b));
    const entry = mine[0].entry;
    if (entry.type === 'expression' && mine.every(item => item.section.when !== 'secret')) {
      speech.push(`- «${entry.name}»${mine.map(item => ` — ${item.section.kind === 'essence' ? '' : `${item.section.title.toLocaleLowerCase('ru')}: `}${item.section.text.replace(/\s+/g, ' ').trim()}`).join('')}`);
      continue;
    }
    const lines = [`## ${entry.name} (${typeLabel(entry)}${worlds.get(entry.worldId) && data.worlds.length > 1 ? `, ${worlds.get(entry.worldId).name}` : ''})`];
    for (const item of mine) {
      const mark = item.section.when === 'secret' ? secretMark(item.section) : '';
      lines.push(item.section.kind === 'essence' ? `${mark ? `${mark} ` : ''}${item.section.text}` : `### ${item.section.title}${mark ? ` ${mark}` : ''}\n${item.section.text}`);
    }
    parts.push(lines.join('\n'));
  }
  if (speech.length) parts.push([SPEECH_HEAD, ...speech].join('\n'));
  const body = [...(trip ? [tripText] : []), ...(cityText ? [cityText] : []), ...parts];
  const block = body.length ? `${WRAP_HEAD}\n${body.join('\n\n')}\n\n${wrapRules(sent.some(item => item.section.when === 'secret'))}` : '';
  return {
    items, block, tokens: block ? count(block) : 0, budget: settings.tokens, settings, markFollowed,
    entriesSent: entriesSent.length, sectionsSent: sent.length, dropped: items.filter(item => item.status === 'dropped').length,
    needed, suggest, suggestEnough: needed <= maxLimit, short: missing,
    trip: trip ? { tokens: tripTokens, line: tripText } : null,
    city: cityText ? { tokens: cityTokens, text: cityText } : null,
    idle, notNarrated, activeCount: candidates.length,
    worldsOn: data.worlds.filter(world => worldIsOn(selection, world)).length,
  };
}

function entryOrder(a, b) {
  const at = item => { const index = item.entry.sections.findIndex(section => section.id === item.section.id); return index < 0 ? Number.MAX_SAFE_INTEGER : index; }; // the members of a clan stand last
  return at(a) === at(b) ? 0 : at(a) < at(b) ? -1 : 1;
}
