/**
 * Tags of cards (encyclopedia records, library cards, places, things, wardrobe, looks, songs, media) and the
 * search of the whole encyclopedia. A card keeps its own tags; the list of a subcategory is what was created for it
 * plus what its cards carry.
 *
 * Pure: no DOM, no SillyTavern.
 */

export const TAG_LIMITS = Object.freeze({ tags: 20, tag: 40, list: 200 });

export const tagKey = tag => String(tag ?? '').trim().toLocaleLowerCase('ru-RU').replaceAll('ё', 'е');

/** Trimmed, without «#», each once whatever the case. */
export function cleanTags(raw, max = TAG_LIMITS.tags) {
  const seen = new Map();
  for (const item of Array.isArray(raw) ? raw : []) {
    const tag = String(item ?? '').replace(/\s+/g, ' ').trim().replace(/^#+\s*/, '').slice(0, TAG_LIMITS.tag).trim();
    if (tag && !seen.has(tagKey(tag))) seen.set(tagKey(tag), tag);
  }
  return [...seen.values()].slice(0, max);
}

/** `{ tags }` for a card that has any, {} otherwise: cards without tags stay as they were. */
export const tagged = raw => { const tags = cleanTags(raw?.tags); return tags.length ? { tags } : {}; };

/** Every tag the cards carry, with how many carry it, in the order of the alphabet: [{ tag, count }]. */
export function collectTags(cards) {
  const found = new Map();
  for (const card of cards ?? []) {
    for (const tag of card?.tags ?? []) {
      const key = tagKey(tag);
      if (!key) continue;
      if (!found.has(key)) found.set(key, { tag, count: 0 });
      found.get(key).count += 1;
    }
  }
  return [...found.values()].sort((a, b) => a.tag.localeCompare(b.tag, 'ru'));
}

/** Does the card carry every one of the picked tags. */
export function hasTags(card, picked) {
  const wanted = [...(picked ?? [])].map(tagKey).filter(Boolean);
  if (!wanted.length) return true;
  const own = new Set((card?.tags ?? []).map(tagKey));
  return wanted.every(key => own.has(key));
}

export const withoutTag = (tags, tag) => (tags ?? []).filter(item => tagKey(item) !== tagKey(tag));

const snippetOf = (text, at, length) => {
  const from = Math.max(0, at - 50);
  const to = Math.min(text.length, at + length + 80);
  return `${from ? '…' : ''}${text.slice(from, to).replace(/\s+/g, ' ').trim()}${to < text.length ? '…' : ''}`;
};

/** What of a card is compared by meaning: its names, tags and text, the beginning of it. */
export function senseText(card, limit = 2000) {
  return [card.name, ...(card.aliases ?? []), ...(card.tags ?? []), card.description ?? '', ...(card.sections ?? []).map(section => (section.text ? `${section.title ?? ''}: ${section.text}` : ''))]
    .filter(Boolean).join('\n').slice(0, limit);
}

/** How many cards a search by meaning shows: past that they are rarely about the same thing. */
export const SENSE_SHOWN = 30;

/** Cards ordered by their closeness to the query (`scores` in the order of `pool`); a card named by the query stands first. → as findCards. */
export function rankBySense(pool, scores, query) {
  const named = new Map(findCards(pool, query).filter(found => found.score >= 4).map(found => [found.item, found.score]));
  return pool.map((item, index) => ({ item, score: (named.get(item) ?? 0) + (scores[index] ?? 0), snippet: String((item.sections ?? []).find(section => section.text)?.text ?? item.description ?? '').replace(/\s+/g, ' ').slice(0, 160) }))
    .sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name, 'ru')).slice(0, SENSE_SHOWN);
}

/**
 * Search records of the encyclopedia and cards of characters: the name, the other names, the tags and the text of
 * every section. Every word of the query has to be somewhere in the card. `picked`: tags the card has to carry.
 * → [{ item, score, snippet }], the best first; without a query all that carry the tags, by name.
 */
export function findCards(cards, query, picked = []) {
  const pool = (cards ?? []).filter(card => hasTags(card, picked));
  const whole = tagKey(query).replace(/\s+/g, ' ');
  if (!whole) return pool.map(item => ({ item, score: 0, snippet: '' })).sort((a, b) => a.item.name.localeCompare(b.item.name, 'ru'));
  const words = whole.split(' ');
  const found = [];
  for (const item of pool) {
    const name = tagKey(item.name);
    const names = [name, ...(item.aliases ?? []).map(tagKey)];
    const tags = (item.tags ?? []).map(tagKey);
    const texts = (item.sections ?? []).map(section => ({ title: String(section.title ?? ''), text: String(section.text ?? '') }));
    if (item.description) texts.push({ title: '', text: String(item.description) });
    const bodies = texts.map(section => tagKey(`${section.title}\n${section.text}`));
    const all = [...names, ...tags, ...bodies].join('\n');
    if (!words.every(word => all.includes(word))) continue;
    let score = 1;
    if (name === whole) score = 6;
    else if (name.startsWith(whole)) score = 5;
    else if (names.some(other => other.includes(whole))) score = 4;
    else if (tags.some(tag => tag.includes(whole))) score = 3;
    else if (words.every(word => names.some(other => other.includes(word)))) score = 2;
    let snippet = '';
    if (score < 2) {
      // the phrase if it stands somewhere whole, else its first word
      for (const needle of [whole, ...words]) {
        const section = texts.find(entry => tagKey(entry.text).includes(needle));
        if (!section) continue;
        snippet = `${section.title ? `${section.title}: ` : ''}${snippetOf(section.text, tagKey(section.text).indexOf(needle), needle.length)}`;
        break;
      }
    }
    found.push({ item, score, snippet });
  }
  return found.sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name, 'ru'));
}
