/**
 * «Чего хочет сейчас»: one living goal per hero («добиться прощения», «выведать, что скрывает Рин»). It goes to the model for the heroes
 * on stage, so they move the story themselves instead of waiting for the user. Per chat; the persona's own goals are the player's and never sent.
 *
 * Stored in state.ui.wants = { "<entityId>": { text, since } }.
 */
const MAX_TEXT = 20000;
const clone = value => JSON.parse(JSON.stringify(value ?? {}));
const clean = text => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);

/** Returns a new ui.wants map: the goal of `id` is `text` (empty text removes it). */
export function setWant(state, id, text, now = new Date().toISOString()) {
  const all = clone(state.ui?.wants);
  const value = clean(text);
  if (!value) delete all[id];
  else if (all[id]?.text !== value) all[id] = { text: value, since: now };
  return all;
}

/** After a merge or a removal of a hero: the goals follow. */
export function mergeWants(wants, fromId, intoId) {
  const all = clone(wants);
  if (all[fromId]) { if (intoId && !all[intoId]) all[intoId] = all[fromId]; delete all[fromId]; }
  return all;
}

export const WANT_RULE = 'want rule: a want is what that character is after right now. It makes them act on their own (steer the talk, make a move, look for a chance, keep a distance), in their own way and at their own pace, never all at once and never by announcing it. Other characters do not know it unless it has been shown. It may change or be given up when the story gives a reason; it is never a task for the user\'s character.';

/** Lines for the heroes in `present` (a Set of ids); the persona is skipped. */
export function wantLines(state, present, { maxCharacters = 900 } = {}) {
  const persona = state.ui?.personaId;
  const lines = [];
  let size = 0;
  for (const [id, want] of Object.entries(state.ui?.wants ?? {})) {
    if (id === persona || !present?.has?.(id) || !state.entities?.[id] || !want?.text) continue;
    const line = `want[${state.entities[id].name}] right now: ${want.text}`;
    if (size + line.length + 1 > maxCharacters) break;
    lines.push(line);
    size += line.length + 1;
  }
  return lines;
}
