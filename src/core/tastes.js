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
export const TASTE_AWARE = Object.freeze({ known: 'знает о себе', hidden: 'скрывает', unknown: 'ещё не открыл' });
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
export function addTaste(state, key, { text, kind = 'like', aware = 'known' } = {}) {
  const clean = normalize(text);
  let id = '';
  const tastes = updateTastes(state, key, entry => {
    if (!clean || entry.items.some(item => item.kind === kind && same(item.text, clean))) return;
    id = uniqueId('taste');
    entry.items.push({
      id, text: clean, enabled: true,
      kind: Object.hasOwn(TASTE_KINDS, kind) ? kind : 'like',
      aware: Object.hasOwn(TASTE_AWARE, aware) ? aware : 'known',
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
const texts = items => items.map(item => item.text).join('; ');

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
      pick('like', 'known').length ? `${tag} likes: ${texts(pick('like', 'known'))}` : '',
      pick('like', 'hidden').length ? `${tag} secretly likes, hides it (it shows only as an involuntary tell: a pause, a look away, a flush; never said aloud, and nobody else knows): ${texts(pick('like', 'hidden'))}` : '',
      pick('like', 'unknown').length ? `${tag} does not know yet that this appeals to them (never named by the narrator or by them; it may surface only as a surprised reaction when the scene truly offers it): ${texts(pick('like', 'unknown'))}` : '',
      pick('dislike', 'known').length ? `${tag} dislikes: ${texts(pick('dislike', 'known'))}` : '',
      [...pick('dislike', 'hidden'), ...pick('dislike', 'unknown')].length ? `${tag} dislikes, keeps it to themselves: ${texts([...pick('dislike', 'hidden'), ...pick('dislike', 'unknown')])}` : '',
      items.some(item => item.kind === 'limit') ? `${tag} HARD NO, never happens, they stop it or leave: ${texts(items.filter(item => item.kind === 'limit'))}` : '',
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
export function changeTasteSet(state, key, template, { on, kind, aware, drop } = {}) {
  let tastes = clone(state.ui?.tastes);
  const words = (template?.items ?? []).map(item => item.text);
  const has = item => words.some(word => same(word, item.text));
  if (on === true) {
    const there = tastes[key]?.items ?? [];
    const missing = { ...template, items: (template?.items ?? []).filter(item => !there.some(old => same(old.text, item.text))) };
    tastes = applyTasteSet({ ...state, ui: { ...state.ui, tastes } }, key, missing, { kind, aware }).tastes;
  }
  return updateTastes({ ...state, ui: { ...state.ui, tastes } }, key, entry => {
    if (drop) { entry.items = entry.items.filter(item => !has(item)); return; }
    for (const item of entry.items) {
      if (!has(item)) continue;
      if (on !== undefined) item.enabled = Boolean(on);
      else { if (kind && Object.hasOwn(TASTE_KINDS, kind)) item.kind = kind; if (aware && Object.hasOwn(TASTE_AWARE, aware)) item.aware = aware; }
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
export function applyTasteSet(state, key, template, { kind = 'like', aware = 'known' } = {}) {
  let tastes = clone(state.ui?.tastes);
  let added = 0;
  for (const item of template?.items ?? []) {
    const result = addTaste({ ...state, ui: { ...state.ui, tastes } }, key, { text: item.text, kind, aware });
    tastes = result.tastes;
    added += result.added;
  }
  return { tastes, added };
}
