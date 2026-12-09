/**
 * Formatting of the texts of the help: a small, safe subset of Markdown. No HTML is ever taken from a text: it is read into a tree
 * (blocks and marks) that the page turns into nodes itself.
 *
 *   # Заголовок  ## Поменьше  ### Ещё меньше     - пункт   * пункт   1. пункт   > цитата   --- черта
 *   **жирный**   *курсив*   _курсив_   ~~зачёркнутый~~   `код`   [ссылка](https://адрес)   \* — знак как он есть
 *   [слово](go:card:id) — переход к карточке справочника; [слово](go:window:id) — на кнопку верхней панели; [слово](go:tab:id) — на вкладку в ней; [слово](go:hub:id) — на страницу настроек; [слово](go:settings:раздел) — в раздел настроек
 * A line is a paragraph; a text without line breaks is cut into sentences (the way the built-in cards are written).
 * Pure: no DOM.
 */

const ESCAPABLE = '*_~`[]\\#>-';

/** `go:card:id` → { kind: 'card', id }; anything else → null (the places a link inside the extension can lead to: card, tab, window, hub, settings). */
export function parseGoTarget(href) {
  const m = /^go:(card|tab|settings|window|hub):([\w.-]+)$/.exec(String(href ?? ''));
  return m ? { kind: m[1], id: m[2] } : null;
}

/** A line → marks: [{ t:'text', text } | { t:'b'|'i'|'s', kids } | { t:'code', text } | { t:'a', href, kids }]. */
export function parseInline(source) {
  const str = String(source ?? '');
  const out = [];
  let buf = '';
  const flush = () => { if (buf) { out.push({ t: 'text', text: buf }); buf = ''; } };
  let i = 0;
  while (i < str.length) {
    const rest = str.slice(i);
    let m;
    if (rest[0] === '\\' && rest.length > 1 && ESCAPABLE.includes(rest[1])) { buf += rest[1]; i += 2; continue; }
    if ((m = /^`([^`]+)`/.exec(rest))) { flush(); out.push({ t: 'code', text: m[1] }); i += m[0].length; continue; }
    if ((m = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+|go:(?:card|tab|settings|window|hub):[\w.-]+)\)/.exec(rest))) { flush(); out.push({ t: 'a', href: m[2], kids: parseInline(m[1]) }); i += m[0].length; continue; }
    if ((m = /^\*\*(?=\S)(.+?)(?<=\S)\*\*/.exec(rest))) { flush(); out.push({ t: 'b', kids: parseInline(m[1]) }); i += m[0].length; continue; }
    if ((m = /^~~(?=\S)(.+?)(?<=\S)~~/.exec(rest))) { flush(); out.push({ t: 's', kids: parseInline(m[1]) }); i += m[0].length; continue; }
    if ((m = /^\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?!\*)/.exec(rest))) { flush(); out.push({ t: 'i', kids: parseInline(m[1]) }); i += m[0].length; continue; }
    // _курсив_ only at the edge of a word, so that_snake_case stays as it is
    if (!/[\p{L}\p{N}]/u.test(str[i - 1] ?? '') && (m = /^_(?=[^\s_])(.+?)(?<=[^\s_])_(?![\p{L}\p{N}])/u.exec(rest))) { flush(); out.push({ t: 'i', kids: parseInline(m[1]) }); i += m[0].length; continue; }
    buf += str[i];
    i += 1;
  }
  flush();
  return out;
}

const SENTENCES = /(?<=[.!?…])\s+(?=[«"A-ZА-ЯЁ0-9])/u;

/** A text → blocks: { type:'p'|'h'|'quote', level?, kids } | { type:'ul'|'ol', items:[kids] } | { type:'hr' }. */
export function parseBlocks(source) {
  const text = String(source ?? '').replace(/\r\n?/g, '\n');
  const lines = (text.includes('\n') ? text.split('\n') : text.split(SENTENCES)).map(line => line.trim()).filter(Boolean);
  const blocks = [];
  for (const line of lines) {
    let m;
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) { blocks.push({ type: 'hr' }); continue; }
    if ((m = /^(#{1,3})\s+(.+)$/.exec(line))) { blocks.push({ type: 'h', level: m[1].length, kids: parseInline(m[2]) }); continue; }
    if ((m = /^>\s?(.+)$/.exec(line))) { blocks.push({ type: 'quote', kids: parseInline(m[1]) }); continue; }
    if ((m = /^[-*•]\s+(.+)$/.exec(line))) {
      const last = blocks.at(-1);
      if (last?.type === 'ul') last.items.push(parseInline(m[1])); else blocks.push({ type: 'ul', items: [parseInline(m[1])] });
      continue;
    }
    if ((m = /^\d{1,3}[.)]\s+(.+)$/.exec(line))) {
      const last = blocks.at(-1);
      if (last?.type === 'ol') last.items.push(parseInline(m[1])); else blocks.push({ type: 'ol', items: [parseInline(m[1])] });
      continue;
    }
    blocks.push({ type: 'p', kids: parseInline(line) });
  }
  return blocks;
}

const plainOf = kids => kids.map(kid => (kid.t === 'text' || kid.t === 'code' ? kid.text : plainOf(kid.kids ?? []))).join('');

/** The words of a text without the marks (for the search and the short line of a card). */
export function stripMarkup(source) {
  return parseBlocks(source).map(block => {
    if (block.type === 'hr') return '';
    if (block.type === 'ul' || block.type === 'ol') return block.items.map(plainOf).join(' ');
    return plainOf(block.kids);
  }).filter(Boolean).join(' ');
}

/** The marks the editor can put on. */
export const FORMATS = Object.freeze(['bold', 'italic', 'strike', 'code', 'link', 'h1', 'h2', 'ul', 'ol', 'quote', 'hr']);

/**
 * The text of a field with a mark put on: `kind` is one of FORMATS. → { value, start, end } (the new text and where the selection is).
 * Marks of a line (heading, list, quote) are put on every line the selection touches and taken off when they are already there.
 */
export function applyFormat(value, start, end, kind) {
  const text = String(value ?? '');
  const from = Math.max(0, Math.min(start ?? 0, text.length));
  const to = Math.max(from, Math.min(end ?? from, text.length));
  const wrap = (open, close, placeholder) => {
    const chosen = text.slice(from, to);
    // already wrapped exactly: take the mark off
    if (chosen.length >= open.length + close.length && chosen.startsWith(open) && chosen.endsWith(close)) {
      const inner = chosen.slice(open.length, chosen.length - close.length);
      return { value: text.slice(0, from) + inner + text.slice(to), start: from, end: from + inner.length };
    }
    const inner = chosen || placeholder;
    return { value: `${text.slice(0, from)}${open}${inner}${close}${text.slice(to)}`, start: from + open.length, end: from + open.length + inner.length };
  };
  if (kind === 'bold') return wrap('**', '**', 'жирный');
  if (kind === 'italic') return wrap('*', '*', 'курсив');
  if (kind === 'strike') return wrap('~~', '~~', 'зачёркнутый');
  if (kind === 'code') return wrap('`', '`', 'код');
  if (kind === 'link') {
    const chosen = text.slice(from, to) || 'ссылка';
    const url = 'https://';
    const at = from + chosen.length + 3;
    return { value: `${text.slice(0, from)}[${chosen}](${url})${text.slice(to)}`, start: at, end: at + url.length };
  }
  if (kind === 'hr') {
    const before = text.slice(0, to);
    const lead = before && !before.endsWith('\n') ? '\n' : '';
    const at = to + lead.length + 4;
    return { value: `${before}${lead}---\n${text.slice(to)}`, start: at, end: at };
  }
  const prefixes = { h1: '# ', h2: '## ', quote: '> ' };
  const lineStart = text.lastIndexOf('\n', from - 1) + 1;
  let lineEnd = text.indexOf('\n', to);
  if (lineEnd < 0) lineEnd = text.length;
  const lines = text.slice(lineStart, lineEnd).split('\n');
  let number = 0;
  const marked = line => (kind === 'ul' ? /^[-*•]\s/.test(line) : kind === 'ol' ? /^\d{1,3}[.)]\s/.test(line) : line.startsWith(prefixes[kind]));
  const strip = line => line.replace(/^(#{1,3}\s|>\s?|[-*•]\s|\d{1,3}[.)]\s)/, '');
  const allMarked = lines.every(line => !line.trim() || marked(line));
  const next = lines.map(line => {
    if (!line.trim()) return line;
    if (allMarked) return strip(line);
    number += 1;
    const bare = strip(line);
    return kind === 'ul' ? `- ${bare}` : kind === 'ol' ? `${number}. ${bare}` : `${prefixes[kind]}${bare}`;
  }).join('\n');
  return { value: text.slice(0, lineStart) + next + text.slice(lineEnd), start: lineStart, end: lineStart + next.length };
}

/** The selected words (or the name of the place, when nothing is selected) as a link to a place inside the extension: `go:card:id`, `go:tab:id`, `go:settings:id`. */
export function linkTo(value, start, end, target, fallbackLabel = '') {
  const text = String(value ?? '');
  const from = Math.max(0, Math.min(start ?? 0, text.length));
  const to = Math.max(from, Math.min(end ?? from, text.length));
  const label = (text.slice(from, to) || fallbackLabel || 'здесь').replace(/[\[\]\n]/g, ' ').trim();
  const markup = `[${label}](go:${target})`;
  return { value: `${text.slice(0, from)}${markup}${text.slice(to)}`, start: from, end: from + markup.length };
}
