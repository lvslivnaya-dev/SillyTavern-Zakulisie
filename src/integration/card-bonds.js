/**
 * The gallery of «Отношения»: how the owner of a card treats ONE chosen character, a plate for each.
 *
 * A plate is an ordinary section of the card (kind «relationships») with `about` = the id of the other card. So it is saved, translated,
 * switched off and sent by its own rule like any section; the section without `about` keeps what is said of nobody in particular.
 *
 * Pure: no DOM, no SillyTavern.
 */
import { makeSection } from '../core/index.js';
import { roughName } from './lore-gate.js';

export const isBond = section => section?.kind === 'relationships' && Boolean(section.about);
export const bondsOf = card => (card?.sections ?? []).filter(isBond);
export const bondTitle = name => `Отношения: ${String(name ?? '').trim()}`.slice(0, 80);
export const makeBond = (card, text = '') => makeSection({ kind: 'relationships', about: card.id, title: bondTitle(card.name), text });

const rough = value => String(value ?? '').toLocaleLowerCase('ru-RU').replace(/ё/g, 'е').replace(/[^\p{L}\p{N}\s-]/gu, ' ')
  .split(/\s+/).filter(Boolean).map(roughName);

/** «- **Дракен:** …», «Izana (boss): …», «Императрица — …» → [name, the rest]; null for a line that opens with no name. */
const HEAD = /^\s*(?:[-*•]\s+)?(?:\*\*|__)?\s*([\p{Lu}«"][^\n:—–*]{0,59}?)\s*(?:\*\*|__)?\s*(?:\([^)\n]*\)\s*)?(?:\*\*|__)?\s*(?::|\s[—–]\s)\s*(?:\*\*|__)?\s*(\S.*)$/u;

/** Which one card a name means: the whole name or an alias (in any order of words), else one word that belongs to a single card. */
export function cardByName(name, cards) {
  const words = rough(name.replace(/[«»"]/g, ''));
  if (!words.length) return null;
  const key = [...words].sort().join(' ');
  const forms = cards.map(card => ({ card, names: [card.name, ...(card.aliases ?? [])].map(rough).filter(list => list.length) }));
  const own = forms.filter(({ names }) => names.some(list => [...list].sort().join(' ') === key));
  if (own.length) return own.length === 1 ? own[0].card : null;
  if (words.length > 1 || words[0].length < 3) return null;
  const part = forms.filter(({ names }) => names.some(list => list.includes(words[0])));
  return part.length === 1 ? part[0].card : null;
}

/** «Ran and Rindo», «Ран и Риндо», «A, B»: every one of them, or nobody when even one is not known. */
function cardsByName(name, cards) {
  const one = cardByName(name, cards);
  if (one) return [one];
  const parts = name.split(/\s*(?:,|&|\s(?:and|и)\s)\s*/u).filter(Boolean);
  if (parts.length < 2) return [];
  const found = parts.map(part => cardByName(part, cards));
  return found.every(Boolean) ? [...new Set(found)] : [];
}

/** What is left of an old text, by lines about one thing each (a line that goes on stays with the one above it). */
export function leftoverLines(text) {
  const list = [];
  let open = false;
  for (const line of String(text ?? '').split('\n')) {
    if (!line.trim()) { open = false; continue; }
    if (open && !HEAD.test(line) && !/^\s*[-*•]\s+/.test(line)) list[list.length - 1] += `\n${line.trim()}`;
    else list.push(line.trim());
    open = true;
  }
  return list;
}

/** A left line as the text of the plate of `card`: its own name in front is dropped, any other words stay. */
export function lineFor(line, card) {
  const head = HEAD.exec(line.split('\n')[0]);
  if (head && cardByName(head[1], [card])) return [head[2], ...line.split('\n').slice(1)].join('\n');
  return line.replace(/^[-*•]\s+/, '');
}

/** The old text by people: { items: [{ card, text }], rest }. A line about two known people goes to both; about nobody known stays in `rest`. */
export function splitBonds(text, cards) {
  const items = [];
  const rest = [];
  let open = null;
  for (const line of String(text ?? '').split('\n')) {
    const head = HEAD.exec(line);
    if (head) {
      const found = cardsByName(head[1], cards);
      open = found.length ? found.map(card => {
        let item = items.find(had => had.card.id === card.id);
        if (!item) items.push(item = { card, lines: [] });
        return item;
      }) : null;
      if (open) for (const item of open) item.lines.push(head[2]); else rest.push(line);
      continue;
    }
    // an empty line ends what is said of a person; a line right below it goes on
    if (!line.trim()) { if (!open) rest.push(line); open = null; continue; }
    if (open) for (const item of open) item.lines.push(line.trim()); else rest.push(line);
  }
  return { items: items.map(item => ({ card: item.card, text: item.lines.join('\n').trim() })), rest: rest.join('\n').replace(/\n{3,}/g, '\n\n').trim() };
}
