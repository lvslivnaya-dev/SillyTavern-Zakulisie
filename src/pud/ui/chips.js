/**
 * Кнопки пресета: полоска закреплённых тогглов и регексов над чатом и вкладка «Кнопки пресета» в окне Пудреницы.
 * Набор свой у каждой пары «пресет + профиль соединения». Нажатие переключает родной тоггл Prompt Manager или регекса.
 */
import { LABEL_MAX, barItems, isPinned, plainName, setLabel, togglePin, chipsFor } from '../core/chips.js';
import { report } from '../core/guard.js';
import { PM_CONTAINER_ID, currentSet, readPrompts, togglePrompt, usesPromptManager } from '../integration/prompts.js';
import { REGEX_CONTAINER_ID, REGEX_LISTS, readRegexes, toggleRegex } from '../integration/regex-list.js';
import { icon } from './icons.js';

export const BAR_ID = 'pud-chips';

const escapeHtml = text => String(text).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

/**
 * @param {Document} doc
 * @param {{ context: any, settings: any, save: () => void, hub?: { addTab: Function, open: Function } }} deps
 */
export function startChips(doc, { context, settings, save, hub }) {
  const view = doc.defaultView;
  const undo = [];
  // getContext() отдаёт снимок (mainApi, пресет), поэтому беру свежий при каждом чтении
  const live = () => globalThis.SillyTavern?.getContext?.() ?? context;

  // полоска над чатом (в общем потоке, как у других расширений: чат просто становится чуть ниже)
  const bar = doc.createElement('div');
  bar.id = BAR_ID;
  bar.hidden = true;
  const chat = doc.getElementById('chat');
  if (chat?.parentElement) {
    chat.before(bar);
    undo.push(() => bar.remove());
  }

  // вкладка в окне Пудреницы
  const tab = hub?.addTab('chips', 'Кнопки пресета', 'pin');
  if (tab) undo.push(() => tab.remove());

  const chipHtml = (item, regex) => {
    const blocked = regex && !item.allowed;
    const state = blocked ? ' — набор не разрешён в таверне, сейчас не действует' : item.enabled ? ' — включён' : ' — выключен';
    return `<button type="button" class="pud-chip${regex ? ' pud-chip-rx' : ''}${item.enabled ? ' on' : ''}${blocked ? ' blocked' : ''}" data-id="${escapeHtml(item.id)}" title="${regex ? 'Регекс: ' : ''}${escapeHtml(item.title)}${state}">${regex ? '<span class="pud-chip-mark" aria-hidden="true">.*</span>' : '<span class="pud-chip-dot"></span>'}<span class="pud-chip-label">${escapeHtml(item.label)}</span></button>`;
  };

  /** Что сейчас на полоске: тогглы (только у Chat Completion) и регексы (у любого API). */
  const barNow = (set, prompts, regexes) => ({
    toggles: usesPromptManager(live()) ? barItems(settings, set.key, prompts) : [],
    rx: barItems(settings, set.key, regexes, 'regexChips').map(item => ({ ...item, allowed: regexes.find(found => found.id === item.id).allowed })),
  });

  const renderBar = ({ toggles, rx }, set) => {
    if (!toggles.length && !rx.length) { bar.hidden = true; bar.replaceChildren(); return; }
    bar.hidden = false;
    bar.innerHTML = toggles.map(item => chipHtml(item, false)).join('')
      + (rx.length ? `<span class="pud-chip-sep">регексы</span>${rx.map(item => chipHtml(item, true)).join('')}` : '')
      + `<button type="button" class="pud-chip-edit" title="Выбрать кнопки для «${escapeHtml(set.preset)}»">${icon('pencil')}</button>`;
  };

  const rowHtml = (item, set, shelf) => {
    const pinned = isPinned(settings, set.key, item.id, shelf);
    const label = chipsFor(settings, set.key, shelf).find(chip => chip.id === item.id)?.label ?? '';
    return `<div class="pud-tg${shelf === 'regexChips' ? ' pud-tg-rx' : ''}${pinned ? ' pinned' : ''}" data-id="${escapeHtml(item.id)}" data-shelf="${shelf}">
        <span class="pud-tg-state${item.enabled ? ' on' : ''}" title="${item.enabled ? 'Включён' : 'Выключен'}"></span>
        <span class="pud-tg-name">${escapeHtml(item.name)}</span>
        <input class="text_pole pud-tg-label" maxlength="${LABEL_MAX}" placeholder="${escapeHtml(plainName(item.name))}" value="${escapeHtml(label)}" ${pinned ? '' : 'disabled'} title="Короткая подпись на кнопке. Само название не меняется.">
        <button type="button" class="pud-tg-pin${pinned ? ' on' : ''}" title="${pinned ? 'Убрать с панели' : 'На панель'}">${icon('heart')}</button>
      </div>`;
  };

  const renderTab = (prompts, regexes, set) => {
    if (!tab) return;
    const toggles = !usesPromptManager(live())
      ? '<p class="pud-hint">Тогглы промптов есть только у Chat Completion.</p>'
      : `<div class="pud-tg-list">${prompts.map(prompt => rowHtml(prompt, set, 'chips')).join('') || '<p class="pud-hint">В этом пресете нет тогглов.</p>'}</div>`;
    const groups = REGEX_LISTS.map(({ scope, title }) => {
      const mine = regexes.filter(item => item.scope === scope);
      if (!mine.length) return '';
      return `<h5 class="pud-rx-group">${title}${mine[0].allowed ? '' : ' · не разрешены в таверне'}</h5><div class="pud-tg-list">${mine.map(item => rowHtml(item, set, 'regexChips')).join('')}</div>`;
    }).join('');
    tab.pane.innerHTML = `
      <h3>Кнопки пресета</h3>
      <p class="pud-hint">Отметь сердечком тогглы и регексы, которые хочешь видеть над чатом. Регексы стоят отдельно, после надписи «регексы». Подпись можно сделать короткой: она живёт только на кнопке. Набор свой для каждой пары «пресет + профиль соединения». Переключение регекса перерисовывает чат: так делает сама таверна.</p>
      <div class="pud-set"><span>Набор для</span><b>${escapeHtml(set.preset || 'без пресета')}</b><span>+</span><b>${escapeHtml(set.profileName || 'без профиля')}</b></div>
      <h4>Тогглы пресета</h4>${toggles}
      <h4>Регексы</h4>${groups || '<p class="pud-hint">Регексов нет.</p>'}`;
  };

  const refresh = () => {
    try {
      const set = currentSet(live());
      const prompts = readPrompts(doc, live());
      const regexes = readRegexes(doc);
      renderBar(barNow(set, prompts, regexes), set);
      // пока человек печатает подпись, вкладку не перерисовываю, чтобы курсор не прыгал
      if (!tab?.pane.contains(doc.activeElement) || doc.activeElement?.tagName !== 'INPUT') renderTab(prompts, regexes, set);
    } catch (error) { report('кнопки пресета', error); }
  };
  let queued = false;
  const schedule = () => {
    if (queued) return;
    queued = true;
    (view.requestAnimationFrame ?? setTimeout)(() => { queued = false; refresh(); });
  };

  // нажатия
  bar.addEventListener('click', event => {
    const chip = event.target.closest('.pud-chip');
    if (chip) {
      const regex = chip.classList.contains('pud-chip-rx');
      try {
        if (!(regex ? toggleRegex : togglePrompt)(doc, chip.dataset.id)) globalThis.toastr?.warning?.(regex ? 'Этого регекса сейчас нет в списке.' : 'Этого тоггла нет в открытом пресете.', 'Закулисье');
      } catch (error) { report('кнопки пресета', error); }
      schedule();
      return;
    }
    if (event.target.closest('.pud-chip-edit')) hub?.open('chips');
  });
  tab?.pane.addEventListener('click', event => {
    const row = event.target.closest('.pud-tg');
    if (!row || !event.target.closest('.pud-tg-pin')) return;
    togglePin(settings, currentSet(live()).key, row.dataset.id, row.dataset.shelf);
    save();
    refresh();
  });
  tab?.pane.addEventListener('input', event => {
    const input = event.target.closest('.pud-tg-label');
    if (!input) return;
    const row = input.closest('.pud-tg');
    const set = currentSet(live());
    setLabel(settings, set.key, row.dataset.id, input.value, row.dataset.shelf);
    save();
    renderBar(barNow(set, readPrompts(doc, live()), readRegexes(doc)), set);
  });
  tab?.pane.addEventListener('focusout', () => setTimeout(schedule, 0));

  // следим за списком промптов (перерисовывается при любом переключении и смене пресета) и за событиями таверны
  const pm = doc.getElementById(PM_CONTAINER_ID);
  if (pm) {
    const observer = new view.MutationObserver(schedule);
    observer.observe(pm, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    undo.push(() => observer.disconnect());
  }
  // список регексов перерисовывается после каждого переключения, смены пресета и чата; галочка разрешения меняется без перерисовки
  const rxHost = doc.getElementById(REGEX_CONTAINER_ID);
  if (rxHost) {
    const observer = new view.MutationObserver(schedule);
    observer.observe(rxHost, { childList: true, subtree: true });
    rxHost.addEventListener('input', schedule);
    undo.push(() => { observer.disconnect(); rxHost.removeEventListener('input', schedule); });
  }
  const types = context.eventTypes ?? {};
  for (const name of ['APP_READY', 'CHAT_CHANGED', 'OAI_PRESET_CHANGED_AFTER', 'CONNECTION_PROFILE_LOADED', 'MAIN_API_CHANGED', 'SETTINGS_LOADED_AFTER']) {
    const type = types[name];
    if (!type || !context.eventSource?.on) continue;
    context.eventSource.on(type, schedule);
    undo.push(() => context.eventSource.removeListener?.(type, schedule));
  }

  refresh();
  return () => { for (const fn of undo.reverse()) fn(); };
}
