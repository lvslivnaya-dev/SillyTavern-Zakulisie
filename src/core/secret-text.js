/**
 * The text of a secret event as the journal keeps it (an event that has its own text: `own` or an old `lore` one).
 */

export const SECRET_TEXT_LIMIT = 1500;

/** The text as the journal keeps it: line breaks stay, runs of spaces and empty lines shrink. */
export function cleanSecretText(value) {
  return String(value ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, SECRET_TEXT_LIMIT);
}
