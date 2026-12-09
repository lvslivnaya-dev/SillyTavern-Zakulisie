/**
 * «Рассказ»: a long reply told in stages, with its own frame of length in characters.
 *
 * The frame outranks the preset: the preset's <length> block leaves the request, the frame is said last,
 * the token limit is raised to fit it. Then the answer is measured: too long is cut at a paragraph,
 * too short is carried on (index.js asks for a continuation).
 *
 * Pure: no DOM, no SillyTavern.
 */

export const STORY_LIMITS = Object.freeze({ steps: 40, min: 500, max: 100000, defaultMin: 6000, defaultMax: 9000, continues: 2 });

/** The frame as { min, max }, or null when none was asked. A reversed pair is turned round. */
export function normalizeLength(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const read = value => {
    const number = Math.round(Number(String(value ?? '').replace(/\s+/g, '')));
    return Number.isFinite(number) && number > 0 ? Math.max(STORY_LIMITS.min, Math.min(STORY_LIMITS.max, number)) : null;
  };
  let min = read(raw.min);
  let max = read(raw.max);
  if (!min && !max) return null;
  min ??= Math.max(STORY_LIMITS.min, Math.round(max * 0.7));
  max ??= Math.min(STORY_LIMITS.max, Math.round(min * 1.4));
  if (min > max) [min, max] = [max, min];
  // a frame needs room: a model cannot hit an exact number
  if (max - min < max * 0.1) min = Math.max(STORY_LIMITS.min, Math.round(max * 0.9));
  return { min, max };
}

/** Service blocks standing after the story (<phone>…</phone> and the like): they are not the story's length. */
const TAIL_BLOCK = /\s*<([a-z][\w-]*)\b[^>]*>(?:(?!<\1\b)[\s\S])*?<\/\1>\s*$/i;

function splitTail(text) {
  let body = String(text ?? '');
  let tail = '';
  for (let found = TAIL_BLOCK.exec(body); found; found = TAIL_BLOCK.exec(body)) {
    tail = `${found[0]}${tail}`;
    body = body.slice(0, found.index);
  }
  return { body, tail };
}

const bare = text => String(text ?? '')
  .replace(/<think(?:ing)?\b[^>]*>[\s\S]*?<\/think(?:ing)?>/gi, '')
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/<\/?[a-z][^>]*>/gi, '')
  .replace(/\r/g, '')
  .trim();

/** Characters with spaces of the story itself. */
export function storyChars(text) {
  return bare(splitTail(text).body).length;
}

/**
 * The reply cut to fit under `max`: at the end of a paragraph, else of a sentence. A cut that keeps at least
 * `min` is preferred. The service blocks at the end stay. → the new text, or null when it already fits.
 */
export function trimStory(text, { min = 0, max }) {
  if (storyChars(text) <= max) return null;
  const { body, tail } = splitTail(text);
  const ends = pattern => [...body.matchAll(pattern)].map(match => body.slice(0, match.index + (match[1]?.length ?? 0)).trimEnd())
    .filter(part => part && bare(part).length <= max);
  const paragraphs = ends(/()\n\s*\n|()\n/g);
  const sentences = ends(/([.!?…]+["»*)]*)(?=\s|$)/g);
  const longest = list => list.reduce((best, part) => (part.length > (best?.length ?? 0) ? part : best), null);
  const paragraph = longest(paragraphs);
  const sentence = longest(sentences);
  // a whole paragraph that falls short of the frame loses to a whole sentence that stays inside it
  const cut = paragraph && (bare(paragraph).length >= min || !sentence || sentence.length <= paragraph.length) ? paragraph : sentence ?? paragraph ?? body.slice(0, max);
  return `${cut}${tail}`;
}

const russianNumber = value => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
export const charsLabel = value => russianNumber(Math.round(value));

/** What the model is told about the length, as the last word of the request. `have`: characters already written (a continuation). */
export function lengthInstruction({ min, max }, { have = null } = {}) {
  const aim = Math.round((min + max) / 2);
  const lines = have == null
    ? [
      `LENGTH OF THIS REPLY — a long story. It must be between ${min} and ${max} characters of Russian text, spaces included (about ${Math.round(min / 6.5)}–${Math.round(max / 6.5)} words). Aim for ${aim}.`,
      'This replaces every other length rule in the instructions above, including the preset\'s.',
      'Before writing, share the length out between the stages (or the parts of the story) so that the last one is finished inside the limit.',
      `Under ${min}: go deeper into what happens (actions, speech, reactions, the place), never repeat or pad. Never go over ${max}: whatever stands past it is cut off.`,
    ]
    : [
      `LENGTH: the story so far is ${have} characters and must end between ${min} and ${max} characters.`,
      `Continue it from the exact point where it stopped, without repeating anything: add between ${Math.max(300, min - have)} and ${Math.max(600, max - have)} characters and bring it to its end.`,
      'This replaces every other length rule in the instructions above.',
    ];
  return `[${lines.join('\n')}]`;
}

const PRESET_LENGTH = /<length>[\s\S]*?<\/length>/gi;

/**
 * Changes the request right before it is sent: the preset's <length> block goes, the frame is said last,
 * the answer gets enough tokens (never fewer than the preset gives).
 */
export function applyLength(request, length, options = {}) {
  const messages = request?.messages;
  if (!Array.isArray(messages)) return false;
  for (const message of messages) {
    if (message.role === 'system' && typeof message.content === 'string') message.content = message.content.replace(PRESET_LENGTH, '').trim();
  }
  messages.push({ role: 'system', content: lengthInstruction(length, options) });
  // Russian runs about two characters to a token at worst; the thinking of the model needs its own room.
  const needed = Math.min(65536, Math.ceil(length.max / 2) + 8000);
  for (const key of ['max_tokens', 'max_completion_tokens']) {
    if (Number(request[key]) > 0 && request[key] < needed) request[key] = needed;
  }
  return true;
}
