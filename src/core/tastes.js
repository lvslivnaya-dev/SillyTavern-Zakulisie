/**
 * Tastes: what a character (or a pair, or a company) likes, dislikes and flatly refuses. Per chat, never in the library.
 * Each item has a kind (like / dislike / limit) and how well the person knows it about themselves (known / hidden / unknown),
 * so the model does not lay everything out at once and does not «discover» what the character hides.
 *
 * Stored in state.ui.tastes = { "<entityId>" | "<a|b|c>": { items: [{ id, text, kind, aware, enabled }] } }.
 * They go to the model whenever their people are in the scene, not only in intimate ones: a taste is one of the reasons closeness may begin.
 */
import { uniqueId } from './ids.js';

export const TASTE_KINDS = Object.freeze({ like: 'нравится', dislike: 'не нравится', limit: 'жёсткое «нет»' });
/** How strong and how it feels: finer choices over the three kinds. The card shows the sign, the model gets the note. */
export const TASTE_FEELS = Object.freeze({
  adore: { kind: 'like', name: 'обожает', sign: '😍', note: 'adores it' },
  crazy: { kind: 'like', name: 'без ума', sign: '🔥', note: 'crazy about it, it overwhelms them' },
  weak: { kind: 'like', name: 'слабость', sign: '🫠', note: 'a weak spot, they give in to it' },
  quick: { kind: 'like', name: 'быстро возбуждается', sign: '⚡', note: 'gets aroused by it very quickly' },
  head: { kind: 'like', name: 'теряет голову', sign: '🌀', note: 'loses their head over it, self-control slips' },
  resist: { kind: 'like', name: 'не может устоять', sign: '🧲', note: 'cannot resist it' },
  stare: { kind: 'like', name: 'не может оторваться', sign: '👀', note: 'cannot look or tear themselves away from it' },
  melt: { kind: 'like', name: 'тает', sign: '🍯', note: 'melts from it, goes soft and pliant' },
  shy: { kind: 'like', name: 'смущает, но заводит', sign: '😳', note: 'it flusters them and turns them on at once' },
  curious: { kind: 'like', name: 'хочет попробовать', sign: '🤔', note: 'curious, would like to try it' },
  hate: { kind: 'dislike', name: 'терпеть не может', sign: '😠', note: 'cannot stand it' },
  annoy: { kind: 'dislike', name: 'бесит', sign: '💢', note: 'it infuriates them' },
  disgust: { kind: 'dislike', name: 'воротит', sign: '🤢', note: 'it disgusts them' },
  tense: { kind: 'dislike', name: 'напрягает', sign: '😬', note: 'it makes them tense and uneasy' },
});
const feelsOf = kind => Object.entries(TASTE_FEELS).filter(([, feel]) => feel.kind === kind).map(([id, feel]) => [id, feel.name]);
/** Everything the «Вид» list offers, in order: like and its strengths, dislike and its strengths, the hard no. */
export const TASTE_CHOICES = Object.freeze(Object.fromEntries([['like', TASTE_KINDS.like], ...feelsOf('like'), ['dislike', TASTE_KINDS.dislike], ...feelsOf('dislike'), ['limit', TASTE_KINDS.limit]]));
/** A choice from the list → what is stored. */
const splitChoice = value => Object.hasOwn(TASTE_FEELS, value) ? { kind: TASTE_FEELS[value].kind, feel: value } : { kind: Object.hasOwn(TASTE_KINDS, value) ? value : 'like', feel: '' };
/** What the list shows as chosen for a stored item. */
export const choiceOf = item => TASTE_FEELS[item.feel]?.kind === item.kind ? item.feel : item.kind;
export const TASTE_AWARE = Object.freeze({ known: 'знает о себе', hidden: 'скрывает', unknown: 'ещё не открыл' });
/** Who does it to whom; '' — either way, nothing is said to the model. */
export const TASTE_WAYS = Object.freeze({ '': 'в обе стороны', gives: 'он партнёру', takes: 'партнёр ему' });
export const MAX_TASTES_PER_KEY = 40;
const MAX_TEXT = 20000;

/** One id → that character; two or more → the unordered key of a pair or company. */
export function tasteKey(ids) {
  const list = [...new Set((Array.isArray(ids) ? ids : [ids]).filter(Boolean).map(String))];
  if (!list.length) throw new Error('Выберите персонажа.');
  return list.sort().join('|');
}

export const tasteIds = key => String(key).split('|');

const clone = value => JSON.parse(JSON.stringify(value ?? {}));
const normalize = text => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
const same = (left, right) => normalize(left).toLocaleLowerCase('ru-RU') === normalize(right).toLocaleLowerCase('ru-RU');

/** Returns a new ui.tastes map with the change applied (input untouched). */
export function updateTastes(state, key, change) {
  const all = clone(state.ui?.tastes);
  const entry = all[key] ?? { items: [] };
  entry.items ??= [];
  change(entry);
  entry.items = entry.items.slice(-MAX_TASTES_PER_KEY);
  if (!entry.items.length) delete all[key]; else all[key] = entry;
  return all;
}

/** Add one taste; empty and repeated ones are skipped. Returns { tastes, added, id }. */
export function addTaste(state, key, { text, kind = 'like', aware = 'known', way = '' } = {}) {
  const clean = normalize(text);
  const chosen = splitChoice(kind);
  let id = '';
  const tastes = updateTastes(state, key, entry => {
    if (!clean || entry.items.some(item => item.kind === chosen.kind && same(item.text, clean))) return;
    id = uniqueId('taste');
    entry.items.push({
      id, text: clean, enabled: true,
      kind: chosen.kind,
      ...(chosen.feel ? { feel: chosen.feel } : {}),
      aware: Object.hasOwn(TASTE_AWARE, aware) ? aware : 'known',
      ...(way && Object.hasOwn(TASTE_WAYS, way) ? { way } : {}),
    });
  });
  return { tastes, added: id ? 1 : 0, id };
}

/** Every subject that has tastes, people first, then pairs and companies; for lists. */
export function listTastes(state) {
  return Object.entries(state.ui?.tastes ?? {})
    .filter(([key]) => tasteIds(key).every(id => state.entities?.[id]))
    .map(([key, entry]) => ({
      key, ids: tasteIds(key), items: entry.items ?? [],
      label: tasteIds(key).map(id => state.entities[id].name).join(' & '),
    }))
    .sort((left, right) => left.ids.length - right.ids.length || left.label.localeCompare(right.label, 'ru-RU'));
}

const names = (state, ids) => ids.map(id => state.entities[id].name).join(' & ');
const wayNote = (item, who) => item.way === 'gives' ? ` [only when ${who} does it to the partner]` : item.way === 'takes' ? ` [only when the partner does it to ${who}]` : '';
const texts = (items, who) => items.map(item => `${item.text}${choiceOf(item) === item.kind ? '' : ` [${TASTE_FEELS[item.feel].note}]`}${wayNote(item, who)}`).join('; ');

/**
 * The lines for the prompt: only for subjects whose every member is in `present` (a Set of ids, the persona counts).
 * Hidden and undiscovered ones are told as such; «limit» is a wall. The closing rule keeps the doze: a current under the scene.
 */
export function tasteLines(state, present, { maxCharacters = 1400 } = {}) {
  const lines = [];
  let size = 0;
  for (const subject of listTastes(state)) {
    if (!subject.ids.every(id => present?.has?.(id))) continue;
    const items = subject.items.filter(item => item.enabled !== false);
    if (!items.length) continue;
    const group = subject.ids.length > 1;
    const tag = group ? `taste[${subject.label}, all of them together]` : `taste[${subject.label}]`;
    const pick = (kind, aware) => items.filter(item => item.kind === kind && (item.aware ?? 'known') === aware);
    const parts = [
      pick('like', 'known').length ? `${tag} likes: ${texts(pick('like', 'known'), subject.label)}` : '',
      pick('like', 'hidden').length ? `${tag} secretly likes, hides it (it shows only as an involuntary tell: a pause, a look away, a flush; never said aloud, and nobody else knows): ${texts(pick('like', 'hidden'), subject.label)}` : '',
      pick('like', 'unknown').length ? `${tag} does not know yet that this appeals to them (never named by the narrator or by them; it may surface only as a surprised reaction when the scene truly offers it): ${texts(pick('like', 'unknown'), subject.label)}` : '',
      pick('dislike', 'known').length ? `${tag} dislikes: ${texts(pick('dislike', 'known'), subject.label)}` : '',
      [...pick('dislike', 'hidden'), ...pick('dislike', 'unknown')].length ? `${tag} dislikes, keeps it to themselves: ${texts([...pick('dislike', 'hidden'), ...pick('dislike', 'unknown')], subject.label)}` : '',
      items.some(item => item.kind === 'limit') ? `${tag} HARD NO, never happens, they stop it or leave: ${texts(items.filter(item => item.kind === 'limit'), subject.label)}` : '',
    ].filter(Boolean).join('\n');
    if (size + parts.length + 1 > maxCharacters) continue;
    lines.push(parts);
    size += parts.length + 1;
  }
  return lines;
}

/** After the taste lines: how to use them. Said once, not per line. */
export const TASTE_RULE = 'taste rule: a taste is a pull, one of the reasons attraction or closeness may begin, in any scene and not only in an intimate one: it shows as attention, a lingering look, banter, a choice of where to sit or what to offer. Dose it: a current under the scene, not its subject, and never the same remark twice. Never recite the list. A hidden or unknown taste is not said out loud; a HARD NO is never crossed by the character. Everything else is not asked about or waited on: the character acts on a taste in their own manner.';

/** Entity merged into another: the keys are renamed, the duplicates fold into one (items of the same text are kept once). */
export function mergeTastes(tastes, fromId, intoId) {
  const result = {};
  for (const [key, entry] of Object.entries(clone(tastes))) {
    const ids = key.split('|');
    const next = ids.includes(fromId) ? [...new Set(ids.map(id => (id === fromId ? intoId : id)))].sort().join('|') : key;
    if (!result[next]) { result[next] = entry; continue; }
    for (const item of entry.items ?? []) if (!result[next].items.some(old => old.kind === item.kind && same(old.text, item.text))) result[next].items.push(item);
  }
  return result;
}

/* ------------------------------------------------ templates: a set of tastes kept under a name, for any person or pair, in any chat */

export const MAX_TASTE_SETS = 300;

/** A template keeps only the words of the tastes (same text once). Kind and how well it is known are chosen when it is put into someone. Empty set → null. */
export function tasteTemplate(name, items) {
  const clean = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const list = [];
  for (const item of items ?? []) {
    const text = normalize(item?.text);
    if (text && !list.some(old => same(old.text, text))) list.push({ text });
  }
  if (!clean || !list.length) return null;
  return { id: uniqueId('tasteset'), name: clean, items: list };
}

/** A lone taste whose name is just its own text (whole, or cut at the length of a name): the card shows the text once. */
export const namedByText = (name, text) => normalize(text).slice(0, 80).trim() === String(name ?? '').trim();

/**
 * New words for a ready fetish. With `id`: the template is rewritten (one fetish per line) and everyone in this chat who has
 * the old words gets the new ones. Without: a lone fetish of one subject (`key`). Returns { sets, tastes }.
 */
export function editTaste(sets, state, { id, key, old, text, name } = {}) {
  const lines = [];
  for (const line of String(text ?? '').split('\n').map(normalize)) if (line && !lines.some(other => same(other, line))) lines.push(line);
  if (!lines.length) throw new Error('Впишите фетиш.');
  let all = Array.isArray(sets) ? sets : [];
  const tastes = clone(state.ui?.tastes);
  let pairs = [[old, lines.join(' ')]];
  if (id) {
    const set = all.find(one => one.id === id);
    if (!set) throw new Error('Шаблон не найден.');
    const bare = set.items.length === 1 && namedByText(set.name, set.items[0].text);
    const own = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
    const title = own || (bare ? lines[0].slice(0, 80).trim() : set.name);
    if (all.some(one => one.id !== id && one.name.toLocaleLowerCase('ru-RU') === title.toLocaleLowerCase('ru-RU'))) throw new Error('Шаблон с таким названием уже есть.');
    pairs = set.items.map((item, index) => [item.text, lines[index]]);
    all = all.map(one => (one.id === id ? { ...one, name: title, items: lines.map(line => ({ text: line })) } : one));
  }
  for (const [subject, entry] of Object.entries(tastes)) {
    if (!id && subject !== key) continue;
    for (const item of entry.items ?? []) {
      const pair = pairs.find(([was, now]) => now && same(was, item.text));
      if (pair) item.text = pair[1];
    }
    entry.items = (entry.items ?? []).filter((item, index, list) => list.findIndex(other => other.kind === item.kind && same(other.text, item.text)) === index);
  }
  return { sets: all, tastes };
}

/** The saved list with this template put in; a template of the same name is replaced (same place), the rest is kept. */
export function putTasteSet(sets, template) {
  const all = (Array.isArray(sets) ? sets : []).map(set => ({ ...set }));
  const at = all.findIndex(set => set.name.toLocaleLowerCase('ru-RU') === template.name.toLocaleLowerCase('ru-RU'));
  if (at >= 0) all[at] = { ...template, id: all[at].id }; else all.push(template);
  return all.slice(-MAX_TASTE_SETS);
}

/**
 * One template (or one lone taste) on one subject, matched by text: switch it on (what is missing is added with kind and awareness,
 * what is already there is only enabled, in whatever kind it lies), switch it off, change kind / awareness of what is there, or take it away.
 * Returns a new ui.tastes map.
 */
export function changeTasteSet(state, key, template, { on, kind, aware, way, drop } = {}) {
  let tastes = clone(state.ui?.tastes);
  const words = (template?.items ?? []).map(item => item.text);
  const has = item => words.some(word => same(word, item.text));
  if (on === true) {
    const there = tastes[key]?.items ?? [];
    const missing = { ...template, items: (template?.items ?? []).filter(item => !there.some(old => same(old.text, item.text))) };
    tastes = applyTasteSet({ ...state, ui: { ...state.ui, tastes } }, key, missing, { kind, aware, way }).tastes;
  }
  return updateTastes({ ...state, ui: { ...state.ui, tastes } }, key, entry => {
    if (drop) { entry.items = entry.items.filter(item => !has(item)); return; }
    for (const item of entry.items) {
      if (!has(item)) continue;
      if (on !== undefined) item.enabled = Boolean(on);
      else { if (kind && Object.hasOwn(TASTE_CHOICES, kind)) { const chosen = splitChoice(kind); item.kind = chosen.kind; if (chosen.feel) item.feel = chosen.feel; else delete item.feel; } if (aware && Object.hasOwn(TASTE_AWARE, aware)) item.aware = aware; if (way !== undefined && Object.hasOwn(TASTE_WAYS, way)) { if (way) item.way = way; else delete item.way; } }
    }
  });
}

/** The saved list with one template renamed. Empty name, a missing template or a name another one already has: an error, nothing changes. */
export function renameTasteSet(sets, id, name) {
  const clean = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!clean) throw new Error('Впишите название.');
  const all = Array.isArray(sets) ? sets : [];
  if (!all.some(set => set.id === id)) throw new Error('Шаблон не найден.');
  const lower = clean.toLocaleLowerCase('ru-RU');
  if (all.some(set => set.id !== id && set.name.toLocaleLowerCase('ru-RU') === lower)) throw new Error('Шаблон с таким названием уже есть.');
  return all.map(set => (set.id === id ? { ...set, name: clean } : set));
}

/** Pours a template into one subject with the chosen kind and awareness; what is already there is kept, repeats are skipped. Returns { tastes, added }. */
export function applyTasteSet(state, key, template, { kind = 'like', aware = 'known', way = '' } = {}) {
  let tastes = clone(state.ui?.tastes);
  let added = 0;
  for (const item of template?.items ?? []) {
    const result = addTaste({ ...state, ui: { ...state.ui, tastes } }, key, { text: item.text, kind, aware, way });
    tastes = result.tastes;
    added += result.added;
  }
  return { tastes, added };
}
