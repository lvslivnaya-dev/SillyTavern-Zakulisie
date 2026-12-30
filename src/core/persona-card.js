/**
 * The card of a persona: what the others can see in her, and the records about her that depend on who is on stage.
 *
 * A persona card is a card of the character library (core/location-library.js) marked `persona: true`: the same folders, gallery,
 * editor, names with their case forms, closet and translation. Its sections are those of the persona template (what shows from
 * outside: Visual, Voice, Public Info), and it has what a character's card has not:
 *   records[] = [record]   record = { id, text, about[], knows[], aboutIds[], knowsIds[], secret, off }
 *            about, knows — the characters the record concerns / who know it, as names (a name or a nickname typed in);
 *            aboutIds, knowsIds — the same, tied straight to cards of the library (a card is found in the chat by whoever it is attached to);
 *            none of the four = about her for everyone;
 *            secret — known only to about + knows; it also becomes a secret of the scene when a chat with her opens (see index.js, syncPersonaSecrets);
 *            condition — for a secret: when it comes out, in words.
 * The switch «send the persona» is in the extension settings:
 *   settings = { version: 1, enabled, cards: [legacy] }
 *
 * What goes out (buildPersonaPrompt): the sections, and the records whose people are on stage
 * (any of them — so that the one who knows is never left without what he knows). Pure: no DOM, no SillyTavern.
 */
import { normalizeAlias, uniqueId } from './ids.js';
import { filledSections, sectionText } from './character-cards.js';
import { bodyLine } from './intim.js';

export const PERSONA_VERSION = 1;
export const PERSONA_LIMITS = Object.freeze({ records: 80, name: 80, text: 700, people: 12, promptCharacters: 12000 });
export const PERSONA_TAG = 'PERSONA';

const clone = value => JSON.parse(JSON.stringify(value));
const line = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const prose = (value, max) => String(value ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
const unique = list => [...new Set(list)];

/** The settings: the switch. `cards` is what an earlier version kept here; it moves to the library (migratePersonaCards). */
export function emptyPersonaCards() {
  return { version: PERSONA_VERSION, enabled: true, cards: [] };
}

/** «Рэн, Мику» → ['Рэн', 'Мику']: the names typed in one field. */
export function splitPeople(value) {
  const list = Array.isArray(value) ? value : String(value ?? '').split(/[,;\n]/);
  return unique(list.map(item => line(item, PERSONA_LIMITS.name)).filter(Boolean)).slice(0, PERSONA_LIMITS.people);
}

const cardIds = value => unique((Array.isArray(value) ? value : []).map(id => line(id, 80)).filter(Boolean)).slice(0, PERSONA_LIMITS.people);

/** A tidy list of records (a record without text is dropped; ids stay unique). */
export function cleanRecords(raw) {
  const seen = new Set();
  const records = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    const text = prose(item?.text, PERSONA_LIMITS.text);
    if (!text) continue;
    let id = typeof item.id === 'string' && item.id ? item.id : '';
    if (!id || seen.has(id)) id = uniqueId('prec');
    seen.add(id);
    records.push({
      id, text,
      about: splitPeople(item.about),
      knows: splitPeople(item.knows),
      aboutIds: cardIds(item.aboutIds),
      knowsIds: cardIds(item.knowsIds),
      secret: item.secret === true,
      // when a secret record comes out (in words; the model judges by meaning); only for a secret
      condition: item.secret === true ? line(item.condition, 300) : '',
      off: item.off === true,
    });
    if (records.length >= PERSONA_LIMITS.records) break;
  }
  return records;
}

/**
 * The three looks of a card (a persona or a character) and who has seen each:
 *   looks = { seenByIds[], then: { text, recognize, byIds[] }, after: { text, byIds[] } }
 * seenByIds — who has seen the ordinary look (the section «Внешность»); then — how one looked before, by what one can be known
 * in spite of it and who remembers that; after — the look after a change (the newest one) and who has seen it. Only cards of the
 * library are chosen (never typed names). Nobody chosen = nobody knows, unless their own card or the story says otherwise.
 */
export function cleanLooks(raw) {
  const then = raw?.then ?? {};
  const text = prose(then.text, PERSONA_LIMITS.text);
  const afterText = prose(raw?.after?.text, PERSONA_LIMITS.text);
  const seenByIds = cardIds(raw?.seenByIds);
  if (!text && !afterText && !seenByIds.length) return null;
  return { seenByIds, then: { text, recognize: line(then.recognize, 300), byIds: cardIds(then.byIds) }, after: { text: afterText, byIds: cardIds(raw?.after?.byIds) } };
}

/** The looks as the editor holds them. */
export const looksToDraft = looks => ({
  seenByIds: [...(looks?.seenByIds ?? [])],
  then: { text: looks?.then?.text ?? '', recognize: looks?.then?.recognize ?? '', byIds: [...(looks?.then?.byIds ?? [])] },
  after: { text: looks?.after?.text ?? '', byIds: [...(looks?.after?.byIds ?? [])] },
});

/** …and back to what the card stores (null when there is nothing). */
export const looksFromDraft = draft => cleanLooks(draft);

/** Tolerant: anything broken becomes an empty settings object. */
export function normalizePersonaCards(raw) {
  if (!raw || typeof raw !== 'object') return emptyPersonaCards();
  return { version: PERSONA_VERSION, enabled: raw.enabled !== false, cards: Array.isArray(raw.cards) ? raw.cards : [] };
}

/**
 * The persona card among the cards of the library: the one the chat chose (`id`), else by the SillyTavern persona (`avatar`),
 * else by her name or an alias of it.
 */
export function findPersonaCard(cards, { id = '', avatar = '', names = [] } = {}) {
  const personas = (cards ?? []).filter(card => card?.persona);
  const chosen = id ? personas.find(card => card.id === id) : null;
  if (chosen) return chosen;
  const byAvatar = avatar ? personas.find(card => card.avatar === avatar) : null;
  if (byAvatar) return byAvatar;
  const wanted = new Set(names.filter(Boolean).map(normalizeAlias));
  return personas.find(card => [card.name, ...(card.aliases ?? [])].some(name => wanted.has(normalizeAlias(name)))) ?? null;
}

/**
 * The cards an earlier version kept in the settings → the fields of persona cards of the library, [{ name, aliases, avatar, words, sections, records }].
 */
export function migratePersonaCards(settingsCards) {
  const list = [];
  for (const old of Array.isArray(settingsCards) ? settingsCards : []) {
    const name = line(old?.name, PERSONA_LIMITS.name);
    if (!name) continue;
    const sections = [['visual', 'Visual', old.looks], ['voice', 'Voice', old.voice]].filter(([, , text]) => String(text ?? '').trim())
      .map(([kind, title, text]) => ({ kind, title, text }));
    list.push({
      name, aliases: splitPeople(old.aliases), avatar: line(old.avatar, 200), words: Array.isArray(old.words) ? old.words : undefined,
      sections, records: cleanRecords(old.records),
    });
  }
  return list;
}

/**
 * The records that go out now: not switched off, and either for everyone
 * (nobody named) or with any of the people it names on stage. `present` = names and aliases of those on stage,
 * `presentCardIds` = the library cards attached to them (a record tied to a card finds its character whatever the name is).
 */
export function selectPersonaRecords(card, { present = [], presentCardIds = [] } = {}) {
  const here = new Set(present.filter(Boolean).map(normalizeAlias));
  const cardsHere = new Set(presentCardIds);
  return (card?.records ?? []).filter(record => {
    if (record.off) return false;
    const names = unique([...record.about, ...record.knows]);
    const ids = unique([...(record.aboutIds ?? []), ...(record.knowsIds ?? [])]);
    return (!names.length && !ids.length) || names.some(name => here.has(normalizeAlias(name))) || ids.some(id => cardsHere.has(id));
  });
}

/** Said once in the rules of a block: the looks of others are not common knowledge. */
export const LOOKS_RULE = 'Looks are not common knowledge: a character knows beforehand how another looks (now, earlier or after a change) only if the sheet lists them as having seen it, or their own sheet or the story says so. Otherwise they learn it only by seeing it.';

const flat = text => String(text).replace(/\s*\n\s*/g, ' ');

/** The lines about the looks of a card for the characters on stage (their cards): who of them has seen which. */
export function looksLines(card, { presentCardIds = [], cardNames = new Map() } = {}) {
  const looks = card?.looks;
  if (!looks) return [];
  const here = new Set(presentCardIds.filter(id => id && id !== card.id));
  const namesOf = ids => (ids ?? []).filter(id => here.has(id)).map(id => cardNames.get(id)).filter(Boolean).join(', ');
  const lines = [];
  const seen = namesOf(looks.seenByIds);
  if (seen) lines.push(`usual looks already seen by: ${seen}`);
  if (looks.then?.text) {
    const remember = namesOf(looks.then.byIds);
    lines.push(`looks earlier (in the past, not now): ${flat(looks.then.text)}`);
    if (remember) {
      lines.push(`remembered like this by: ${remember}. Whoever of them has not seen this person since does not know what they look like now; in what they say and think, picture the earlier look`);
      lines.push(`recognition: they CAN recognize this person, and the story must let it happen: by ${looks.then.recognize || 'the eyes, the voice, the manner, the way of moving'}`);
    } else lines.push('nobody in the scene saw or knows of this earlier look, unless their own sheet or the story says so');
  }
  if (looks.after?.text) {
    const knows = namesOf(looks.after.byIds);
    lines.push(`looks after a change (how this person looks NOW; it overrides the older looks where they differ): ${flat(looks.after.text)}`);
    lines.push(knows
      ? `the new look already seen by: ${knows}; anyone else sees it for the first time and does not expect it`
      : 'nobody in the scene has seen or heard of this new look yet, unless their own sheet or the story says so: they react to it as new');
  }
  return lines;
}

const RULES = Object.freeze([
  LOOKS_RULE,
  'This is only what the others can see or know about the persona. Never write her words, thoughts or actions.',
  'A record marked secret is known only to the people listed in it: nobody else knows it, hints at it or reacts to it.',
  'Whoever is named in a record knows it as written, so they behave consistently with it in every scene.',
]);

/** The wrapped block, or '' when there is nothing to say. */
export function buildPersonaPrompt(card, { present = [], presentCardIds = [], cardNames = new Map(), race = '', maxCharacters = PERSONA_LIMITS.promptCharacters } = {}) {
  if (!card) return '';
  const lines = [];
  if (card.gender === 'female' || card.gender === 'male') lines.push(`gender: ${card.gender}`);
  if (race) lines.push(`race: ${race}`);
  if (bodyLine(card)) lines.push(bodyLine(card));
  for (const section of filledSections(card)) {
    const text = sectionText(section).replace(/\s*\n\s*/g, ' ');
    const label = section.kind === 'visual' ? 'looks' : section.kind === 'voice' ? 'voice' : `info[${section.title}]`;
    lines.push(`${label}: ${text}`);
  }
  lines.push(...looksLines(card, { presentCardIds, cardNames }));
  for (const record of selectPersonaRecords(card, { present, presentCardIds })) {
    const label = ids => (ids ?? []).map(id => cardNames.get(id)).filter(Boolean);
    const about = unique([...record.about, ...label(record.aboutIds)]);
    const people = unique([...about, ...record.knows, ...label(record.knowsIds)]);
    const text = record.text.replace(/\s*\n\s*/g, ' ');
    lines.push(record.secret
      ? `secret[known only to ${people.join(', ') || 'her alone'}]: ${text}`
      : `note${about.length ? `[${about.join(', ')}]` : ''}: ${text}`);
  }
  if (!lines.length) return '';
  const head = `[${PERSONA_TAG} — ${card.name}]`;
  const tail = `Rules:\n${RULES.map(rule => `- ${rule}`).join('\n')}\n[/${PERSONA_TAG}]`;
  let room = Math.max(300, maxCharacters) - head.length - tail.length - 2;
  const kept = [];
  for (const text of lines) {
    if (text.length + 1 > room) continue;
    room -= text.length + 1;
    kept.push(text);
  }
  return kept.length ? [head, ...kept, tail].join('\n') : '';
}
