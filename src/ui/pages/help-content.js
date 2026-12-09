/**
 * Содержимое окна «Справочник»: карточки по всем возможностям Закулисья. Только данные (без DOM).
 * Здесь разделы только собираются; тексты лежат в help-*.js. Пишем для новичка в таверне, ИИ и ролевых.
 * Всё написанное должно совпадать с тем, как расширение работает на самом деле: меняется поведение — правится и текст (и картинка в assets/help).
 *
 * Левая колонка идёт так же, как верхняя панель слева направо. «Шторка» и «Если что-то не так» стоят в конце.
 * id карточки не меняют без нужды: по id лежат правки пользователя.
 */
import { startSections } from './help-start.js';
import { settingsSections } from './help-settings.js';
import { railSections, sceneSections } from './help-scene.js';
import { relationSections } from './help-relations.js';
import { characterSections, encyclopediaSections, personaSections } from './help-encyclopedia.js';
import { aiSections } from './help-ai.js';
import { calendarSections, faqSections, mapSections, mediaSections, questSections, wardrobeSections } from './help-tools.js';

export function helpCategories(labels) {
  const category = (id, title, icon, sections) => ({ id, title, icon, sections });
  return [
    category('start', 'С чего начать', '🚀', startSections()),
    category('settings', 'Настройки Закулисья', '⚙️', settingsSections()),
    category('scene', 'Сцена', '🎬', sceneSections()),
    category('relations', 'Отношения', '❤️', relationSections()),
    category('encyclopedia', 'Энциклопедия миров', '🌍', encyclopediaSections(labels?.typeLabels ?? {})),
    category('personas', 'Персоны', '👤', personaSections()),
    category('cards', 'Персонажи', '🆔', characterSections()),
    category('obsidian', 'ИИ и Obsidian', '📓', aiSections()),
    category('emap', 'Карта, путь и связи', '🗺', mapSections()),
    category('wardrobe', 'Гардероб', '👗', wardrobeSections()),
    category('quests', 'Квесты', '🚩', questSections()),
    category('calendar', 'Календарь и погода', '📅', calendarSections()),
    category('media', 'Медиа', '🎵', mediaSections()),
    category('rail', 'Шторка', '🎛', railSections()),
    category('faq', 'Если что-то не так', '🆘', faqSections()),
  ];
}
