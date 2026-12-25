/**
 * «В прошлый раз»: what to remember on coming back to a chat after a pause. Built only from what Закулисье already keeps; no model.
 */
const clip = (text, size) => {
  const value = String(text ?? '').replace(/\s+/g, ' ').trim();
  return value.length > size ? `${value.slice(0, size - 1).trimEnd()}…` : value;
};

/** Whether a pause was long enough: `lastAt` and `now` in milliseconds. */
export function pauseLong(lastAt, now, hours) {
  const gap = Number(hours) * 3600000;
  return Number.isFinite(lastAt) && Number.isFinite(now) && gap > 0 && now - lastAt >= gap;
}

/**
 * → [{ title, text }] or [] when there is nothing to tell.
 * `input`: { state, lastReply, chronicleText, when, place, present: [names] }.
 */
export function recapOf({ state, lastReply = '', chronicleText = '', when = '', place = '', present = [] } = {}) {
  const parts = [];
  const where = [place, when].filter(Boolean).join(' · ');
  if (where) parts.push({ title: 'Где вы остановились', text: where });
  if (present.length) parts.push({ title: 'Кто рядом', text: present.join(', ') });
  if (chronicleText) parts.push({ title: 'Что было до этого', text: clip(chronicleText, 600) });
  if (lastReply) parts.push({ title: 'Последняя реплика', text: clip(lastReply, 360) });
  const persona = state?.ui?.personaId;
  const wants = Object.entries(state?.ui?.wants ?? {}).filter(([id, want]) => id !== persona && state.entities?.[id] && want?.text)
    .map(([id, want]) => `${state.entities[id].name}: ${want.text}`);
  if (wants.length) parts.push({ title: 'Чего они хотят', text: wants.slice(0, 4).join(' · ') });
  const tensions = (state?.records?.tensions ?? []).filter(item => item && !item.disabled && item.text).map(item => item.text);
  if (tensions.length) parts.push({ title: 'Что висит в воздухе', text: tensions.slice(-3).map(text => clip(text, 140)).join(' · ') });
  return parts;
}
