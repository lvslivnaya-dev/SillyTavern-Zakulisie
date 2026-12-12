/**
 * A change of look worth noticing: not every change of clothes, but a departure from how the character is
 * usually seen (a shy girl in oversize who comes in a dress and heels, a new haircut, a new style).
 * Each one remembers who already knows: they react as people who know (pride, admiration, rethinking how
 * they see her); everyone else reacts to seeing it for the first time. Text for the model is English.
 */

/** After this many story days the novelty is gone for the model (the user may remove it earlier). */
export const MAKEOVER_FRESH_DAYS = 21;
export const MAKEOVER_LIMIT = 6;

const clean = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** The live makeovers of a character on the given story day (an unknown day keeps all). */
export function freshMakeovers(entry, day) {
  return (entry?.makeovers ?? []).filter(item => !day || !item.sinceDay || day - item.sinceDay <= MAKEOVER_FRESH_DAYS);
}

/** { text, was, knownBy[] } cleaned; null without a text. */
export function cleanMakeover(item, entityId, exists = () => true) {
  const text = clean(item?.text, 400);
  if (!text) return null;
  const knownBy = [...new Set([entityId, ...(Array.isArray(item?.knownBy) ? item.knownBy : [])].map(id => String(id ?? '')).filter(id => id && exists(id)))];
  return { text, was: clean(item?.was, 300), knownBy };
}

/**
 * The lines for the narrator about one character's new look.
 * `present`: ids on stage; `name`: id → name; `persona`: is it the player's own character.
 */
export function makeoverText(makeover, { owner, present = [], name = id => id, persona = false } = {}) {
  const known = (makeover.knownBy ?? []).filter(id => id !== owner);
  const here = present.filter(id => id !== owner);
  const knowers = here.filter(id => known.includes(id));
  const strangers = here.filter(id => !known.includes(id));
  const parts = [`${name(owner)} looks different now: ${makeover.text}${makeover.was ? ` (usually: ${makeover.was})` : ''}. This is a change people notice, not the usual look.`];
  if (strangers.length) parts.push(`Seeing it for the first time, each in their own character: ${strangers.map(name).join(', ')} — a double-take, surprise, a remark, a pause, whispers behind the back; not as if they were used to it.`);
  if (knowers.length) parts.push(`Already know about it: ${knowers.map(name).join(', ')} — they react as people who know: pride, admiration, a changed way of seeing ${name(owner)}, a private smile, support, maybe worry; never the shock of strangers.`);
  parts.push('Anyone new who meets them and has not seen the old look reacts as the first group; once a person has reacted, it is ordinary to them.');
  if (persona) parts.push("(the player's own character: show it only in how others look at and speak to her; never write her words, feelings or decisions)");
  return parts.join(' ');
}
