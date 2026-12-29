/**
 * What was forgotten at the start of a new chat: the persona has nothing on, the time, the date or the weather is not set,
 * nothing is written about the intimate side of the heroes.
 * Pure: it only reads the state. The nudge (integration/start-nudge.js) shows an arrow at the tile where it is set.
 * `state.ui.nudgeOff = { wardrobe?: true, time?: true }` — what she has already seen or waved away in this chat.
 */

/** Past this many messages the chat is no longer «new» and nothing is pointed at. */
export const NUDGE_MESSAGES = 6;

/**
 * @param {object} state
 * @param {{ messages?: number, off?: object, always?: string[], alwaysText?: string, intim?: string[] }} options
 *   messages: how many real messages the chat has; always: cards the persona never takes off (locked, tattoos, nails) and
 *   alwaysText: the outfit line they make by themselves — neither counts as being dressed; intim: heroes with nothing written
 * @returns {Array<{ id: string, tile: string, text: string, missing: string[] }>}
 */
export function startCheck(state, { messages = 0, off = {}, always = [], alwaysText = '', intim = [] } = {}) {
  if (!state || messages > NUDGE_MESSAGES) return [];
  const world = state.world ?? {};
  const items = [];
  const persona = state.ui?.personaId;
  if (persona && state.entities?.[persona] && !off.wardrobe) {
    const entry = world.wardrobe?.[persona];
    const worn = (entry?.cardIds ?? []).filter(id => !always.includes(id));
    const typed = String(entry?.outfit ?? '').trim();
    if (!worn.length && (!typed || typed === alwaysText)) {
      items.push({ id: 'wardrobe', tile: 'tile-wardrobe', missing: ['одежда'], text: `${state.entities[persona].name || 'Персона'} без одежды: одень в «Одежде»` });
    }
  }
  if (!off.time) {
    const clock = world.clock ?? {};
    const missing = [];
    if (!clock.time) missing.push('время');
    if (!clock.day) missing.push('дата');
    if (!world.weather) missing.push('погода');
    if (missing.length) items.push({ id: 'time', tile: 'tile-time', missing, text: `Не заданы: ${missing.join(', ')}` });
  }
  if (intim.length && !off.intim) {
    const names = intim.length > 3 ? `${intim.slice(0, 3).join(', ')} и ещё ${intim.length - 3}` : intim.join(', ');
    items.push({ id: 'intim', tile: 'tile-intim', missing: intim, text: `Не заполнен «Интим»: ${names}` });
  }
  return items;
}
