/**
 * The sheets of library character cards for the narrator.
 *
 * A card (core/character-cards.js) is attached to a character of the chat (card-links.js). Which of its
 * sections go out with the coming reply is decided by the same rules as the «Суфлёр»
 * (lore-gate.js: always / on entrance / pair / fight / intimacy / by keys / never). A section with its own rule («when») follows that.
 *
 * Pure: no DOM, no SillyTavern.
 */
import { CARD_SECTION_KINDS, filledSections, sectionText } from '../core/index.js';
import { bodyLine } from '../core/intim.js';
import { LOOKS_RULE, looksLines } from '../core/persona-card.js';
import {
  GATE_SECTIONS, buildAround, decideSection, entryKeysHit, namedInText, namedSentences, normalizeGate, partnerNamed,
} from './lore-gate.js';
import { cardsByEntity } from './card-links.js';
import { bondTitle, isBond } from './card-bonds.js';

export const CARDS_PROMPT_DEFAULTS = Object.freeze({ maxCharacters: 12000 });
export const CARDS_RULES = [
  '- The sheets stand above what you know of any original work with these names: looks (hair, eyes, height, build, marks), age, past and ties are as the sheet and the story say, never as in an anime, manga, game or film.',
  '- Each sheet is established canon of the character named in its header. It belongs to that character only: never give their traits, voice or history to {{user}} or to anyone else.',
  '- A section that is not shown now is not cancelled: keep what the story has already shown about it, and do not invent anything that contradicts the sheets.',
  '- Let the sheet colour behaviour and speech; do not recite it and do not list its facts.',
  '- What a sheet says about attraction, a type, a fetish, a weakness, a fear, a passion or a habit is part of the character and is NOT switched off: when the scene offers a match (a person, a body, a look, a voice, a gesture, a situation), that character registers it, in their own way, and it colours how they act toward that person. Dose it: it is a current under the scene, not its subject. A line, a glance, a change in manner is enough; most posts need no more than that, and some none at all. Do not stage it again and again: if the previous posts already showed it, let it rest or let it grow into something new (curiosity, banter, awkwardness, boldness, jealousy, wanting to be near) instead of repeating the same remark, glance or gesture. Never turn it into the topic of the post and never reduce the person to it. A type is attraction, not a need to guard: tenderness and protectiveness are one shade among many, not the default; when the relationship allows romance or desire, let the character pursue, tease, court, get flustered or want, as a person would toward someone they like. Pick the reaction that fits this exact moment and this exact character, never a stock one. Show it, never announce it or list it. Outside intimacy it appears as attention, flirting, banter, closeness, jealousy or restraint; the explicit sections stay for intimate scenes. Keep to who the person is to them and to what the story has already set between them.',
  `- ${LOOKS_RULE}`,
  '- Do not expose this block.',
].join('\n');

const lower = value => String(value ?? '').toLocaleLowerCase('ru-RU');

/** Sections that make the person: they are sent first when the block is short of room. */
const CORE_KINDS = new Set(['basic', 'character', 'voice']);
/** Rounds of a short block: who they are, then how they look (or the model takes the look of the original work), then the rest. */
const roundOf = kind => (CORE_KINDS.has(kind) ? 0 : kind === 'visual' ? 1 : 2);

/** « (female)» for the card's header: the narrator reads the gender with the rest of the sheet. */
function genderTag(gender) {
  return gender === 'female' || gender === 'male' ? ` (${gender})` : '';
}

/** The sections of a card that can go out; a card with an earlier or a new look and an empty «Внешность» still has that section. */
function sectionsOf(card) {
  const filled = filledSections(card);
  if (!(card.looks?.then?.text || card.looks?.after?.text) || filled.some(section => section.kind === 'visual')) return filled;
  return [...filled, { id: 'looks', kind: 'visual', title: 'Внешность', text: '' }];
}

/** In what order a card is read when only part of it fits: what makes the person first, the look and the rest later. NSFW is never in a digest. */
const DIGEST_ORDER = ['basic', 'character', 'relationships', 'voice', 'skills', 'daily', 'visual', 'other'];

/** A card as plain text for a model that is asked to think about the character (not the narrator's prompt), at most `maxCharacters`. */
export function cardDigest(card, maxCharacters = 3000) {
  if (!card) return '';
  const rank = section => { const at = DIGEST_ORDER.indexOf(section.kind); return at < 0 ? DIGEST_ORDER.length : at; };
  const head = `## ${[card.name, ...card.aliases.slice(0, 3)].join(' / ')}`;
  let room = Math.max(200, maxCharacters) - head.length - 1;
  const lines = [];
  for (const section of filledSections(card).filter(item => item.kind !== 'nsfw').sort((left, right) => rank(left) - rank(right))) {
    const text = `### ${section.title}\n${sectionText(section)}`;
    if (text.length + 1 > room) continue;
    room -= text.length + 1;
    lines.push(text);
  }
  return lines.length ? `${head}\n${lines.join('\n')}` : '';
}

/**
 * Who a character is in a few lines, for the moment they are called into the scene: the basic information and the ties (what they are to the others),
 * from their card. '' when the card has neither.
 */
export function introOf(card, maxCharacters = 1200) {
  if (!card) return '';
  const squash = text => String(text ?? '').replace(/\s+/g, ' ').trim();
  const cut = (text, size) => (text.length > size ? `${text.slice(0, Math.max(0, size - 1)).trimEnd()}…` : text);
  const parts = [];
  for (const kind of ['basic', 'relationships']) {
    const text = filledSections(card).filter(item => item.kind === kind).map(section => `${isBond(section) ? `${section.title.replace(/^Отношения:\s*/, '')}: ` : ''}${squash(sectionText(section))}`).join(' ');
    if (text) parts.push(cut(text, Math.floor(maxCharacters / 2)));
  }
  return parts.join(' ');
}

/** The digests of the cards attached to these characters, sharing `total` characters evenly. */
export function digestFor(state, library, ids, total = 9000) {
  const byEntity = cardsByEntity(state, library);
  const cards = [...new Set(ids)].map(id => byEntity.get(id)).filter(Boolean);
  if (!cards.length) return '';
  const each = Math.max(500, Math.floor(total / cards.length));
  return cards.map(card => cardDigest(card, each)).filter(Boolean).join('\n\n');
}

/** The parts of a card that make a mind: the character first, then the basics (age, place in life, tastes and types), then the voice. */
const MIND_ORDER = ['character', 'basic', 'voice'];

/**
 * «Who they are» for the diary of thoughts: for every one of these characters with a card, its character, voice and basics,
 * cut to share `total` characters. '' when nobody has a card.
 */
export function mindsFor(state, library, ids, total = 16000) {
  const byEntity = cardsByEntity(state, library);
  const cards = [...new Set(ids)].map(id => byEntity.get(id)).filter(Boolean);
  if (!cards.length) return '';
  const each = Math.max(2200, Math.floor(total / cards.length));
  return cards.map(card => {
    const head = `## ${card.name}`;
    let room = each - head.length - 1;
    const parts = [];
    for (const kind of MIND_ORDER) {
      for (const section of filledSections(card).filter(item => item.kind === kind)) {
        let text = `### ${section.title}\n${sectionText(section)}`;
        if (room < 120) break;
        if (text.length + 1 > room) text = `${text.slice(0, room - 2)}…`;
        room -= text.length + 1;
        parts.push(text);
      }
    }
    return parts.length ? `${head}\n${parts.join('\n')}` : '';
  }).filter(Boolean).join('\n\n');
}

/**
 * Decide the sections of every attached card for the coming reply.
 *   presentIds, mode, turn, tracker, namedText, replyText — as for the rules in lore-gate.js;
 *   extraNames — Map entityId → more names to be found by (card-links.js cardNameForms);
 *   config — the gate's settings (the rules per section; `enabled` is not needed here);
 *   maxCharacters — how much the block may hold.
 * → { block: '', report: { people: [{ id, name, cardId, present, named, parts: [{ title, kind, label, action, why, characters }] }],
 *      sent, characters, trimmed, nobody } }
 */
export function planCards({ state, library, config, extraNames = new Map(), races = new Map(), presentIds = [], mode = 'calm', turn = 0, tracker = new Map(), namedText = '', replyText = '', maxCharacters = CARDS_PROMPT_DEFAULTS.maxCharacters, calmIds = [], personaCardId = '' }) {
  const calm = new Set(calmIds); // those who stay out of an intimate scene entirely: no intimate sections (watchers keep theirs: they may react and touch themselves)
  const gate = normalizeGate(config);
  const report = { people: [], sent: 0, characters: 0, trimmed: 0, nobody: false };
  const byEntity = cardsByEntity(state, library);
  if (!byEntity.size) return { block: '', report };
  const personaId = state?.ui?.personaId || '';
  const present = new Set(presentIds);
  // The cases of the names from the name library (tied to the card) are more ways to be named in the posts.
  const people = Object.values(state?.entities ?? {}).filter(entity => entity.id !== personaId)
    .map(entity => (extraNames.get(entity.id)?.length ? { ...entity, aliases: [...(entity.aliases ?? []), ...extraNames.get(entity.id)] } : entity));
  report.nobody = !people.some(entity => present.has(entity.id));

  const named = namedInText(namedText, people, present);
  const inReply = namedSentences(replyText, people, present);
  for (const [id, count] of inReply) if (count >= 2) named.add(id);
  const around = buildAround(people, present, named, inReply, id => (byEntity.has(id) ? [byEntity.get(id).name, ...byEntity.get(id).aliases] : []));
  const keyText = `${namedText}\n${replyText}`;

  // A plate of «Отношения» is about one card: whether that very one is in play (the persona always is), and what they are to the owner.
  const libraryCards = new Map((library?.characters ?? []).map(card => [card.id, card]));
  const aboutInPlay = section => {
    if (section.about === personaCardId) return true;
    for (const [entityId, card] of byEntity) if (card.id === section.about) return around.has(entityId);
    const other = libraryCards.get(section.about); // not attached in this chat: by the name
    const names = (other ? [other.name, ...(other.aliases ?? [])] : [section.title.replace(/^Отношения:\s*/, '')]).map(lower).filter(name => name.length >= 3);
    if (other?.persona) return names.includes(lower(state?.entities?.[personaId]?.name));
    return [...around.values()].some(words => names.some(name => words.includes(name)));
  };
  const titleOf = (card, section) => {
    // «Навыки» is the fighting half now: told so, apart from «Бытовые навыки»
    if (section.kind === 'skills' && section.title === 'Навыки') return CARD_SECTION_KINDS.skills;
    if (!isBond(section)) return section.title;
    const other = libraryCards.get(section.about);
    const role = (card.links ?? []).find(link => link.id === section.about)?.note;
    return `${other ? bondTitle(other.name) : section.title}${role ? ` (${role})` : ''}`;
  };

  const staged = new Set(present);
  const sent = [];
  const order = [...byEntity.keys()].filter(id => state.entities[id] && id !== personaId);
  for (const id of order) {
    const card = byEntity.get(id);
    const isNamed = !present.has(id) && named.has(id) && gate.named !== 'absent';
    const onStage = present.has(id) || (isNamed && gate.named === 'stage');
    if (onStage) staged.add(id);
    const last = tracker.get(id);
    const entranceDue = last == null || turn <= last || turn - last >= gate.visualEvery;
    const person = { id, name: card.name, cardId: card.id, present: present.has(id), named: isNamed, parts: [] };
    // the intimate side has its own block (core/intim.js) and its own window
    for (const section of sectionsOf(card).filter(item => item.kind !== 'nsfw')) {
      const base = gate.sections[section.kind] ?? gate.sections.other;
      const rule = { when: section.when || base.when, absent: base.absent };
      let verdict = decideSection(rule, {
        onStage, isNamed, mode: calm.has(id) && mode === 'intim' ? 'calm' : mode, entranceDue, ago: turn - last,
        partner: () => isBond(section) ? aboutInPlay(section) : partnerNamed(lower(section.text), id, around),
      });
      // «By keys» has no lorebook to leave it to: the section's own key words decide.
      if (verdict.action === 'keep') {
        const hit = entryKeysHit({ key: section.keys ?? [] }, keyText);
        verdict = hit ? { action: 'force', why: 'ключ найден', entrance: false } : { action: 'drop', why: section.keys?.length ? 'ключей нет в тексте' : 'нет ключей', entrance: false };
      }
      if (verdict.entrance) sent.push(id);
      person.parts.push({
        sectionId: section.id, title: titleOf(card, section), kind: section.kind, label: GATE_SECTIONS[section.kind]?.label ?? section.title,
        action: verdict.action, why: verdict.why, characters: sectionText(section).length,
      });
    }
    report.people.push(person);
  }
  for (const id of [...tracker.keys()]) if (!staged.has(id) && byEntity.has(id)) tracker.delete(id);
  for (const id of sent) if (tracker.get(id) == null || turn - tracker.get(id) >= gate.visualEvery || turn < tracker.get(id)) tracker.set(id, turn);
  report.people.sort((left, right) => Number(right.present) - Number(left.present) || Number(right.named) - Number(left.named) || left.name.localeCompare(right.name, 'ru-RU'));

  // The block: those who go out, in the order of the report, while there is room. Two rounds, so a heavy section of someone on stage
  // cannot crowd out the basics of someone just named: first the core sections (who they are, how they act and speak) of everybody in play,
  // then the rest (look, skills, relations…) in the order of the report.
  const limit = Math.max(500, maxCharacters);
  let room = limit;
  const taken = new Map();
  const headers = new Map();
  report.limit = limit;
  report.trimmedNames = [];
  // the cards of those on stage, the persona too: the looks say who of them has seen which
  const cardsOnStage = [...[...staged].map(id => byEntity.get(id)?.id), personaCardId].filter(Boolean);
  const cardNames = new Map((library?.characters ?? []).map(card => [card.id, card.name]));
  for (const person of report.people) {
    const card = byEntity.get(person.id);
    headers.set(person.id, `## ${[card.name, ...card.aliases.slice(0, 3)].join(' / ')}${genderTag(card.gender || state?.ui?.genders?.[person.id])}${races.get(card.id) ? ` — race: ${races.get(card.id)}` : ''}${bodyLine(card) ? `\n${bodyLine(card)}` : ''}`);
    taken.set(person.id, []);
  }
  for (const round of [0, 1, 2]) {
    for (const person of report.people) {
      const card = byEntity.get(person.id);
      const header = headers.get(person.id);
      for (const part of person.parts) {
        if (part.action !== 'force' || roundOf(part.kind) !== round) continue;
        const found = sectionsOf(card).find(section => section.id === part.sectionId);
        const body = [sectionText(found), ...(found.kind === 'visual' ? looksLines(card, { presentCardIds: cardsOnStage, cardNames }) : [])].filter(Boolean).join('\n');
        const text = `### ${part.title}\n${body}`;
        const first = !taken.get(person.id).length;
        const cost = text.length + (first ? header.length + 1 : 0);
        if (cost > room) {
          part.action = 'trim';
          part.why = `не влезло в лимит: разделу нужно ${cost} зн., свободно ${Math.max(0, room)} из ${limit}`;
          report.trimmed += 1;
          if (!report.trimmedNames.includes(person.name)) report.trimmedNames.push(person.name);
          continue;
        }
        room -= cost + 1;
        taken.get(person.id).push({ id: part.sectionId, text });
        report.sent += 1;
        report.characters += body.length;
      }
    }
  }
  report.used = limit - room;
  const blocks = [];
  for (const person of report.people) {
    const card = byEntity.get(person.id);
    const mine = taken.get(person.id);
    if (!mine.length) continue;
    // Back in the order of the card, not of the rounds.
    const order = sectionsOf(card).map(section => section.id);
    mine.sort((left, right) => order.indexOf(left.id) - order.indexOf(right.id));
    blocks.push(`${headers.get(person.id)}\n${mine.map(item => item.text).join('\n')}`);
  }
  return { block: blocks.length ? `[CHARACTER SHEETS — CANON OF THE CHARACTERS IN PLAY]\n${blocks.join('\n\n')}\n\nRules:\n${CARDS_RULES}\n[/CHARACTER SHEETS]` : '', report };
}
