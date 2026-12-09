/**
 * The user's own corrections of the help («Справочник»): a card can be rewritten, hidden, or made from scratch. The built-in text
 * (ui/pages/help-content.js) is never touched: the corrections live apart and are laid over it, so «as it was» is always one tap away
 * and a new version of the extension still brings its own text.
 *
 * edits = {
 *   version: 1,
 *   cards:  { [cardId]: { cover?, title?, summary?, parts?: [[label, text, [image, …]?, [[stepText, [image, …]], …]?]] } },
 *           a part may hold steps: each step is a text with the pictures that belong to it, and may hold sub-steps of its own
 *     what is changed in a built-in card
 *   added:  [{ id, category, cover, title, summary?, parts }],                      the user's own cards
 *   hidden: [cardId],                                                              built-in cards the user does not want to see
 *   order:  { [categoryId/sectionId]: [cardId, …] },                              the order of the cards of a section
 *   sections:      { [categoryId/sectionId]: { title?, note? } },                 a section renamed (built-in or one's own)
 *   sectionsAdded: [{ id, category, title, note? }],                              the user's own sections (the headings between the cards)
 *   sectionsHidden:[categoryId/sectionId],                                        built-in sections taken away (their cards go to the first section left)
 *   sectionOrder:  { [categoryId]: [sectionId, …] },                              the order of the sections of a category
 *   categories: { [categoryId]: { icon?, title? } },                             a category (the list on the left) with its own sign or picture and name
 *   placed: { [cardId]: categoryId/sectionId },                                   a card put into a section other than its own
 * }
 * Pure: every function returns new data and never mutates its input.
 */
import { uniqueId } from './ids.js';
import { firstSentence } from '../ui/pages/encyclopedia-guide.js';
import { stripMarkup } from './rich-text.js';

export const HELP_EDITS_FILE = 'zakulisie-help.json';
export const HELP_LIMITS = Object.freeze({ sectionTitle: 80, sectionNote: 300, sectionsAdded: 200, cover: 12, title: 120, summary: 160, label: 80, text: 8000, parts: 30, images: 12, steps: 40, added: 300, hidden: 600, cards: 600 });

export const emptyHelpEdits = () => ({ version: 1, categories: {}, cards: {}, added: [], hidden: [], order: {}, sections: {}, sectionsAdded: [], sectionsHidden: [], sectionOrder: {}, placed: {} });

/** The key of a section in `order`: the section is the place cards are shuffled in. */
export const sectionKey = (categoryId, sectionId) => `${categoryId}/${sectionId}`;

const line = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
/** A text keeps its line breaks (a paragraph per line); trailing spaces go. */
const block = (value, max) => String(value ?? '').replace(/\r\n?/g, '\n').split('\n').map(item => item.replace(/[ \t]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
/** The first text of a card that has one (a part may be only a picture). */
const textOf = parts => parts.find(part => part[1])?.[1] ?? '';
const clone = value => JSON.parse(JSON.stringify(value));

/** A stored picture of a part: a path inside the tavern (never a script or a foreign address). */
const picture = value => { const path = String(value ?? '').trim(); return path.length <= 400 && /^[\w\-./%а-яёА-ЯЁ ()#+,]+$/u.test(path) && !path.includes('..') && !/^(https?:|data:|javascript:)/i.test(path) ? path.replace(/^\/+/, '') : ''; };

/** A cover that is a picture the user loaded (a path inside the tavern), not a sign typed in. */
export const isImageCover = value => /^[^\s]+\/[^\s]+\.(png|jpe?g|webp|gif|svg)$/i.test(String(value ?? '').trim());
/** The cover: a picture of the user's (a safe path) or a few signs. */
const cover = value => (isImageCover(value) ? picture(value) : line(value, HELP_LIMITS.cover));

/** The pictures of a part: a list of paths (an old single path is a list of one), a few at most. */
const pictures = value => [...new Set((Array.isArray(value) ? value : [value]).map(picture).filter(Boolean))].slice(0, HELP_LIMITS.images);

/** The steps of a part: [[text, [image, …]?, substeps?], …]; a step may hold sub-steps (one level, the same shape); one with neither a text, a picture nor a sub-step is dropped. */
function cleanSteps(steps, nested = false) {
  const out = [];
  for (const item of Array.isArray(steps) ? steps : []) {
    const text = block(Array.isArray(item) ? item[0] : item?.text, HELP_LIMITS.text);
    const images = pictures(Array.isArray(item) ? item[1] : (item?.images ?? item?.image));
    const inner = nested ? [] : cleanSteps(Array.isArray(item) ? item[2] : item?.steps, true);
    if (text || images.length || inner.length) out.push(inner.length ? [text, images, inner] : [text, images]);
    if (out.length >= HELP_LIMITS.steps) break;
  }
  return out;
}

/** [[label, text, [image, …]?, steps?]]: a part with neither a text, a picture nor a step is dropped; null when `parts` is not a list at all. */
export function cleanParts(parts) {
  if (!Array.isArray(parts)) return null;
  const out = [];
  for (const item of parts) {
    const label = line(Array.isArray(item) ? item[0] : item?.label, HELP_LIMITS.label);
    const text = block(Array.isArray(item) ? item[1] : item?.text, HELP_LIMITS.text);
    const images = pictures(Array.isArray(item) ? item[2] : (item?.images ?? item?.image));
    const steps = cleanSteps(Array.isArray(item) ? item[3] : item?.steps);
    if (text || images.length || steps.length) out.push(steps.length ? [label, text, images, steps] : images.length ? [label, text, images] : [label, text]);
    if (out.length >= HELP_LIMITS.parts) break;
  }
  return out;
}

function cleanPatch(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  if (raw && 'cover' in raw) { const mark = cover(raw.cover); if (mark) out.cover = mark; }
  if (raw && 'title' in raw) { const title = line(raw.title, HELP_LIMITS.title); if (title) out.title = title; }
  if (raw && 'summary' in raw) { const summary = line(raw.summary, HELP_LIMITS.summary); if (summary) out.summary = summary; }
  if (raw && 'parts' in raw) { const parts = cleanParts(raw.parts); if (parts?.length) out.parts = parts; }
  return out;
}

export function normalizeHelpEdits(raw) {
  const edits = emptyHelpEdits();
  if (!raw || typeof raw !== 'object') return edits;
  for (const [id, patch] of Object.entries(raw.cards && typeof raw.cards === 'object' ? raw.cards : {}).slice(0, HELP_LIMITS.cards)) {
    const clean = cleanPatch(patch);
    if (line(id, 80) && Object.keys(clean).length) edits.cards[line(id, 80)] = clean;
  }
  const seen = new Set();
  for (const item of Array.isArray(raw.added) ? raw.added : []) {
    const id = line(item?.id, 80);
    const title = line(item?.title, HELP_LIMITS.title);
    const parts = cleanParts(item?.parts);
    if (!id || seen.has(id) || !title || !parts?.length) continue;
    seen.add(id);
    edits.added.push({ id, category: line(item?.category, 40), cover: cover(item?.cover) || '📄', title, ...(line(item?.summary, HELP_LIMITS.summary) ? { summary: line(item.summary, HELP_LIMITS.summary) } : {}), parts });
    if (edits.added.length >= HELP_LIMITS.added) break;
  }
  edits.hidden = [...new Set((Array.isArray(raw.hidden) ? raw.hidden : []).map(id => line(id, 80)).filter(Boolean))].slice(0, HELP_LIMITS.hidden);
  for (const [id, patch] of Object.entries(raw.categories && typeof raw.categories === 'object' ? raw.categories : {}).slice(0, 100)) {
    const clean = {};
    if (patch && 'icon' in patch) { const mark = cover(patch.icon); if (mark) clean.icon = mark; }
    if (patch && 'title' in patch) { const title = line(patch.title, HELP_LIMITS.sectionTitle); if (title) clean.title = title; }
    if (line(id, 40) && Object.keys(clean).length) edits.categories[line(id, 40)] = clean;
  }
  for (const [key, patch] of Object.entries(raw.sections && typeof raw.sections === 'object' ? raw.sections : {}).slice(0, 600)) {
    const clean = {};
    if (patch && 'title' in patch) { const title = line(patch.title, HELP_LIMITS.sectionTitle); if (title) clean.title = title; }
    if (patch && 'note' in patch) clean.note = line(patch.note, HELP_LIMITS.sectionNote);
    if (line(key, 120) && Object.keys(clean).length) edits.sections[line(key, 120)] = clean;
  }
  const seenSections = new Set();
  for (const item of Array.isArray(raw.sectionsAdded) ? raw.sectionsAdded : []) {
    const id = line(item?.id, 80);
    const title = line(item?.title, HELP_LIMITS.sectionTitle);
    const category = line(item?.category, 40);
    if (!id || !title || !category || seenSections.has(id)) continue;
    seenSections.add(id);
    edits.sectionsAdded.push({ id, category, title, ...(line(item?.note, HELP_LIMITS.sectionNote) ? { note: line(item.note, HELP_LIMITS.sectionNote) } : {}) });
    if (edits.sectionsAdded.length >= HELP_LIMITS.sectionsAdded) break;
  }
  edits.sectionsHidden = [...new Set((Array.isArray(raw.sectionsHidden) ? raw.sectionsHidden : []).map(key => line(key, 120)).filter(Boolean))].slice(0, 600);
  for (const [category, ids] of Object.entries(raw.sectionOrder && typeof raw.sectionOrder === 'object' ? raw.sectionOrder : {}).slice(0, 100)) {
    const list = [...new Set((Array.isArray(ids) ? ids : []).map(id => line(id, 80)).filter(Boolean))].slice(0, 200);
    if (line(category, 40) && list.length) edits.sectionOrder[line(category, 40)] = list;
  }
  for (const [id, key] of Object.entries(raw.placed && typeof raw.placed === 'object' ? raw.placed : {}).slice(0, HELP_LIMITS.cards)) {
    if (line(id, 80) && line(key, 120).includes('/')) edits.placed[line(id, 80)] = line(key, 120);
  }
  for (const [key, ids] of Object.entries(raw.order && typeof raw.order === 'object' ? raw.order : {}).slice(0, 200)) {
    const list = [...new Set((Array.isArray(ids) ? ids : []).map(id => line(id, 80)).filter(Boolean))].slice(0, HELP_LIMITS.cards);
    if (line(key, 120) && list.length) edits.order[line(key, 120)] = list;
  }
  return edits;
}

/** Rewrite a built-in card: only what is given is changed (an empty value takes the built-in one back). */
export function setCardEdit(edits, id, patch) {
  const next = clone(edits);
  const clean = cleanPatch(patch);
  if (Object.keys(clean).length) next.cards[id] = clean; else delete next.cards[id];
  return normalizeHelpEdits(next);
}

/** «As it was»: the correction of a built-in card is dropped. */
export function clearCardEdit(edits, id) {
  const next = clone(edits);
  delete next.cards[id];
  return next;
}

export function hideCard(edits, id) {
  const next = clone(edits);
  if (!next.hidden.includes(id)) next.hidden.push(id);
  return normalizeHelpEdits(next);
}

export function showCard(edits, id) {
  const next = clone(edits);
  next.hidden = next.hidden.filter(item => item !== id);
  return next;
}

/** A card of one's own in a section of the help. → { edits, id } */
export function addCustomCard(edits, { category = '', cover, title, summary, parts }) {
  const next = clone(edits);
  const id = uniqueId('help');
  next.added.push({ id, category, cover, title, ...(summary ? { summary } : {}), parts });
  const clean = normalizeHelpEdits(next);
  if (!clean.added.some(item => item.id === id)) throw new TypeError('У карточки должны быть название и текст.');
  return { edits: clean, id };
}

export function updateCustomCard(edits, id, patch) {
  const next = clone(edits);
  const at = next.added.findIndex(item => item.id === id);
  if (at < 0) throw new RangeError('Карточка не найдена');
  const clean = cleanPatch(patch);
  const category = line(patch?.category, 40);
  next.added[at] = { ...next.added[at], ...clean, ...(category ? { category } : {}), ...('summary' in (patch ?? {}) && !clean.summary ? { summary: undefined } : {}) };
  const result = normalizeHelpEdits(next);
  if (!result.added.some(item => item.id === id)) throw new TypeError('У карточки должны быть название и текст.');
  return result;
}

export function removeCustomCard(edits, id) {
  const next = clone(edits);
  next.added = next.added.filter(item => item.id !== id);
  delete next.placed[id];
  return next;
}

/**
 * Put a card of a section in another place of it. `ids` is the order the section shows now (every card in it), `to` the index it should end at
 * (0 = the first, ids.length-1 = the last). → the new edits; the order of the section is written whole.
 */
export function moveCard(edits, key, ids, id, to) {
  const list = ids.filter(item => item !== id);
  const at = Math.max(0, Math.min(list.length, Number.isFinite(to) ? Math.trunc(to) : list.length));
  if (!ids.includes(id)) throw new RangeError('Карточки нет в этом разделе');
  list.splice(at, 0, id);
  const next = clone(edits);
  next.order[key] = list;
  return normalizeHelpEdits(next);
}

/** «Как было» for one section: its order goes back to the built-in one. */
export function clearOrder(edits, key) {
  const next = clone(edits);
  delete next.order[key];
  return next;
}

export const isEmptyEdits = edits => !Object.keys(edits.cards).length && !Object.keys(edits.categories ?? {}).length && !edits.added.length && !edits.hidden.length && !Object.keys(edits.order ?? {}).length
  && !Object.keys(edits.sections ?? {}).length && !(edits.sectionsAdded ?? []).length && !(edits.sectionsHidden ?? []).length && !Object.keys(edits.sectionOrder ?? {}).length && !Object.keys(edits.placed ?? {}).length;

/** A category of the list on the left: its sign (or picture) and name; an empty value takes the built-in one back. */
export function setCategoryEdit(edits, id, patch) {
  const next = clone(edits);
  const clean = {};
  const mark = cover(patch?.icon);
  const title = line(patch?.title, HELP_LIMITS.sectionTitle);
  if (mark) clean.icon = mark;
  if (title) clean.title = title;
  if (Object.keys(clean).length) next.categories[id] = clean; else delete next.categories[id];
  return normalizeHelpEdits(next);
}

/** A section renamed (its title and the line under it); an empty title takes the built-in one back. Works for the built-in sections and for the user's own. */
export function setSectionEdit(edits, key, patch) {
  const next = clone(edits);
  const own = next.sectionsAdded.find(item => `${item.category}/${item.id}` === key);
  const title = line(patch?.title, HELP_LIMITS.sectionTitle);
  const note = line(patch?.note, HELP_LIMITS.sectionNote);
  if (own) {
    if (!title) throw new TypeError('У раздела должно быть название.');
    own.title = title;
    if (note) own.note = note; else delete own.note;
    delete next.sections[key];
  } else {
    const clean = { ...(title ? { title } : {}), note };
    if (title || note || patch?.note !== undefined) next.sections[key] = clean; else delete next.sections[key];
  }
  return normalizeHelpEdits(next);
}

/** A section of one's own in a category. → { edits, id } */
export function addSection(edits, { category, title = 'Новый раздел', note = '' }) {
  const next = clone(edits);
  const id = uniqueId('hsec');
  next.sectionsAdded.push({ id, category, title, ...(note ? { note } : {}) });
  const clean = normalizeHelpEdits(next);
  if (!clean.sectionsAdded.some(item => item.id === id)) throw new TypeError('У раздела должно быть название.');
  return { edits: clean, id };
}

/** A section goes: one's own for good, a built-in one is put away (the cards of either go to the first section left, nothing is lost). */
export function removeSection(edits, key) {
  const next = clone(edits);
  const [category, id] = key.split('/');
  const own = next.sectionsAdded.some(item => item.category === category && item.id === id);
  if (own) next.sectionsAdded = next.sectionsAdded.filter(item => !(item.category === category && item.id === id));
  else if (!next.sectionsHidden.includes(key)) next.sectionsHidden.push(key);
  delete next.sections[key];
  delete next.order[key];
  for (const [card, place] of Object.entries(next.placed)) if (place === key) delete next.placed[card];
  if (next.sectionOrder[category]) next.sectionOrder[category] = next.sectionOrder[category].filter(item => item !== id);
  return normalizeHelpEdits(next);
}

export function showSection(edits, key) {
  const next = clone(edits);
  next.sectionsHidden = next.sectionsHidden.filter(item => item !== key);
  return next;
}

/** Put a section of a category in another place: `ids` is the order shown now, `to` the index it ends at. */
export function moveSection(edits, categoryId, ids, id, to) {
  if (!ids.includes(id)) throw new RangeError('Раздела нет в этой категории');
  const list = ids.filter(item => item !== id);
  list.splice(Math.max(0, Math.min(list.length, Number.isFinite(to) ? Math.trunc(to) : list.length)), 0, id);
  const next = clone(edits);
  next.sectionOrder[categoryId] = list;
  return normalizeHelpEdits(next);
}

/** A card is put into a section of its own or another category (`key` empty: back where it was). */
export function placeCard(edits, cardId, key) {
  const next = clone(edits);
  if (key) next.placed[cardId] = key; else delete next.placed[cardId];
  const at = next.order;
  for (const list of Object.keys(at)) at[list] = at[list].filter(item => item !== cardId);
  return normalizeHelpEdits(next);
}

/** The cards of a section in the order the person gave: the ones named in it first, the rest after them in their own order. */
function inOrder(cards, ids) {
  if (!ids?.length) return cards;
  const rank = new Map(ids.map((id, index) => [id, index]));
  const named = cards.filter(card => rank.has(card.id)).sort((a, b) => rank.get(a.id) - rank.get(b.id));
  return [...named, ...cards.filter(card => !rank.has(card.id))];
}

/**
 * The help with the corrections laid over it. categories: [{ id, title, icon, sections: [{ id, title, note, cards }] }] (help-content.js).
 * → { categories (cards marked `edited` / `custom`), hiddenCards: [{ card, category }] }
 */
export function applyHelpEdits(categories, edits = emptyHelpEdits()) {
  const hidden = new Set(edits.hidden);
  const hiddenSections = new Set(edits.sectionsHidden ?? []);
  const hiddenCards = [];
  const hiddenSectionList = [];
  const patchOf = (key, section) => { const patch = edits.sections?.[key]; return patch ? { ...section, ...(patch.title ? { title: patch.title } : {}), ...('note' in patch ? { note: patch.note } : {}), edited: true } : section; };
  const result = categories.map(original => {
    const mine = edits.categories?.[original.id];
    let category = mine ? { ...original, ...mine, edited: true } : original;
    // the sections: the built-in ones (renamed, some taken away), then the user's own, in the order the user gave
    const made = [];
    const orphans = [];
    for (const section of original.sections) {
      const key = sectionKey(category.id, section.id);
      const cards = section.cards.flatMap(card => {
        const patch = edits.cards[card.id];
        const shown = patch ? { ...card, ...patch, edited: true, ...(patch.parts && !patch.summary ? { summary: firstSentence(stripMarkup(textOf(patch.parts))) } : {}) } : card;
        if (hidden.has(card.id)) { hiddenCards.push({ card: shown, category }); return []; }
        return [shown];
      });
      if (hiddenSections.has(key)) { hiddenSectionList.push({ section: patchOf(key, section), category, key }); orphans.push(...cards); continue; }
      // a category that holds one section under its own name: renaming the category renames the section too (unless that was renamed by itself)
      const together = mine?.title && original.sections.length === 1 && section.title === original.title && !edits.sections?.[key]?.title;
      made.push({ ...patchOf(key, section), ...(together ? { title: mine.title } : {}), cards });
    }
    for (const item of edits.sectionsAdded.filter(entry => entry.category === category.id)) made.push({ id: item.id, title: item.title, note: item.note ?? '', cards: [], custom: true });
    const rank = new Map((edits.sectionOrder?.[category.id] ?? []).map((id, index) => [id, index]));
    const ordered = [...made.filter(section => rank.has(section.id)).sort((a, b) => rank.get(a.id) - rank.get(b.id)), ...made.filter(section => !rank.has(section.id))];
    // a card of one's own stands in the first section (or where it was put); what a taken-away section held goes there too
    const own = edits.added.filter(item => item.category === category.id).map(item => ({
      id: item.id, cover: item.cover, title: item.title, badge: '', summary: item.summary || firstSentence(stripMarkup(textOf(item.parts))), parts: item.parts, custom: true,
    }));
    if ((own.length || orphans.length) && ordered.length) ordered[0] = { ...ordered[0], cards: [...ordered[0].cards, ...orphans, ...own] };
    // a category that is one card: the sign put on that card is the sign of the category too (unless the category has its own)
    if (!mine?.icon && ordered.length === 1 && ordered[0].cards.length === 1 && !edits.placed?.[ordered[0].cards[0].id] && edits.cards[ordered[0].cards[0].id]?.cover) category = { ...category, icon: edits.cards[ordered[0].cards[0].id].cover };
    return { ...category, sections: ordered };
  });
  // cards put into a section other than their own (maybe in another category)
  const where = new Map();
  for (const category of result) for (const section of category.sections) where.set(sectionKey(category.id, section.id), section);
  for (const [cardId, key] of Object.entries(edits.placed ?? {})) {
    const target = where.get(key);
    if (!target) continue;
    for (const category of result) for (const section of category.sections) {
      const at = section.cards.findIndex(card => card.id === cardId);
      if (at < 0 || section === target) continue;
      const [card] = section.cards.splice(at, 1);
      target.cards.push(card);
    }
  }
  for (const category of result) for (const section of category.sections) section.cards = inOrder(section.cards, edits.order?.[sectionKey(category.id, section.id)]);
  return { categories: result, hiddenCards, hiddenSections: hiddenSectionList };
}
