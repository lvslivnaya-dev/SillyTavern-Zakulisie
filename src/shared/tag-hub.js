/**
 * The one door to the tags, whatever keeps the cards. index.js tells how each kind of card is read and written and
 * where the lists are kept (configureTags). Every subcategory (fauna, personas, hats, songs…) has a list of its own:
 * tags are created in it, a card picks from it, and only deleting from the list takes a tag away for good.
 */
import { TAG_LIMITS, cleanTags, collectTags, tagKey, withoutTag } from '../core/tags.js';

/**
 * kind → { cards(): [{ id, tags? }], write(changes: [{ id, tags }]), group?(card): string }.
 * `group` names the subcategory of a card; without it the whole kind is one list.
 */
let stores = {};
/** The created lists: { read(): { 'kind|group': [tag] }, write(next) }. */
let lists = memory();

function memory() {
  let kept = {};
  return { read: () => kept, write: next => { kept = next; } };
}

export function configureTags(next, kept) {
  stores = next ?? {};
  lists = kept ?? memory();
}

const cardsOf = kind => {
  try { return stores[kind]?.cards() ?? []; }
  catch (error) { console.warn(`[Zakulisie] The cards of «${kind}» could not be read for tags.`, error); return []; }
};

const groupOfCard = (kind, card) => String(stores[kind]?.group?.(card) ?? '');
const inGroup = (kind, group) => cardsOf(kind).filter(card => groupOfCard(kind, card) === group);
const scope = (kind, group) => `${kind}|${group}`;
/** A kind that is one list takes in whatever was once kept for its subcategories. */
const keysOf = (kind, group) => (stores[kind]?.group ? [scope(kind, group)]
  : Object.keys(lists.read() ?? {}).filter(key => key.startsWith(`${kind}|`)));
const created = (kind, group) => cleanTags(keysOf(kind, group).flatMap(key => lists.read()?.[key] ?? []), TAG_LIMITS.list);

function keep(kind, group, tags) {
  const next = { ...(lists.read() ?? {}) };
  const list = cleanTags(tags, TAG_LIMITS.list);
  for (const key of keysOf(kind, group)) delete next[key];
  if (list.length) next[scope(kind, group)] = list;
  else delete next[scope(kind, group)];
  lists.write(next);
}

/** The list of a subcategory: [{ tag, count }], `count` = how many of its cards carry it. */
export function listOf(kind, group = '') {
  if (!stores[kind]) return [];
  const used = collectTags(inGroup(kind, group));
  const known = new Set(used.map(entry => tagKey(entry.tag)));
  return [...used, ...created(kind, group).filter(tag => !known.has(tagKey(tag))).map(tag => ({ tag, count: 0 }))]
    .sort((a, b) => a.tag.localeCompare(b.tag, 'ru'));
}

/** The list of the subcategory this card is in. */
export function tagsAround(kind, id) {
  const card = cardsOf(kind).find(item => item.id === id);
  return card ? listOf(kind, groupOfCard(kind, card)) : [];
}

export const canTag = kind => Boolean(stores[kind]);

export const tagsOf = (kind, id) => cardsOf(kind).find(card => card.id === id)?.tags ?? [];

/** Put new tags into the list of a subcategory. */
export function createTags(kind, group, tags) {
  if (!stores[kind]) throw new Error('У этой подкатегории нет тегов.');
  keep(kind, group, [...created(kind, group), ...tags]);
}

/** The tags of one card. What it gets, and what it loses, stays in the list of its subcategory. */
export async function setTags(kind, id, tags) {
  if (!stores[kind]) throw new Error('У этой карточки нет тегов.');
  const card = cardsOf(kind).find(item => item.id === id);
  const next = cleanTags(tags);
  if (card) createTags(kind, groupOfCard(kind, card), [...(card.tags ?? []), ...next]);
  await stores[kind].write([{ id, tags: next }]);
}

/** Delete a tag from the list of a subcategory and from its cards. → how many cards had it. */
export async function removeTagFrom(kind, group, tag) {
  if (!stores[kind]) return 0;
  const changes = inGroup(kind, group).filter(card => (card.tags ?? []).some(item => tagKey(item) === tagKey(tag)))
    .map(card => ({ id: card.id, tags: withoutTag(card.tags, tag) }));
  if (changes.length) await stores[kind].write(changes);
  keep(kind, group, withoutTag(created(kind, group), tag));
  return changes.length;
}
