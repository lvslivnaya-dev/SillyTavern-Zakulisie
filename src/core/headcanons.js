/**
 * Headcanons: stable facts about how two or more characters relate ("he always
 * walks her home", "the three of them share one umbrella"). One fact per item,
 * each can be switched off. They belong to an unordered group (A & B, or
 * A & B & C), so a group may have headcanons before any line exists.
 *
 * Stored in state.ui.headcanons = { "a|b": {…}, "a|b|c": { auto?: boolean, items: [...] } }.
 * ui is carried through journal replays untouched; automatic items remember
 * their messageId so a swipe, edit or deletion can drop them.
 */
import { uniqueId } from './ids.js';

export const MAX_HEADCANONS_PER_PAIR = 60;
const MAX_TEXT = 20000; // only a safety net: the user's own text is not shortened

/** Unordered key of a pair or group: headcanonKey(a, b), headcanonKey(a, b, c) or headcanonKey([a, b, c]). */
export function headcanonKey(...args) {
  const ids = [...new Set((Array.isArray(args[0]) ? args[0] : args).filter(Boolean).map(String))];
  if (ids.length < 2) throw new Error('Выберите хотя бы двух разных персонажей.');
  return ids.sort().join('|');
}

export function headcanonPairIds(key) {
  return String(key).split('|');
}

function clone(value) {
  return JSON.parse(JSON.stringify(value ?? {}));
}

/**
 * Automatic filling: an explicit per-pair choice wins; otherwise it is on for every pair and group
 * (the analyzer only proposes: each fact waits for her «Добавить» under the reply).
 */
export function isAutoHeadcanons(state, key) {
  const explicit = state.ui?.headcanons?.[key]?.auto;
  return typeof explicit === 'boolean' ? explicit : true;
}

const stems = text => new Set(String(text ?? '').toLocaleLowerCase('ru-RU').replace(/ё/g, 'е').split(/[^a-zа-я0-9]+/).filter(word => word.length > 2).map(word => word.slice(0, 5)));

/** Models like to finish a fact with «Знает: …» — who knows lives in its own list, never in the words. */
export function withoutKnowersTail(text) {
  const source = String(text ?? '');
  const cut = source.replace(/(^|[.!?…»"])\s*(?:знает|знают|кто знает|knows)\s*:[^]*$/iu, '$1')
    .replace(/\s*[([](?:знает|знают|кто знает|knows)\s*:[^)\]]*[)\]]/giu, '').trim();
  return cut || source.trim();
}

/** How much two facts share in words (0…1): the measure when there is no model of meaning. */
export function wordOverlap(left, right) {
  const a = stems(left);
  const b = stems(right);
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const word of a) if (b.has(word)) shared += 1;
  return shared / Math.min(a.size, b.size);
}

/**
 * The fact most like `text` among `items` ({ text }): { item, value } or null.
 * `similarity(a, b)` → 0…1 (cosine of embeddings); without it, wordOverlap.
 */
export function closestFact(text, items, similarity = null) {
  let best = null;
  for (const item of items ?? []) {
    const value = similarity ? similarity(text, item.text) : wordOverlap(text, item.text);
    if (value != null && (!best || value > best.value)) best = { item, value };
  }
  return best;
}

/** Pairs that have headcanons or an explicit setting, with names, for lists and pickers. */
export function listHeadcanonPairs(state) {
  return Object.entries(state.ui?.headcanons ?? {})
    .filter(([key]) => headcanonPairIds(key).every(id => state.entities?.[id]))
    .map(([key, entry]) => ({
      key,
      ids: headcanonPairIds(key),
      label: headcanonPairIds(key).map(id => state.entities[id].name).join(' & '),
      items: entry.items ?? [],
      enabledCount: (entry.items ?? []).filter(item => item.enabled !== false).length,
      auto: isAutoHeadcanons(state, key),
    }))
    .sort((left, right) => left.label.localeCompare(right.label, 'ru-RU'));
}

/** Returns a new ui.headcanons map with the change applied (input untouched). */
export function updateHeadcanons(state, key, change) {
  const all = clone(state.ui?.headcanons);
  const entry = all[key] ?? { items: [] };
  entry.items ??= [];
  change(entry);
  entry.items = entry.items.slice(-MAX_HEADCANONS_PER_PAIR);
  if (!entry.items.length && typeof entry.auto !== 'boolean') delete all[key];
  else all[key] = entry;
  return all;
}

function normalizeText(text) {
  return String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
}

function sameText(left, right) {
  return normalizeText(left).toLocaleLowerCase('ru-RU') === normalizeText(right).toLocaleLowerCase('ru-RU');
}

/**
 * Add facts, skipping empty and duplicate ones. A fact is a text, or { text, knownBy: [ids] } — who knows it (default: the members of the group;
 * the others were not there and must not talk as if they were). Returns { headcanons, added, ids }.
 */
export function addHeadcanons(state, key, texts, { source = 'manual', messageId } = {}) {
  const ids = [];
  const members = headcanonPairIds(key);
  const headcanons = updateHeadcanons(state, key, entry => {
    for (const given of texts) {
      const raw = typeof given === 'object' && given ? given.text : given;
      const text = normalizeText(raw);
      if (!text || entry.items.some(item => sameText(item.text, text))) continue;
      const id = uniqueId('headcanon');
      const known = [...new Set((Array.isArray(given?.knownBy) ? given.knownBy : []).map(String).filter(Boolean))];
      entry.items.push({
        id, text, enabled: true, source, createdAt: new Date().toISOString(),
        ...(known.length && known.some(who => !members.includes(who)) ? { knownBy: known } : {}),
        // a fact that came out («Открылось»): who knows it is said outright, by default the people it is about
        ...(given?.shelf === 'open' ? { shelf: 'open', knowers: [...new Set((Array.isArray(given.knowers) ? given.knowers : members).map(String))], ...(given.hidden ? { hidden: true } : {}), ...(given.reach === 'all' || given.reach === 'world' ? { reach: given.reach } : {}) } : {}),
        ...(given?.status === 'forming' || given?.status === 'broken' ? { status: given.status } : {}),
        ...(messageId != null ? { messageId: String(messageId) } : {}),
      });
      ids.push(id);
    }
  });
  return { headcanons, added: ids.length, ids };
}

/**
 * After messages were deleted, chat indices shift. `liveIndex(id)` tells where an
 * automatic fact's message is now (from the message markers) or null when gone.
 */
export function remapAutoHeadcanons(state, liveIndex) {
  const all = clone(state.ui?.headcanons);
  let changed = false;
  for (const [key, entry] of Object.entries(all)) {
    const kept = [];
    for (const item of entry.items ?? []) {
      if (item.source !== 'auto' || item.messageId == null) { kept.push(item); continue; }
      const index = liveIndex(item.id);
      if (index == null) { changed = true; continue; }
      if (String(index) !== item.messageId) { item.messageId = String(index); changed = true; }
      kept.push(item);
    }
    entry.items = kept;
    if (!kept.length && typeof entry.auto !== 'boolean') delete all[key];
  }
  return { headcanons: all, changed };
}

/** Drop automatic facts created by messages that are gone or re-analyzed. */
export function dropAutoHeadcanons(state, shouldDrop) {
  const all = clone(state.ui?.headcanons);
  let dropped = 0;
  for (const [key, entry] of Object.entries(all)) {
    const kept = (entry.items ?? []).filter(item => !(item.source === 'auto' && item.messageId != null && shouldDrop(item.messageId)));
    dropped += (entry.items ?? []).length - kept.length;
    entry.items = kept;
    if (!kept.length && typeof entry.auto !== 'boolean') delete all[key];
  }
  return { headcanons: all, dropped };
}

const HABIT_NOTE = { forming: ' (only starting to form)', broken: ' (usual until lately, now broken, and both notice it)' };

/** A fact that came out: who knows it, and that nobody else does. It outranks the card. */
function factLine(state, pair, item) {
  const knowers = (item.knowers ?? []).filter(id => state.entities?.[id]).map(id => state.entities[id].name);
  // reach also covers those who join later: everyone of the story, or common knowledge outside it too
  const who = item.reach === 'world' ? 'common knowledge: everyone knows it, outsiders too' : item.reach === 'all' ? 'known to everyone in this story, not to outsiders' : knowers.length ? `known only to ${knowers.join(', ')}` : 'nobody knows it yet';
  return `fact[${pair.label}] (${who}${item.hidden ? ', deliberately hidden' : ''}): ${item.text}`;
}

/**
 * Pick headcanons for the prompt. `score(item, pair)` ranks them (semantic
 * similarity, or a mention-based fallback); items scoring <= 0 are skipped.
 */
export function selectHeadcanons(state, { score, limit = 8, maxCharacters = 1200, pinnedFor = null } = {}) {
  const candidates = [];
  const pinned = [];
  for (const pair of listHeadcanonPairs(state)) {
    for (const item of pair.items) {
      if (item.enabled === false) continue;
      // Pinned: sent whenever someone who knows it is in the scene (pinnedFor), past the ranking and the limit.
      if (item.pinned && (!pinnedFor || pinnedFor(pair, item))) { pinned.push({ pair, item }); continue; }
      const value = score ? score(item, pair) : 1;
      if (value > 0) candidates.push({ pair, item, value });
    }
  }
  candidates.sort((left, right) => right.value - left.value);
  const lines = [];
  let size = 0;
  for (const candidate of [...pinned, ...candidates.slice(0, Math.max(0, limit))]) {
    // Who knows it: the group itself, unless the fact says more people do.
    const knownBy = (candidate.item.knownBy ?? []).filter(id => state.entities?.[id]);
    const extra = knownBy.filter(id => !candidate.pair.ids.includes(id)).map(id => state.entities[id].name);
    const line = candidate.item.shelf === 'open'
      ? factLine(state, candidate.pair, candidate.item)
      : `headcanon[${candidate.pair.label}${extra.length ? ` + known to ${extra.join(', ')}` : ''}]${HABIT_NOTE[candidate.item.status] ?? ''}: ${candidate.item.text}`;
    if (size + line.length + 1 > maxCharacters) continue;
    lines.push(line);
    size += line.length + 1;
  }
  return lines;
}
