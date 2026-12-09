/**
 * Where a link of the help can lead, in the order of the top bar of the tavern, from the left: the settings of the extension (the button «Закулисье»:
 * its own buttons and the tabs inside them, the same menu as pud/ui/hub.js), «Расширения», «Библиотека персон», every window of the extension (layout.js WINDOWS)
 * with its tabs, and «Нарраторы» (hidden from the bar: the link presses it all the same). «Расширения», «Библиотека персон» and «Нарраторы» are windows that
 * replace the drawers of the tavern. Then the cards of the help, by section.
 *
 * A target is written `kind:id`: window:ID (a button of the top bar), tab:ID (a tab of a window), hub:ID (a page of the settings window),
 * settings:SECTION (a section of the settings), card:ID (a card of the help).
 * Pure: no DOM.
 */
import { NAV_TABS, WINDOWS } from '../layout.js';

/**
 * The settings window (the button «Закулисье»): its menu as the person sees it. `open` — the page the button opens;
 * `pages` — the tabs inside the button, [id, name]; `sections` — the parts of the page of the button, [section, name].
 */
export const SETTINGS_MENU = Object.freeze([
  { title: 'Таверна', pages: [['ai', 'Ответ ИИ'], ['api', 'Соединение'], ['format', 'Формат ответа'], ['user', 'Пользователь'], ['wi', 'Лорбуки таверны'], ['wand', 'Меню палочки']] },
  { title: 'Помощники', pages: [['assistants', 'Ассистенты'], ['chips', 'Кнопки пресета'], ['prompts', 'Промпты'], ['repeats', 'Повторы'], ['k-names', 'Имена']] },
  { title: 'Модули', open: 'k-modules', sections: [['behaviour', 'Автоматика'], ['relations', 'Отношения'], ['scene', 'Знания и сцена'], ['chronicle', 'Хроника и сжатие'], ['loregate', 'Суфлёр'], ['encyclopedia', 'Энциклопедия миров']] },
  { title: 'Диагностика и проверки', pages: [['k-journal', 'История'], ['k-diagnostics', 'Диагностика'], ['k-checks', 'Проверка ответов']] },
  { title: 'Вспомогательное соединение', open: 'k-models' },
  { title: 'Что получает модель', open: 'k-prompt' },
  { title: 'Данные', open: 'k-data' },
  { title: 'Кубик', open: 'k-dice' },
  { title: 'Отношения', open: 'relgraph' },
  { title: 'Нити', open: 'threads' },
  { title: 'Слива', open: 'peek' },
  { title: 'Оформление', pages: [['vpresets', 'Визуальные пресеты'], ['bg', 'Фон'], ['palette', 'Палитра'], ['icons', 'Иконки'], ['ornament', 'Узор на окнах'], ['k-layout', 'Расположение']] },
]);

/** Every page of the settings window a link can open (for checking a link before following it). */
export const SETTINGS_PAGES = Object.freeze(new Set(['pud', ...SETTINGS_MENU.flatMap(item => [item.open, ...(item.pages ?? []).map(([id]) => id)].filter(Boolean))]));

/**
 * The buttons of the top bar that are not windows of the Studio: they open their own windows (pud/ui/personas.js, pud/ui/extensions.js, pud/ui/characters.js).
 * `buttonId` is the button in the top bar, which the link presses (only when its window is not open yet).
 */
export const TOP_BAR_BUTTONS = Object.freeze([
  Object.freeze({ id: 'extensions', title: 'Расширения', buttonId: 'pud-ext-button' }),
  Object.freeze({ id: 'personas', title: 'Библиотека персон', buttonId: 'pud-persona-button' }),
  Object.freeze({ id: 'narrators', title: 'Нарраторы', buttonId: 'pud-char-button' }),
]);

const tabLabel = new Map(NAV_TABS.map(([id, label]) => [id, label]));

/**
 * The list of places, grouped the way the top bar is: [{ label, options: [{ value, label, level }] }]. `level` 0 is a button, 1 is a tab inside it.
 * `cards` = [{ card, category }] of the help (they stay as they were: a group for each section of the help).
 */
export function linkGroups(cards = []) {
  const groups = [];
  // the top bar from the left: the settings («Закулисье»), «Расширения», «Библиотека персон», the windows of the extension, then «Нарраторы» (hidden from the bar)
  const settings = [{ value: 'hub:pud', label: 'Настройки Закулисья', level: 0 }];
  for (const item of SETTINGS_MENU) {
    const first = item.open ?? item.pages?.[0]?.[0];
    settings.push({ value: `hub:${first}`, label: item.title, level: 0 });
    for (const [id, label] of item.pages ?? []) if (item.pages.length > 1) settings.push({ value: `hub:${id}`, label, level: 1 });
    for (const [section, label] of item.sections ?? []) settings.push({ value: `settings:${section}`, label, level: 1 });
  }
  groups.push({ label: 'Настройки Закулисья', options: settings });
  const barButton = button => ({ label: button.title, options: [{ value: `window:${button.id}`, label: button.title, level: 0 }] });
  for (const button of TOP_BAR_BUTTONS.filter(item => item.id !== 'narrators')) groups.push(barButton(button));
  for (const window of WINDOWS) {
    if (window.hidden || window.id === 'help') continue;
    const options = [{ value: `window:${window.id}`, label: window.title, level: 0 }];
    // a window with one tab is that tab: nothing to list under it
    if (window.tabs.length > 1) for (const tab of window.tabs) options.push({ value: `tab:${tab}`, label: tabLabel.get(tab) ?? tab, level: 1 });
    groups.push({ label: window.title, options });
  }
  groups.push(barButton(TOP_BAR_BUTTONS.find(item => item.id === 'narrators')));
  const byCategory = new Map();
  for (const { card, category } of cards) {
    if (!byCategory.has(category.id)) byCategory.set(category.id, { label: `Справочник: ${category.title}`, options: [] });
    byCategory.get(category.id).options.push({ value: `card:${card.id}`, label: card.title, level: 0 });
  }
  groups.push(...byCategory.values());
  return groups;
}
