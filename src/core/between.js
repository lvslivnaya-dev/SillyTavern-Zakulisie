/**
 * «Между ними»: the living card of a pair or a company, and the facts that came out in the story.
 *
 * state.ui.between = { "a|b": { now, course, tempo, avoid, hooks?: [{ id, text, pinned }], past: [{ id, text, at }] } }
 * Habits («Заведено») and facts («Открылось») share the headcanon store (core/headcanons.js):
 *   habit: items of a pair or group; status 'forming' | 'broken' | absent (settled);
 *   fact:  shelf 'open', key of one or more people, knowers: [ids] (may be empty: nobody knows), hidden: kept on purpose.
 */
import { uniqueId } from './ids.js';

const clean = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export const HOOK_LIMIT = 8;
/** One entry of «Было» may be a whole remembered scene, not a line. */
export const PAST_LIMIT = 2000;

export function groupKey(ids) {
  const unique = [...new Set((ids ?? []).filter(Boolean).map(String))];
  if (!unique.length) throw new Error('Отметьте, о ком это.');
  return unique.sort().join('|');
}

/** A card as it is shown: stored values, and until she touches the hooks, the old growth factors of these lines. */
export function cardOf(state, key) {
  const stored = state.ui?.between?.[key] ?? {};
  return {
    now: stored.now ?? '', course: stored.course ?? Object.values(state.relationships ?? {}).find(line => line.goal && key === [line.from, line.to].sort().join('|'))?.goal ?? '', tempo: stored.tempo ?? 'normal', avoid: stored.avoid ?? '',
    hooks: stored.hooks ?? legacyHooks(state, key.split('|')),
    past: stored.past ?? [],
  };
}

function legacyHooks(state, ids) {
  if (ids.length !== 2) return [];
  return Object.values(state.relationships ?? {})
    .filter(line => ids.includes(line.from) && ids.includes(line.to))
    .flatMap(line => (line.factors ?? []).map((factor, index) => ({ id: `old-${line.id}-${index}`, text: clean(String(factor.text ?? '').split('\n').join(' '), 200) })))
    .slice(0, 5);
}

/** A new ui.between map with the change applied to one card (input untouched). */
export function updateCard(state, key, change) {
  const all = structuredClone(state.ui?.between ?? {});
  const card = all[key] ?? {};
  card.hooks ??= cardOf(state, key).hooks.map(hook => ({ ...hook }));
  card.past ??= [];
  change(card);
  for (const [field, max] of [['now', 600], ['course', 300], ['avoid', 300]]) if (card[field] != null) card[field] = clean(card[field], max);
  card.hooks = card.hooks.filter(hook => clean(hook.text, 300)).slice(-HOOK_LIMIT);
  card.past = card.past.slice(-30);
  all[key] = card;
  return all;
}

export const newHook = (text, pinned = false) => ({ id: uniqueId('hook'), text: clean(text, 300), ...(pinned ? { pinned: true } : {}) });
export const newPast = (text, at = Date.now()) => ({ id: uniqueId('past'), text: clean(text, PAST_LIMIT), at });

/** Events with a milestone mark of exactly these two, newest last (the automatic part of «Было»). */
export function milestonesOf(state, key) {
  const ids = key.split('|');
  return (state.knowledge?.events ?? [])
    .filter(event => event.bond && !event.disabled && ids.every(id => (event.bond.ids ?? []).includes(id)))
    .map(event => ({ id: event.id, text: event.text }))
    .slice(-8);
}

/* «Мир»: what the story changed in places, rules and reputation — newer than the cards, kept per chat in state.ui.worldNotes. */
export const WORLD_KINDS = { place: 'место', rule: 'правило', rep: 'репутация', other: 'другое' };

export function updateWorldNotes(state, { id, about, kind, text, enabled, pinned, knowers, remove } = {}) {
  let notes = structuredClone(state.ui?.worldNotes ?? []);
  if (remove) return notes.filter(note => note.id !== id);
  let note = notes.find(item => item.id === id);
  if (id && !note) throw new Error('Запись не найдена.');
  if (!note) {
    const value = clean(text, 20000);
    if (!value) throw new Error('Напишите, что изменилось.');
    if (notes.some(item => item.text === value && item.about === clean(about, 80))) throw new Error('Такое уже записано.');
    note = { id: uniqueId('world'), about: '', kind: 'other', text: value };
    notes.push(note);
  }
  if (text != null) { note.text = clean(text, 20000); if (!note.text) throw new Error('Текст пуст.'); }
  if (about != null) note.about = clean(about, 80);
  if (kind != null) note.kind = Object.hasOwn(WORLD_KINDS, kind) ? kind : 'other';
  if (knowers != null) note.knowers = knowers.filter(person => state.entities?.[person]);
  if (enabled != null) { if (enabled) delete note.enabled; else note.enabled = false; }
  if (pinned != null) { if (pinned) note.pinned = true; else delete note.pinned; }
  return notes.slice(-80);
}

/** Lines for the prompt: every switched-on note, the pinned and the newest first, within the budget. */
export function worldLines(state, { maxCharacters = 1800 } = {}) {
  const notes = [...(state.ui?.worldNotes ?? [])].filter(note => note.enabled !== false).reverse().sort((left, right) => Number(Boolean(right.pinned)) - Number(Boolean(left.pinned)));
  const lines = [];
  let size = 0;
  for (const note of notes) {
    const knowers = (note.knowers ?? []).map(id => state.entities?.[id]?.name).filter(Boolean);
    const line = `changed-in-story[${note.about || WORLD_KINDS[note.kind] || 'world'}]${knowers.length ? ` (known only to ${knowers.join(', ')})` : ''}: ${note.text}`;
    if (size + line.length > maxCharacters) continue;
    lines.push(line);
    size += line.length + 1;
  }
  return lines.length ? [...lines, 'changed-in-story lines are newer than the cards and lorebooks: where they disagree, the story lines are true.'] : [];
}

/* The changes «между ними» are asked for every so many posts (0 — only by the button). */
export const reviewEvery = value => (Number.isInteger(value) && value >= 0 && value <= 200 ? value : 5);

/**
 * What to do with the counter of posts: { at } — only remember it (first sight of the chat, posts deleted);
 * { at, read } — ask about the last `read` posts; null — wait. A request waits for the reply to the player's post.
 */
export function reviewDue(at, length, every, lastIsUser) {
  if (!length) return null;
  if (at == null || at > length) return { at: length };
  if (!every || lastIsUser || length - at < every) return null;
  return { at: length, read: length - at };
}

/** The last `count` posts with the names of who wrote them, trimmed from the end (hidden posts are still the story). */
export function postsText(chat, count, maxCharacters = 11000) {
  const text = (chat ?? []).slice(-count).filter(message => message && !message.extra?.type && String(message.mes ?? '').trim())
    .map(message => `${message.name ?? ''}: ${message.mes}`).join('\n\n');
  return text.length > maxCharacters ? text.slice(-maxCharacters) : text;
}

/** A new review joins the one still waiting for her ticks: nothing proposed is lost, the newer «сейчас» and «курс» replace the older. */
export function mergeChanges(old, fresh, limit = 20) {
  const kept = (old ?? []).filter(change => !fresh.some(next => next.label === change.label
    || (next.kind === change.kind && next.key === change.key && (next.kind === 'now' || next.kind === 'course'))));
  return [...kept, ...fresh].slice(-limit);
}

/** Her «главные» pairs, in her order: toggle a key in or out, or move it one step up. */
export function moveTop(list, key, move) {
  const top = [...(list ?? [])];
  const at = top.indexOf(key);
  if (move === 'up') { if (at > 0) [top[at - 1], top[at]] = [top[at], top[at - 1]]; }
  else if (at < 0) top.push(key);
  else top.splice(at, 1);
  return top;
}

/** What the model is told about the direction, by the tempo of the card. */
const TEMPO_WORDS = {
  'very-slow': 'very slowly; a distant aim, never rush it',
  slow: 'slowly; a distant aim, never rush it',
  normal: 'a distant aim, never rush it',
  fast: 'move towards it now: the characters take active steps of their own in this scene, without waiting to be asked',
};

/**
 * Lines of the cards for the prompt: only cards whose every member is in `present` (the persona counts).
 */
export function betweenLines(state, present, { limit = 4, maxCharacters = 1600 } = {}) {
  const names = ids => ids.map(id => state.entities?.[id]?.name ?? id).join(' & ');
  const lines = [];
  let size = 0;
  const keys = new Set([...Object.keys(state.ui?.between ?? {}),
    ...Object.values(state.relationships ?? {}).filter(line => line.factors?.length).map(line => [line.from, line.to].sort().join('|'))]);
  let cards = 0;
  for (const key of keys) {
    const ids = key.split('|');
    if (cards >= limit || !ids.every(id => state.entities?.[id] && present.has(id))) continue;
    const card = cardOf(state, key);
    const label = names(ids);
    const partWith = past => [
      past.length ? `between[${label}] shared past (settled canon, never to be changed): ${past.map(entry => entry.text).join(' / ')}` : '',
      card.now ? `between[${label}] now: ${card.now}` : '',
      card.course ? `between[${label}] course (the author's direction, ${TEMPO_WORDS[card.tempo] ?? TEMPO_WORDS.normal}): ${card.course}` : '',
      card.avoid ? `between[${label}] MUST NOT happen: ${card.avoid}` : '',
      card.hooks.length ? `between[${label}] possible turns (use at most one, only when the scene invites it; never decide anything for the user persona): ${card.hooks.slice(0, 4).map(hook => hook.text).join(' / ')}` : '',
    ].filter(Boolean).join('\n');
    // Long memories must not push the whole pair out of the request: the oldest go first.
    const past = card.past.slice(-12);
    let part = partWith(past);
    while (past.length && size + part.length > maxCharacters) { past.shift(); part = partWith(past); }
    if (!part || size + part.length > maxCharacters) continue;
    lines.push(part);
    size += part.length + 1;
    cards += 1;
  }
  return lines;
}
