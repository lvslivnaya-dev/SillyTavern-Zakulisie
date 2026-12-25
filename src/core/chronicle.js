/**
 * The chronicle: summaries of the story so far, in levels.
 *
 *   level 0 — a scene: a summary of N consecutive messages;
 *   level 1 — a chapter: several scenes merged;
 *   level 2 — an arc: several chapters merged (arcs may merge into a bigger arc).
 *
 * By hand (mode «manual») only two of them exist: level 0 is a CHAPTER (messages folded), level 1 an ARC (chapters folded).
 *
 * chronicle = { version: 1, seq, summaries: [{ id, level, seq, text, parentId?, childIds?,
 *               messageCount?, fingerprint?, pinned?, edited?, stale?, when?, place?,
 *               title?, tags?, cast?, away?, knows?, unaware?, createdAt }] }
 * when / place: the story time and the place of the scene («день 2, 14:20–18:00», «кафе»), for the model and for her.
 *
 * A summary with a parent is folded into it and not sent on its own; the active
 * summaries (no parent) are what the model gets, oldest first. Merging never deletes
 * the children, so "unfold" brings them straight back. A pinned summary is never
 * merged: an important scene stays detailed.
 *
 * Which messages a scene covers is written on the messages themselves
 * (message.extra.kulisyChronicle = scene ID), so deleting or inserting messages
 * cannot shift a range. The chronicle lives in state.ui: it is not journaled and a
 * swipe does not undo it (swipes only touch the newest messages, which are never
 * summarized: `keepRecent`).
 *
 * Every function returns a new chronicle and never mutates its input.
 */

import { relativeScores } from './semantic.js';

export const CHRONICLE_MARKER = 'kulisyChronicle';
/** Marker of messages whose scene was unfolded by hand: they stay as they are. */
export const CHRONICLE_KEEP = 'keep';
export const CHRONICLE_LEVELS = Object.freeze(['scene', 'chapter', 'arc']);
export const MAX_LEVEL = 2;
export const CHRONICLE_MODES = Object.freeze(['auto', 'manual']);

/** sceneEvery: messages per scene; chapterOf: scenes per chapter; arcOf: chapters per arc. */
export const CHRONICLE_PRESETS = Object.freeze({
  detailed: Object.freeze({ sceneEvery: 10, chapterOf: 6, arcOf: 6 }),
  balanced: Object.freeze({ sceneEvery: 15, chapterOf: 4, arcOf: 4 }),
  economy: Object.freeze({ sceneEvery: 25, chapterOf: 3, arcOf: 3 }),
});

const LIMITS = Object.freeze({ sceneEvery: [4, 100], chapterOf: [2, 12], arcOf: [2, 12], keepRecent: [2, 200], maxPromptCharacters: [500, 100000] });

function bounded(value, [min, max], fallback) {
  const number = Math.round(Number(value));
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
}

/** The effective numbers: a preset's, or the user's own with 'custom'. */
export function chronicleConfig(raw = {}) {
  const preset = CHRONICLE_PRESETS[raw.preset] ? raw.preset : (raw.preset === 'custom' ? 'custom' : 'balanced');
  const base = preset === 'custom' ? CHRONICLE_PRESETS.balanced : CHRONICLE_PRESETS[preset];
  const own = key => (preset === 'custom' ? bounded(raw[key], LIMITS[key], base[key]) : base[key]);
  return {
    enabled: raw.enabled === true,
    preset,
    sceneEvery: own('sceneEvery'),
    chapterOf: own('chapterOf'),
    arcOf: own('arcOf'),
    keepRecent: bounded(raw.keepRecent, LIMITS.keepRecent, 20),
    hideSummarized: raw.hideSummarized !== false,
    maxPromptCharacters: bounded(raw.maxPromptCharacters, LIMITS.maxPromptCharacters, 20000),
  };
}

export function emptyChronicle() {
  return { version: 1, seq: 0, mode: 'manual', summaries: [] };
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function cleanText(value) {
  return String(value ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

/** Repair whatever was stored: unknown parents and children are dropped, order is kept. */
export function normalizeChronicle(input) {
  const chronicle = emptyChronicle();
  if (input && CHRONICLE_MODES.includes(input.mode)) chronicle.mode = input.mode;
  if (!input || typeof input !== 'object' || !Array.isArray(input.summaries)) return chronicle;
  const seen = new Set();
  for (const raw of input.summaries) {
    const id = String(raw?.id ?? '');
    const text = cleanText(raw?.text);
    const level = Math.round(Number(raw?.level));
    if (!id || !text || seen.has(id) || !(level >= 0 && level <= MAX_LEVEL)) continue;
    seen.add(id);
    chronicle.summaries.push({
      id, level, text,
      seq: Number.isFinite(Number(raw.seq)) ? Number(raw.seq) : chronicle.summaries.length,
      ...(raw.parentId ? { parentId: String(raw.parentId) } : {}),
      ...(Array.isArray(raw.childIds) ? { childIds: raw.childIds.map(String) } : {}),
      ...(Number.isFinite(Number(raw.messageCount)) ? { messageCount: Number(raw.messageCount) } : {}),
      ...(raw.fingerprint ? { fingerprint: String(raw.fingerprint) } : {}),
      ...(raw.pinned ? { pinned: true } : {}),
      ...(raw.off ? { off: true } : {}),
      ...(raw.edited ? { edited: true } : {}),
      ...(raw.stale ? { stale: true } : {}),
      ...(raw.when ? { when: String(raw.when).slice(0, 120) } : {}),
      ...(raw.place ? { place: String(raw.place).slice(0, 120) } : {}),
      ...(Array.isArray(raw.items) && raw.items.length ? { items: sceneItems(raw.items) } : {}),
      ...(Array.isArray(raw.gaps) && raw.gaps.length ? { gaps: raw.gaps.map(String).slice(0, 40) } : {}),
      ...people(raw),
      ...(raw.title ? { title: String(raw.title).replace(/\s+/g, ' ').trim().slice(0, 120) } : {}),
      ...(Array.isArray(raw.tags) && raw.tags.length ? { tags: tagList(raw.tags) } : {}),
      createdAt: String(raw.createdAt ?? ''),
    });
  }
  const ids = new Set(chronicle.summaries.map(item => item.id));
  for (const item of chronicle.summaries) {
    if (item.parentId && !ids.has(item.parentId)) delete item.parentId;
    if (item.childIds) item.childIds = item.childIds.filter(id => ids.has(id));
  }
  chronicle.seq = Math.max(Number(input.seq) || 0, ...chronicle.summaries.map(item => item.seq + 1), 0);
  return chronicle;
}

const names = value => (Array.isArray(value) ? value.map(item => String(item ?? '').trim()).filter(Boolean).slice(0, 40) : []);

/**
 * The list a scene was written from (scene-close.js): what happened, who saw it, milestones, secrets, retellings.
 * The events of the scene are made from it; eventId ties an item to its event.
 */
/** The people of a summary: who was there, who was not, who knows what happened, who does not. */
const PEOPLE_FIELDS = Object.freeze(['cast', 'away', 'knows', 'unaware']);
function people(raw) {
  const result = {};
  for (const field of PEOPLE_FIELDS) {
    const names = nameList(raw?.[field]);
    if (names.length) result[field] = names;
  }
  return result;
}
const nameList = value => [...new Set((Array.isArray(value) ? value : String(value ?? '').split(','))
  .map(name => String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 60)).filter(Boolean))].slice(0, 20);
export const tagList = value => [...new Set((Array.isArray(value) ? value : String(value ?? '').split(','))
  .map(tag => String(tag ?? '').replace(/\s+/g, ' ').trim().replace(/^#\s*/, '').toLocaleLowerCase('ru-RU').slice(0, 30)).filter(Boolean))].slice(0, 12);

export function sceneItems(items) {
  return (items ?? []).map(item => {
    const text = String(item?.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 1200);
    if (!text) return null;
    const pair = names(item?.bond?.pair).slice(0, 2);
    return {
      text,
      ...(item.where ? { where: String(item.where).slice(0, 160) } : {}),
      present: names(item.present),
      told: names(item.told),
      ...(pair.length === 2 ? { bond: { pair, kind: String(item.bond.kind ?? 'other'), strength: Math.max(1, Math.min(5, Math.round(Number(item.bond.strength) || 3))) } } : {}),
      ...(item.secret ? { secret: true } : {}),
      ...(item.retold ? { retold: true } : {}),
      ...(item.on === false ? { on: false } : {}),
      ...(item.eventId ? { eventId: String(item.eventId) } : {}),
    };
  }).filter(Boolean).slice(0, 200);
}

const bySeq = (left, right) => left.seq - right.seq;

/** What the model gets, oldest first. */
export function activeSummaries(chronicle) {
  return (chronicle?.summaries ?? []).filter(item => !item.parentId).sort(bySeq);
}

function find(chronicle, id) {
  return chronicle.summaries.find(item => item.id === id) ?? null;
}

/** A new scene summary (level 0) for `messageCount` messages; `fingerprint` of their text. */
export function addScene(chronicle, { id, text, messageCount, fingerprint = '', when = '', place = '', items = null, gaps = null, cast = null, away = null, knows = null, unaware = null, title = '', tags = null, createdAt = new Date().toISOString() }) {
  const value = cleanText(text);
  if (!id || !value) throw new TypeError('Сводка сцены пуста');
  const next = clone(chronicle);
  const list = items ? sceneItems(items) : [];
  next.summaries.push({ id, level: 0, seq: next.seq, text: value, messageCount: Math.max(1, Number(messageCount) || 1), ...(fingerprint ? { fingerprint } : {}), ...stamp({ when, place }), ...(list.length ? { items: list } : {}), ...(gaps?.length ? { gaps: gaps.map(String) } : {}), ...people({ cast, away, knows, unaware }), ...(String(title ?? '').trim() ? { title: String(title).replace(/\s+/g, ' ').trim().slice(0, 120) } : {}), ...(tags?.length ? { tags: tagList(tags) } : {}), createdAt });
  next.seq += 1;
  return next;
}

/** when / place of a summary, trimmed; empty ones are left out. */
function stamp({ when = '', place = '' } = {}) {
  const clean = value => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
  return { ...(clean(when) ? { when: clean(when) } : {}), ...(clean(place) ? { place: clean(place) } : {}) };
}

/** The time span of several summaries («день 2, 14:20 — день 3, 09:00») and their place when it is one for all. */
export function spanOf(items) {
  const times = items.map(item => item.when).filter(Boolean);
  const first = String(times[0] ?? '').split(' — ')[0];
  const last = String(times.at(-1) ?? '').split(' — ').at(-1);
  const places = [...new Set(items.map(item => item.place).filter(Boolean))];
  return stamp({ when: first && last && first !== last ? `${first} — ${last}` : first, place: places.length === 1 && items.every(item => item.place) ? places[0] : '' });
}

/**
 * The oldest run of active, unpinned summaries of one level that is long enough to
 * merge (`count`), or [] when there is none. A pinned summary breaks the run: a
 * chapter never jumps over a scene kept on its own.
 */
export function mergeCandidates(chronicle, level, count) {
  if (level < 0 || level >= MAX_LEVEL + 1) return [];
  let run = [];
  for (const item of activeSummaries(chronicle)) {
    if (item.level === level && !item.pinned && !item.stale) {
      run.push(item);
      if (run.length === count) return run.map(summary => summary.id);
    } else {
      run = [];
    }
  }
  return [];
}

/**
 * Fold `childIds` (active summaries of one level, in order) into one summary a
 * level up (arcs stay arcs). The parent takes the place of its first child.
 */
export function mergeSummaries(chronicle, childIds, { id, text, title = '', tags = null, createdAt = new Date().toISOString() }) {
  const value = cleanText(text);
  if (!id || !value) throw new TypeError('Сводка пуста');
  const next = clone(chronicle);
  const children = childIds.map(childId => find(next, childId));
  if (children.length < 2 || children.some(child => !child || child.parentId)) throw new RangeError('Сжимать можно только две и больше видимые сводки');
  const level = children[0].level;
  if (children.some(child => child.level !== level)) throw new RangeError('Сжимать можно только сводки одного уровня');
  for (const child of children) child.parentId = id;
  next.summaries.push({ id, level: Math.min(MAX_LEVEL, level + 1), seq: Math.min(...children.map(child => child.seq)), text: value, childIds: [...childIds], ...spanOf(children), ...(String(title ?? '').trim() ? { title: String(title).replace(/\s+/g, ' ').trim().slice(0, 120) } : {}), ...(tags?.length ? { tags: tagList(tags) } : {}), createdAt });
  return next;
}

/**
 * Unfold a chapter or arc: it goes, its children come back.
 * A scene cannot be unfolded here — its messages are on the chat (see removeScene).
 */
export function unfoldSummary(chronicle, id) {
  const next = clone(chronicle);
  const item = find(next, id);
  if (!item) throw new RangeError('Такой сводки нет');
  if (item.level === 0 && !item.childIds) throw new RangeError('Сцену разворачивают вместе с сообщениями');
  for (const child of next.summaries) if (child.parentId === id) delete child.parentId;
  next.summaries = next.summaries.filter(summary => summary.id !== id);
  if (item.parentId) {
    // Unfolding something inside a bigger summary: its children join that parent.
    const parent = find(next, item.parentId);
    for (const child of next.summaries) if ((item.childIds ?? []).includes(child.id)) child.parentId = parent.id;
    parent.childIds = parent.childIds.flatMap(childId => (childId === id ? item.childIds ?? [] : [childId]));
  }
  return next;
}

/**
 * Remove a scene (its messages go back into the prompt; the caller marks them "keep").
 * Its chapter keeps its text but no longer lists it; a chapter left with one child
 * unfolds into that child.
 */
export function removeScene(chronicle, id) {
  let next = clone(chronicle);
  const scene = find(next, id);
  if (!scene || scene.level !== 0 || scene.childIds) throw new RangeError('Такой сцены нет');
  next.summaries = next.summaries.filter(item => item.id !== id);
  let parentId = scene.parentId;
  while (parentId) {
    const parent = find(next, parentId);
    if (!parent) break;
    parent.childIds = (parent.childIds ?? []).filter(childId => childId !== id && find(next, childId));
    const up = parent.parentId;
    if (parent.childIds.length <= 1) next = unfoldSummary(next, parent.id);
    parentId = up;
  }
  return next;
}

/**
 * Remove a summary of any level together with everything folded under it.
 * Returns { chronicle, sceneIds }: the scenes that went with it, whose messages the caller gives back
 * to the prompt. A chapter or arc left with one part unfolds into it, like removeScene.
 */
export function removeSummary(chronicle, id) {
  let next = clone(chronicle);
  const item = find(next, id);
  if (!item) throw new RangeError('Такой сводки нет');
  const doomed = new Set([id]);
  for (const queue = [id]; queue.length;) {
    const current = queue.pop();
    for (const summary of next.summaries) {
      if (summary.parentId === current && !doomed.has(summary.id)) { doomed.add(summary.id); queue.push(summary.id); }
    }
  }
  const sceneIds = next.summaries.filter(summary => doomed.has(summary.id) && summary.level === 0 && !summary.childIds).map(summary => summary.id);
  next.summaries = next.summaries.filter(summary => !doomed.has(summary.id));
  let parentId = item.parentId;
  while (parentId) {
    const parent = find(next, parentId);
    if (!parent) break;
    parent.childIds = (parent.childIds ?? []).filter(childId => !doomed.has(childId) && find(next, childId));
    const up = parent.parentId;
    if (parent.childIds.length <= 1) next = unfoldSummary(next, parent.id);
    parentId = up;
  }
  return { chronicle: next, sceneIds };
}

/**
 * Whether a «summary» is really the API's refusal or an error message that was saved in its place
 * («The prompt could not be submitted… sensitive words», «I'm sorry, but I can't…», «Извините, я не могу…»).
 * A real summary is a few hundred characters of story, so only short texts are suspected.
 */
export function looksRefused(text) {
  const value = String(text ?? '').trim();
  if (!value || value.length > 600) return false;
  // Words of an API/filter message can sit anywhere in it.
  if (/could not be submitted|sensitive words|violates? (?:the |our |google'?s? )?(?:usage |content |safety )?(?:polic|terms|guideline)|content (?:polic|filter)|safety (?:filter|setting|system)|prompt[_ ]feedback|PROHIBITED_CONTENT|blocked (?:by|due)/i.test(value)) return true;
  // A model's own refusal opens the answer; the same words deep inside a story are a quote.
  const opening = value.slice(0, 110);
  return /^[\s"'«»(\[*_>-]*(?:i(?:'m| am) sorry|sorry|i (?:cannot|can't|can not|won't|will not|am unable|'m unable)|as an ai\b|unfortunately)/i.test(opening)
    || /^[\s"'«»(\[*_>-]*(?:извин|к сожалению|я не могу|не могу (?:помочь|выполнить|продолжить|написать)|мне жаль)/i.test(opening);
}

/** IDs of summaries (any level) whose text is a refusal; newest last. */
export function refusedSummaries(chronicle) {
  return (chronicle?.summaries ?? []).filter(item => looksRefused(item.text)).sort(bySeq).map(item => item.id);
}

export function editSummary(chronicle, id, text) {
  const value = cleanText(text);
  if (!value) throw new TypeError('Сводка не может быть пустой');
  const next = clone(chronicle);
  const item = find(next, id);
  if (!item) throw new RangeError('Такой сводки нет');
  item.text = value;
  item.edited = true;
  delete item.stale;
  return next;
}

/**
 * What she changes in the book or in the window: the text, the title, the tags, who was there / was not / knows / does not.
 * Only the fields given are touched; an empty list or title clears the field.
 */
export function editSummaryMeta(chronicle, id, changes = {}) {
  const next = clone(chronicle);
  const item = find(next, id);
  if (!item) throw new RangeError('Такой записи нет');
  if (changes.text !== undefined) {
    const value = cleanText(changes.text);
    if (!value) throw new TypeError('Текст не может быть пустым');
    if (value !== item.text) item.edited = true;
    item.text = value;
    delete item.stale;
  }
  if (changes.title !== undefined) {
    const title = String(changes.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (title) item.title = title; else delete item.title;
  }
  if (changes.tags !== undefined) {
    const tags = tagList(changes.tags);
    if (tags.length) item.tags = tags; else delete item.tags;
  }
  for (const field of PEOPLE_FIELDS) {
    if (changes[field] === undefined) continue;
    const names = nameList(changes[field]);
    if (names.length) item[field] = names; else delete item[field];
  }
  return next;
}

/** A chapter or scene switched off is not sent to the model (it stays in the chronicle, to be switched on again). */
export function setSummaryOff(chronicle, id, off = true) {
  const next = clone(chronicle);
  const item = find(next, id);
  if (!item) throw new RangeError('Такой сводки нет');
  if (off) item.off = true; else delete item.off;
  return next;
}

export function pinSummary(chronicle, id, pinned = true) {
  const next = clone(chronicle);
  const item = find(next, id);
  if (!item) throw new RangeError('Такой сводки нет');
  if (pinned) item.pinned = true; else delete item.pinned;
  return next;
}

/**
 * A scene whose messages were edited after it was written: shown for a rebuild, never merged.
 * The chapter and the arc it is folded into were written from its old text: they are out of date too.
 */
export function markStale(chronicle, id, stale = true) {
  const next = clone(chronicle);
  let item = find(next, id);
  if (!item) return chronicle;
  if (!stale) { delete item.stale; return next; }
  for (const seen = new Set(); item && !seen.has(item.id); item = item.parentId ? find(next, item.parentId) : null) {
    seen.add(item.id);
    item.stale = true;
  }
  return next;
}

/** Rewrite a chapter or arc from its parts as they are now (after one of them was rebuilt). */
export function rebuildMerged(chronicle, id, text) {
  const next = editSummary(chronicle, id, text);
  const item = find(next, id);
  delete item.edited;
  Object.assign(item, spanOf((item.childIds ?? []).map(childId => find(next, childId)).filter(Boolean)));
  return next;
}

/** The stale chapters and arcs above a summary, the nearest first: what has to be rewritten after it. */
export function staleAncestors(chronicle, id) {
  const chain = [];
  let item = find(chronicle, id);
  while (item?.parentId) {
    item = find(chronicle, item.parentId);
    if (item?.stale) chain.push(item.id);
  }
  return chain;
}

/** Replace a stale scene's text with a fresh one. */
export function rebuildScene(chronicle, id, { text, fingerprint = '', items = null, gaps = null, messageCount = null }) {
  const next = editSummary(chronicle, id, text);
  const item = find(next, id);
  delete item.edited;
  if (fingerprint) item.fingerprint = fingerprint;
  if (Number.isFinite(Number(messageCount)) && messageCount) item.messageCount = Number(messageCount);
  if (items) { const list = sceneItems(items); if (list.length) item.items = list; else delete item.items; }
  if (gaps) { if (gaps.length) item.gaps = gaps.map(String); else delete item.gaps; }
  return next;
}

/** The scene IDs a summary stands for (itself for a scene, all scenes below for a chapter or arc). */
export function scenesOf(chronicle, id) {
  const item = find(chronicle, id);
  if (!item) return [];
  if (item.level === 0 && !item.childIds) return [item.id];
  return (item.childIds ?? []).flatMap(childId => scenesOf(chronicle, childId));
}

/** Labels for the user and the model. */
export function levelLabel(item, manual = false) {
  // by hand there are only chapters (messages folded) and arcs (chapters folded)
  if (manual) return item.level === 0 ? 'Глава' : 'Арка';
  if (item.level === 0) return 'Сцена';
  return item.level === 1 ? 'Глава' : 'Арка';
}

/** «Сцена 3 (день 2, 14:20 · кафе)»: the label of a summary for the model and for her. */
export function summaryLabel(item, number, manual = false) {
  const stamp = [item.when, item.place, item.cast?.length ? `были: ${item.cast.join(', ')}` : '', item.away?.length ? `не было: ${item.away.join(', ')}` : '', item.knows?.length ? `знают: ${item.knows.join(', ')}` : '', item.unaware?.length ? `не знают: ${item.unaware.join(', ')}` : ''].filter(Boolean).join(' · ');
  return `${levelLabel(item, manual)}${number ? ` ${number}` : ''}${item.title ? ` «${item.title}»` : ''}${stamp ? ` (${stamp})` : ''}`;
}

/**
 * The prompt block. The whole story goes: every active summary, oldest first (arcs keep folding into bigger arcs,
 * so a long story still fits). Only when it does not fit, the oldest go first; with `similarity(summary)` (embeddings:
 * closeness to the scene) the newest and the pinned stay and the others are kept by meaning instead, still in story order.
 *
 * Details by meaning: the scenes and chapters folded into a chapter or an arc are not lost. With `similarity`, the
 * `detailLimit` of them closest to the current scene come along in what is left of the budget, under their summary:
 * the story stays whole and short, and the part the scene is about is told in full.
 */
export function buildChroniclePrompt(chronicle, { maxCharacters = 6000, similarity = null, keepNewest = 2, detailLimit = 0 } = {}) {
  chronicle = freshView(chronicle);
  const active = activeSummaries(chronicle);
  if (!active.length) return '';
  const manual = chronicle.mode === 'manual';
  const counters = { 0: 0, 1: 0, 2: 0 };
  const labels = new Map();
  const lines = active.map(item => {
    counters[item.level] += 1;
    labels.set(item.id, summaryLabel(item, counters[item.level], manual));
    return `${labels.get(item.id)}: ${item.text}`;
  });
  const head = '[STORY SO FAR — CHRONICLE]\nWhat happened before the messages below, oldest first. Treat it as established past: keep names, facts, promises and secrets consistent with it; do not retell it.';
  const tail = '[/STORY SO FAR]';
  const budget = Math.max(200, maxCharacters - head.length - tail.length - 4);
  let kept = [];
  let used = 0;
  const total = lines.reduce((sum, line) => sum + line.length + 1, 0);
  if (similarity && total > budget && lines.length > keepNewest) {
    // Too long for the budget: the newest summaries and the pinned ones stay (the story must not lose its latest turn),
    // the rest compete by closeness to the scene instead of the oldest simply dropping. They still go in story order.
    const near = relativeScores(active, similarity);
    const must = new Set([...lines.keys()].filter(index => index >= lines.length - keepNewest || active[index].pinned));
    const rest = [...lines.keys()].filter(index => !must.has(index)).sort((left, right) => (near(active[right]) ?? -1) - (near(active[left]) ?? -1) || right - left);
    const chosen = new Set();
    for (const index of [...[...must].sort((left, right) => right - left), ...rest]) {
      const cost = lines[index].length + 1;
      if (used + cost > budget && chosen.size) { if (must.has(index)) { chosen.add(index); used += cost; } continue; }
      chosen.add(index);
      used += cost;
    }
    kept = [...chosen].sort((left, right) => left - right);
  } else {
    for (let index = lines.length - 1; index >= 0; index -= 1) {
      if (used + lines[index].length + 1 > budget && kept.length) break;
      kept.unshift(index);
      used += lines[index].length + 1;
    }
  }
  const body = kept.map(index => lines[index].slice(0, budget));
  // Details: folded parts of the summaries that went, the closest to the scene, in the room that is left.
  const limit = Math.max(0, Math.floor(Number(detailLimit) || 0));
  const details = [];
  if (similarity && limit) {
    const sent = new Set(kept.map(index => active[index].id));
    const topOf = item => { let top = item; while (top.parentId) top = find(chronicle, top.parentId) ?? { id: '' }; return top.id; };
    const folded = (chronicle.summaries ?? []).filter(item => item.parentId && sent.has(topOf(item)));
    const scored = folded.map(item => ({ item, value: similarity(item) })).filter(entry => entry.value != null);
    // a detail is worth its room only when it is clearly closer than the summary it sits in
    const best = scored.sort((left, right) => right.value - left.value);
    let room = budget - used - 60;
    for (const { item, value } of best) {
      if (details.length >= limit || room < 200) break;
      const parent = find(chronicle, topOf(item));
      if (parent && (similarity(parent) ?? -Infinity) >= value) continue;
      // one detail per place in the story: a scene and its own chapter say the same twice
      if (details.some(entry => entry.chain.includes(item.id) || chainOf(chronicle, item).includes(entry.id))) continue;
      const line = `${summaryLabel(item, 0, manual)} [${labels.get(parent.id)}]: ${item.text}`;
      if (line.length + 1 > room) continue;
      details.push({ id: item.id, seq: item.seq, chain: chainOf(chronicle, item), line });
      room -= line.length + 1;
    }
  }
  const more = details.length
    ? `\nIn more detail, the parts of that past closest to the current scene:\n${details.sort((left, right) => left.seq - right.seq).map(entry => entry.line).join('\n')}` : '';
  return `${head}\n${body.join('\n')}${more}\n${tail}`;
}

/**
 * The chronicle as the model may see it: nothing out of date. A stale chapter or arc is unfolded into its parts (those that
 * are still true go instead of it), a stale scene is left out: its messages go to the model themselves (hideSummarized).
 */
export function freshView(chronicle) {
  let view = normalizeChronicle(chronicle);
  for (let guard = 0; guard < 1000; guard += 1) {
    const stale = activeSummaries(view).find(item => item.stale && item.childIds?.length);
    if (!stale) break;
    view = unfoldSummary(view, stale.id);
  }
  view.summaries = view.summaries.filter(item => !(item.stale && !item.childIds && !item.parentId) && !item.off);
  return view;
}

/** Auto: the chronicle writes and rebuilds itself; manual: she closes the scenes, nothing is summarized or hidden without her. */
export function setChronicleMode(chronicle, mode) {
  if (!CHRONICLE_MODES.includes(mode)) throw new RangeError('Неизвестный режим хроники');
  return { ...normalizeChronicle(chronicle), mode };
}

/**
 * Compare the chronicle with the chat as it is now (after an edit, a swipe, a deletion, or a chat opened):
 * a scene whose messages changed (text, count) is stale, with the chapter and the arc above it;
 * a scene whose messages are all gone is removed, and what it was folded into is stale.
 * `sceneTexts(id)` → the texts of the scene's messages in chat order ([] when none are left).
 * `fingerprint(texts)` → the scene's fingerprint of those texts. Returns { chronicle, stale: [ids], removed: [ids] }.
 */
export function auditChronicle(chronicle, sceneTexts, fingerprint) {
  let next = normalizeChronicle(chronicle);
  const stale = [];
  const removed = [];
  for (const scene of next.summaries.filter(item => item.level === 0 && !item.childIds)) {
    const texts = sceneTexts(scene.id) ?? [];
    if (!texts.length) {
      const parentId = scene.parentId;
      next = removeScene(next, scene.id);
      if (parentId && find(next, parentId)) next = markStale(next, parentId, true);
      removed.push(scene.id);
      continue;
    }
    if (scene.stale) continue;
    const changed = (scene.fingerprint && fingerprint(texts) !== scene.fingerprint)
      || (Number.isFinite(scene.messageCount) && scene.messageCount !== texts.length);
    if (changed) { next = markStale(next, scene.id, true); stale.push(scene.id); }
  }
  return { chronicle: next, stale, removed };
}

/** The ids of the summaries a summary is folded into, nearest first. */
function chainOf(chronicle, item) {
  const chain = [];
  for (let parent = item.parentId ? find(chronicle, item.parentId) : null; parent && !chain.includes(parent.id); parent = parent.parentId ? find(chronicle, parent.parentId) : null) chain.push(parent.id);
  return chain;
}

/** Numbers for the ladder: messages, active scenes, chapters, arcs, and characters sent. */
export function chronicleStats(chronicle, messageCount = 0) {
  const active = activeSummaries(chronicle);
  return {
    messages: messageCount,
    scenes: active.filter(item => item.level === 0).length,
    chapters: active.filter(item => item.level === 1).length,
    arcs: active.filter(item => item.level === 2).length,
    characters: active.reduce((sum, item) => sum + item.text.length, 0),
  };
}
