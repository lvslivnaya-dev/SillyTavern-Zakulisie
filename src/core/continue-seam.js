/**
 * «Продолжить» without a torn seam.
 *
 * SillyTavern glues a continuation to the old text with a space. A reply cut off mid-word then reads «сл ...ово»:
 * the model starts with an ellipsis and the word is broken. So, before the request, a reply that stops in the middle
 * of a sentence loses that unfinished sentence (the model writes it anew); the model is told where the text stops;
 * after the answer a leading ellipsis and a repeat of the old ending are taken off the seam.
 *
 * Pure: no DOM, no SillyTavern.
 */

/** How much of an unfinished ending may go; a longer one loses only its broken last word. */
const MAX_CUT = 1200;
/** Service blocks at the very end (<phone>…</phone> and the like): an ending of their own. */
const TAIL_BLOCK = /\s*<([a-z][\w-]*)\b[^>]*>(?:(?!<\1\b)[\s\S])*?<\/\1>\s*$/i;
/** Characters a finished text may end with. */
const FINISHED = /[.!?…»"”'*)\]~>`]$/;
/** The end of a sentence (its closing quote or emphasis included), followed by a space or a line break. */
const SENTENCE_END = /[.!?…]+["»”'*)\]]*(?=\s)/g;

/**
 * A reply that stops mid-sentence, cut back to its last finished sentence (or line), else to its last whole word.
 * → { text, cut } or null when the reply already ends well (or there is nothing safe to cut).
 */
export function cleanContinueEnd(raw) {
  const text = String(raw ?? '').replace(/\s+$/, '');
  if (!text || TAIL_BLOCK.test(text) || FINISHED.test(text)) return null;
  let end = -1;
  for (const match of text.matchAll(SENTENCE_END)) end = match.index + match[0].length;
  const line = text.lastIndexOf('\n');
  if (line > end) end = line;
  if (end <= 0 || text.length - end > MAX_CUT) {
    // no sentence to fall back on: only the broken last word goes
    const space = text.search(/\s\S*$/);
    end = space > 0 ? space : -1;
  }
  if (end <= 0) return null;
  const kept = text.slice(0, end).replace(/\s+$/, '');
  if (!kept || kept.length < text.length * 0.3) return null;
  return { text: kept, cut: text.slice(end).trim() };
}

/** The words of the text the model is to go on from: its last ~160 characters. */
export function seamTail(text, size = 160) {
  const clean = String(text ?? '').replace(/\s+$/, '');
  return clean.length > size ? clean.slice(-size) : clean;
}

/** What the model is told about a continuation, said last in the request. */
export function continueInstruction(tail) {
  const words = String(tail ?? '').replace(/\s+/g, ' ').trim();
  return [
    '[CONTINUATION. Your previous message is not finished.',
    words ? `It currently ends with: «…${words}»` : '',
    'Write ONLY what comes next, starting with the very next sentence, as if the text had never been interrupted.',
    'Do not begin with an ellipsis ("..." or "…"), a dash, a recap or a heading. Do not repeat or rephrase anything already written.',
    'Keep the same voice, tense, person, language and formatting. Bring the scene to a proper ending instead of stopping mid-sentence.]',
  ].filter(Boolean).join('\n');
}

/** The longest piece (≥ 12 characters) that ends `head` and starts `rest`: the model repeating the old ending. */
function overlap(head, rest) {
  const most = Math.min(head.length, rest.length, 600);
  for (let size = most; size >= 12; size -= 1) {
    if (head.endsWith(rest.slice(0, size))) return size;
  }
  return 0;
}

/**
 * The continued reply with a clean seam: no ellipsis or repeat at the joint, one space between sentences,
 * a paragraph break kept as the model wrote it. `tail` is the end of the old text (seamTail).
 * → the new text, or null when the seam cannot be found or is already clean.
 */
export function joinContinuation(mes, tail) {
  const text = String(mes ?? '');
  const end = String(tail ?? '');
  if (!end) return null;
  const at = text.indexOf(end);
  if (at < 0) return null;
  const head = text.slice(0, at + end.length);
  let rest = text.slice(at + end.length);
  const gap = rest.match(/^\s*/)[0];
  rest = rest.slice(gap.length);
  let changed = false;
  // «...» / «…» the model opens with, as many times as it did
  const dots = rest.match(/^(?:(?:\.{2,}|…)\s*)+/);
  if (dots) { rest = rest.slice(dots[0].length); changed = true; }
  const repeat = overlap(head, rest);
  if (repeat) { rest = rest.slice(repeat).replace(/^\s+/, ''); changed = true; }
  if (!rest) return changed ? head : null;
  const breaks = gap.match(/\n/g)?.length ?? 0;
  const joint = breaks ? '\n'.repeat(Math.min(breaks, 2)) : ' ';
  if (!changed && gap === joint) return null;
  return `${head}${joint}${rest}`;
}
