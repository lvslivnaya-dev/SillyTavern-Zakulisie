/**
 * Direction: the user's stage cues for the coming reply («пнуть» a character).
 *
 * A cue is armed from the panel above the message box. It rides along with the
 * user's NEXT post (or a generation without one), stays in force for every swipe
 * or regeneration of that reply, and burns when the user starts the turn after.
 * A cue may wait a few turns first (⏳). Kept per chat in state.ui.direction.
 *
 * Pure: no DOM, no SillyTavern. index.js feeds it the generation type and the chat.
 */

import { EVENT_GENRES } from './event-genres.js';
import { duePlans, normalizePlans } from './event-plan.js';
import { STORY_LIMITS, charsLabel, normalizeLength } from './story.js';

export { EVENT_GENRES };

export const CUE_KINDS = Object.freeze(['enter', 'react', 'custom', 'factor', 'secret', 'hold', 'focus', 'tastes', 'call', 'leave', 'event', 'scene', 'story', 'note', 'recall', 'dice', 'quest']);
export const DIRECTION_LIMITS = Object.freeze({ cues: 20, text: 400, place: 120, cast: 20, wait: 9, favorites: 30, favorite: 200, notes: 30, pins: 10, everyMax: 99 });
/** How much story time a new scene skips (the narrator's words; the chronicler moves the clock). */
export const SCENE_SKIPS = Object.freeze({ none: '', hour: 'an hour later', evening: 'later that evening', nextday: 'the next day', week: 'a week later' });

/** Cues that need a character; 'event', 'scene' and 'note' are about the whole reply. */
const NEEDS_ENTITY = new Set(['enter', 'react', 'custom', 'factor', 'secret', 'hold', 'focus', 'tastes', 'call', 'leave']);
/** One of these per character at a time: a new one replaces the old. */
const EXCLUSIVE = new Set(['enter', 'hold', 'call', 'leave']);
/** Generations that redo the same reply: the cues already in force stay. */
const SAME_TURN = new Set(['swipe', 'regenerate', 'continue']);
/** Generations that are not a story reply at all. */
const IGNORED = new Set(['quiet', 'impersonate']);

const clip = (value, max) => {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
};

/** What she writes in «Новый кадр»: no limit, the lines stay as typed. */
const frameText = value => String(value ?? '').replace(/\r/g, '').replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
/** The kinds made by «Новый кадр». */
const FRAMES = new Set(['event', 'scene', 'story']);

function normalizeCue(raw, knownIds) {
  if (!raw || typeof raw !== 'object' || !CUE_KINDS.includes(raw.kind)) return null;
  const known = id => typeof id === 'string' && id && (!knownIds || knownIds.has(id));
  if (NEEDS_ENTITY.has(raw.kind) && !known(raw.entityId)) return null;
  const cue = {
    id: typeof raw.id === 'string' && raw.id ? raw.id : `cue-${Math.random().toString(36).slice(2, 10)}`,
    kind: raw.kind,
    wait: Math.max(0, Math.min(DIRECTION_LIMITS.wait, Math.round(Number(raw.wait)) || 0)),
    used: raw.used === true,
  };
  if (NEEDS_ENTITY.has(raw.kind)) cue.entityId = raw.entityId;
  if (raw.kind === 'react') {
    if (raw.targetId !== 'last' && !known(raw.targetId)) return null;
    cue.targetId = raw.targetId;
  }
  if (raw.kind === 'factor') {
    if (!known(raw.targetId)) return null;
    cue.targetId = raw.targetId;
    // 'out': the factor is from the kicked one's own line (moments that move them).
    if (raw.side === 'out') cue.side = 'out';
  }
  if (raw.kind === 'scene' || raw.kind === 'story') {
    // A new scene: optional text, time skip, place (a chat place's id, or words) and who is in it.
    if (Object.hasOwn(SCENE_SKIPS, raw.skip) && raw.skip !== 'none') cue.skip = raw.skip;
    const place = clip(raw.place, DIRECTION_LIMITS.place);
    if (place) cue.place = place;
    if (typeof raw.placeId === 'string' && raw.placeId) cue.placeId = raw.placeId;
    const cast = Array.isArray(raw.castIds) ? [...new Set(raw.castIds.filter(known))].slice(0, DIRECTION_LIMITS.cast) : [];
    if (cast.length) cue.castIds = cast;
  }
  if (raw.kind === 'story') {
    // A story: the stages it goes through, in order, and its own frame of length.
    const steps = (Array.isArray(raw.steps) ? raw.steps : []).map(frameText).filter(Boolean).slice(0, STORY_LIMITS.steps);
    if (steps.length) cue.steps = steps;
    const length = normalizeLength(raw.length);
    if (length) cue.length = length;
  }
  const text = FRAMES.has(raw.kind) ? frameText(raw.text) : clip(raw.text, DIRECTION_LIMITS.text);
  if (['custom', 'factor', 'secret', 'note', 'recall'].includes(raw.kind) && !text) return null;
  if (text) cue.text = text;
  if (raw.label) cue.label = clip(raw.label, 120);
  if (raw.kind === 'dice' || raw.kind === 'quest') {
    // The intimacy dice (and a quest step brought in): `text` is the short Russian line, `detail` what the narrator is told.
    const detail = clip(raw.detail, 1600);
    if (!detail || !cue.text) return null;
    cue.detail = detail;
  }
  if (raw.kind === 'event' && Object.hasOwn(EVENT_GENRES, raw.genre)) {
    cue.genre = raw.genre;
    if (!cue.text) cue.text = EVENT_GENRES[raw.genre].label;
  }
  if (raw.kind === 'secret' && typeof raw.eventId === 'string') cue.eventId = raw.eventId;
  return cue;
}

/** A tidy direction state; cues about removed characters are dropped. */
export function normalizeDirection(raw, knownIds = null) {
  const ids = knownIds ? new Set(knownIds) : null;
  const cues = Array.isArray(raw?.cues) ? raw.cues.map(cue => normalizeCue(cue, ids)).filter(Boolean) : [];
  const pins = normalizePins(raw?.pins);
  const uses = normalizeUses(raw?.uses);
  const plans = normalizePlans(raw?.plans);
  return { cues: cues.slice(-DIRECTION_LIMITS.cues), ...(pins.length ? { pins } : {}), ...(Object.keys(uses).length ? { uses } : {}), ...(plans.length ? { plans } : {}) };
}

/** What stays of a direction state besides its cues: the pinned notes, when the saved ones were last sent, the planned events. */
const keepRest = (direction, cues) => ({ cues, ...(direction?.pins?.length ? { pins: direction.pins } : {}), ...(direction?.uses && Object.keys(direction.uses).length ? { uses: direction.uses } : {}), ...(direction?.plans?.length ? { plans: direction.plans } : {}) });

const everyOf = value => Math.max(0, Math.min(DIRECTION_LIMITS.everyMax, Math.round(Number(value)) || 0));

/** Pinned notes of this chat: { id, text, every, last }. `every` = a cooldown in replies (0 = every reply); `last` = the reply number it went with (null = not yet). */
function normalizePins(raw) {
  const result = [];
  const seen = new Set();
  for (const item of Array.isArray(raw) ? raw : []) {
    const text = clip(item?.text, DIRECTION_LIMITS.text);
    const id = typeof item?.id === 'string' && item.id ? item.id.slice(0, 60) : '';
    if (!text || !id || seen.has(id)) continue;
    seen.add(id);
    const last = Number.isFinite(Number(item.last)) && item.last !== null && item.last !== '' ? Math.max(0, Math.round(Number(item.last))) : null;
    result.push({ id, text, every: everyOf(item.every), last });
  }
  return result.slice(0, DIRECTION_LIMITS.pins);
}

/** When each saved note went with a reply (by the reply number): its cooldown counts from there. */
function normalizeUses(raw) {
  const result = {};
  if (!raw || typeof raw !== 'object') return result;
  for (const [id, value] of Object.entries(raw).slice(0, DIRECTION_LIMITS.notes * 2)) {
    const number = Number(value);
    if (id && Number.isFinite(number) && number >= 0) result[String(id).slice(0, 60)] = Math.round(number);
  }
  return result;
}

const randomId = prefix => `${prefix}-${Math.random().toString(36).slice(2, 10)}`;

/** The saved notes for the narrator, shared by all chats: { id, text, every }, unique by text, newest first. */
export function normalizeNoteLibrary(raw) {
  const seen = new Set();
  const result = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    const text = clip(item?.text, DIRECTION_LIMITS.text);
    const key = text.toLocaleLowerCase('ru-RU');
    if (!text || seen.has(key)) continue;
    seen.add(key);
    result.push({ id: typeof item.id === 'string' && item.id ? item.id.slice(0, 60) : randomId('note'), text, every: everyOf(item.every) });
  }
  return result.slice(0, DIRECTION_LIMITS.notes);
}

/** Save a note (the same text again only changes its cooldown). → the new library. */
export function saveNote(library, { text, every = 0 }) {
  const clean = clip(text, DIRECTION_LIMITS.text);
  if (!clean) throw new Error('Впишите текст указания.');
  const list = normalizeNoteLibrary(library);
  const key = clean.toLocaleLowerCase('ru-RU');
  const old = list.find(item => item.text.toLocaleLowerCase('ru-RU') === key);
  return normalizeNoteLibrary([{ id: old?.id ?? randomId('note'), text: clean, every: everyOf(every) }, ...list.filter(item => item !== old)]);
}

export function removeNote(library, id) {
  return normalizeNoteLibrary(library).filter(item => item.id !== id);
}

/**
 * Change a saved (or pinned-to-all) note IN PLACE: the same id, so its cooldown and its pin stay. A text that already belongs to another note
 * is refused (two notes with the same words would collapse into one). → the new library.
 */
export function editNote(library, id, { text, every = 0 }) {
  const clean = clip(text, DIRECTION_LIMITS.text);
  if (!clean) throw new Error('Впишите текст указания.');
  const list = normalizeNoteLibrary(library);
  if (!list.some(item => item.id === id)) throw new Error('Такого указания уже нет.');
  const key = clean.toLocaleLowerCase('ru-RU');
  if (list.some(item => item.id !== id && item.text.toLocaleLowerCase('ru-RU') === key)) throw new Error('Такое указание уже есть в списке.');
  return list.map(item => (item.id === id ? { ...item, text: clean, every: everyOf(every) } : item));
}

/** The same for a note pinned to this chat: the text and the cooldown change, its place in line and its `last` stay. */
export function editPin(direction, pinId, { text, every = 0 }) {
  const clean = clip(text, DIRECTION_LIMITS.text);
  if (!clean) throw new Error('Впишите текст указания.');
  const next = normalizeDirection(direction);
  const pins = next.pins ?? [];
  if (!pins.some(pin => pin.id === pinId)) throw new Error('Такого указания уже нет.');
  const key = clean.toLocaleLowerCase('ru-RU');
  if (pins.some(pin => pin.id !== pinId && pin.text.toLocaleLowerCase('ru-RU') === key)) throw new Error('Такое указание уже закреплено.');
  return { ...next, pins: pins.map(pin => (pin.id === pinId ? { ...pin, text: clean, every: everyOf(every) } : pin)) };
}

/** Put a planned event into the chat's direction (core/event-plan.js decides the moment). */
export function planEvent(direction, plans) {
  const next = normalizeDirection(direction);
  const { plans: _old, ...rest } = next;
  const list = normalizePlans(plans);
  return list.length ? { ...rest, plans: list } : rest;
}

/** The number of replies of the narrator so far: the counter every cooldown counts in. */
export function replyCountOf(messages) {
  return (Array.isArray(messages) ? messages : []).filter(message => message && !message.is_user && !message.is_system && String(message.mes ?? '').trim()).length;
}

/** Replies left before a saved note may be sent again (0 = it may). `every` 0 = no cooldown. */
export function noteCooldownLeft(direction, noteId, every, replyCount) {
  const last = direction?.uses?.[noteId];
  if (last == null || !(every > 0)) return 0;
  return Math.max(0, every - (replyCount - last));
}

/** A saved note went (or is queued to go) with the next reply: its cooldown starts. */
export function markNoteUsed(direction, noteId, replyCount) {
  const next = normalizeDirection(direction);
  return { ...next, uses: { ...(next.uses ?? {}), [noteId]: Math.max(0, Math.round(replyCount)) } };
}

/** Pin a note to this chat: it goes with every reply (or with every `every`-th one) until it is unpinned. */
export function pinNote(direction, { text, every = 0 }) {
  const clean = clip(text, DIRECTION_LIMITS.text);
  if (!clean) throw new Error('Впишите текст указания.');
  const next = normalizeDirection(direction);
  const pins = next.pins ?? [];
  if (pins.some(pin => pin.text.toLocaleLowerCase('ru-RU') === clean.toLocaleLowerCase('ru-RU'))) {
    return { ...next, pins: pins.map(pin => (pin.text.toLocaleLowerCase('ru-RU') === clean.toLocaleLowerCase('ru-RU') ? { ...pin, every: everyOf(every) } : pin)) };
  }
  if (pins.length >= DIRECTION_LIMITS.pins) throw new Error(`Закреплено уже ${DIRECTION_LIMITS.pins}: открепите лишнее.`);
  return { ...next, pins: [...pins, { id: randomId('pin'), text: clean, every: everyOf(every), last: null }] };
}

export function unpinNote(direction, pinId) {
  const next = normalizeDirection(direction);
  const pins = (next.pins ?? []).filter(pin => pin.id !== pinId);
  const { pins: _old, ...rest } = next;
  return pins.length ? { ...rest, pins } : rest;
}

/** The same for a note pinned to ALL chats: when it went in THIS chat is in `direction.uses['pin:<id>']`. */
export function globalPinLeft(direction, pin, replyCount) {
  const last = direction?.uses?.[`pin:${pin.id}`];
  if (last == null) return 0;
  return Math.max(0, Math.max(1, pin.every) - (replyCount - last));
}

/** Replies left before a pinned note goes again: 0 = with the very next reply. */
export function pinLeft(pin, replyCount) {
  if (pin?.last == null) return 0;
  return Math.max(0, Math.max(1, pin.every) - (replyCount - pin.last));
}

/**
 * Arm a cue. A character gets one of enter/hold/call/leave at a time, one cue of the
 * same kind toward the same target, and the reply has one focus. Throws on a bad cue.
 */
export function armCue(direction, raw, knownIds = null) {
  const cue = normalizeCue({ ...raw, used: false }, knownIds ? new Set(knownIds) : null);
  if (!cue) throw new Error('Пинок не понят: не хватает персонажа или текста.');
  const clash = old => {
    if (old.kind === 'focus' && cue.kind === 'focus') return true;
    const frame = kind => kind === 'scene' || kind === 'story';
    if (frame(old.kind) && frame(cue.kind)) return true; // one new scene (or story) per reply
    if (old.kind === 'dice' && cue.kind === 'dice') return true; // one roll per reply
    // The same thing to recall is armed once; different ones add up.
    if (old.kind === 'recall' && cue.kind === 'recall') return old.text === cue.text;
    if (old.kind === 'quest' && cue.kind === 'quest') return old.text === cue.text;
    if (!cue.entityId || old.entityId !== cue.entityId) return false;
    if (EXCLUSIVE.has(old.kind) && EXCLUSIVE.has(cue.kind)) return true;
    // «Молчит» and «Только он» for the same character contradict each other.
    if ((old.kind === 'hold' && cue.kind === 'focus') || (old.kind === 'focus' && cue.kind === 'hold')) return true;
    return old.kind === cue.kind && old.kind !== 'custom' && (old.targetId ?? '') === (cue.targetId ?? '') && (old.eventId ?? '') === (cue.eventId ?? '');
  };
  const cues = (direction?.cues ?? []).filter(old => !clash(old));
  // The pinned notes, their cooldowns and the planned events ride along: arming a cue must not wipe them.
  return keepRest(direction, [...cues, cue].slice(-DIRECTION_LIMITS.cues));
}

export function removeCue(direction, cueId) {
  return keepRest(direction, (direction?.cues ?? []).filter(cue => cue.id !== cueId));
}

/**
 * A generation is about to start. A new turn burns the cues of the last one,
 * counts down the waiting ones and puts the ready ones in force; a swipe or a
 * regeneration keeps those in force and adds the freshly armed ones.
 * → { direction, changed, fired: cues put in force now, firedPlans: planned events that came due (their cues are among `fired`) }
 */
export function startGeneration(direction, type, { replyCount = 0, globalPins = [], nowAbs = null } = {}) {
  const cues = direction?.cues ?? [];
  if (IGNORED.has(type)) return { direction: keepRest(direction, cues), changed: false, fired: [], firedPlans: [] };
  const sameTurn = SAME_TURN.has(type);
  const next = [];
  const fired = [];
  const firedPlans = [];
  for (const cue of cues) {
    if (!sameTurn && cue.used) continue; // the last turn's cue: done
    if (cue.wait > 0) {
      next.push(sameTurn ? cue : { ...cue, wait: cue.wait - 1 });
      continue;
    }
    if (!cue.used) fired.push(cue.id);
    next.push({ ...cue, used: true });
  }
  // The pinned notes: each goes with this reply when its cooldown is over. A swipe or a regeneration redoes the same reply: it counts nothing,
  // but a note that has NEVER gone yet (pinned a moment ago, and the reply is redone to see it work) goes with it.
  const at = sameTurn ? Math.max(0, replyCount - 1) : replyCount;
  const inForce = text => next.some(cue => cue.kind === 'note' && cue.used && cue.text === text);
  let pins = direction?.pins ?? [];
  let pinned = false;
  pins = pins.map(pin => {
    if (sameTurn ? pin.last != null : pinLeft(pin, at) > 0) return pin;
    pinned = true;
    if (!inForce(pin.text)) {
      next.push({ id: `pinned-${pin.id}`, kind: 'note', text: pin.text, wait: 0, used: true });
      fired.push(`pinned-${pin.id}`);
    }
    return { ...pin, last: at };
  });
  // The notes pinned to ALL chats: the same, but their own `last` lives in this chat's `uses` (each chat counts its own replies).
  let uses = direction?.uses;
  for (const pin of globalPins) {
    const seen = uses?.[`pin:${pin.id}`];
    if (sameTurn ? seen != null : globalPinLeft({ uses }, pin, at) > 0) continue;
    uses = { ...(uses ?? {}), [`pin:${pin.id}`]: at };
    pinned = true;
    if (inForce(pin.text)) continue; // the same words are already going
    next.push({ id: `pinned-${pin.id}`, kind: 'note', text: pin.text, wait: 0, used: true });
    fired.push(`pinned-${pin.id}`);
  }
  // The planned events whose story moment has come turn into event cues of this reply. A swipe or a regeneration only redoes the same reply:
  // what came due already sits among the cues in force, and the plans left are not touched.
  let plans = direction?.plans ?? [];
  let planned = false;
  if (!sameTurn && plans.length) {
    const split = duePlans(plans, nowAbs);
    if (split.due.length) {
      planned = true;
      plans = split.rest;
      for (const plan of split.due) {
        const id = `planned-${plan.id}`;
        next.push({ id, kind: 'event', wait: 0, used: true, ...(plan.text ? { text: plan.text } : {}), ...(plan.genre ? { genre: plan.genre, ...(plan.text ? {} : { text: EVENT_GENRES[plan.genre].label }) } : {}) });
        fired.push(id);
        firedPlans.push(plan);
      }
    }
  }
  const changed = pinned || planned || next.length !== cues.length || next.some((cue, index) => cue.used !== cues[index]?.used || cue.wait !== cues[index]?.wait);
  return { direction: keepRest({ ...direction, pins, uses, plans }, next.slice(-DIRECTION_LIMITS.cues)), changed, fired, firedPlans };
}

export function activeCues(direction) {
  return (direction?.cues ?? []).filter(cue => cue.used);
}

/**
 * What a reply under these cues changes on stage: { add, remove, cast, place }.
 * cast: the new scene's people (replaces who is present), or null; place: { location, locationId? } or null.
 */
export function presenceAfterReply(direction) {
  const add = [];
  const remove = [];
  let cast = null;
  let place = null;
  for (const cue of activeCues(direction)) {
    if (cue.kind === 'call') add.push(cue.entityId);
    if (cue.kind === 'leave') remove.push(cue.entityId);
    if (cue.kind === 'scene' || cue.kind === 'story') {
      if (cue.castIds?.length) cast = [...cue.castIds];
      if (cue.placeId || cue.place) place = { location: cue.place ?? '', ...(cue.placeId ? { locationId: cue.placeId } : {}) };
    }
  }
  return { add, remove, cast, place };
}

/** Short Russian label for the panel: «Ран вступает», «⏳2 Риндо придёт». */
export function cueLabel(cue, nameOf) {
  const name = cue.entityId ? nameOf(cue.entityId) : '';
  const target = cue.targetId === 'last' ? 'последнее' : cue.targetId ? nameOf(cue.targetId) : '';
  switch (cue.kind) {
    case 'enter': return `${name} вступает`;
    case 'react': return `${name} → ${target}`;
    case 'custom': return `${name}: ${clip(cue.text, 40)}`;
    case 'factor': return `${name} → ${target}: ${clip(cue.label || cue.text, 40)}`;
    case 'secret': return `${name} на грани: ${clip(cue.label || cue.text, 30)}`;
    case 'hold': return `${name} молчит`;
    case 'focus': return `только ${name}`;
    case 'tastes': return `${name}: вкусы и фетиши`;
    case 'call': return `${name} придёт`;
    case 'leave': return `${name} уходит`;
    case 'event': return cue.text ? `событие: ${clip(cue.text, 40)}` : 'событие';
    case 'scene': return `новая сцена${cue.text ? `: ${clip(cue.text, 40)}` : ''}`;
    case 'story': return `рассказ${cue.steps?.length ? ` · этапов ${cue.steps.length}` : ''}${cue.length ? ` · ${charsLabel(cue.length.min)}–${charsLabel(cue.length.max)} зн.` : ''}${cue.text ? `: ${clip(cue.text, 40)}` : ''}`;
    case 'note': return `рассказчику: ${clip(cue.text, 40)}`;
    case 'recall': return `вспомнить: ${clip(cue.text, 40)}`;
    case 'dice': return `кубик: ${clip(cue.text, 60)}`;
    case 'quest': return `квест: ${clip(cue.text, 60)}`;
    default: return cue.kind;
  }
}

/** Badge shown on a character's chip for their armed or active cue. */
export function cueBadge(cue) {
  return { enter: '👟', react: '💬', custom: '✍', factor: '❤', secret: '🔒', hold: '🤐', focus: '🎯', tastes: '🔥', call: '🚪', leave: '🚪', event: '⚡', scene: '🎬', story: '📖', note: '📝', recall: '📌', dice: '🎲', quest: '🧭' }[cue.kind] ?? '👟';
}

function cueLine(cue, nameOf, presentSet, introOf = () => '') {
  const name = cue.entityId ? nameOf(cue.entityId) : '';
  const target = cue.targetId && cue.targetId !== 'last' ? nameOf(cue.targetId) : '';
  switch (cue.kind) {
    case 'enter': return `${name} steps in: speaks or acts on their own initiative in this reply, in their own way.`;
    case 'react': return cue.targetId === 'last'
      ? `${name} openly reacts to what has just happened (the last message): words, a look or an action.`
      : `${name} reacts to ${target}: words, a look or an action aimed at ${target}.`;
    case 'custom': return `${name}: ${cue.text}`;
    case 'factor': return cue.side === 'out'
      ? `${name}'s feelings toward ${target} can be moved by moments like this: ${cue.text}. In this reply ${name} is open to such a moment: notices it, tests for it or gives it a chance, and reacts honestly if it comes; it settles nothing by itself.`
      : `${name} does something like this toward ${target} — a moment that may shift how ${target} feels about ${name}; it settles nothing by itself: ${cue.text}`;
    case 'secret':
      // A secret's text goes only to the stage its keeper is on.
      if (presentSet && !presentSet.has(cue.entityId)) return '';
      return `${name} keeps a secret: «${cue.text}». In this reply they come close to giving it away (a slip of the tongue, a look, a dodge, an odd reaction) but do NOT reveal it.`;
    case 'hold': return `${name} stays in the background: present, but has no lines and does nothing notable in this reply.`;
    case 'focus': return `This reply centres on ${name}; everyone else stays in the background.`;
    case 'tastes': return `In this reply the weight falls on what ${name} is drawn to: their tastes and fetishes (the taste lines of the canon about them, and their sheet) show in what they notice, say or do, in their own way and without a lecture. A taste they hide stays hidden and shows only as an involuntary tell; a hard no stays a no.`;
    case 'call': {
      const intro = introOf(cue.entityId);
      return `${name} comes into the scene in this reply (arrives, calls, catches up, is brought in — whatever fits where they were). Show how they come in.${intro ? ` Who ${name} is, from their sheet — play them exactly so, as who they are to the others, never as a stranger: ${intro}` : ''}`;
    }
    case 'leave': return `${name} leaves the scene in this reply, for a reason that fits the moment. Show them go.`;
    case 'event': if (EVENT_GENRES[cue.genre]) {
      const genre = EVENT_GENRES[cue.genre];
      return `Something happens in this reply that changes the scene, genre: ${genre.en}. Keep to the people and the place of the scene and let the characters react in character.${cue.text && cue.text !== genre.label ? ` Details: ${cue.text}.` : ''}`;
    } else return cue.text
      ? `Something happens in this reply that changes the scene: ${cue.text}. Let the characters react.`
      : 'Something happens in this reply that shakes up the scene: pick what fits the place, time and mood (a call, a visitor, the weather, a noise, news). Let the characters react.';
    case 'scene': {
      const when = SCENE_SKIPS[cue.skip] ?? '';
      const cast = (cue.castIds ?? []).map(nameOf).filter(Boolean);
      return [
        `Start a NEW scene in this reply${when ? `, ${when}` : ''}: ${cue.text || 'a fresh scene that follows naturally from the story so far'}.`,
        cue.place ? `Place: ${cue.place}.` : '',
        cast.length ? `In the scene: ${cast.join(', ')}.` : '',
        'Open it properly — where and when, who is there and what they are doing, the mood — with a clean break from the previous scene; do not recap it.',
      ].filter(Boolean).join(' ');
    }
    case 'story': {
      const when = SCENE_SKIPS[cue.skip] ?? '';
      const cast = (cue.castIds ?? []).map(nameOf).filter(Boolean);
      const steps = cue.steps ?? [];
      return [
        `This reply is a STORY: one long, continuous piece of narration that carries the events forward on its own${when ? `, starting ${when}` : ''}.`,
        cue.text ? `What it is about: ${cue.text}` : '',
        cue.place ? `Place: ${cue.place}.` : '',
        cast.length ? `In the story: ${cast.join(', ')}.` : '',
        steps.length ? `Its stages, in exactly this order, every one of them told in full, nothing past the last one:\n${steps.map((step, index) => `  ${index + 1}. ${step.replace(/\n+/g, ' ')}`).join('\n')}\nTell them as one flowing story: no headings, no stage numbers, no summaries.` : '',
        'The frame sets the order and the wishes of the author, not the facts: whatever it asks to be told, the details (who, when, where, how it ended) come from the character sheets and the pair sheets, and where those are silent, keep it vague instead of inventing.',
        'Do not stop to wait for {{user}} and do not hand the turn over midway. {{user}} does nothing new in it (they may be asleep or elsewhere): no actions, words, thoughts or decisions of {{user}}.',
      ].filter(Boolean).join(' ');
    }
    case 'note': return `Note for the narrator: ${cue.text}`;
    case 'dice': return `The intimate scene in this reply takes this direction (a roll of the dice; adapt it to where the scene really is and who is in it, never announce it): ${cue.detail}. {{user}} is never the one who leads and is never written for: show only what the other characters do, say and think, and leave {{user}}'s side to the user.`;
    case 'quest': return `A quest thread comes forward in this reply: ${cue.detail}. Let it surface through the scene itself (a person, a place, an event, a clue), woven in and never announced as a task. Do not complete the step and do not decide or write anything for {{user}}.`;
    case 'recall': return `Bring this back into play in this reply: «${cue.text}». Someone who knows it recalls it, mentions it, or it visibly shapes how they act — woven into the scene, not recited. Those who do not know it must not refer to it.`;
    default: return '';
  }
}

/** The narrator's block for the coming reply; '' when no cue is in force. */
export function buildDirectionPrompt(state, direction, { presentIds = null, introOf = () => '' } = {}) {
  const nameOf = id => state.entities?.[id]?.name ?? '';
  const presentSet = presentIds ? new Set(presentIds) : null;
  const lines = activeCues(direction)
    .filter(cue => !cue.entityId || nameOf(cue.entityId))
    .filter(cue => !cue.targetId || cue.targetId === 'last' || nameOf(cue.targetId))
    .map(cue => cueLine(cue, nameOf, presentSet, introOf))
    .filter(Boolean);
  if (!lines.length) return '';
  return `[KULISY — STAGE DIRECTIONS FOR THIS REPLY]\n${lines.map(line => `- ${line}`).join('\n')}\n\nRules:\n- These are the user's stage directions for this reply. Follow them.\n- Keep every character in character while doing so: their voice, feelings, relationships and what they know. A direction says what happens, never who they are.\n- Weave them into the scene naturally; never mention or quote the directions.\n- Never write {{user}}'s actions, words or thoughts because of them.\n- Before you send the reply, reread what you wrote and compare it with the facts of the character sheets, the pair sheets (what happened between them) and the canon facts: who is related to whom, who is older, ages, places, the order of events, how it ended, who knows what. Also check the bodies against the last post of {{user}}: who stands where, who faces whom, whose shoulder, hands or lap is meant, and where everyone is in the room; a vague phrase there is read by who and what was named just before it in that post, and where it is still unclear, the pose stays as the post left it instead of being rearranged. Whatever differs, and every detail you added that those sheets do not contain, correct in the text first. Do not mention this check.\n[/KULISY]`;
}

/**
 * How many bot replies in a row (newest first) each character went without being
 * mentioned. messages: [{ isUser, text }] oldest first; mentions(text) → Set of ids.
 * Looks back at most `lookBack` bot replies.
 */
export function silenceCounts(messages, ids, mentions, lookBack = 30) {
  const counts = new Map(ids.map(id => [id, 0]));
  const open = new Set(ids);
  let seen = 0;
  for (let index = (messages?.length ?? 0) - 1; index >= 0 && open.size && seen < lookBack; index -= 1) {
    const message = messages[index];
    if (!message || message.isUser || !String(message.text ?? '').trim()) continue;
    seen += 1;
    const found = mentions(message.text);
    for (const id of [...open]) {
      if (found.has(id)) open.delete(id);
      else counts.set(id, counts.get(id) + 1);
    }
  }
  return counts;
}

/** Saved custom cues, shared by all chats: trimmed, unique, newest first. */
export function normalizeFavorites(raw) {
  const seen = new Set();
  const result = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    const text = clip(item, DIRECTION_LIMITS.favorite);
    const key = text.toLocaleLowerCase('ru-RU');
    if (!text || seen.has(key)) continue;
    seen.add(key);
    result.push(text);
  }
  return result.slice(0, DIRECTION_LIMITS.favorites);
}
