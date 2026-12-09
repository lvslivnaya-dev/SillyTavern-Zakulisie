/**
 * Studio navigation and window layout — pure data and rules, no DOM.
 *
 * Navigation is grouped the way the narrator thinks about a scene:
 * who is on stage and what they know, how they feel about each other,
 * and the machinery behind it.
 */
export const NAV_GROUPS = Object.freeze([
  Object.freeze({ id: 'scene', title: 'Сцена', items: Object.freeze([
    ['scene', 'Сейчас', 'stage'],
    ['characters', 'Персонажи', 'people'],
    ['chronicle', 'Хроника', 'scroll'],
    ['events', 'События', 'list'],
    ['secrets', 'Секреты', 'lock'],
  ]) }),
  Object.freeze({ id: 'world', title: 'Мир', items: Object.freeze([
    ['encyclopedia', 'Энциклопедия миров', 'book'],
    ['emap', 'Карта', 'pin'],
    ['egraph', 'Связи', 'people'],
    ['places', 'Локации', 'pin'],
    ['cards', 'Библиотека персонажей', 'card'],
    ['wardrobe', 'Гардероб', 'shirt'],
    ['calendar', 'Календарь', 'calendar'],
    ['quests', 'Квесты', 'flag'],
    ['dice', 'Кубик', 'dice'],
    ['names', 'Имена', 'tag'],
    ['songs', 'Песни', 'music'],
    ['player', 'Плеер', 'play'],
  ]) }),
  Object.freeze({ id: 'relations', title: 'Отношения', items: Object.freeze([
    ['overview', 'Обзор пар', 'heart'],
    ['headcanons', 'Записи', 'spark'],
    ['triangles', 'Треугольники', 'triangle'],
  ]) }),
  Object.freeze({ id: 'system', title: 'Система', items: Object.freeze([
    ['setup', 'Настройка чата', 'check'],
    ['journal', 'История', 'history'],
    ['leaks', 'Проверка', 'alert'],
    ['settings', 'Настройки', 'gear'],
    ['album', 'Альбом', 'heart'],
    ['help', 'Справочник', 'help'],
  ]) }),
]);

/** Flat [id, label, icon] list in menu order. */
export const NAV_TABS = Object.freeze(NAV_GROUPS.flatMap(group => group.items));

/** Tabs whose pages are not built yet; the menu marks them and the page says so. Empty since 0.1.0. */
export const PENDING_TABS = Object.freeze(new Set());

/** Tabs of the relationship group: they need the persona/pair tools at hand. */
export const RELATION_TABS = Object.freeze(new Set(NAV_GROUPS.find(group => group.id === 'relations').items.map(([id]) => id)));

/**
 * The separate windows of the top bar. Every tab belongs to exactly one window; a window shows only
 * its own tabs. «iconClass» is a FontAwesome class (SillyTavern ships it) for the top bar button.
 */
export const WINDOWS = Object.freeze([
  Object.freeze({ id: 'scene', title: 'Сцена', iconClass: 'fa-clapperboard', tabs: Object.freeze(['scene', 'characters', 'chronicle', 'events', 'secrets', 'setup']) }),
  Object.freeze({ id: 'relations', title: 'Отношения', subtitle: 'Что герои чувствуют друг к другу', iconClass: 'fa-heart', tabs: Object.freeze(['overview', 'headcanons', 'triangles']) }),
  // no button: the characters live in the worlds of the encyclopedia now; this window opens from its «Архив» (folders, loading of notes)
  Object.freeze({ id: 'cards', title: 'Библиотека персонажей', subtitle: 'Кто они, как выглядят и что о них известно', iconClass: 'fa-address-card', hidden: true, tabs: Object.freeze(['cards']) }),
  Object.freeze({ id: 'encyclopedia', title: 'Энциклопедия миров', subtitle: 'Миры, места, существа, народы и правила', iconClass: 'fa-globe', tabs: Object.freeze(['encyclopedia']) }),
  Object.freeze({ id: 'emap', hidden: true, title: 'Карта', subtitle: 'Карты, улицы и булавки; дороги и способы передвижения', iconClass: 'fa-map', tabs: Object.freeze(['emap']) }),
  Object.freeze({ id: 'egraph', title: 'Связи', subtitle: 'Что с чем связано в мире', iconClass: 'fa-diagram-project', tabs: Object.freeze(['egraph']) }),
  Object.freeze({ id: 'places', title: 'Локации', subtitle: 'Где происходит сцена', iconClass: 'fa-location-dot', hidden: true, tabs: Object.freeze(['places']) }),
  Object.freeze({ id: 'wardrobe', title: 'Гардероб', subtitle: 'Во что одеты герои и что у них с собой', iconClass: 'fa-shirt', tabs: Object.freeze(['wardrobe']) }),
  Object.freeze({ id: 'quests', title: 'Квесты', subtitle: 'Что герои ведут и что откладывают', iconClass: 'fa-flag', tabs: Object.freeze(['quests']) }),
  Object.freeze({ id: 'calendar', title: 'Календарь и погода', subtitle: 'Время, даты, праздники и погода истории', iconClass: 'fa-calendar-days', tabs: Object.freeze(['calendar']) }),
  Object.freeze({ id: 'media', title: 'Медиа', subtitle: 'музыка, видео и другое', iconClass: 'fa-music', tabs: Object.freeze(['player', 'songs']) }),
  Object.freeze({ id: 'album', title: 'Альбом', subtitle: 'Смешные и любимые моменты из всех чатов', iconClass: 'fa-images', tabs: Object.freeze(['album']) }),
  Object.freeze({ id: 'help', title: 'Справочник', subtitle: 'Что где лежит, как пользоваться и ответы на вопросы', iconClass: 'fa-circle-question', tabs: Object.freeze(['help']) }),
]);

/**
 * Pages that moved out of the Studio into the settings window of the tavern («Закулисье» on the top bar): Studio tab -> tab of that window.
 * The Studio does not show them any more: a link to one opens the settings window on the right tab (options.onMoved).
 */
export const MOVED_TABS = Object.freeze({ names: 'k-names', journal: 'k-journal', leaks: 'k-checks', dice: 'k-dice', settings: 'k-modules' });
/** Sections of the old settings page -> tab of the settings window of the tavern. */
export const MOVED_SECTIONS = Object.freeze({ modules: 'k-modules', behaviour: 'k-modules', relations: 'k-modules', scene: 'k-modules', chronicle: 'k-modules', loregate: 'k-modules', encyclopedia: 'k-modules', diagnostics: 'k-diagnostics', layout: 'k-layout', models: 'k-models', prompt: 'k-prompt', data: 'k-data' });

/** The window a tab lives in (the first one, «Сцена», for anything unknown). */
export function windowOf(tabId) {
  if (tabId === 'weather') tabId = 'calendar'; // the weather is part of the calendar page
  if (tabId === 'etravel') tabId = 'emap'; // the page of the trip is gone: the roads are on the map
  return WINDOWS.find(item => item.tabs.includes(tabId)) ?? WINDOWS[0];
}

export const DEFAULT_TAB = 'overview';

/** Sanitise a stored layout: an unknown tab falls back to the default; the side panel of earlier versions is forgotten. */
export function normalizeLayout(value) {
  const source = value && typeof value === 'object' ? value : {};
  const tab = NAV_TABS.some(([id]) => id === source.tab) ? source.tab : DEFAULT_TAB;
  const folded = [...new Set(Array.isArray(source.folded) ? source.folded : [])].filter(id => NAV_GROUPS.some(group => group.id === id));
  // The place and size of the floating window (the window mode): kept as it was left; absent until the person moves or resizes it.
  const rawWin = source.win && typeof source.win === 'object' ? source.win : null;
  const num = (value, min, max) => { const n = Math.round(Number(value)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null; };
  const win = rawWin ? { left: num(rawWin.left, -4000, 20000), top: num(rawWin.top, -4000, 20000), width: num(rawWin.width, 200, 8000), height: num(rawWin.height, 200, 8000) } : null;
  return { tab, folded, ...(win && Object.values(win).every(value => value !== null) ? { win } : {}) };
}
