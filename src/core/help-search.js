/**
 * Search of the help: which cards an entered phrase points to, best first, with the place of the text where the words were found.
 * Words are matched by their beginning, so «булавки», «булавку» and «булавка» are all found by «булавк»; every word of the phrase must be
 * somewhere in the card (the title counts most, then the labels of the parts, the short line, the section, the texts). When no card holds
 * all the words, the cards that hold some of them are offered, with fewer points.
 * Pure: no DOM.
 */
import { stripMarkup } from './rich-text.js';

export const norm = value => String(value ?? '').toLocaleLowerCase('ru').replace(/ё/g, 'е');

/** The stem of a typed word: a tail is cut off so that endings do not matter. */
export const stemWord = word => (word.length >= 6 ? word.slice(0, -2) : word.length >= 4 ? word.slice(0, -1) : word);

/** The words to look for (already normalised and shortened). */
export const searchWords = query => [...new Set(norm(query).split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(stemWord))];

const SNIPPET = 46;

/** Where the word stands in a text: { before, hit, after } cut to a short piece, or null. Only when the normalised text keeps its length. */
function snippetOf(text, words) {
  const plain = String(text ?? '').replace(/\s+/g, ' ').trim();
  const low = norm(plain);
  if (low.length !== plain.length) return null;
  let at = -1;
  let size = 0;
  for (const word of words) {
    const found = low.indexOf(word);
    if (found >= 0 && (at < 0 || found < at)) { at = found; size = word.length; }
  }
  if (at < 0) return null;
  // the whole word that was hit, not just its beginning
  let end = at + size;
  while (end < plain.length && /[\p{L}\p{N}]/u.test(plain[end])) end += 1;
  const from = Math.max(0, at - SNIPPET);
  const to = Math.min(plain.length, end + SNIPPET);
  return { before: `${from > 0 ? '…' : ''}${plain.slice(from, at)}`, hit: plain.slice(at, end), after: `${plain.slice(end, to)}${to < plain.length ? '…' : ''}` };
}

/**
 * @param {{ card: any, category: any, section: any }[]} entries
 * @param {string} query
 * @returns {{ entry: any, score: number, full: boolean, snippet: { before: string, hit: string, after: string } | null }[]}
 */
export function searchCards(entries, query) {
  const words = searchWords(query);
  if (!words.length) return [];
  const results = [];
  for (const entry of entries) {
    const { card, category, section } = entry;
    const title = norm(card.title);
    const labels = norm(card.parts.map(part => part[0]).join(' \n '));
    const summary = norm(card.summary);
    const where = norm([category.title, section.title, card.badge].join(' '));
    const bodies = card.parts.map(part => stripMarkup(part[1]));
    const body = norm(bodies.join(' \n '));
    let score = 0;
    let found = 0;
    for (const word of words) {
      let points = 0;
      if (title.includes(word)) points = title.split(/[^\p{L}\p{N}]+/u).some(piece => piece.startsWith(word)) ? 12 : 8;
      else if (labels.includes(word)) points = 5;
      else if (summary.includes(word)) points = 4;
      else if (where.includes(word)) points = 2;
      else if (body.includes(word)) points = 1;
      if (points) { found += 1; score += points; }
    }
    if (!found) continue;
    const full = found === words.length;
    // the place for the line under the title: the first of these that holds a word
    const snippet = [card.summary, ...card.parts.map(part => part[0]), ...bodies].map(text => snippetOf(text, words)).find(Boolean) ?? null;
    results.push({ entry, score: full ? score : score / 10, full, snippet });
  }
  const best = results.some(item => item.full) ? results.filter(item => item.full) : results;
  return best.sort((a, b) => b.score - a.score);
}
