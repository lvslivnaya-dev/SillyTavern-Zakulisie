/** Настройки Пудреницы в extension_settings.pudrenitsa: значения по умолчанию, миграция, ключ набора кнопок пресета. */

import { defaultPeekSettings } from './peek.js';

export const SETTINGS_KEY = 'pudrenitsa';
export const SETTINGS_VERSION = 1;

export function defaultSettings() {
  return {
    version: SETTINGS_VERSION,
    enabled: true,
    // Палитра: pink | graphite | noir | latte | matcha | id своей палитры (src/core/palettes.js)
    palette: 'pink',
    // Готовый стиль оформления (окна и чат): '' = обычная Пудреница, иначе id из core/skins.js
    skin: '',
    // Свои палитры: копии встроенных с поправленными цветами, id начинается с «my-»
    customPalettes: [],
    // Лапки: бледный узор на фоне и значки-лапки в сообщениях чата
    paws: { background: true, chat: true },
    // Кнопки пресета: chipKey(пресет, профиль) → [{ id, label }]
    chips: {},
    // Регексы на той же полоске: chipKey(пресет, профиль) → [{ id, label }]
    regexChips: {},
    // Папки: { id, name, parent }
    folders: { personas: [], characters: [], extensions: [] },
    // Что в какой папке лежит: имя объекта → [id папок]
    assignments: { personas: {}, characters: {}, extensions: {} },
    archive: { personas: [], characters: [] },
    favorites: { personas: [] },
    // Библиотека чатов: закреплённые владельцы (аватар или group:id), отметки чатов «владелец::файл»,
    // imported — закрепления и архив MistraelSL Character Chat Pills уже перенесены
    library: { pinned: [], favoriteChats: [], archivedChats: [], imported: false, shelf: 'recent', personasImported: false },
    // Окно расширений: ключ блока настроек → id расширения (если хозяин не угадался сам)
    extensionLinks: {},
    // Окно расширений: порядок списка (name — по алфавиту, recent — последние установленные)
    extensionsSort: 'name',
    // Соединение: подпись плашки профиля (id профиля → текст), только для окна Закулисья
    connectionLabels: {},
    // Закладки профилей над чатом: значок (id → смайлик) и профили без закладки
    connectionIcons: {},
    connectionHidden: [],
    // Соединение: библиотека адресов серверов [{ id, label, url }], общая для всех профилей
    connectionUrls: [],
    // «Внешность по картинке»: чем описывать (профиль подключения или модель чата) и что запомнено у каждой персоны
    personaLook: { mode: 'profile', profileId: '', maxTokens: 5000 },
    personaLooks: {},
    // Встроенные промпты нарратора: [{ id, name, text, isDefault }], см. core/prompts.js
    prompts: [],
    // Готовый промпт нарратора кладётся в библиотеку один раз; удалённый обратно сам не возвращается
    promptsSeeded: false,
    // Визуальные пресеты: [{ id, name, parts: { background?, palette?, icons?, mood? } }], см. core/visual-presets.js
    visualPresets: [],
    // Пункты меню «палочки» (ключи), спрятанные из списка расширений
    wandHidden: [],
    // Свои иконки: { pud: { имя: data-ссылка }, studio: { … } }, см. shared/custom-icons.js
    icons: { pud: {}, studio: {}, chat: {} },
    // Узор на верхнем крае окон, см. core/ornament.js
    ornament: { on: true, image: '', tint: false },
    // Позиции и размеры окон: имя окна → { left, top, width, height }
    windows: {},
    // «Слива выглядывает»: маскот-напоминалка, см. core/peek.js
    peek: defaultPeekSettings(),
    // Сиеста: таймер помодоро (минуты), его состояние между перезагрузками и блокнот (модели не уходит), см. core/siesta-tools.js
    siesta: { timer: { work: 25, short: 5, long: 15, every: 4 }, timerState: null, notes: [] },
    // Повторы (core/repeats.js), нити (core/threads.js), тема по настроению (mood-theme.js), график отношений
    repeats: { send: true, lastMessages: 60, minMessages: 3, bans: [], ignored: [] },
    threads: { send: true, max: 5 },
    moodTheme: { enabled: false, strength: 100 },
    relGraph: { lineId: '', scaleIds: ['affection', 'trust'], pinned: [], positions: {} },
  };
}

const isPlainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

/** Дополняет сохранённое значение недостающими ключами по образцу. Чужие ключи не трогает. */
function fill(saved, sample) {
  if (Array.isArray(sample)) return Array.isArray(saved) ? saved : structuredClone(sample);
  if (isPlainObject(sample)) {
    // Пустой образец ({} для словарей вроде chips) принимает любые ключи
    if (!isPlainObject(saved)) return structuredClone(sample);
    const out = { ...saved };
    for (const [key, value] of Object.entries(sample)) out[key] = fill(saved[key], value);
    return out;
  }
  return typeof saved === typeof sample ? saved : sample;
}

/** Чистая функция: любое сохранённое значение → настройки текущей версии. */
export function migrateSettings(raw) {
  const settings = fill(isPlainObject(raw) ? raw : {}, defaultSettings());
  // убранные «Эмоции героев» и «Звуки погоды»: их настройки больше не нужны
  delete settings.moods;
  delete settings.weatherSound;
  // Здесь будут шаги вида: if (settings.version < 2) { …; settings.version = 2; }
  settings.version = SETTINGS_VERSION;
  return settings;
}

/** Берёт настройки из контекста таверны и кладёт мигрированную версию обратно. */
export function getSettings(context) {
  const store = context.extensionSettings;
  store[SETTINGS_KEY] = migrateSettings(store[SETTINGS_KEY]);
  return store[SETTINGS_KEY];
}

/** Ключ набора кнопок пресета: у одного пресета с разными профилями соединения разные наборы. */
export function chipKey(preset, profile) {
  return `${preset ?? ''}::${profile ?? ''}`;
}
