/** Пудреница: точка входа. Каждый модуль стартует отдельно, и ошибка одного не мешает остальным. */
import { TAG, report } from './core/guard.js';
import { getSettings } from './core/settings.js';
import { injectFonts } from './ui/fonts.js';
import { injectSprite } from './ui/icons.js';
import { startTheme } from './ui/theme.js';
import { startChat } from './ui/chat.js';
import { startInputBar } from './ui/inputbar.js';
import { startHider } from './ui/hider.js';
import { startComposer } from './ui/composer.js';
import { startWandMenu } from './ui/wand-menu.js';
import { startIconStudio } from './ui/icon-studio.js';
import { startMessenger } from './ui/messenger.js';
import { startAssistants } from './ui/assistants.js';
import { startWalkCat } from './ui/walkcat.js';
import { startHub } from './ui/hub.js';
import { startKulisyPages } from './ui/kulisy-pages.js';
import { startConnection } from './ui/connection.js';
import { startChips } from './ui/chips.js';
import { startProfileTabs } from './ui/profile-tabs.js';
import { startPalette } from './ui/palette.js';
import { startSkins } from './ui/skins.js';
import { startModelPresets } from './ui/model-presets.js';
import { startPrompts } from './ui/prompts.js';
import { startHome } from './ui/home.js';
import { startPersonas } from './ui/personas.js';
import { startPersonaEntry } from './ui/persona-entry.js';
import { startCharacters } from './ui/characters.js';
import { startExtensions } from './ui/extensions.js';
import { startPeek } from './ui/peek.js';
import { startQuick } from './ui/quick.js';
import { startMoodTheme } from './ui/mood-theme.js';
import { startRepeats } from './ui/repeats.js';
import { startThreads } from './ui/threads.js';
import { startRelGraph } from './ui/relgraph.js';
import { startHelpWindow } from './ui/help-window.js';
import { startVisualPresets } from './ui/visual-presets.js';
import { startOrnament } from './ui/ornament.js';

const FONT_BASE = new URL('../../assets/fonts/', import.meta.url);

/** start({ context, settings }) может вернуть функцию отката: она снимает всё, что модуль добавил. */
const MODULES = [
  { name: 'шрифты', start: () => injectFonts(document, FONT_BASE) },
  { name: 'иконки', start: () => injectSprite(document) },
  { name: 'тема', start: ({ context }) => startTheme(document, context) },
  { name: 'чат', start: () => startChat(document) },
  { name: 'кнопки поля ввода', start: ({ shared, bridge }) => startInputBar(document, { shared, chronicleHidden: () => bridge?.chronicleHidden?.() ?? 0 }) },
  { name: 'скрыть сообщения', start: ({ context }) => startHider(document, { context }) },
  { name: 'карточка персоны и телефон у поля ввода', start: ({ context, bridge }) => startComposer(document, { context, bridge }) },
  { name: 'котик при стриминге', start: ({ context }) => startWalkCat(document, { context }) },
  {
    name: 'окно Закулисья',
    start: ({ context, settings, stopAll, shared }) => startHub(document, { settings, save: () => context.saveSettingsDebounced?.(), stopAll, shared }),
  },
  {
    name: 'настройки Закулисья в окне настроек',
    start: ({ bridge, shared }) => startKulisyPages(document, { bridge, shared }),
  },
  {
    name: 'профили соединения',
    start: ({ context, settings }) => startConnection(document, { context, settings, save: () => context.saveSettingsDebounced?.() }),
  },
  {
    name: 'палитра',
    start: ({ context, settings, shared, bridge }) => startPalette(document, { settings, save: () => context.saveSettingsDebounced?.(), shared, generate: opts => (bridge?.routedContext?.('generation') ?? context).generateRaw(opts) }),
  },
  {
    name: 'пресеты для модели',
    start: ({ context, shared }) => startModelPresets(document, { context, save: () => context.saveSettingsDebounced?.(), hub: shared.hub }),
  },
  {
    name: 'стили оформления',
    start: ({ context, settings, shared }) => startSkins(document, { settings, save: () => context.saveSettingsDebounced?.(), shared }),
  },
  {
    name: 'кнопки пресета',
    start: ({ context, settings, shared }) => startChips(document, { context, settings, save: () => context.saveSettingsDebounced?.(), hub: shared.hub }),
  },
  {
    name: 'закладки профилей',
    start: ({ context, settings }) => startProfileTabs(document, { context, settings, save: () => context.saveSettingsDebounced?.() }),
  },
  {
    name: 'мессенджер ассистента',
    start: ({ context, settings, bridge, shared }) => startMessenger(document, { bridge, shared, settings, save: () => context.saveSettingsDebounced?.() }),
  },
  {
    name: 'ассистенты',
    start: ({ context, bridge, shared }) => startAssistants(document, { bridge, shared, hub: shared.hub }),
  },
  {
    name: 'свои иконки',
    start: ({ settings, shared }) => startIconStudio(document, { settings, save: () => globalThis.SillyTavern?.getContext?.().saveSettingsDebounced?.(), hub: shared.hub, shared }),
  },
  {
    name: 'меню палочки',
    start: ({ settings, shared }) => startWandMenu(document, { settings, save: () => globalThis.SillyTavern?.getContext?.().saveSettingsDebounced?.(), hub: shared.hub }),
  },
  {
    name: 'промпты нарратора',
    start: ({ settings, shared }) => startPrompts(document, { settings, save: () => globalThis.SillyTavern?.getContext?.().saveSettingsDebounced?.(), hub: shared.hub }),
  },
  {
    name: 'библиотека чатов',
    start: ({ context, settings, shared }) => startHome(document, { context, settings, save: () => context.saveSettingsDebounced?.(), shared }),
  },
  {
    name: 'персоны',
    start: ({ bridge, shared }) => startPersonas(document, { bridge, shared }),
  },
  {
    name: 'выбор персоны при входе в чат',
    start: ({ context, bridge }) => startPersonaEntry(document, { context, bridge }),
  },
  {
    name: 'персонажи',
    start: ({ context, settings, shared }) => startCharacters(document, { context, settings, save: () => context.saveSettingsDebounced?.(), shared }),
  },
  {
    name: 'расширения',
    start: ({ context, settings }) => startExtensions(document, { context, settings, save: () => context.saveSettingsDebounced?.() }),
  },
  {
    name: 'Сиеста выглядывает',
    start: ({ context, settings, shared }) => startPeek(document, { context, settings, save: () => context.saveSettingsDebounced?.(), shared }),
  },
  {
    name: 'быстрое меню шторки',
    start: ({ shared, bridge }) => startQuick(document, { shared, bridge }),
  },
  {
    name: 'повторы',
    start: ({ context, settings, shared }) => startRepeats(document, { context, settings, save: () => context.saveSettingsDebounced?.(), shared }),
  },
  {
    name: 'нити',
    start: ({ context, settings, shared }) => startThreads(document, { context, settings, save: () => context.saveSettingsDebounced?.(), shared }),
  },
  {
    name: 'тема по настроению',
    start: ({ context, settings, shared, bridge }) => startMoodTheme(document, { context, settings, save: () => context.saveSettingsDebounced?.(), shared, bridge }),
  },
  {
    name: 'визуальные пресеты',
    start: ({ context, settings, shared }) => startVisualPresets(document, { context, settings, save: () => context.saveSettingsDebounced?.(), shared }),
  },
  {
    name: 'узор на окнах',
    start: ({ context, settings, shared }) => startOrnament(document, { settings, save: () => context.saveSettingsDebounced?.(), hub: shared.hub }),
  },
  {
    name: 'справочник',
    start: ({ settings, bridge, context }) => startHelpWindow(document, { settings, save: () => context.saveSettingsDebounced?.(), bridge }),
  },
  {
    name: 'график отношений',
    start: ({ context, settings, shared, bridge }) => startRelGraph(document, { context, settings, save: () => context.saveSettingsDebounced?.(), shared, bridge }),
  },
];

let controller = null;

export async function initPudrenitsa({ bridge = null } = {}) {
  if (controller) return controller;
  const context = globalThis.SillyTavern?.getContext?.();
  if (!context) {
    report('запуск', new Error('нет SillyTavern.getContext()'));
    return null;
  }
  const settings = getSettings(context);
  const running = [];
  const failed = [];
  const stopAll = () => controller?.stop();
  const shared = {};
  if (settings.enabled) {
    for (const module of MODULES) {
      try {
        const undo = await module.start({ context, settings, stopAll, shared, bridge });
        if (typeof undo === 'function') running.push({ name: module.name, undo });
      } catch (error) {
        failed.push(module.name);
        report(`модуль «${module.name}»`, error);
      }
    }
  }
  controller = {
    settings,
    failed,
    modules: () => running.map(item => item.name),
    stop() {
      for (const { name, undo } of running.splice(0).reverse()) {
        try { undo(); } catch (error) { report(`откат «${name}»`, error); }
      }
    },
  };
  if (failed.length) console.warn(`${TAG} не запустились: ${failed.join(', ')}`);
  return controller;
}
