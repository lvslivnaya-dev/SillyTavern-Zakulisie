/**
 * Writing the chronicle: which messages are due, the model requests that summarize
 * and merge them, the scene markers on messages, and hiding summarized messages
 * from the model (in the generate interceptor, on SillyTavern's prompt copy only —
 * the chat itself is never changed apart from the markers).
 */
import { storyText } from '../core/phone.js';
import {
  CHRONICLE_KEEP, CHRONICLE_MARKER, addScene, levelLabel, looksRefused, mergeCandidates, mergeSummaries, uniqueId,
} from '../core/index.js';
import { withBusy } from './busy.js';
import { RefusedError, sceneLines, sceneSummary, splitTitle } from './scene-close.js';

const SUMMARY_SYSTEM = 'You keep the running chronicle of a roleplay. Write in Russian. Output ONLY the summary text: no title, no list, no markdown, no reasoning.';

/** FNV-1a of the texts a scene covers: a later edit of those messages makes the scene stale. */
export function fingerprintTexts(texts) {
  let hash = 2166136261;
  for (const char of texts.join('\u0000')) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

const countsAsStory = message => message && !message.is_system && String(message.mes ?? '').trim();

/** Where and when the story stood after a reply: { place, day, time, when }, written by the analysis (index.js). */
export const WHERE_MARKER = 'kulisyWhere';

/** At most this much text goes to the model in one request; a longer scene is told in parts (summarizeScene). */
export const PART_CHARACTERS = 20000;

const minutes = time => {
  const found = /^(\d{1,2}):(\d{2})/.exec(String(time ?? ''));
  return found ? Number(found[1]) * 60 + Number(found[2]) : null;
};
const placeKey = value => String(value ?? '').toLocaleLowerCase('ru-RU').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();

/**
 * One place named wider or narrower is still the same place: «Гостиная (Пентхаус Бонтен)» and «Пентхаус Бонтен»,
 * but two rooms of one building («Комната Коко (Пентхаус)», «Комната Санзу (Пентхаус)») are two places.
 */
export function samePlace(left, right) {
  const a = placeKey(left);
  const b = placeKey(right);
  if (!a || !b || a === b) return true;
  const parts = value => [value, ...[...value.matchAll(/\(([^)]+)\)/g)].map(found => found[1].trim()), value.replace(/\s*\([^)]*\)\s*/g, ' ').trim()].filter(Boolean);
  // one is inside the other («Гостиная (Пентхаус)» and «Пентхаус»); two rooms of one house are two places
  return parts(a).includes(b) || parts(b).includes(a);
}

/** A new scene starts between these two stamps: another place, another day, or three hours and more passed. */
export function sceneBreak(before, after) {
  if (!before || !after) return false;
  if (before.place && after.place && !samePlace(before.place, after.place)) return true;
  if (Number(before.day) && Number(after.day) && Number(before.day) !== Number(after.day)) return true;
  const from = minutes(before.time);
  const to = minutes(after.time);
  return from != null && to != null && Math.abs(to - from) >= 180;
}

/**
 * The next messages to summarize, never touching the newest `keepRecent`. Returns indices, or null.
 * A piece ends where the story moves on (another place, another day, a jump of three hours and more: sceneBreak) —
 * however short it is — and the posts of the player that lead into the moved reply go with the new place.
 * Otherwise a piece takes `sceneEvery` messages, and always ends on a reply, never between her post and the answer to it.
 * A piece still going on waits. A message already covered (or kept by hand) ends a run: pieces never overlap.
 */
export function pendingChunk(chat, config) {
  const limit = (chat?.length ?? 0) - config.keepRecent;
  const most = config.sceneEvery;
  let run = [];
  let last = null;
  for (let index = 0; index < limit; index += 1) {
    const message = chat[index];
    if (message?.extra?.[CHRONICLE_MARKER]) { run = []; last = null; continue; }
    if (!countsAsStory(message)) continue;
    const where = message.extra?.[WHERE_MARKER] ?? null;
    if (run.length && sceneBreak(last, where)) {
      let cut = run.length;
      while (cut > 0 && chat[run[cut - 1]]?.is_user) cut -= 1;
      if (cut > 0) return run.slice(0, cut);
    }
    run.push(index);
    if (where) last = where;
    if (run.length >= most && !message.is_user) return run;
  }
  return null;
}

/** «день 2, 14:20» + «день 2, 18:00» → «день 2, 14:20–18:00»; another day → «… — …». */
export function joinWhen(first, last) {
  if (!first || !last || first === last) return first || last || '';
  const [dayA, timeA] = splitWhen(first);
  const [dayB, timeB] = splitWhen(last);
  return dayA && dayA === dayB && timeA && timeB ? `${dayA}, ${timeA}–${timeB}` : `${first} — ${last}`;
}
const splitWhen = value => {
  const found = /^(.*?),\s*(\d{1,2}:\d{2})$/.exec(String(value));
  return found ? [found[1], found[2]] : [String(value), ''];
};

/** The time and the place of a run of messages, from the stamps of the replies: { when, place }. */
export function sceneStamp(chat, indices) {
  const stamps = indices.map(index => chat[index]?.extra?.[WHERE_MARKER]).filter(Boolean);
  const times = stamps.map(stamp => stamp.when).filter(Boolean);
  const places = [];
  for (const stamp of stamps) if (stamp.place && placeKey(stamp.place) !== placeKey(places.at(-1))) places.push(stamp.place);
  return { when: joinWhen(times[0], times.at(-1)), place: places.length && places.length <= 3 ? places.join(' → ') : '' };
}

/**
 * What is not in the chronicle yet, from the first message no scene covers to the end of the chat (manual mode):
 * { from, to, count, characters } or null. A message given back by hand («keep») counts as not covered.
 */
export function uncoveredSpan(chat, alive = null, config = null) {
  const covered = message => { const marker = message?.extra?.[CHRONICLE_MARKER]; return Boolean(marker) && marker !== CHRONICLE_KEEP && (!alive || alive.has(marker)); };
  const from = (chat ?? []).findIndex(message => countsAsStory(message) && !covered(message));
  if (from < 0) return null;
  let count = 0;
  let characters = 0;
  for (let index = from; index < chat.length; index += 1) {
    if (!countsAsStory(chat[index]) || covered(chat[index])) continue;
    count += 1;
    characters += storyText(chat[index]).length;
  }
  const next = config ? suggestedEnd(chat, from, config, covered) : null;
  return { from, to: chat.length - 1, count, characters, ...(next != null ? { next } : {}) };
}

/**
 * Where a chapter closed by hand ends when she has not chosen: `sceneEvery` story messages from #from (the setting of the
 * scene size), on a reply, never in the newest `keepRecent`. null when that leaves nothing (then the whole rest is offered).
 */
export function suggestedEnd(chat, from, config, covered = () => false) {
  const most = Math.max(1, Number(config?.sceneEvery) || 0);
  const limit = (chat?.length ?? 0) - Math.max(0, Number(config?.keepRecent) || 0);
  let count = 0;
  let last = null;
  for (let index = from; index < limit; index += 1) {
    const message = chat[index];
    if (covered(message)) break;
    if (!countsAsStory(message)) continue;
    count += 1;
    if (!message.is_user) last = index;
    if (count >= most && !message.is_user) return index;
  }
  return last;
}

/**
 * The story messages from #from to #to (inclusive) for a scene she closes by hand. Her posts are in it like the replies.
 * A message already in a scene is refused with its number: scenes never overlap («keep» ones may be taken again).
 */
export function rangeIndices(chat, from, to, alive = null) {
  const first = Math.round(Number(from));
  const last = Math.round(Number(to));
  if (!Number.isInteger(first) || !Number.isInteger(last) || first < 0 || last < first) throw new RangeError('Укажите номера сообщений: с какого и по какое (например, 57 и 70).');
  if (last >= (chat?.length ?? 0)) throw new RangeError(`В чате нет сообщения #${last}: последнее — #${(chat?.length ?? 1) - 1}.`);
  const indices = [];
  for (let index = first; index <= last; index += 1) {
    const message = chat[index];
    if (!countsAsStory(message)) continue;
    const marker = message.extra?.[CHRONICLE_MARKER];
    if (marker && marker !== CHRONICLE_KEEP && (!alive || alive.has(marker))) throw new RangeError(`Сообщение #${index} уже записано в хронику. Начните после него или удалите ту сцену.`);
    indices.push(index);
  }
  if (!indices.length) throw new RangeError('В этих номерах нет сообщений истории.');
  return indices;
}

/** How many story messages are still waiting (for the ladder). */
export function pendingCount(chat, config) {
  const limit = Math.max(0, (chat?.length ?? 0) - config.keepRecent);
  let count = 0;
  for (let index = 0; index < limit; index += 1) {
    if (countsAsStory(chat[index]) && !chat[index].extra?.[CHRONICLE_MARKER]) count += 1;
  }
  return count;
}

function transcriptLines(chat, indices) {
  return indices.map(index => {
    const message = chat[index];
    const speaker = message.is_user ? (message.name || 'Пользователь') : (message.name || 'Narrator');
    return `[#${index}] ${speaker}: ${storyText(message).trim()}`;
  });
}

/** The messages as one text (for a scene that fits one request). */
export function transcript(chat, indices) {
  return transcriptLines(chat, indices).join('\n\n');
}

/**
 * The messages cut into parts of at most `maxCharacters`, nothing left out: messages are not split while they fit,
 * a message longer than a part is cut at paragraph (or sentence) borders into numbered pieces.
 */
export function transcriptParts(chat, indices, maxCharacters = PART_CHARACTERS) {
  const pieces = [];
  for (const line of transcriptLines(chat, indices)) {
    if (line.length <= maxCharacters) { pieces.push(line); continue; }
    const head = line.slice(0, line.indexOf(':') + 1);
    let rest = line.slice(head.length);
    for (let number = 1; rest; number += 1) {
      let cut = rest.length;
      const room = maxCharacters - head.length - 20;
      if (cut > room) {
        cut = Math.max(rest.lastIndexOf('\n', room), rest.lastIndexOf('. ', room) + 1);
        if (cut < room / 2) cut = room;
      }
      pieces.push(`${head.replace(/:$/, '')} (часть ${number}): ${rest.slice(0, cut).trim()}`);
      rest = rest.slice(cut).trim();
    }
  }
  const parts = [];
  for (const piece of pieces) {
    if (parts.length && parts.at(-1).length + piece.length + 2 <= maxCharacters) parts[parts.length - 1] += `\n\n${piece}`;
    else parts.push(piece);
  }
  return parts;
}

export function buildSceneRequest(chatText, { previous = '', persona = '', part = null } = {}) {
  const partNote = part ? `This is part ${part[0]} of ${part[1]} of ONE scene; ${part[0] > 1 ? 'the summary above is its earlier part' : 'the rest follows later'}. Summarize only this part.\n` : '';
  return [
    { role: 'system', content: SUMMARY_SYSTEM },
    {
      role: 'user',
      content: `${previous ? `${part?.[0] > 1 ? 'The earlier part of this scene' : 'Previous summary'} (context only, do not repeat it):\n${previous}\n\n` : ''}${partNote}${persona ? `The user's character is ${persona}.\n` : ''}Messages to summarize:\n---\n${chatText}\n---\nWrite ONE dense paragraph of 60–180 words: who was there, where and when, what happened and why, decisions, promises and threats, secrets revealed (and to whom), changes in how characters treat each other, important objects. Keep names, places, numbers and dates exact. Narrator/Game Master labels are not characters. Past tense, no commentary.`,
    },
  ];
}

/**
 * How long a merged summary is asked to be: a share of what is merged, by the volume she chose (short / normal / long),
 * not under 120 words and with no upper limit. Returns { low, high }.
 */
export const MERGE_SHARE = Object.freeze({ short: 0.15, normal: 0.35, long: 0.6 });
export function mergeWordRange(texts, volume = 'normal') {
  const total = texts.reduce((sum, text) => sum + (String(text ?? '').trim().split(/\s+/).filter(Boolean).length), 0);
  const aim = Math.max(120, Math.round(total * (MERGE_SHARE[volume] ?? MERGE_SHARE.normal)));
  return { low: Math.max(120, Math.round(aim * 0.8)), high: Math.max(260, Math.round(aim * 1.2)) };
}

/** level: -1 = parts of one scene (into a scene), 0 = scenes, 1 = chapters, 2 = arcs (into a bigger arc). */
export function buildMergeRequest(level, texts, { title = false, volume = 'normal' } = {}) {
  const named = title ? 'First line: «Название: …» — a short title of two to six words. Then an empty line, then the summary.\n' : '';
  if (level < 0) {
    return [
      { role: 'system', content: SUMMARY_SYSTEM },
      { role: 'user', content: `Summaries of consecutive parts of ONE scene, in order:\n---\n${texts.map((text, index) => `${index + 1}. ${text}`).join('\n')}\n---\n${named}Join them into ONE dense paragraph of 80–220 words about the whole scene: who was there, where and when, what happened and why, decisions, promises and threats, secrets revealed (and to whom), changes in how characters treat each other, important objects. Keep names, places, numbers and dates exact. Past tense, no commentary.` },
    ];
  }
  const what = ['scenes', 'chapters', 'arcs'][Math.min(2, level)];
  const range = mergeWordRange(texts, volume);
  return [
    { role: 'system', content: SUMMARY_SYSTEM },
    {
      role: 'user',
      content: `Consecutive ${what} of the story, oldest first:\n---\n${texts.map((text, index) => `${index + 1}. ${text}`).join('\n')}\n---\n${named}Merge them into ONE higher-level summary, ${range.high > 260 ? 'a text of several paragraphs' : 'a single paragraph'} of ${range.low}–${range.high} words (never more than ${range.high} words: it is a retelling of the chapters, not their copy; do not squeeze it into a few lines either). Do not glue sentences together: keep the cause-and-effect line, drop repeats and minor detail. Always keep promises, unresolved threads, secrets and who knows them, important objects, and turning points in relationships. Keep names exact.`,
    },
  ];
}

/** The model's text, cleaned; empty → null. */
export function parseSummaryText(raw) {
  const text = String(typeof raw === 'string' ? raw : raw?.text ?? raw?.message ?? '')
    .replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, '')
    .replace(/^```[a-z]*\s*|\s*```$/gi, '')
    .replace(/^\s*(сводка|summary)\s*:\s*/i, '')
    .trim();
  // A refusal or an API error is not a summary: it must never be saved in its place.
  return text.length >= 20 && !looksRefused(text) ? text : null;
}

export { RefusedError } from './scene-close.js';
export { splitTitle };

/**
 * A scene's summary, from all of its messages: a scene too long for one request is told part by part
 * (each part sees the summary of the one before), then the parts are joined into one summary.
 */
export async function summarizeScene(context, chat, indices, { previous = '', persona = '', label = 'хроника: сводка сцены…' } = {}) {
  const parts = transcriptParts(chat, indices);
  if (parts.length === 1) return ask(context, buildSceneRequest(parts[0], { previous, persona }), label);
  const pieces = [];
  for (const [at, part] of parts.entries()) {
    pieces.push(await ask(context, buildSceneRequest(part, { previous: pieces.at(-1) ?? previous, persona, part: [at + 1, parts.length] }), `${label.replace(/…$/, '')} (часть ${at + 1} из ${parts.length})…`));
  }
  return ask(context, buildMergeRequest(-1, pieces), label);
}

async function ask(context, prompt, label) {
  let refusal = '';
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const raw = await withBusy(label, () => context.generateRaw({ prompt, trimNames: false }));
    const text = parseSummaryText(raw);
    if (text) return text;
    const said = String(typeof raw === 'string' ? raw : raw?.text ?? raw?.message ?? '').replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, '').trim();
    if (looksRefused(said)) refusal = said;
  }
  if (refusal) throw new RefusedError(refusal);
  throw new Error('Модель дважды вернула пустую сводку');
}

/**
 * A scene written the one way (scene-close.js): its list (who saw what, milestones), then the summary checked against it.
 * `items` given (manual mode: the list she checked) skip the first step. → { text, items, missing }
 */
export async function writeScene(api, chat, indices, { previous = '', items = null, words = null, title = false, brief = false } = {}) {
  const cast = api.cast?.() ?? [];
  const list = items ?? await sceneLines(api.context, chat, indices, { persona: api.persona, cast, previous });
  const { text, missing, title: name } = await sceneSummary(api.context, chat, indices, list, { persona: api.persona, previous, aliases: api.aliases ?? (() => []), words, title, brief });
  return { text, title: name ?? '', items: list, missing };
}

/**
 * Write what is due: up to `maxScenes` new scenes, then every merge that became due
 * (scenes → chapters → arcs). Arcs are not merged further automatically.
 *
 * api: { context (for generateRaw), chat(), chronicle(), save(chronicle) — persists the
 *        state, saveChat(), isStale() → true when the chat changed meanwhile, persona }
 * Returns { scenes, merges }.
 */
export async function runChronicle(api, config, { maxScenes = 3, onProgress = () => {} } = {}) {
  let scenes = 0;
  let merges = 0;
  for (let round = 0; round < maxScenes; round += 1) {
    const chat = api.chat();
    const indices = pendingChunk(chat, config);
    if (!indices) break;
    onProgress(`Хроника: сцена из сообщений #${indices[0]}–#${indices.at(-1)}…`);
    const previous = api.chronicle().summaries.filter(item => !item.parentId).at(-1)?.text ?? '';
    const written = await writeScene(api, chat, indices, { previous });
    if (api.isStale()) return { scenes, merges };
    const id = uniqueId('scene');
    const live = api.chat();
    for (const index of indices) {
      live[index].extra ??= {};
      live[index].extra[CHRONICLE_MARKER] = id;
    }
    await api.saveChat();
    await api.save(addScene(api.chronicle(), { id, text: written.text, items: written.items, gaps: written.missing, messageCount: indices.length, fingerprint: fingerprintTexts(indices.map(index => String(live[index].mes))), ...sceneStamp(live, indices) }));
    await api.onScene?.({ sceneId: id, items: written.items, indices });
    if (written.missing.length) api.warn?.(`Хроника: в сводке сцены #${indices[0]}–#${indices.at(-1)} не упомянуты: ${written.missing.join(', ')}. Они есть в событиях сцены; сводку можно поправить в шторке «Хроника».`);
    scenes += 1;
  }
  // arcs fold into bigger arcs too: the whole story keeps fitting the prompt, however long it gets
  for (const [level, count] of [[0, config.chapterOf], [1, config.arcOf], [2, config.arcOf]]) {
    for (;;) {
      const ids = mergeCandidates(api.chronicle(), level, count);
      if (!ids.length) break;
      const texts = ids.map(id => api.chronicle().summaries.find(item => item.id === id).text);
      onProgress(`Хроника: ${level === 0 ? 'глава' : 'арка'} из ${ids.length}…`);
      const text = await ask(api.context, buildMergeRequest(level, texts), `хроника: ${level === 0 ? 'глава' : 'арка'}…`);
      if (api.isStale()) return { scenes, merges };
      await api.save(mergeSummaries(api.chronicle(), ids, { id: uniqueId(level === 0 ? 'chapter' : 'arc'), text }));
      merges += 1;
    }
  }
  return { scenes, merges };
}

/**
 * An arc (or a bigger one) read from the chosen summaries, not saved: { ids, text, title }. By hand she reads and edits it
 * in the window first. The events of the parts are squeezed together; nothing is invented.
 */
export async function draftMerge(api, ids, { title = true, folded = false, volume = 'normal' } = {}) {
  const chronicle = api.chronicle();
  const items = ids.map(id => chronicle.summaries.find(item => item.id === id));
  if (items.length < 2 || items.some(item => !item || (item.parentId && !folded))) throw new Error('Выберите две или больше видимые главы');
  if (items.some(item => item.level !== items[0].level)) throw new Error('Собирать можно только записи одного уровня');
  const ordered = [...items].sort((left, right) => left.seq - right.seq);
  const answer = await ask(api.context, buildMergeRequest(ordered[0].level, ordered.map(item => item.text), { title, volume }), 'хроника: арка…');
  if (api.isStale()) return null;
  const { title: name, text } = title ? splitTitle(answer) : { title: '', text: answer };
  return { ids: ordered.map(item => item.id), text, title: name };
}

/** Merge chosen summaries by hand (same level, at least two, all visible). */
export async function compressSelected(api, ids) {
  const chronicle = api.chronicle();
  const items = ids.map(id => chronicle.summaries.find(item => item.id === id));
  if (items.length < 2 || items.some(item => !item || item.parentId)) throw new Error('Выберите две или больше видимые сводки');
  if (items.some(item => item.level !== items[0].level)) throw new Error('Сжимать можно только сводки одного уровня');
  const ordered = [...items].sort((left, right) => left.seq - right.seq);
  const text = await ask(api.context, buildMergeRequest(ordered[0].level, ordered.map(item => item.text)), `хроника: ${levelLabel({ level: Math.min(2, ordered[0].level + 1) }).toLowerCase()}…`);
  if (api.isStale()) return null;
  const next = mergeSummaries(chronicle, ordered.map(item => item.id), { id: uniqueId(ordered[0].level === 0 ? 'chapter' : 'arc'), text });
  await api.save(next);
  return next;
}

/**
 * In the generate interceptor: take summarized messages out of SillyTavern's prompt
 * copy (`coreChat`). Only messages of scenes that still exist are hidden; "keep"
 * marks and markers of removed scenes leave the message in. Returns how many went.
 */
export function hideSummarized(coreChat, chronicle) {
  // a stale scene (its messages changed after it was written) hides nothing: its messages go as they are now
  const scenes = new Set((chronicle?.summaries ?? []).filter(item => item.level === 0 && !item.childIds && !item.stale).map(item => item.id));
  let removed = 0;
  for (let index = coreChat.length - 1; index >= 0; index -= 1) {
    const marker = coreChat[index]?.extra?.[CHRONICLE_MARKER];
    if (marker && marker !== CHRONICLE_KEEP && scenes.has(marker)) {
      coreChat.splice(index, 1);
      removed += 1;
    }
  }
  return removed;
}

/**
 * Which chat messages hideSummarized takes out of the prompt, for the mark on them:
 * [{ messageIndex, number }] with the scene's number in story order (1-based).
 * The same rule as hideSummarized, so the mark never lies about what the model gets.
 */
export function summarizedMarks(chat, chronicle) {
  const scenes = (chronicle?.summaries ?? []).filter(item => item.level === 0 && !item.childIds)
    .sort((left, right) => left.seq - right.seq);
  const hidden = new Set(scenes.filter(scene => !scene.stale).map(scene => scene.id));
  const numbers = new Map(scenes.map((scene, position) => [scene.id, position + 1]));
  const marks = [];
  (chat ?? []).forEach((message, messageIndex) => {
    const marker = message?.extra?.[CHRONICLE_MARKER];
    if (marker && marker !== CHRONICLE_KEEP && hidden.has(marker)) marks.push({ messageIndex, number: numbers.get(marker) });
  });
  return marks;
}

/** Messages of a scene, in chat order. */
export function sceneMessages(chat, sceneId) {
  const indices = [];
  (chat ?? []).forEach((message, index) => { if (message?.extra?.[CHRONICLE_MARKER] === sceneId) indices.push(index); });
  return indices;
}

/**
 * Where each summary stands in the chat: { id: { from, to } } with message numbers (the same numbers as «с #» / «по #»).
 * A chapter or an arc takes the first and the last of its parts. A summary whose messages are gone or given back has none.
 */
export function summaryRanges(chat, chronicle) {
  const items = chronicle?.summaries ?? [];
  const byId = new Map(items.map(item => [item.id, item]));
  const ranges = {};
  const of = (item, seen = new Set()) => {
    if (!item || seen.has(item.id)) return null;
    seen.add(item.id);
    if (!item.childIds?.length) {
      const indices = sceneMessages(chat, item.id);
      return indices.length ? { from: indices[0], to: indices[indices.length - 1] } : null;
    }
    const parts = item.childIds.map(id => of(byId.get(id), seen)).filter(Boolean);
    return parts.length ? { from: Math.min(...parts.map(part => part.from)), to: Math.max(...parts.map(part => part.to)) } : null;
  };
  for (const item of items) { const range = of(item); if (range) ranges[item.id] = range; }
  return ranges;
}

/** After an edit: is the scene of this message out of date? Returns its ID or ''. */
export function staleSceneOf(chat, chronicle, messageIndex) {
  const sceneId = chat?.[messageIndex]?.extra?.[CHRONICLE_MARKER];
  const scene = sceneId ? chronicle.summaries.find(item => item.id === sceneId) : null;
  if (!scene?.fingerprint) return '';
  const now = fingerprintTexts(sceneMessages(chat, sceneId).map(index => String(chat[index].mes)));
  return now === scene.fingerprint ? '' : scene.id;
}

/** Give a scene's messages back to the prompt: they are marked "keep" and never summarized again. */
export function releaseScene(chat, sceneId) {
  const indices = sceneMessages(chat, sceneId);
  for (const index of indices) chat[index].extra[CHRONICLE_MARKER] = CHRONICLE_KEEP;
  return indices.length;
}

/** How many chat messages stand behind these scenes. */
export function messagesOfScenes(chat, sceneIds) {
  return sceneIds.reduce((sum, id) => sum + sceneMessages(chat, id).length, 0);
}
