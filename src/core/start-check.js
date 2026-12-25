/**
 * What was forgotten at the start of a new chat: the persona has nothing on, the time, the date or the weather is not set.
 * Pure: it only reads the state. The nudge (integration/start-nudge.js) shows an arrow at the tile where it is set.
 * `state.ui.nudgeOff = { wardrobe?: true, time?: true }` — what she has already seen or waved away in this chat.
 */

/** Past this many messages the chat is no longer «new» and nothing is pointed at. */
export const NUDGE_MESSAGES = 6;

/**
 * @param {object} state
 * @param {{ messages?: number, off?: object }} options  messages: how many real messages the chat has
 * @returns {Array<{ id: string, tile: string, text: string, missing: string[] }>}
 */
export function startCheck(state, { messages = 0, off = {} } = {}) {
  if (!state || messages > NUDGE_MESSAGES) return [];
  const world = state.world ?? {};
  const items = [];
  const persona = state.ui?.personaId;
  if (persona && state.entities?.[persona] && !off.wardrobe) {
    const entry = world.wardrobe?.[persona];
    if (!String(entry?.outfit ?? '').trim() && !(entry?.cardIds?.length)) {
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
  return items;
}
