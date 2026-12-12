/**
 * Закладки профилей соединения над чатом: маленький значок на профиль, нажатие — профиль включился.
 * Правая кнопка мыши — выбрать значок или убрать закладку. То же самое есть в ✎ плашки («Соединение»).
 *
 * Переключает родной список Connection Manager (значение + «change», как команда /profile). Нет списка — нет и полоски.
 * settings.connectionIcons: id профиля → значок; settings.connectionHidden: id профилей без закладки.
 */
import { report } from '../core/guard.js';

export const BAR_ID = 'pud-profiles';
/** Значок сменили в другом месте: полоска и плашки перерисовываются. */
export const LOOK_EVENT = 'pud-profile-look';
const ICON_LIMIT = 8;
const ICONS = ['🌸', '🍒', '🍓', '🍑', '🍋', '🌿', '🍄', '🐱', '🐰', '🦊', '🐉', '🦋', '🌙', '☀️', '⭐', '✨', '🔥', '❄️', '⚡', '🌊', '💎', '👑', '🎀', '🕯️', '🔮', '🗝️', '☕', '🍷', '📚', '🖋️', '🧠', '🤖', '👁️', '❤️', '🖤', '💜'];

const escapeHtml = text => String(text ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

const icons = settings => (settings.connectionIcons && typeof settings.connectionIcons === 'object' ? settings.connectionIcons : (settings.connectionIcons = {}));
const hidden = settings => (Array.isArray(settings.connectionHidden) ? settings.connectionHidden : (settings.connectionHidden = []));

export const iconOf = (settings, id) => String(icons(settings)[id] ?? '');

export function forgetLook(settings, id) {
  delete icons(settings)[id];
  settings.connectionHidden = hidden(settings).filter(item => item !== id);
}

/** Поля «значок» и «показывать закладкой»: node — вставить в окно, save() — записать выбранное в настройки. */
export function lookFields(doc, settings, id) {
  const node = doc.createElement('div');
  node.className = 'pud-prof-look';
  const current = iconOf(settings, id);
  node.innerHTML = `
    <span class="pud-conn-flabel">Значок закладки</span>
    <div class="pud-prof-grid">${ICONS.map(item => `<button type="button" class="pud-prof-emo${item === current ? ' on' : ''}" data-emo="${item}" aria-label="Значок ${item}">${item}</button>`).join('')}</div>
    <input type="text" class="text_pole" data-icon maxlength="${ICON_LIMIT}" value="${escapeHtml(current)}" placeholder="Свой смайлик (пусто — первая буква названия)" aria-label="Свой значок">
    <label class="checkbox_label"><input type="checkbox" data-shown${hidden(settings).includes(id) ? '' : ' checked'}><span>Показывать закладкой над чатом</span></label>`;
  const input = node.querySelector('[data-icon]');
  const mark = () => { for (const button of node.querySelectorAll('[data-emo]')) button.classList.toggle('on', button.dataset.emo === input.value); };
  node.addEventListener('click', event => {
    const button = event.target.closest('[data-emo]');
    if (!button) return;
    input.value = button.dataset.emo;
    mark();
  });
  input.addEventListener('input', mark);
  return {
    node,
    save() {
      const value = input.value.trim().slice(0, ICON_LIMIT);
      if (value) icons(settings)[id] = value; else delete icons(settings)[id];
      const rest = hidden(settings).filter(item => item !== id);
      settings.connectionHidden = node.querySelector('[data-shown]').checked ? rest : [...rest, id];
      doc.dispatchEvent(new doc.defaultView.CustomEvent(LOOK_EVENT));
    },
  };
}

/**
 * @param {Document} doc
 * @param {{ context: any, settings: any, save: () => void }} deps
 * @returns {() => void} откат
 */
export function startProfileTabs(doc, { context, settings, save }) {
  const view = doc.defaultView;
  const live = () => globalThis.SillyTavern?.getContext?.() ?? context;
  const store = () => live().extensionSettings?.connectionManager;
  const list = () => (Array.isArray(store()?.profiles) ? [...store().profiles].sort((a, b) => String(a.name).localeCompare(String(b.name), 'ru')) : []);
  const select = () => doc.getElementById('connection_profiles');

  const bar = doc.createElement('div');
  bar.id = BAR_ID;
  bar.hidden = true;
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Профили соединения');
  const anchor = doc.getElementById('pud-chips') ?? doc.getElementById('chat');
  if (!anchor?.parentElement) return () => {};
  anchor.before(bar);

  const render = () => {
    try {
      const current = store()?.selectedProfile ?? '';
      const shown = select() ? list().filter(item => !hidden(settings).includes(item.id)) : [];
      bar.hidden = !shown.length;
      bar.innerHTML = shown.map(profile => {
        const title = String(settings.connectionLabels?.[profile.id] || profile.name);
        const mark = iconOf(settings, profile.id) || (Array.from(title.trim())[0] ?? '?').toUpperCase();
        const on = profile.id === current;
        const hint = `${title}${profile.model ? ` · ${profile.model}` : ''}${on ? ' — включён' : ''}\nПравая кнопка — значок`;
        return `<button type="button" class="pud-prof${on ? ' on' : ''}" data-id="${escapeHtml(profile.id)}" title="${escapeHtml(hint)}" aria-label="${escapeHtml(title)}" aria-pressed="${on}"><span class="pud-prof-ico">${escapeHtml(mark)}</span>${on ? `<span class="pud-prof-name">${escapeHtml(title)}</span>` : ''}</button>`;
      }).join('');
    } catch (error) { report('закладки профилей', error); }
  };
  let timer = 0;
  const later = () => { view.clearTimeout(timer); timer = view.setTimeout(render, 40); };

  bar.addEventListener('click', event => {
    const id = event.target.closest('.pud-prof')?.dataset.id;
    const native = select();
    if (!id || !native || store()?.selectedProfile === id) return;
    try {
      native.value = id;
      native.dispatchEvent(new view.Event('change'));
    } catch (error) { report('закладки профилей: переключение', error); }
    later();
  });

  bar.addEventListener('contextmenu', event => {
    const id = event.target.closest('.pud-prof')?.dataset.id;
    const profile = id && list().find(item => item.id === id);
    if (!profile) return;
    event.preventDefault();
    const box = doc.createElement('div');
    box.className = 'pud-prof-popup';
    box.innerHTML = `<h3>${escapeHtml(profile.name)}</h3>`;
    const fields = lookFields(doc, settings, id);
    box.append(fields.node);
    Promise.resolve(live().callGenericPopup(box, live().POPUP_TYPE.CONFIRM, '', { okButton: 'Сохранить', cancelButton: 'Отмена' }))
      .then(ok => { if (ok) { fields.save(); save(); } })
      .catch(error => report('закладки профилей: значок', error));
  });

  // список профилей достраивается позже и меняется из разных мест
  const onChange = event => { if (event.target?.id === 'connection_profiles') later(); };
  doc.addEventListener('change', onChange, true);
  doc.addEventListener(LOOK_EVENT, later);
  const types = context.eventTypes ?? {};
  const names = ['APP_READY', 'CHAT_CHANGED', 'SETTINGS_LOADED_AFTER', 'CONNECTION_PROFILE_LOADED', 'CONNECTION_PROFILE_CREATED', 'CONNECTION_PROFILE_DELETED', 'CONNECTION_PROFILE_UPDATED']
    .map(name => types[name]).filter(Boolean);
  for (const name of names) context.eventSource?.on?.(name, later);
  render();

  return () => {
    view.clearTimeout(timer);
    for (const name of names) context.eventSource?.removeListener?.(name, later);
    doc.removeEventListener('change', onChange, true);
    doc.removeEventListener(LOOK_EVENT, later);
    bar.remove();
  };
}
