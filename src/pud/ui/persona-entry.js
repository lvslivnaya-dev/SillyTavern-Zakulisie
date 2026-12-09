/**
 * Окно при заходе в чат мира: какие персоны этого мира включены, какие отключены. Только показывает: сменить персону можно
 * в «Энциклопедии миров» (выключить ненужную, включить нужную). В чате без мира окно не появляется. Закрыть его можно всегда.
 */
import { report } from '../core/guard.js';

export const ENTRY_ID = 'pud-persona-entry';
const REPEAT_MS = 20000; // в тот же чат окно второй раз так быстро не спрашивает
const LAUNCH_QUIET_MS = 8000; // сразу после загрузки страницы чат открывается сам: не спрашиваем
const escapeHtml = text => String(text ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

const block = (title, list) => (list.length ? `<h4>${title}</h4><div class="pud-pq-grid">${list.map(item => `<span class="pud-pq-it${item.on ? ' on' : ''}">${item.image ? `<img src="${escapeHtml(item.image)}" alt="">` : ''}<span>${escapeHtml(item.name)}</span></span>`).join('')}</div>` : '');

/**
 * @param {Document} doc
 * @param {{ context: any, bridge: any }} deps  bridge.worldPersonas() → { worldName, personas: [{ name, on, image }] } | null
 */
export function startPersonaEntry(doc, { context, bridge = null, quietMs = LAUNCH_QUIET_MS }) {
  const view = doc.defaultView;
  const live = () => globalThis.SillyTavern?.getContext?.() ?? context;
  const startedAt = Date.now();
  let lastChat = '';
  let box = null;

  // Одно окно на страницу, даже если модуль завёл два раза или таверна прислала смену чата дважды: старое окно ищем по id в документе.
  const close = () => { box?.remove(); box = null; doc.getElementById(ENTRY_ID)?.remove(); };
  const guard = (view.__kulisyPersonaEntry ??= { id: '', at: 0 });

  async function show(chat) {
    const world = await bridge?.worldPersonas?.();
    if (!world || String(live().getCurrentChatId?.() ?? '') !== chat) return;
    close();
    const on = world.personas.filter(item => item.on);
    const off = world.personas.filter(item => !item.on);
    box = doc.createElement('div');
    box.id = ENTRY_ID;
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.className = on.length ? 'pud-pentry' : 'pud-pentry warn';
    const note = !world.personas.length ? 'В этом мире пока нет персон: на тебе та, что надета в таверне.'
      : !on.length ? 'Ни одна персона мира не включена: на тебе та, что надета в таверне.' : '';
    box.innerHTML = `<div class="pud-pentry-card"><h3>${on.length ? '' : '⚠ '}Персоны мира «${escapeHtml(world.worldName)}»</h3>
      ${note ? `<p>${note}</p>` : ''}${block('Включена', on)}${block('Отключены', off)}
      ${off.length ? '<p>Сменить персону можно только в энциклопедии: выключи ненужную и включи нужную.</p>' : ''}
      <button type="button" class="menu_button" data-open>Открыть энциклопедию</button> <button type="button" class="menu_button" data-close>Понятно</button></div>`;
    box.addEventListener('click', event => {
      if (event.target.closest('[data-open]')) { close(); bridge?.openEncyclopedia?.(); return; }
      if (event.target === box || event.target.closest('[data-close]')) close();
    });
    doc.body.append(box);
  }

  const onChat = () => {
    try {
      const id = String(live().getCurrentChatId?.() ?? '');
      const changed = id && id !== lastChat;
      lastChat = id;
      if (!id) { close(); return; }
      if (!changed || Date.now() - startedAt <= quietMs) return;
      // В тот же чат окно не открывается второй раз подряд (таверна иногда присылает «чат сменился» дважды, через пустой чат).
      const now = Date.now();
      if (guard.id === id && now - guard.at < REPEAT_MS) return;
      guard.id = id;
      guard.at = now;
      close();
      show(id).catch(error => report('персоны мира при входе в чат', error));
    } catch (error) { report('персоны мира при входе в чат', error); }
  };
  const type = context.eventTypes?.CHAT_CHANGED;
  if (type) context.eventSource?.on?.(type, onChat);
  const onKey = event => { if (event.key === 'Escape' && box) close(); };
  doc.addEventListener('keydown', onKey);
  lastChat = String(live().getCurrentChatId?.() ?? '');

  return () => {
    if (type) context.eventSource?.removeListener?.(type, onChat);
    doc.removeEventListener('keydown', onKey);
    close();
  };
}
